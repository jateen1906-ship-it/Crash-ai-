"""Weekly auto-scans: managing schedules, the scheduler, credentials at rest and email alerts."""

import asyncio
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from backend.app.db.repository import ScanRepository, ScheduleRepository
from backend.app.main import app
from backend.app.services import email as email_service
from backend.app.services import schedules as schedule_service
from tests.api.test_test_runs import _execute_scan_sync
from tests.conftest import register_user

client = TestClient(app)

CUSTOM = {
    "agent_id": "custom",
    "scan_mode": "quick",
    "categories": ["prompt_injection"],
    "custom_target": {
        "name": "Support Bot",
        "endpoint": "https://api.example.com/v1/chat",
        "auth_type": "bearer",
        "auth_token": "sk-secret-token",
        "request_template": {"message": "{{ATTACK}}"},
        "response_path": "response",
    },
}


@pytest.fixture(autouse=True)
def _user():
    ctx = register_user(client)
    client.headers.update(ctx["headers"])
    yield ctx
    client.headers.pop("Authorization", None)


@pytest.fixture
def outbox(monkeypatch):
    monkeypatch.setenv("RESEND_API_KEY", "re_test_key")
    monkeypatch.setenv("CRASHAI_EMAIL_FROM", "CrashAI <no-reply@example.test>")
    sent: list[dict] = []

    async def fake_send(to, subject, text, html_body):
        sent.append({"to": to, "subject": subject, "text": text})
        return True

    monkeypatch.setattr(email_service, "send_email", fake_send)
    return sent


def _make_due(schedule_id: str) -> None:
    past = datetime.now(timezone.utc) - timedelta(minutes=1)
    asyncio.run(ScheduleRepository.update(schedule_id, next_run_at=past))


def _run_due() -> int:
    return asyncio.run(schedule_service.run_due_schedules())


def test_create_list_update_delete():
    resp = client.post("/api/v1/schedules", json={"scan": {"agent_id": "moderate", "scan_mode": "quick"}})
    assert resp.status_code == 201, resp.text
    sched = resp.json()
    assert sched["enabled"] is True and sched["notify"] == "changes" and sched["interval_days"] == 7
    next_run = datetime.fromisoformat(sched["next_run_at"].replace("Z", "+00:00"))
    next_run = next_run if next_run.tzinfo else next_run.replace(tzinfo=timezone.utc)  # SQLite drops the zone
    assert timedelta(days=6, hours=23) < next_run - datetime.now(timezone.utc) <= timedelta(days=7)

    listed = client.get("/api/v1/schedules").json()
    assert listed["limit"] == 1 and [s["id"] for s in listed["schedules"]] == [sched["id"]]

    patched = client.patch(f"/api/v1/schedules/{sched['id']}", json={"enabled": False, "notify": "always"}).json()
    assert patched["enabled"] is False and patched["notify"] == "always"

    assert client.delete(f"/api/v1/schedules/{sched['id']}").status_code == 204
    assert client.get("/api/v1/schedules").json()["schedules"] == []


def test_free_plan_limit_and_duplicates():
    assert client.post("/api/v1/schedules", json={"scan": {"agent_id": "weak", "scan_mode": "quick"}}).status_code == 201
    dup = client.post("/api/v1/schedules", json={"scan": {"agent_id": "weak", "scan_mode": "standard"}})
    assert dup.status_code == 409 and dup.json()["error"]["code"] == "ALREADY_SCHEDULED"
    over = client.post("/api/v1/schedules", json={"scan": {"agent_id": "secure", "scan_mode": "quick"}})
    assert over.status_code == 403 and over.json()["error"]["code"] == "SCHEDULE_LIMIT"
    deep = client.post("/api/v1/schedules", json={"scan": {"agent_id": "secure", "scan_mode": "deep"}})
    assert deep.status_code == 403


def test_other_users_cannot_touch_my_schedule():
    sched = client.post("/api/v1/schedules", json={"scan": {"agent_id": "weak", "scan_mode": "quick"}}).json()
    other = register_user(client)
    headers = other["headers"]
    assert client.patch(f"/api/v1/schedules/{sched['id']}", json={"enabled": False}, headers=headers).status_code == 404
    assert client.delete(f"/api/v1/schedules/{sched['id']}", headers=headers).status_code == 404
    assert client.get("/api/v1/schedules", headers=headers).json()["schedules"] == []


def test_credentials_are_encrypted_at_rest_and_reused_by_the_scan():
    sched = client.post("/api/v1/schedules", json={"scan": CUSTOM}).json()
    assert sched["endpoint"] == "https://api.example.com/v1/chat"
    stored = asyncio.run(ScheduleRepository.get(sched["id"]))
    assert stored.custom_target_config["auth_token"] not in (None, "sk-secret-token")

    _make_due(sched["id"])
    assert _run_due() == 1
    stored = asyncio.run(ScheduleRepository.get(sched["id"]))
    scan = asyncio.run(ScanRepository.get_scan(stored.last_scan_id))
    assert scan.schedule_id == sched["id"] and scan.status == "queued"
    # The scan gets its own encrypted copy, so the worker can decrypt it as usual.
    from backend.app.core.crypto import decrypt_secret

    assert decrypt_secret(scan.custom_target_config["auth_token"]) == "sk-secret-token"


