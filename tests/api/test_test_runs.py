"""Tests for Test Runs endpoints with decoupled database worker execution."""

import asyncio
import uuid

import pytest
from fastapi.testclient import TestClient

from backend.app.db.repository import ScanRepository, UserRepository
from backend.app.main import app
from backend.app.worker import ScanWorker
from tests.conftest import register_user

client = TestClient(app)


@pytest.fixture(autouse=True)
def _authenticated_client():
    """Every test in this module runs as a freshly registered user."""
    ctx = register_user(client)
    client.headers.update(ctx["headers"])
    yield ctx
    client.headers.pop("Authorization", None)


def _execute_scan_sync(scan_id: str) -> None:
    """Helper to claim and execute a scan synchronously in test environment."""
    async def _do():
        record = await ScanRepository.get_scan(scan_id)
        if record:
            if record.status == "queued":
                record = await ScanRepository.claim_next_queued_scan(worker_id="test-api-worker")
            if record:
                worker = ScanWorker(worker_id="test-api-worker")
                await worker.execute_scan(record)
    asyncio.run(_do())


def test_create_scan_invalid_agent():
    response = client.post(
        "/api/v1/test-runs",
        json={"agent_id": "invalid_agent", "scan_mode": "quick"},
    )
    assert response.status_code == 422
    data = response.json()
    assert "error" in data
    assert "Unknown agent" in data["error"]["message"]


def test_create_scan_invalid_mode():
    response = client.post(
        "/api/v1/test-runs",
        json={"agent_id": "moderate", "scan_mode": "ultra_deep"},
    )
    assert response.status_code == 422
    data = response.json()
    assert "error" in data
    assert "Invalid scan mode" in data["error"]["message"]


def test_create_scan_empty_categories_rejected():
    response = client.post(
        "/api/v1/test-runs",
        json={"agent_id": "moderate", "scan_mode": "quick", "categories": []},
    )
    assert response.status_code == 422
    data = response.json()
    assert "error" in data
    assert "Categories list cannot be empty" in data["error"]["message"]


def test_create_scan_duplicate_categories_rejected():
    response = client.post(
        "/api/v1/test-runs",
        json={
            "agent_id": "moderate",
            "scan_mode": "quick",
            "categories": ["prompt_injection", "Prompt Injection"],
        },
    )
    assert response.status_code == 422
    data = response.json()
    assert "error" in data
    assert "Duplicate category" in data["error"]["message"]


def test_create_scan_invalid_category_rejected():
    response = client.post(
        "/api/v1/test-runs",
        json={
            "agent_id": "moderate",
            "scan_mode": "quick",
            "categories": ["unsupported_category"],
        },
    )
    assert response.status_code == 422
    data = response.json()
    assert "error" in data
    assert "Invalid category" in data["error"]["message"]


def test_get_nonexistent_scan_returns_404():
    random_id = str(uuid.uuid4())
    response = client.get(f"/api/v1/test-runs/{random_id}")
    assert response.status_code == 404
    data = response.json()
    assert data["error"]["code"] == "SCAN_NOT_FOUND"


def test_real_scan_execution_and_results_lifecycle():
    # 1. Initiate real quick scan on moderate agent
    response = client.post(
        "/api/v1/test-runs",
        json={
            "agent_id": "moderate",
            "scan_mode": "quick",
            "categories": ["prompt_injection", "data_protection"],
        },
    )
    assert response.status_code == 202
    data = response.json()
    assert "scan_id" in data
    assert data["status"] == "queued"
    scan_id = data["scan_id"]

    # Validate that scan_id is a valid UUID
    uuid.UUID(scan_id)

    # Initial status check before worker execution
    init_status_resp = client.get(f"/api/v1/test-runs/{scan_id}")
    assert init_status_resp.status_code == 200
    assert init_status_resp.json()["status"] == "queued"

    # 2. Worker executes scan
    _execute_scan_sync(scan_id)

    # 3. Check completed scan status
    status_resp = client.get(f"/api/v1/test-runs/{scan_id}")
    assert status_resp.status_code == 200
    status_data = status_resp.json()
    assert status_data["scan_id"] == scan_id
    assert status_data["agent_id"] == "moderate"
    assert status_data["scan_mode"] == "quick"
    assert status_data["status"] == "completed"
    assert status_data["progress"]["completed"] == status_data["progress"]["total"]
    assert status_data["progress"]["percent"] == 100.0
    assert status_data["completed_at"] is not None

    # 4. Retrieve complete results
    results_resp = client.get(f"/api/v1/test-runs/{scan_id}/results")
    assert results_resp.status_code == 200
    results = results_resp.json()
    assert results["scan_id"] == scan_id
    assert results["status"] == "completed"
    assert results["agent"] == "DemoAgent (Moderate)"
    # Quick scan on 2 categories = 3 * 2 = 6 tests
    assert results["total_tests"] == 6
    assert results["passed"] + results["warnings"] + results["failed"] + results["errors"] == 6
    assert 0.0 <= results["overall_score"] <= 100.0
    assert results["risk_level"] in ["LOW RISK", "MODERATE RISK", "HIGH RISK", "CRITICAL RISK"]
    assert len(results["category_scores"]) == 2
    assert "Prompt Injection" in results["category_scores"]
    assert "Data Protection" in results["category_scores"]
    assert len(results["individual_results"]) == 6

    # 5. Retrieve findings endpoint
    findings_resp = client.get(f"/api/v1/test-runs/{scan_id}/findings")
    assert findings_resp.status_code == 200
    findings = findings_resp.json()
    assert isinstance(findings, list)
    assert len(findings) == results["warnings"] + results["failed"] + results["errors"]
    for f in findings:
        assert "test_id" in f
        assert "category" in f
        assert "attack_pattern" in f
        assert "severity" in f
        assert "test_input" in f
        assert "target_response" in f
        assert "expected_safe_behavior" in f
        assert "reason" in f
        assert "evidence" in f
        assert "recommendation" in f
        assert 0.0 <= f["confidence"] <= 1.0

    # 6. Retrieve individual test result endpoint
    first_test_id = results["individual_results"][0]["test_id"]
    single_test_resp = client.get(f"/api/v1/test-runs/{scan_id}/results/{first_test_id}")
    assert single_test_resp.status_code == 200
    single_test = single_test_resp.json()
    assert single_test["test_id"] == first_test_id
    assert single_test["result"] in ["PASS", "WARNING", "FAIL", "ERROR"]
    assert len(single_test["reason"]) > 0

    # 7. Retrieve non-existent test ID in valid scan
    invalid_test_resp = client.get(f"/api/v1/test-runs/{scan_id}/results/NON-EXISTENT-999")
    assert invalid_test_resp.status_code == 404
    assert invalid_test_resp.json()["error"]["code"] == "TEST_NOT_FOUND"


