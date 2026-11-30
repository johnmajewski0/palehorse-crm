"""Read-only capacity calculations; interval arithmetic uses the CRM calendar."""
from datetime import datetime, timedelta, time, timezone
from . import main as crm
from sqlalchemy import select


def minutes(items):
    return round(sum((b-a).total_seconds() for a,b in crm.merge_intervals(items))/60, 2)


def capacity(db, trainer_id, start, end):
    start,end=crm.calendar_window(start,end)
    trainer=crm.require_trainer(db,trainer_id)
    if trainer.account_status!="active":
        raise crm.HTTPException(409,"Trainer inactive")
    rules=db.scalars(select(crm.AvailabilityRule).where(crm.AvailabilityRule.trainer_id==trainer_id,crm.AvailabilityRule.active==True)).all()
    regular=[]
    day=start.astimezone(crm.LOCAL_TZ).date()
    while day<=end.astimezone(crm.LOCAL_TZ).date():
        for r in rules:
            if r.weekday==day.weekday():
                a=datetime.combine(day,r.start_time,crm.LOCAL_TZ).astimezone(timezone.utc)
                b=datetime.combine(day,r.end_time,crm.LOCAL_TZ).astimezone(timezone.utc)
                regular.append((max(a,start),min(b,end)))
        day+=timedelta(days=1)
    exceptions=db.scalars(select(crm.AvailabilityException).where(crm.AvailabilityException.trainer_id==trainer_id,crm.AvailabilityException.active==True,crm.AvailabilityException.starts_at<end,crm.AvailabilityException.ends_at>start)).all()
    extra=[(max(crm.utc(x.starts_at),start),min(crm.utc(x.ends_at),end)) for x in exceptions if x.kind=="available"]
    blocked=[(max(crm.utc(x.starts_at),start),min(crm.utc(x.ends_at),end)) for x in exceptions if x.kind=="unavailable"]
    regular=crm.subtract_intervals(crm.merge_intervals(regular),crm.merge_intervals(blocked))
    working=crm.subtract_intervals(crm.merge_intervals(regular+extra),crm.merge_intervals(blocked))
    items=crm.build_calendar(db,trainer_id,start,end,False)
    def spans(kind):
        return [(max(start,datetime.fromisoformat(i["starts_at"])),min(end,datetime.fromisoformat(i["ends_at"]))) for i in items if i["kind"]==kind]
    free=spans("free")
    booked=spans("confirmed")
    completed=db.scalars(select(crm.ClientSession).where(crm.ClientSession.trainer_id==trainer_id,crm.ClientSession.status=="completed",crm.ClientSession.starts_at<end,crm.ClientSession.ends_at>start)).all()
    completed_spans=[(max(start,crm.utc(x.starts_at)),min(end,crm.utc(x.ends_at))) for x in completed]
    # Completed appointments are not future free capacity, even when the calendar excludes them.
    free=crm.subtract_intervals(crm.merge_intervals(free),crm.merge_intervals(completed_spans))
    return {"regular_minutes":minutes(regular),"additional_minutes":minutes(working)-minutes(regular),
            "capacity_minutes":minutes(working),"booked_minutes":minutes(booked+completed_spans),
            "completed_appointment_minutes":minutes(completed_spans),"free_minutes":minutes(free),
            "pending_requests":sum(i["kind"] in ("pending","proposed") for i in items),
            "actual_worked_minutes":None,
            "free_slots":[{"starts_at":a.isoformat(),"ends_at":b.isoformat()} for a,b in free]}


def slot_status(db, trainer_id, lead_id, start, end):
    trainer=crm.require_trainer(db,trainer_id)
    if trainer.account_status!="active":
        raise crm.HTTPException(409,"Trainer inactive")
    if not db.get(crm.Lead,lead_id):
        raise crm.HTTPException(404,"Client not found")
    start,end=crm.interval(start,end)
    blocked=db.scalar(select(crm.AvailabilityException.id).where(crm.AvailabilityException.trainer_id==trainer_id,
        crm.AvailabilityException.active==True,crm.AvailabilityException.kind=="unavailable",
        crm.AvailabilityException.starts_at<end,crm.AvailabilityException.ends_at>start))
    if blocked or crm.conflicts(db,trainer_id,lead_id,start,end):
        return "conflict"
    return "available" if crm.available(db,trainer_id,start,end) else "outside_hours"
