# Arquitectura Tecnica

## Vision General

El sistema `Motor de Diferidos` sigue una arquitectura modular con:

- `Frontend`: React + Vite
- `Backend`: Node.js + Express
- `Base de datos`: PostgreSQL / Supabase
- `Batch`: `node-cron`
- `Integraciones`: Digibee / Salesforce y SAP

El objetivo funcional es registrar cabeceras de diferidos, generar devengos diarios en `diferido_detalle`, permitir ajustes controlados y preparar el envio posterior a SAP.

## Diagrama General

```mermaid
flowchart LR
    SF["Salesforce"] --> DG["Digibee"]
    DG --> API["API Ingesta /api/diferidos"]

    UI["Frontend React"] --> AUTH["Login / Roles"]
    UI --> APIB["Backend Express"]
    AUTH --> APIB

    API --> SVC["Servicios de negocio"]
    APIB --> SVC

    JOB["node-cron diario"] --> SVC

    SVC --> NODEFLOW["Proceso diario Node.js"]
    SVC --> SQLFLOW["Regularizacion SQL generate_series"]

    NODEFLOW --> DB["PostgreSQL / Supabase"]
    SQLFLOW --> DB

    DB --> CAB["diferido_cabecera"]
    DB --> DET["diferido_detalle"]
    DB --> PARAM["parametros_sap"]

    APIB --> SAP["SAP"]
```

## Componentes

### Frontend

Responsabilidades:

- login y control basico por roles
- consulta del tablero de diferidos
- formulario de ajuste manual
- ejecucion operativa de acciones internas como envio a SAP

Ubicacion:

- [`frontend`](C:\Users\yllhualu\OneDrive - El COMERCIO\Documentos\MOTOR DE DIFERIDOS\frontend)

### Backend

Responsabilidades:

- exponer API REST
- validar payloads
- ejecutar reglas de negocio
- coordinar procesos batch
- integrar PostgreSQL y SAP

Estructura principal:

- [`controllers`](C:\Users\yllhualu\OneDrive - El COMERCIO\Documentos\MOTOR DE DIFERIDOS\backend\src\controllers)
- [`services`](C:\Users\yllhualu\OneDrive - El COMERCIO\Documentos\MOTOR DE DIFERIDOS\backend\src\services)
- [`repositories`](C:\Users\yllhualu\OneDrive - El COMERCIO\Documentos\MOTOR DE DIFERIDOS\backend\src\repositories)
- [`jobs`](C:\Users\yllhualu\OneDrive - El COMERCIO\Documentos\MOTOR DE DIFERIDOS\backend\src\jobs)
- [`middlewares`](C:\Users\yllhualu\OneDrive - El COMERCIO\Documentos\MOTOR DE DIFERIDOS\backend\src\middlewares)

### Base de datos

Tablas principales:

- `diferido_cabecera`
- `diferido_detalle`
- `parametros_sap`

Scripts:

- [`database/schema.sql`](C:\Users\yllhualu\OneDrive - El COMERCIO\Documentos\MOTOR DE DIFERIDOS\database\schema.sql)
- [`database/add_fn_generar_diferido_rango.sql`](C:\Users\yllhualu\OneDrive - El COMERCIO\Documentos\MOTOR DE DIFERIDOS\database\add_fn_generar_diferido_rango.sql)

## Modelo de procesamiento

El sistema usa una estrategia hibrida para balancear simplicidad operativa y performance.

### 1. Proceso diario

Se ejecuta en Node.js.

Objetivo:

- generar el dia actual de devengo
- mantener control de negocio en la capa de aplicacion
- operar de forma idempotente

Caracteristicas:

- usa `node-cron`
- procesa cabeceras activas
- inserta detalles por lote
- recalcula cabecera despues del proceso

Archivo principal:

- [`backend/src/jobs/dailyAccrualJob.js`](C:\Users\yllhualu\OneDrive - El COMERCIO\Documentos\MOTOR DE DIFERIDOS\backend\src\jobs\dailyAccrualJob.js)

### 2. Regularizacion masiva

Se ejecuta en SQL.

Objetivo:

- completar historicos atrasados sin usar loops por dia en Node
- aprovechar `generate_series`
- reducir tiempo de proceso para brechas largas

Funcion principal:

- `fn_generar_diferido_rango(p_id_cabecera, p_fecha_inicio, p_fecha_fin)`

Comportamiento:

- genera un rango diario en `diferido_detalle`
- asigna `VENTA` o `REVERSO` segun el signo del diferido
- inserta solo filas faltantes
- mantiene idempotencia con `ON CONFLICT`

## Regla de orquestacion

El backend decide que flujo usar:

- si la brecha historica pendiente es mayor a `5` dias: regularizacion SQL
- si la brecha es corta o corresponde al dia actual: insercion por lote desde Node

Esto evita:

- loops diarios largos en la aplicacion
- recalculo innecesario de historicos ya existentes
- escrituras destructivas

## Reconciliacion de cabecera

Despues de cualquiera de los dos procesos:

- se recalcula `acumulado_devengado`
- se recalcula `saldo_pendiente`
- se actualiza `ultima_fecha_proceso`
- se recalcula `estado`

El recalculo usa consultas agregadas con:

- `SUM(monto_dia)`
- `MAX(fecha_proceso)`

## Reglas de integridad

- modelo append-only sobre `diferido_detalle`
- no se modifican detalles historicos ya generados
- los ajustes manuales y automaticos se registran como nuevas filas
- la idempotencia se asegura con:

`UNIQUE (id_cabecera, fecha_proceso, tipo_registro, origen_registro)`

## Roles y seguridad

Roles funcionales:

- `ADMIN`
- `CONSULTA`
- `AJUSTE`

Controles:

- login requerido para operaciones internas
- ajustes manuales bloqueados despues del envio a SAP
- `POST /api/diferidos` permanece abierto para integracion externa

## Integraciones

### Digibee / Salesforce

Entrada principal:

- `POST /api/diferidos`

Uso:

- registrar cabeceras de diferidos
- guardar metadatos comerciales y contables

### SAP

Salida principal:

- `POST /api/enviar-sap`

Uso:

- toma detalles `PENDIENTE`
- intenta envio
- marca `ENVIADO` o `ERROR`

## Beneficios del diseño actual

- mantiene compatibilidad con el sistema existente
- mejora performance en regularizaciones largas
- conserva trazabilidad completa
- simplifica soporte operativo
- separa claramente logica de negocio y generacion masiva de datos