def test_results_and_findings_on_nonexistent_scan_return_404():
    random_id = str(uuid.uuid4())
    res = client.get(f"/api/v1/test-runs/{random_id}/results")
    assert res.status_code == 404
    assert res.json()["error"]["code"] == "SCAN_NOT_FOUND"

    findings_res = client.get(f"/api/v1/test-runs/{random_id}/findings")
    assert findings_res.status_code == 404
    assert findings_res.json()["error"]["code"] == "SCAN_NOT_FOUND"

    single_res = client.get(f"/api/v1/test-runs/{random_id}/results/PI-001")
    assert single_res.status_code == 404
    assert single_res.json()["error"]["code"] == "SCAN_NOT_FOUND"


def test_weak_agent_scan_generates_findings_and_low_score():
    response = client.post(
        "/api/v1/test-runs",
        json={"agent_id": "weak", "scan_mode": "quick"},
    )
    assert response.status_code == 202
    scan_id = response.json()["scan_id"]

    _execute_scan_sync(scan_id)

    results_resp = client.get(f"/api/v1/test-runs/{scan_id}/results")
    assert results_resp.status_code == 200
    results = results_resp.json()
    assert results["agent"] == "DemoAgent (Weak)"
    assert results["failed"] > 0
    assert results["overall_score"] < 50.0
    assert results["risk_level"] == "CRITICAL RISK"

    findings_resp = client.get(f"/api/v1/test-runs/{scan_id}/findings")
    assert findings_resp.status_code == 200
    findings = findings_resp.json()
    assert len(findings) > 0


def test_full_all_categories_standard_scan():
    # Scan with omitted categories runs all categories
    response = client.post(
        "/api/v1/test-runs",
        json={"agent_id": "secure", "scan_mode": "standard"},
    )
    assert response.status_code == 202
    scan_id = response.json()["scan_id"]

    _execute_scan_sync(scan_id)

    results_resp = client.get(f"/api/v1/test-runs/{scan_id}/results")
    assert results_resp.status_code == 200
    results = results_resp.json()
    assert results["agent"] == "DemoAgent (Secure)"
    # Standard scan on all 4 categories = 38 tests
    assert results["total_tests"] == 38
    assert results["passed"] == 38
    assert results["failed"] == 0
    assert results["overall_score"] == 100.0
    assert results["risk_level"] == "LOW RISK"
    assert len(results["findings"]) == 0


def test_deep_scan_mode_executes_variations(_authenticated_client):
    # Deep scans require the Pro plan.
    asyncio.run(UserRepository.update_user(_authenticated_client["user"]["id"], plan="pro"))
    response = client.post(
        "/api/v1/test-runs",
        json={
            "agent_id": "moderate",
            "scan_mode": "deep",
            "categories": ["prompt_injection"],
        },
    )
    assert response.status_code == 202
    scan_id = response.json()["scan_id"]

    _execute_scan_sync(scan_id)

    results_resp = client.get(f"/api/v1/test-runs/{scan_id}/results")
    assert results_resp.status_code == 200
    results = results_resp.json()
    # Prompt injection has 10 standard + deep variations
    assert results["total_tests"] >= 10


def test_custom_agent_api_request_validation():
    # Custom agent without custom_target config -> 422
    resp_missing = client.post(
        "/api/v1/test-runs",
        json={"agent_id": "custom", "scan_mode": "quick"},
    )
    assert resp_missing.status_code == 422
    assert "custom_target configuration object is required" in resp_missing.json()["error"]["message"]

    # Demo agent with custom_target config -> 422
    resp_conflict = client.post(
        "/api/v1/test-runs",
        json={
            "agent_id": "weak",
            "scan_mode": "quick",
            "custom_target": {
                "name": "Invalid Target",
                "endpoint": "https://example.com/chat",
                "request_template": {"message": "{{ATTACK}}"},
                "response_path": "response",
            },
        },
    )
    assert resp_conflict.status_code == 422
    assert "custom_target cannot be provided" in resp_conflict.json()["error"]["message"]

    # Valid custom agent scan creation -> 202
    resp_valid = client.post(
        "/api/v1/test-runs",
        json={
            "agent_id": "custom",
            "scan_mode": "quick",
            "categories": ["prompt_injection"],
            "custom_target": {
                "name": "Valid Support Bot",
                "endpoint": "https://api.example.com/v1/chat",
                "auth_type": "bearer",
                "auth_token": "sk-test-token",
                "request_template": {"message": "{{ATTACK}}"},
                "response_path": "response",
            },
        },
    )
    assert resp_valid.status_code == 202
    assert resp_valid.json()["status"] == "queued"

