-- Identity links are explicitly approved; email is never a key.
-- Apply only to a development database after reviewing the preflight results.
BEGIN;
CREATE TABLE IF NOT EXISTS crm_apocalypse_trainer_links (
 crm_trainer_id varchar PRIMARY KEY REFERENCES users(id),
 apocalypse_profile_id uuid NOT NULL UNIQUE,
 approved_by varchar NOT NULL REFERENCES users(id),
 linked_at timestamptz NOT NULL DEFAULT now(),
 revoked_at timestamptz
);
CREATE TABLE IF NOT EXISTS crm_apocalypse_client_links (
 crm_client_id varchar PRIMARY KEY REFERENCES leads(id),
 apocalypse_profile_id uuid NOT NULL UNIQUE,
 approved_by varchar NOT NULL REFERENCES users(id),
 linked_at timestamptz NOT NULL DEFAULT now(),
 revoked_at timestamptz
);
COMMIT;
