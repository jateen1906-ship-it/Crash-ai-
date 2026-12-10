"""Liveness probe, HEAD support, compression and AI-detail hiding in API responses."""

from fastapi.testclient import TestClient

from backend.app.main import app
from tests.api.test_scan_ownership import _run_worker_once, _start
from tests.conftest import register_user

client = TestClient(app)


def test_liveness_probe_does_not_need_database():
    resp = client.get("/api/v1/live")
    assert resp.status_code == 200
    assert resp.json()["status"] == "alive"


def test_head_requests_supported_for_probes():
    assert client.head("/").status_code == 200
    assert client.head("/api/v1/live").status_code == 200
    assert client.head("/api/v1/health").status_code == 200


def test_results_are_gzipped_and_hide_ai_internals():
    user = register_user(client)
    created = _start(user["headers"])
    assert created.status_code == 202
    scan_id = created.json()["scan_id"]
    _run_worker_once("hardening-worker")

    resp = client.get(
        f"/api/v1/test-runs/{scan_id}/results",
        headers={**user["headers"], "Accept-Encoding": "gzip"},
    )
    assert resp.status_code == 200
    assert resp.headers.get("content-encoding") == "gzip"
    body = resp.text
    assert "gemini" not in body.lower()
    assert "Unverified" not in body
