"""Read-only integration preflight. Run only against approved test environments.

Inputs are explicit IDs, not an automatic export of the CRM client list.
No database writes, account provisioning, email invitations or sync.
"""
import argparse
import json
import os
from uuid import UUID

import httpx
from sqlalchemy import create_engine, text


def email_key(value):
    return (value or "").strip().casefold()


def compare(client, trainer, athlete, coach):
    checks = {
        "crm_client_approved": client["stage"] == "converted",
        "crm_trainer_active": trainer["role"] == "trainer" and trainer["account_status"] == "active",
        "crm_assignment_matches": client["assigned_trainer_id"] == trainer["id"],
        "athlete_role_matches": athlete["membership_role"] == "member",
        "coach_role_matches": coach["membership_role"] == "trainer",
        "apocalypse_assignment_matches": athlete["primary_trainer_id"] == coach["profile_id"],
        "client_email_matches": bool(email_key(client["email"])) and email_key(client["email"]) in {
            email_key(athlete["account_email"]), email_key(athlete["contact_email"])
        },
        "trainer_email_matches": bool(email_key(trainer["email"])) and email_key(trainer["email"]) == email_key(coach["account_email"]),
    }
    return {"checks": checks, "candidate_for_manual_review": all(checks.values()), "writes_performed": False}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("crm-client", "crm-trainer", "apocalypse-athlete", "apocalypse-trainer"):
        parser.add_argument("--" + name, required=True, type=lambda v: str(UUID(v)))
    args = parser.parse_args()
    database = os.environ["INTEGRATION_CRM_DATABASE_URL"]
    url = os.environ["INTEGRATION_SUPABASE_URL"].rstrip("/")
    key = os.environ["INTEGRATION_SUPABASE_SERVICE_KEY"]
    if not url.startswith("https://"):
        raise SystemExit("HTTPS Supabase endpoint required")
    engine = create_engine(database)
    try:
        with engine.connect() as conn:
            if conn.dialect.name != "postgresql":
                raise SystemExit("PostgreSQL required for this preflight")
            with conn.begin():
                conn.execute(text("SET TRANSACTION READ ONLY"))
                client = conn.execute(text("SELECT id, email, stage, assigned_trainer_id FROM leads WHERE id=:id"), {"id":args.crm_client}).mappings().one_or_none()
                trainer = conn.execute(text("SELECT id, email, role, account_status FROM users WHERE id=:id"), {"id":args.crm_trainer}).mappings().one_or_none()
                if client is None or trainer is None:
                    raise SystemExit("Requested CRM records not found")
                if client["stage"] != "converted" or client["assigned_trainer_id"] != trainer["id"] or trainer["role"] != "trainer" or trainer["account_status"] != "active":
                    raise SystemExit("CRM client/trainer eligibility check failed")
        with httpx.Client(timeout=15, follow_redirects=False) as http:
            response = http.post(url + "/rest/v1/rpc/palehorse_identity_preview",
                headers={"apikey":key, "Authorization":"Bearer " + key},
                json={"p_ids":[args.apocalypse_athlete,args.apocalypse_trainer]})
            if response.status_code != 200:
                raise SystemExit(f"Supabase preflight failed: HTTP {response.status_code}")
            rows = response.json()
        athlete = [r for r in rows if r["profile_id"] == args.apocalypse_athlete and r["membership_role"] == "member"]
        coach = [r for r in rows if r["profile_id"] == args.apocalypse_trainer and r["membership_role"] == "trainer"]
        if len(athlete) != 1 or len(coach) != 1:
            raise SystemExit("Requested active Pale Horse memberships not found")
        print(json.dumps(compare(client, trainer, athlete[0], coach[0]), indent=2))
    finally:
        engine.dispose()


if __name__ == "__main__":
    main()
