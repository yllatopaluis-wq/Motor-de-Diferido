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

CREATE INDEX IF NOT EXISTS idx_detalle_fecha_cabecera
  ON diferido_detalle (fecha_proceso, id_cabecera);

CREATE INDEX IF NOT EXISTS idx_cabecera_estado_fecha_id
  ON diferido_cabecera (estado, fecha_inicio, id);

CREATE INDEX IF NOT EXISTS idx_cabecera_estado_rango_id
  ON diferido_cabecera (estado, fecha_inicio, fecha_fin, id);

CREATE INDEX IF NOT EXISTS idx_cabecera_activo_rango_ultima_id
  ON diferido_cabecera (fecha_inicio, fecha_fin, ultima_fecha_proceso, id)
  WHERE estado = 'ACTIVO';
