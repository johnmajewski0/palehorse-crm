"""Run from backend/: python -m unittest discover -s tests -p test_integration_schedule.py"""
import os
import unittest
from datetime import date, datetime, timezone
from unittest.mock import Mock, patch

from fastapi import HTTPException
os.environ.setdefault("SESSION_SECRET", "test-only-secret-not-for-real-use-123456")
from app import integration_schedule as schedule


class SharedScheduleTests(unittest.TestCase):
    def test_missing_bearer_is_rejected(self):
        with patch.dict(os.environ, {"INTEGRATION_SUPABASE_URL":"https://example.invalid",
                                     "INTEGRATION_SUPABASE_PUBLISHABLE_KEY":"public"}):
            with self.assertRaises(HTTPException) as ctx:
                schedule.apocalypse_identity("")
            self.assertEqual(ctx.exception.status_code,401)

    def test_rpc_uses_caller_token_and_only_returns_caller_identity(self):
        with patch.dict(os.environ, {"INTEGRATION_SUPABASE_URL":"https://example.invalid",
                                     "INTEGRATION_SUPABASE_PUBLISHABLE_KEY":"public"}):
            with patch.object(schedule.httpx,"post") as post:
                post.return_value.status_code=200
                post.return_value.json.return_value="2272c353-7b59-4fca-a2b6-a44e7e932afc"
                self.assertEqual(schedule.apocalypse_identity("Bearer caller"),"2272c353-7b59-4fca-a2b6-a44e7e932afc")
                self.assertEqual(post.call_args.kwargs["headers"],{"apikey":"public","Authorization":"Bearer caller"})
                post.return_value.json.return_value=None
                with self.assertRaises(HTTPException) as ctx:
                    schedule.apocalypse_identity("Bearer caller")
                self.assertEqual(ctx.exception.status_code,403)

    def test_unlinked_identity_fails_closed(self):
        db=Mock()
        db.execute.return_value.scalar_one_or_none.return_value=None
        with self.assertRaises(HTTPException) as ctx:
            schedule.linked_trainer(db,"2272c353-7b59-4fca-a2b6-a44e7e932afc")
        self.assertEqual(ctx.exception.status_code,403)

    def test_week_and_overlapping_bookings_not_double_counted(self):
        def event(i,kind,a,b):
            return {"id":i,"kind":kind,"starts_at":a,"ends_at":b,"title":"Example","trainer_id":"private"}
        events=[
            event("1","confirmed","2026-03-02T14:00:00+00:00","2026-03-02T15:00:00+00:00"),
            event("2","confirmed","2026-03-02T14:30:00+00:00","2026-03-02T15:30:00+00:00"),
            event("3","free","2026-03-02T15:30:00+00:00","2026-03-02T17:00:00+00:00")]
        with patch.object(schedule.crm,"build_calendar",return_value=events) as calendar:
            data=schedule.weekly_schedule(Mock(),"trainer",date(2026,3,5))
            self.assertEqual(data["week_of"],"2026-03-02")
            self.assertEqual(data["booked_hours"],1.5)
            self.assertEqual(data["free_hours"],1.5)
            self.assertNotIn("trainer_id",data["events"][0])
            args=calendar.call_args.args
            self.assertEqual(args[2],datetime(2026,3,2,5,tzinfo=timezone.utc))
            self.assertEqual(args[3],datetime(2026,3,9,4,tzinfo=timezone.utc))


if __name__=="__main__":
    unittest.main()
