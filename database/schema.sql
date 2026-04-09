CREATE TABLE IF NOT EXISTS diferido_cabecera (
  id BIGSERIAL PRIMARY KEY,
  id_comprobante_sf VARCHAR(100) NOT NULL UNIQUE,
  tipo_comprobante VARCHAR(10) NOT NULL,
  numero_comprobante VARCHAR(100) NOT NULL,
  id_suscripcion VARCHAR(100),
  id_order VARCHAR(100),
  periodo VARCHAR(20)
    CHECK (periodo IS NULL OR periodo IN ('Mensual', 'Trimestral', 'Semestral', 'Anual')),
  producto VARCHAR(150) NOT NULL,
  id_producto VARCHAR(100) NOT NULL,
  id_comprobante_relacionado VARCHAR(100),
  fecha_inicio DATE NOT NULL,
  fecha_fin DATE NOT NULL,
  monto_total NUMERIC(18, 6) NOT NULL,
  valor_diario NUMERIC(18, 6) NOT NULL,
  dias_totales INTEGER NOT NULL CHECK (dias_totales > 0),
  acumulado_devengado NUMERIC(18, 6) NOT NULL DEFAULT 0,
  saldo_pendiente NUMERIC(18, 6) NOT NULL,
  estado VARCHAR(20) NOT NULL CHECK (estado IN ('ACTIVO', 'FINALIZADO')),
  ultima_fecha_proceso DATE,
  fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_rango_fechas CHECK (fecha_fin >= fecha_inicio)
);

CREATE TABLE IF NOT EXISTS diferido_detalle (
  id BIGSERIAL PRIMARY KEY,
  id_cabecera BIGINT NOT NULL REFERENCES diferido_cabecera(id) ON DELETE CASCADE,
  fecha_proceso DATE NOT NULL,
  mes_periodo INTEGER NOT NULL CHECK (mes_periodo BETWEEN 1 AND 12),
  anio_periodo INTEGER NOT NULL CHECK (anio_periodo BETWEEN 2000 AND 9999),
  monto_dia NUMERIC(18, 6) NOT NULL,
  tipo_registro VARCHAR(20) NOT NULL
    CHECK (tipo_registro IN ('VENTA', 'REVERSO', 'AJUSTE')),
  origen_registro VARCHAR(20) NOT NULL DEFAULT 'SISTEMA'
    CHECK (origen_registro IN ('SISTEMA', 'MANUAL', 'AUTOMATICO')),
  motivo_ajuste VARCHAR(500),
  usuario_ajuste VARCHAR(150),
  fecha_ajuste TIMESTAMPTZ,
  estado_envio_sap VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE'
    CHECK (estado_envio_sap IN ('PENDIENTE', 'ENVIADO', 'ERROR')),
  fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (id_cabecera, fecha_proceso, tipo_registro, origen_registro)
);

CREATE INDEX IF NOT EXISTS idx_diferido_cabecera_fechas
  ON diferido_cabecera (fecha_inicio, fecha_fin, estado);

CREATE INDEX IF NOT EXISTS idx_cabecera_estado_fecha_id
  ON diferido_cabecera (estado, fecha_inicio, id);

CREATE INDEX IF NOT EXISTS idx_cabecera_estado_rango_id
  ON diferido_cabecera (estado, fecha_inicio, fecha_fin, id);

CREATE INDEX IF NOT EXISTS idx_cabecera_activo_rango_ultima_id
  ON diferido_cabecera (fecha_inicio, fecha_fin, ultima_fecha_proceso, id)
  WHERE estado = 'ACTIVO';

CREATE INDEX IF NOT EXISTS idx_diferido_detalle_fecha_proceso
  ON diferido_detalle (fecha_proceso);

CREATE INDEX IF NOT EXISTS idx_diferido_detalle_periodo
  ON diferido_detalle (anio_periodo, mes_periodo);

CREATE INDEX IF NOT EXISTS idx_diferido_detalle_estado_envio
  ON diferido_detalle (estado_envio_sap);

CREATE INDEX IF NOT EXISTS idx_detalle_fecha_cabecera
  ON diferido_detalle (fecha_proceso, id_cabecera);

CREATE OR REPLACE FUNCTION fn_generar_diferido_rango(
  p_id_cabecera BIGINT,
  p_fecha_inicio DATE,
  p_fecha_fin DATE
)
RETURNS VOID AS $$
BEGIN
  INSERT INTO diferido_detalle (
    id_cabecera,
    fecha_proceso,
    mes_periodo,
    anio_periodo,
    monto_dia,
    tipo_registro,
    origen_registro,
    estado_envio_sap,
    fecha_creacion
  )
  SELECT
    p_id_cabecera,
    gs::date,
    EXTRACT(MONTH FROM gs::date),
    EXTRACT(YEAR FROM gs::date),
    c.valor_diario,
    CASE
      WHEN c.valor_diario >= 0 THEN 'VENTA'
      ELSE 'REVERSO'
    END,
    'SISTEMA',
    'PENDIENTE',
    NOW()
  FROM diferido_cabecera c,
       generate_series(p_fecha_inicio, p_fecha_fin, interval '1 day') gs
  WHERE c.id = p_id_cabecera
    AND p_fecha_inicio <= p_fecha_fin
    AND gs::date <= CURRENT_DATE
  ON CONFLICT (id_cabecera, fecha_proceso, tipo_registro, origen_registro)
  DO NOTHING;
END;
$$ LANGUAGE plpgsql;

CREATE TABLE IF NOT EXISTS parametros_sap (
  id BIGSERIAL PRIMARY KEY,
  codigo VARCHAR(50) NOT NULL UNIQUE,
  clase_documento VARCHAR(10) NOT NULL,
  texto_cabecera VARCHAR(255) NOT NULL,
  cuenta_contable VARCHAR(50) NOT NULL,
  clase_contable VARCHAR(10) NOT NULL,
  texto_posicion VARCHAR(255) NOT NULL,
  cuenta_contable2 VARCHAR(50) NOT NULL,
  clase_contable2 VARCHAR(10) NOT NULL,
  texto_posicion2 VARCHAR(255) NOT NULL,
  indicador_iva VARCHAR(10) NOT NULL,
  centro VARCHAR(20) NOT NULL,
  organizacion_venta VARCHAR(20) NOT NULL,
  canal VARCHAR(20) NOT NULL,
  sector VARCHAR(20) NOT NULL,
  motivo_pedido VARCHAR(20) NOT NULL,
  oficina_venta VARCHAR(20) NOT NULL,
  grupo_venta VARCHAR(20) NOT NULL,
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  fecha_actualizacion TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