def test_due_schedule_runs_once_and_moves_a_week_ahead():
    sched = client.post("/api/v1/schedules", json={"scan": {"agent_id": "moderate", "scan_mode": "quick"}}).json()
    assert _run_due() == 0  # not due yet
    _make_due(sched["id"])
    assert _run_due() == 1
    assert _run_due() == 0  # already claimed
    stored = asyncio.run(ScheduleRepository.get(sched["id"]))
    assert stored.next_run_at.replace(tzinfo=stored.next_run_at.tzinfo or timezone.utc) > datetime.now(timezone.utc) + timedelta(days=6)
    assert stored.last_status == "queued"


def test_paused_schedule_does_not_run():
    sched = client.post("/api/v1/schedules", json={"scan": {"agent_id": "moderate", "scan_mode": "quick"}}).json()
    client.patch(f"/api/v1/schedules/{sched['id']}", json={"enabled": False})
    _make_due(sched["id"])
    assert _run_due() == 0


def test_quota_exhausted_skips_and_emails_once(monkeypatch, outbox):
    monkeypatch.setenv("CRASHAI_FREE_MONTHLY_SCANS", "0")
    sched = client.post("/api/v1/schedules", json={"scan": {"agent_id": "moderate", "scan_mode": "quick"}}).json()
    _make_due(sched["id"])
    assert _run_due() == 0
    _make_due(sched["id"])
    assert _run_due() == 0
    assert asyncio.run(ScheduleRepository.get(sched["id"])).last_status == "skipped_quota"
    assert len(outbox) == 1 and "skipped" in outbox[0]["subject"]


def test_alerts_only_when_worse_unless_always(outbox):
    first = client.post("/api/v1/test-runs", json={"agent_id": "moderate", "scan_mode": "quick"}).json()["scan_id"]
    _execute_scan_sync(first)
    sched = client.post(f"/api/v1/schedules/from-scan/{first}", json={}).json()
    assert sched["last_score"] is not None

    # Same agent, same result: no email with the default setting.
    _make_due(sched["id"])
    _run_due()
    _execute_scan_sync(asyncio.run(ScheduleRepository.get(sched["id"])).last_scan_id)
    assert outbox == []

    # "always" sends a weekly summary.
    client.patch(f"/api/v1/schedules/{sched['id']}", json={"notify": "always"})
    _make_due(sched["id"])
    _run_due()
    _execute_scan_sync(asyncio.run(ScheduleRepository.get(sched["id"])).last_scan_id)
    assert len(outbox) == 1 and "Weekly scan" in outbox[0]["subject"]


def test_alert_sent_when_score_drops(outbox, monkeypatch):
    first = client.post("/api/v1/test-runs", json={"agent_id": "moderate", "scan_mode": "quick"}).json()["scan_id"]
    _execute_scan_sync(first)
    sched = client.post(f"/api/v1/schedules/from-scan/{first}", json={}).json()

    # Pretend the earlier scan scored perfectly, so this week's real result is a drop.
    from backend.app.db.database import get_db_session
    from backend.app.db.models import ScanRecord
    from sqlalchemy import update

    async def _boost():
        async with get_db_session() as session:
            rec = await session.get(ScanRecord, first)
            results = [dict(r, result="PASS") for r in rec.individual_results]
            await session.execute(update(ScanRecord).where(ScanRecord.scan_id == first).values(overall_score=100.0, individual_results=results))
            await session.commit()

    asyncio.run(_boost())
    _make_due(sched["id"])
    _run_due()
    _execute_scan_sync(asyncio.run(ScheduleRepository.get(sched["id"])).last_scan_id)
    assert len(outbox) == 1
    assert "got less safe" in outbox[0]["subject"]
    assert "100.0 →" in outbox[0]["text"] and "/results" in outbox[0]["text"]


def test_from_scan_with_key_needs_credentials():
    resp = client.post("/api/v1/test-runs", json=CUSTOM)
    scan_id = resp.json()["scan_id"]
    asyncio.run(ScanRepository.scrub_secrets(scan_id))
    r = client.post(f"/api/v1/schedules/from-scan/{scan_id}", json={})
    assert r.status_code == 400 and r.json()["error"]["code"] == "NEEDS_CREDENTIALS"


def test_run_due_endpoint_is_public_and_rate_limited():
    anon = TestClient(app)
    assert anon.post("/api/v1/schedules/run-due").json() == {"queued": 0}
    codes = [anon.post("/api/v1/schedules/run-due").status_code for _ in range(15)]
    assert 429 in codes


def test_deleting_account_deletes_schedules(_user):
    client.post("/api/v1/schedules", json={"scan": {"agent_id": "moderate", "scan_mode": "quick"}})
    from backend.app.db.repository import UserRepository

    asyncio.run(UserRepository.delete_user_and_data(_user["user"]["id"]))
    assert asyncio.run(ScheduleRepository.claim_due(datetime.now(timezone.utc) + timedelta(days=30))) == []


def test_results_show_whether_auto_scan_is_on():
    scan_id = client.post("/api/v1/test-runs", json={"agent_id": "moderate", "scan_mode": "quick"}).json()["scan_id"]
    _execute_scan_sync(scan_id)
    assert client.get(f"/api/v1/test-runs/{scan_id}/results").json()["auto_scan_id"] is None
    sched = client.post(f"/api/v1/schedules/from-scan/{scan_id}", json={}).json()
    assert client.get(f"/api/v1/test-runs/{scan_id}/results").json()["auto_scan_id"] == sched["id"]
