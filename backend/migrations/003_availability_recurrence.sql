-- v0.3.3: additive availability cadence columns; existing rules stay weekly.
BEGIN;
ALTER TABLE trainer_availability_rules ADD COLUMN IF NOT EXISTS interval_weeks INTEGER NOT NULL DEFAULT 1;
ALTER TABLE trainer_availability_rules ADD COLUMN IF NOT EXISTS anchor_date DATE;
ALTER TABLE trainer_availability_rules ADD COLUMN IF NOT EXISTS until_date DATE;
ALTER TABLE trainer_availability_rules DROP CONSTRAINT IF EXISTS trainer_availability_interval_check;
ALTER TABLE trainer_availability_rules ADD CONSTRAINT trainer_availability_interval_check
  CHECK (interval_weeks BETWEEN 0 AND 4);
COMMIT;
