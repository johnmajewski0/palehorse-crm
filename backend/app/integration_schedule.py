"""Read-only CRM calendar for explicitly linked Apocalypse trainers."""
import os
from datetime import date, datetime, time, timedelta, timezone
from uuid import UUID

import httpx
from fastapi import HTTPException
from sqlalchemy import text

from . import main as crm


def apocalypse_identity(authorization):
    url = os.environ.get("INTEGRATION_SUPABASE_URL", "").rstrip("/")
    key = os.environ.get("INTEGRATION_SUPABASE_PUBLISHABLE_KEY", "")
    if not url.startswith("https://") or not key:
        raise HTTPException(503, "Shared schedule is not configured")
    if not authorization.startswith("Bearer ") or not authorization[7:].strip():
        raise HTTPException(401, "Sign in to Apocalypse")
    try:
        response = httpx.post(
            url + "/rest/v1/rpc/palehorse_schedule_identity",
            headers={"apikey": key, "Authorization": authorization},
            json={}, timeout=10, follow_redirects=False,
        )
    except httpx.HTTPError:
        raise HTTPException(503, "Apocalypse identity verification unavailable") from None
    if response.status_code == 401:
        raise HTTPException(401, "Sign in to Apocalypse again")
    if response.status_code != 200:
        raise HTTPException(503, "Apocalypse identity verification unavailable")
    try:
        value = response.json()
        if value is None:
            raise HTTPException(403, "Active Pale Horse trainer membership required")
        return str(UUID(value))
    except (ValueError, TypeError, AttributeError):
        raise HTTPException(503, "Invalid identity response") from None


def linked_trainer(db, identity):
    row = db.execute(text("""
        SELECT u.id FROM crm_apocalypse_trainer_links l
        JOIN users u ON u.id=l.crm_trainer_id
        WHERE l.apocalypse_profile_id=CAST(:identity AS uuid)
          AND l.revoked_at IS NULL AND u.role='trainer'
          AND u.account_status='active'
    """), {"identity": identity}).scalar_one_or_none()
    if row is None:
        raise HTTPException(403, "Ask an administrator to link your trainer accounts")
    return row


def weekly_schedule(db, trainer_id, week_of: date):
    monday = week_of - timedelta(days=week_of.weekday())
    sunday_end = monday + timedelta(days=7)
    start = datetime.combine(monday, time.min, crm.LOCAL_TZ).astimezone(timezone.utc)
    end = datetime.combine(sunday_end, time.min, crm.LOCAL_TZ).astimezone(timezone.utc)
    items = crm.build_calendar(db, trainer_id, start, end, True)
    # Use exactly the same calendar as CRM; no second set of booking rules.
    def hours(kind):
        spans = [(max(start, datetime.fromisoformat(i["starts_at"])),
                  min(end, datetime.fromisoformat(i["ends_at"])))
                 for i in items if i["kind"] == kind]
        return round(sum((b-a).total_seconds() for a,b in crm.merge_intervals(spans))/3600, 2)
    return {"week_of": monday.isoformat(), "timezone": "America/New_York",
            "booked_hours": hours("confirmed"), "free_hours": hours("free"),
            "events": [{k: i[k] for k in ("id", "kind", "title", "starts_at", "ends_at")} for i in items]}
