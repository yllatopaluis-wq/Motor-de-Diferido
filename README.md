# MOTOR DE CALCULO DE DIFERIDOS

## Arquitectura

- `backend`: API REST con Express, PostgreSQL o Supabase, proceso batch diario e integracion SAP simulada.
- `frontend`: aplicacion React + Vite para consulta de cabeceras, filtros, total acumulado y saldo pendiente.
- `database/schema.sql`: script de creacion de tablas, indices y funciones SQL de soporte.

## Estrategia de Procesamiento

El motor usa una estrategia hibrida:

- `Proceso diario`: se ejecuta en Node.js y genera el dia actual por lote.
- `Regularizacion masiva`: se ejecuta en PostgreSQL con `generate_series` cuando existe una brecha historica relevante.

Objetivo:

- mantener el batch diario simple e idempotente
- evitar loops por dia en Node para atrasos largos
- seguir trabajando en modo append-only sobre `diferido_detalle`

## Requisitos

- Node.js 20+
- PostgreSQL 14+ o Supabase PostgreSQL

## Instalacion

### 1. Base de datos

Ejecuta el script `database/schema.sql` en PostgreSQL o en el SQL Editor de Supabase.

### 2. Backend

```bash
cd backend
copy .env.example .env
npm install
npm run dev
```

Variables principales:

- `PORT`: puerto de la API.
- `DATABASE_URL`: cadena de conexion PostgreSQL o Supabase.
- `FRONTEND_URL`: URL permitida por CORS.
- `CRON_SCHEDULE`: expresion cron del batch diario.
- `TIMEZONE`: zona horaria del batch.
- `SAP_BASE_URL`: base URL de SAP.
- `SAP_MOCK_MODE`: `true` para simulacion local.
- `SAP_MOCK_FAILURE_PREFIX`: prefijo de comprobantes que forzaran error en modo mock.
- `AUTH_SECRET`: clave de firma para los tokens del login.
- `AUTH_TOKEN_TTL_MINUTES`: duracion del token.
- `AUTH_USERS_JSON`: usuarios habilitados con sus roles.

### 3. Frontend

```bash
cd frontend
copy .env.example .env
npm install
npm run dev
```

Variable principal:

- `VITE_API_URL`: URL base del backend.

## Ejecucion

- API backend: `http://127.0.0.1:4000`
- Frontend: `http://localhost:5173`
- Batch diario programado: `23:00`

## Endpoints principales

- `POST /api/auth/login`
- `GET /api/auth/me`
- `POST /api/diferidos`
- `GET /api/diferidos`
- `GET /api/diferidos/:id/detalle`
- `POST /api/diferidos/:id/ajustes`
- `POST /api/diferidos/procesar`
- `POST /api/enviar-sap`
- `GET /health`

## Ejemplo de ingesta

```json
{
  "id_comprobante_sf": "001",
  "tipo_comprobante": "FAC",
  "numero_comprobante": "F001-123",
  "id_suscripcion": "SUSC-001",
  "id_order": "ORDER-001",
  "periodo": "Mensual",
  "fecha_inicio": "2026-03-01",
  "fecha_fin": "2026-03-31",
  "monto_neto": 3100,
  "estado_sap": "OK",
  "producto": "Suscripcion",
  "id_producto": "PROD1",
  "id_comprobante_relacionado": null
}
```

Si tu base ya existe, ejecuta tambien:

- `database/add_campos_cabecera_diferido.sql`
- `database/add_fn_generar_diferido_rango.sql`

## Reglas funcionales

