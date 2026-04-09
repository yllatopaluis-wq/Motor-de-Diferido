BEGIN;

ALTER TABLE diferido_detalle
ADD COLUMN IF NOT EXISTS tipo_registro VARCHAR(20);

ALTER TABLE diferido_detalle
ADD COLUMN IF NOT EXISTS mes_periodo INTEGER;

ALTER TABLE diferido_detalle
ADD COLUMN IF NOT EXISTS anio_periodo INTEGER;

ALTER TABLE diferido_detalle
ADD COLUMN IF NOT EXISTS origen_registro VARCHAR(20);

ALTER TABLE diferido_detalle
ADD COLUMN IF NOT EXISTS motivo_ajuste VARCHAR(500);

ALTER TABLE diferido_detalle
ADD COLUMN IF NOT EXISTS usuario_ajuste VARCHAR(150);

ALTER TABLE diferido_detalle
ADD COLUMN IF NOT EXISTS fecha_ajuste TIMESTAMPTZ;

UPDATE diferido_detalle d
SET
  mes_periodo = EXTRACT(MONTH FROM d.fecha_proceso),
  anio_periodo = EXTRACT(YEAR FROM d.fecha_proceso),
  tipo_registro = CASE
    WHEN c.tipo_comprobante = 'NCR' THEN 'REVERSO'
    ELSE 'VENTA'
  END,
  origen_registro = COALESCE(d.origen_registro, 'SISTEMA')
FROM diferido_cabecera c
WHERE c.id = d.id_cabecera
  AND (
    d.mes_periodo IS NULL
    OR d.anio_periodo IS NULL
    OR d.tipo_registro IS NULL
    OR d.origen_registro IS NULL
  );

ALTER TABLE diferido_detalle
ALTER COLUMN mes_periodo SET NOT NULL;

ALTER TABLE diferido_detalle
ALTER COLUMN anio_periodo SET NOT NULL;

ALTER TABLE diferido_detalle
ALTER COLUMN tipo_registro SET NOT NULL;

ALTER TABLE diferido_detalle
ALTER COLUMN origen_registro SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'chk_diferido_detalle_tipo_registro'
  ) THEN
    ALTER TABLE diferido_detalle
    ADD CONSTRAINT chk_diferido_detalle_tipo_registro
    CHECK (tipo_registro IN ('VENTA', 'REVERSO', 'AJUSTE'));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'chk_diferido_detalle_mes_periodo'
  ) THEN
    ALTER TABLE diferido_detalle
    ADD CONSTRAINT chk_diferido_detalle_mes_periodo
    CHECK (mes_periodo BETWEEN 1 AND 12);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'chk_diferido_detalle_anio_periodo'
  ) THEN
    ALTER TABLE diferido_detalle
    ADD CONSTRAINT chk_diferido_detalle_anio_periodo
    CHECK (anio_periodo BETWEEN 2000 AND 9999);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'chk_diferido_detalle_origen_registro'
  ) THEN
    ALTER TABLE diferido_detalle
    ADD CONSTRAINT chk_diferido_detalle_origen_registro
    CHECK (origen_registro IN ('SISTEMA', 'MANUAL', 'AUTOMATICO'));
  END IF;
END $$;

ALTER TABLE diferido_detalle
DROP CONSTRAINT IF EXISTS diferido_detalle_id_cabecera_fecha_proceso_key;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'uq_diferido_detalle_cabecera_fecha_tipo_origen'
  ) THEN
    ALTER TABLE diferido_detalle
    ADD CONSTRAINT uq_diferido_detalle_cabecera_fecha_tipo_origen
    UNIQUE (id_cabecera, fecha_proceso, tipo_registro, origen_registro);
  END IF;
END $$;

COMMIT;
