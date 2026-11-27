-- Run once on the existing production PostgreSQL database; non-destructive.
BEGIN;
ALTER TABLE users ADD COLUMN IF NOT EXISTS account_status varchar(20) NOT NULL DEFAULT 'active';
CREATE TABLE IF NOT EXISTS crm_trainer_invitations (
 id varchar PRIMARY KEY, trainer_id varchar NOT NULL REFERENCES users(id),
 token_hash varchar(64) NOT NULL UNIQUE,
 expires_at timestamptz NOT NULL, used_at timestamptz NULL,
 revoked_at timestamptz NULL,
 created_by_id varchar NOT NULL REFERENCES users(id), created_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_crm_trainer_invites_trainer ON crm_trainer_invitations(trainer_id);
CREATE TABLE IF NOT EXISTS crm_trainer_lifecycle_events (
 id varchar PRIMARY KEY, trainer_id varchar NOT NULL REFERENCES users(id),
 actor_id varchar NULL REFERENCES users(id), action varchar(32) NOT NULL,
 created_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_crm_trainer_events_trainer ON crm_trainer_lifecycle_events(trainer_id);
COMMIT;