- Solo se procesa la ingesta cuando `estado_sap = OK`.
- `id_comprobante_sf` es unico y evita duplicados.
- `periodo`, cuando se envie, solo admite: `Mensual`, `Trimestral`, `Semestral`, `Anual`.
- `FAC` se registra con `monto_total` y `valor_diario` positivos.
- `NCR` se registra con `monto_total` y `valor_diario` negativos.
- La `NCR` puede llegar relacionada o no relacionada.
- Para un reverso parcial, la `NCR` debe cubrir exactamente el rango sin servicio.
- La auditoria se mantiene por comprobante y por detalle diario; no se modifican movimientos anteriores.
- Cada detalle incluye `tipo_registro`:
  - `VENTA`: devengo positivo de factura o boleta
  - `REVERSO`: devengo negativo por NCR
  - `AJUSTE`: reservado para correcciones manuales o contables
- Cada detalle guarda `mes_periodo` y `anio_periodo` del diferido.
- `mes_periodo` y `anio_periodo` representan el periodo contable del devengo, no la fecha real en que SAP lo reconoce.
- Esto permite distinguir entre el periodo contable original del devengo y el mes real en que el diferido fue registrado para efectos de consulta y envio.
- Cada detalle incluye `origen_registro`:
  - `SISTEMA`: generado por el proceso normal de devengo
  - `AUTOMATICO`: ajuste creado por el sistema para cuadrar diferencias decimales
  - `MANUAL`: reservado para ajustes operativos o contables

## Batch diario y regularizacion

El endpoint `POST /api/diferidos/procesar` y el cron diario ejecutan el mismo orquestador hibrido.

### Flujo diario en Node.js

- Busca cabeceras activas con `fecha_inicio <= fecha_proceso`.
- Inserta el dia actual por lote desde Node.js.
- Mantiene idempotencia con `ON CONFLICT`.
- Si el cierre del periodo deja un residual decimal, inserta un `AJUSTE` automatico.

### Flujo de regularizacion masiva en SQL

Cuando una cabecera llega atrasada y tiene una brecha historica:

- si `ultima_fecha_proceso IS NULL`
- o si existen dias pendientes anteriores a `fecha_proceso`
- y la brecha supera el umbral configurado en Node (`5` dias)

entonces el backend llama a la funcion SQL:

- `fn_generar_diferido_rango(p_id_cabecera, p_fecha_inicio, p_fecha_fin)`

La funcion usa `generate_series` para insertar el rango historico sin loops por dia en Node.
Tambien protege contra errores operativos evitando generar detalles con fecha futura (`gs <= CURRENT_DATE`).

### Reglas del proceso

- no modifica registros existentes
- no recalcula historico ya generado
- solo agrega filas nuevas en `diferido_detalle`
- respeta `tipo_registro` (`VENTA`, `REVERSO`, `AJUSTE`)
- despues de cualquiera de los dos flujos recalcula cabecera con `SUM` y `MAX`

### Idempotencia

La idempotencia del detalle se mantiene con la restriccion actual:

- `UNIQUE (id_cabecera, fecha_proceso, tipo_registro, origen_registro)`

## Indices recomendados

Ademas de los indices base, se incluye:

- `idx_detalle_fecha_cabecera ON diferido_detalle (fecha_proceso, id_cabecera)`
- `idx_cabecera_estado_fecha_id ON diferido_cabecera (estado, fecha_inicio, id)`

Este indice mejora:

- consultas por fecha de proceso
- extraccion de pendientes para SAP
- filtros operativos sobre el detalle

El indice `idx_cabecera_estado_fecha_id` acelera:

- el batch diario para grandes volumenes
- la busqueda de cabeceras activas sin timeouts

Ejemplo manual:

```bash
curl -X POST http://127.0.0.1:4000/api/diferidos/procesar ^
  -H "Content-Type: application/json" ^
  -d "{\"fecha_proceso\":\"2026-03-25\"}"
```

Ejemplo con paginacion para cargas grandes:

```bash
curl -X POST http://127.0.0.1:4000/api/diferidos/procesar ^
  -H "Content-Type: application/json" ^
  -d "{\"fecha_proceso\":\"2026-03-25\",\"limit\":500,\"offset\":0}"
```

Ejemplo de integracion interna Node -> SQL:

