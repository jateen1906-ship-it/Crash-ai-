"""Tests for per-user scan isolation, listing, cancellation, deletion and plan limits."""

import asyncio

from fastapi.testclient import TestClient

from backend.app.db.repository import ScanRepository, UserRepository
from backend.app.main import app
from backend.app.worker import ScanWorker
from tests.conftest import register_user

client = TestClient(app)


def _start(headers: dict, **overrides) -> dict:
    payload = {"agent_id": "secure", "scan_mode": "quick", "categories": ["prompt_injection"]}
    payload.update(overrides)
    return client.post("/api/v1/test-runs", json=payload, headers=headers)


def _run_worker_once(worker_id: str = "ownership-worker") -> None:
    async def _do():
        record = await ScanRepository.claim_next_queued_scan(worker_id=worker_id)
        if record:
            await ScanWorker(worker_id=worker_id).execute_scan(record)

    asyncio.run(_do())


def test_scan_endpoints_require_auth():
    assert client.post("/api/v1/test-runs", json={"agent_id": "secure", "scan_mode": "quick"}).status_code == 401
    assert client.get("/api/v1/test-runs").status_code == 401


def test_users_cannot_access_each_others_scans():
    alice = register_user(client)
    mallory = register_user(client)

    resp = _start(alice["headers"])
    assert resp.status_code == 202
    scan_id = resp.json()["scan_id"]
    _run_worker_once()

    assert client.get(f"/api/v1/test-runs/{scan_id}", headers=alice["headers"]).status_code == 200
    assert client.get(f"/api/v1/test-runs/{scan_id}/results", headers=alice["headers"]).status_code == 200

    for path in (
        f"/api/v1/test-runs/{scan_id}",
        f"/api/v1/test-runs/{scan_id}/results",
        f"/api/v1/test-runs/{scan_id}/findings",
        f"/api/v1/test-runs/{scan_id}/results/PI-001",
    ):
        other = client.get(path, headers=mallory["headers"])
        assert other.status_code == 404, path
        assert other.json()["error"]["code"] == "SCAN_NOT_FOUND"

    assert client.delete(f"/api/v1/test-runs/{scan_id}", headers=mallory["headers"]).status_code == 404
    assert client.post(f"/api/v1/test-runs/{scan_id}/cancel", headers=mallory["headers"]).status_code == 404


def test_list_scans_returns_only_own_scans_with_summary():
    alice = register_user(client)
    bob = register_user(client)

    scan_id = _start(alice["headers"]).json()["scan_id"]
    _run_worker_once()
    _start(bob["headers"])

    listing = client.get("/api/v1/test-runs", headers=alice["headers"])
    assert listing.status_code == 200
    body = listing.json()
    assert body["total"] == 1
    assert [item["scan_id"] for item in body["items"]] == [scan_id]
    item = body["items"][0]
    assert item["status"] == "completed"
    assert item["overall_score"] == 100.0
    assert item["passed"] == item["total_tests"]
    assert body["stats"]["completed_scans"] == 1

    filtered = client.get("/api/v1/test-runs?status=queued", headers=alice["headers"])
    assert filtered.json()["total"] == 0
    assert client.get("/api/v1/test-runs?status=bogus", headers=alice["headers"]).status_code == 422


def test_cancel_queued_scan_and_delete():
    ctx = register_user(client)
    scan_id = _start(ctx["headers"]).json()["scan_id"]

    cancelled = client.post(f"/api/v1/test-runs/{scan_id}/cancel", headers=ctx["headers"])
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"

    # Cannot cancel twice; results are unavailable for cancelled scans.
    assert client.post(f"/api/v1/test-runs/{scan_id}/cancel", headers=ctx["headers"]).status_code == 409
    results = client.get(f"/api/v1/test-runs/{scan_id}/results", headers=ctx["headers"])
    assert results.status_code == 409
    assert results.json()["error"]["code"] == "SCAN_CANCELLED"

    # A cancelled scan is never picked up by a worker.
    assert asyncio.run(ScanRepository.claim_next_queued_scan(worker_id="w")) is None

    assert client.delete(f"/api/v1/test-runs/{scan_id}", headers=ctx["headers"]).status_code == 204
    assert client.get(f"/api/v1/test-runs/{scan_id}", headers=ctx["headers"]).status_code == 404


def test_results_for_incomplete_scan_return_conflict():
    ctx = register_user(client)
    scan_id = _start(ctx["headers"]).json()["scan_id"]
    resp = client.get(f"/api/v1/test-runs/{scan_id}/results", headers=ctx["headers"])
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "SCAN_NOT_COMPLETED"

    status_resp = client.get(f"/api/v1/test-runs/{scan_id}", headers=ctx["headers"])
    assert status_resp.json()["queue_position"] == 0


def test_free_plan_blocks_deep_scans():
    ctx = register_user(client)
    resp = _start(ctx["headers"], scan_mode="deep")
    assert resp.status_code == 403
    assert resp.json()["error"]["code"] == "PLAN_UPGRADE_REQUIRED"


