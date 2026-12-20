"""Approve a trainer identity link explicitly, from the CRM host only."""
import argparse
import os
from uuid import UUID

import httpx
from sqlalchemy import create_engine, text


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--crm-trainer", required=True, type=UUID)
    p.add_argument("--apocalypse-trainer", required=True, type=UUID)
    p.add_argument("--approved-by", required=True, help="Active CRM owner/admin email")
    p.add_argument("--approve", action="store_true", help="Actually link these verified identities")
    args = p.parse_args()
    url = os.environ["INTEGRATION_SUPABASE_URL"].rstrip("/")
    key = os.environ["INTEGRATION_SUPABASE_SERVICE_KEY"]
    if not url.startswith("https://"):
        raise SystemExit("HTTPS Supabase endpoint required")
    try:
        response = httpx.post(url+"/rest/v1/rpc/palehorse_identity_preview",
            headers={"apikey":key,"Authorization":"Bearer "+key},
            json={"p_ids":[str(args.apocalypse_trainer)]}, timeout=15, follow_redirects=False)
    except httpx.HTTPError:
        raise SystemExit("Could not verify Apocalypse membership") from None
    if response.status_code != 200:
        raise SystemExit(f"Apocalypse verification failed: HTTP {response.status_code}")
    rows = [r for r in response.json() if r["profile_id"] == str(args.apocalypse_trainer)
            and r["membership_role"] == "trainer"]
    if len(rows)!=1:
        raise SystemExit("Expected one active Pale Horse trainer membership")
    engine = create_engine(os.environ.get("INTEGRATION_CRM_DATABASE_URL") or os.environ["DATABASE_URL"])
    try:
        with engine.begin() as db:
            if db.dialect.name != "postgresql":
                raise SystemExit("PostgreSQL required")
            trainer = db.execute(text("SELECT id,name,email FROM users WHERE id=:id AND role='trainer' AND account_status='active'"),
                                {"id":str(args.crm_trainer)}).mappings().one_or_none()
            owner = db.execute(text("SELECT id FROM users WHERE lower(email)=lower(:email) AND role IN ('owner','admin') AND account_status='active'"),
                               {"email":args.approved_by}).scalar_one_or_none()
            if trainer is None or owner is None:
                raise SystemExit("Active CRM trainer and owner/admin required")
            print("CRM trainer:", trainer["name"], trainer["email"], trainer["id"])
            print("Apocalypse trainer:", rows[0]["display_name"], rows[0]["account_email"], rows[0]["profile_id"])
            print("Different login emails are permitted only after manual identity verification.")
            if not args.approve:
                print("Preview only. No changes. Rerun with --approve after verifying both accounts.")
                return
            # Administrative CLI is restricted to authorized CRM host/database operators.
            # Never replace or reactivate an existing link silently.
            existing = db.execute(text("""
                SELECT crm_trainer_id, apocalypse_profile_id, revoked_at
                FROM crm_apocalypse_trainer_links
                WHERE crm_trainer_id=:crm OR apocalypse_profile_id=CAST(:apoc AS uuid)
            """), {"crm":str(args.crm_trainer),"apoc":str(args.apocalypse_trainer)}).mappings().all()
            if existing:
                if len(existing)==1 and existing[0]["crm_trainer_id"]==str(args.crm_trainer) and str(existing[0]["apocalypse_profile_id"])==str(args.apocalypse_trainer) and existing[0]["revoked_at"] is None:
                    print("Already linked; no changes.")
                    return
                raise SystemExit("Conflicting or revoked link exists; manual review required")
            db.execute(text("""
                INSERT INTO crm_apocalypse_trainer_links(crm_trainer_id,apocalypse_profile_id,approved_by)
                VALUES (:crm,CAST(:apoc AS uuid),:owner)
            """), {"crm":str(args.crm_trainer),"apoc":str(args.apocalypse_trainer),"owner":owner})
        print("Trainer link approved and saved.")
    finally:
        engine.dispose()


if __name__ == "__main__":
    main()