```javascript
if (pendingHistoricalDays > 5) {
  await repository.generateAccrualRange(idCabecera, fechaInicio, fechaFin);
} else {
  await repository.insertAccrualDetailsBatch(rows);
}
```

## Ejemplo de NCR parcial

Escenario:

- Factura: `2026-03-04` a `2026-04-03`
- Monto: `31`
- Valor diario esperado: `1`
- Corte de servicio: `2026-03-20`

La `NCR` correcta debe cubrir:

- `fecha_inicio = 2026-03-20`
- `fecha_fin = 2026-04-03`
- `monto_neto = 15`

Resultado esperado:

- `2026-03-04` a `2026-03-19`: neto positivo de la factura
- `2026-03-20` a `2026-04-03`: neto de factura mas `NCR`

## Interfaz web

La aplicacion tiene login y dos modulos:

- `Tablero de diferidos`: solo consulta
- `Formulario de ajuste`: busqueda por documento y numero de diferido, con registro de ajuste manual
- En el tablero, la columna `Mes registro diferido` usa la fecha de registro del diferido en el sistema.
- Los filtros de mes y anio del tablero usan `fecha_creacion`, no `fecha_inicio`.

## Roles

- `ADMIN`: acceso a tablero y formulario de ajuste, ademas de endpoints internos protegidos
- `CONSULTA`: acceso solo al tablero
- `AJUSTE`: acceso al tablero y al formulario de ajuste

## Login

El login usa usuarios definidos en `AUTH_USERS_JSON`.

Ejemplo:

```json
[
  {
    "username": "admin",
    "password": "Admin123!",
    "role": "ADMIN",
    "nombre": "Administrador"
  },
  {
    "username": "consulta",
    "password": "Consulta123!",
    "role": "CONSULTA",
    "nombre": "Usuario Consulta"
  },
  {
    "username": "ajustes",
    "password": "Ajuste123!",
    "role": "AJUSTE",
    "nombre": "Usuario Ajustes"
  }
]
```

Importante:

- `POST /api/diferidos` permanece abierto para la ingesta desde Digibee.
- Los endpoints de consulta interna, ajustes, envio SAP y procesos operativos requieren login.

## Ajuste manual

La web permite registrar ajustes manuales en un modulo separado.

Reglas:

- Se registra en `diferido_detalle` con `tipo_registro = AJUSTE`.
- El ajuste manual usa `origen_registro = MANUAL`.
- La fecha del ajuste debe estar dentro del periodo de la cabecera.
- No se permite ajuste manual si ya hubo envio a SAP para esa cabecera.
- Al guardar el ajuste, la cabecera se recalcula de inmediato.
- El ajuste manual registra trazabilidad:
  - `motivo_ajuste`
  - `usuario_ajuste`
  - `fecha_ajuste`

Endpoint:

```bash
curl -X POST http://127.0.0.1:4000/api/diferidos/1/ajustes ^
  -H "Authorization: Bearer <token>" ^
  -H "Content-Type: application/json" ^
  -d "{\"fecha_proceso\":\"2026-03-31\",\"monto_dia\":0.25,\"motivo_ajuste\":\"Diferencia contra SAP\",\"fecha_ajuste\":\"2026-03-27T15:30:00-05:00\"}"
```

## Integracion SAP

- `POST /api/enviar-sap` toma solo detalles con `estado_envio_sap = PENDIENTE`.
- En modo mock, responde localmente sin llamar a SAP real.
- Si el envio es correcto, actualiza a `ENVIADO`.
- Si falla, actualiza a `ERROR`.
- Los parametros funcionales de envio pueden almacenarse en `parametros_sap`.
- El seed inicial esta en `database/seed_parametros_sap.sql`.

## Verificaciones utiles

Probar salud:

```bash
curl http://127.0.0.1:4000/health
```

Listar cabeceras:

```bash
curl http://127.0.0.1:4000/api/diferidos
```

Ver detalle de una cabecera:

```bash
curl http://127.0.0.1:4000/api/diferidos/1/detalle
```