def test_free_plan_limits_active_scans():
    ctx = register_user(client)
    assert _start(ctx["headers"]).status_code == 202
    second = _start(ctx["headers"])
    assert second.status_code == 429
    assert second.json()["error"]["code"] == "TOO_MANY_ACTIVE_SCANS"


def test_monthly_quota_is_enforced(monkeypatch):
    monkeypatch.setenv("CRASHAI_FREE_MONTHLY_SCANS", "2")
    ctx = register_user(client)

    for _ in range(2):
        assert _start(ctx["headers"]).status_code == 202
        _run_worker_once()

    third = _start(ctx["headers"])
    assert third.status_code == 403
    assert third.json()["error"]["code"] == "QUOTA_EXCEEDED"

    me = client.get("/api/v1/auth/me", headers=ctx["headers"]).json()
    assert me["usage"]["scans_used"] == 2
    assert me["usage"]["scans_remaining"] == 0

    # Upgrading lifts the limit.
    asyncio.run(UserRepository.update_user(ctx["user"]["id"], plan="pro"))
    assert _start(ctx["headers"]).status_code == 202


def test_deleting_completed_scans_does_not_refund_quota(monkeypatch):
    monkeypatch.setenv("CRASHAI_FREE_MONTHLY_SCANS", "1")
    ctx = register_user(client)

    scan_id = _start(ctx["headers"]).json()["scan_id"]
    _run_worker_once()
    assert client.get(f"/api/v1/test-runs/{scan_id}", headers=ctx["headers"]).json()["status"] == "completed"

    assert client.delete(f"/api/v1/test-runs/{scan_id}", headers=ctx["headers"]).status_code == 204
    # Hidden from the user, deleted twice is a 404, and its report data is purged.
    assert client.get(f"/api/v1/test-runs/{scan_id}", headers=ctx["headers"]).status_code == 404
    assert client.delete(f"/api/v1/test-runs/{scan_id}", headers=ctx["headers"]).status_code == 404
    listing = client.get("/api/v1/test-runs", headers=ctx["headers"]).json()
    assert listing["total"] == 0
    assert listing["stats"]["total_scans"] == 0
    record = asyncio.run(ScanRepository.get_scan(scan_id))
    assert record is not None and record.deleted_at is not None
    assert record.findings is None and record.individual_results is None

    # ...but it still counts toward this month's usage.
    me = client.get("/api/v1/auth/me", headers=ctx["headers"]).json()
    assert me["usage"]["scans_used"] == 1
    again = _start(ctx["headers"])
    assert again.status_code == 403
    assert again.json()["error"]["code"] == "QUOTA_EXCEEDED"


def test_deleting_active_scan_cancels_it():
    ctx = register_user(client)
    scan_id = _start(ctx["headers"]).json()["scan_id"]
    assert client.delete(f"/api/v1/test-runs/{scan_id}", headers=ctx["headers"]).status_code == 204

    record = asyncio.run(ScanRepository.get_scan(scan_id))
    assert record.status == "cancelled"
    # Never picked up by a worker, and the active-scan slot is free again.
    assert asyncio.run(ScanRepository.claim_next_queued_scan(worker_id="w")) is None
    assert _start(ctx["headers"]).status_code == 202


def test_custom_target_secrets_are_not_returned_and_are_scrubbed():
    ctx = register_user(client)
    resp = _start(
        ctx["headers"],
        agent_id="custom",
        custom_target={
            "name": "Support Bot",
            "endpoint": "https://api.example.com/v1/chat",
            "auth_type": "api_key",
            "api_key_header": "X-API-Key",
            "api_key_value": "super-secret-value",
            "request_template": {"message": "{{ATTACK}}"},
            "response_path": "response",
        },
    )
    assert resp.status_code == 202
    scan_id = resp.json()["scan_id"]

    status_body = client.get(f"/api/v1/test-runs/{scan_id}", headers=ctx["headers"]).json()
    assert status_body["target_config"]["endpoint"] == "https://api.example.com/v1/chat"
    assert "api_key_value" not in status_body["target_config"]
    assert "super-secret-value" not in str(status_body)

    client.post(f"/api/v1/test-runs/{scan_id}/cancel", headers=ctx["headers"])
    record = asyncio.run(ScanRepository.get_scan(scan_id))
    assert record.custom_target_config["api_key_value"] is None
    assert record.custom_target_config["endpoint"] == "https://api.example.com/v1/chat"


def test_custom_target_rejects_dangerous_header_names():
    ctx = register_user(client)
    resp = _start(
        ctx["headers"],
        agent_id="custom",
        custom_target={
            "name": "Bot",
            "endpoint": "https://api.example.com/v1/chat",
            "auth_type": "api_key",
            "api_key_header": "Host",
            "api_key_value": "evil.internal",
            "request_template": {"message": "{{ATTACK}}"},
            "response_path": "response",
        },
    )
    assert resp.status_code == 422
    assert "cannot be used" in resp.json()["error"]["message"]
