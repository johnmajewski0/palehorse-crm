-- Incremental migration for existing v0.3.2 trainer invitations.
-- Back up PostgreSQL before applying; safe to rerun.
BEGIN;
ALTER TABLE users ADD COLUMN IF NOT EXISTS first_name varchar(100);
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_name varchar(100);
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone varchar(50);
-- Best-effort split for existing trainer records. The existing name remains authoritative.
UPDATE users
SET first_name = split_part(btrim(name), ' ', 1),
    last_name = CASE WHEN strpos(btrim(name), ' ') > 0
      THEN btrim(substring(btrim(name) from strpos(btrim(name), ' ') + 1))
      ELSE '' END
WHERE role = 'trainer' AND first_name IS NULL AND name IS NOT NULL;
COMMIT;
