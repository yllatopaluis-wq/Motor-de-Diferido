BEGIN;

ALTER TABLE diferido_cabecera
ADD COLUMN IF NOT EXISTS id_suscripcion VARCHAR(100);

ALTER TABLE diferido_cabecera
ADD COLUMN IF NOT EXISTS id_order VARCHAR(100);

ALTER TABLE diferido_cabecera
ADD COLUMN IF NOT EXISTS periodo VARCHAR(20);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'chk_diferido_cabecera_periodo'
  ) THEN
    ALTER TABLE diferido_cabecera
    ADD CONSTRAINT chk_diferido_cabecera_periodo
    CHECK (periodo IS NULL OR periodo IN ('Mensual', 'Trimestral', 'Semestral', 'Anual'));
  END IF;
END $$;

COMMIT;
