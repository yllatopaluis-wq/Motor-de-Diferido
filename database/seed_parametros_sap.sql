BEGIN;

INSERT INTO parametros_sap (
  codigo,
  clase_documento,
  texto_cabecera,
  cuenta_contable,
  clase_contable,
  texto_posicion,
  cuenta_contable2,
  clase_contable2,
  texto_posicion2,
  indicador_iva,
  centro,
  organizacion_venta,
  canal,
  sector,
  motivo_pedido,
  oficina_venta,
  grupo_venta,
  activo
)
VALUES (
  'DEFAULT',
  'SP',
  'SUSCRIPCIONES',
  '496300000',
  '40',
  'SUSCRIPCIONES',
  '703218000',
  '50',
  'SUSCRIPCIONES',
  'D0',
  '0105',
  '0100',
  'C1',
  'S8',
  'Z05',
  'OF01',
  'G06',
  TRUE
)
ON CONFLICT (codigo) DO UPDATE
SET
  clase_documento = EXCLUDED.clase_documento,
  texto_cabecera = EXCLUDED.texto_cabecera,
  cuenta_contable = EXCLUDED.cuenta_contable,
  clase_contable = EXCLUDED.clase_contable,
  texto_posicion = EXCLUDED.texto_posicion,
  cuenta_contable2 = EXCLUDED.cuenta_contable2,
  clase_contable2 = EXCLUDED.clase_contable2,
  texto_posicion2 = EXCLUDED.texto_posicion2,
  indicador_iva = EXCLUDED.indicador_iva,
  centro = EXCLUDED.centro,
  organizacion_venta = EXCLUDED.organizacion_venta,
  canal = EXCLUDED.canal,
  sector = EXCLUDED.sector,
  motivo_pedido = EXCLUDED.motivo_pedido,
  oficina_venta = EXCLUDED.oficina_venta,
  grupo_venta = EXCLUDED.grupo_venta,
  activo = EXCLUDED.activo,
  fecha_actualizacion = NOW();

COMMIT;
