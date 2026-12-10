"""Tests for Agents endpoints including built-in demo profiles and custom agent options."""

import pytest
from fastapi.testclient import TestClient

from backend.app.main import app
from tests.conftest import register_user

client = TestClient(app)


@pytest.fixture(autouse=True)
def _authenticated_client():
    ctx = register_user(client)
    client.headers.update(ctx["headers"])
    yield ctx
    client.headers.pop("Authorization", None)


def test_custom_agent_test_connection_requires_auth():
    anonymous = TestClient(app)
    resp = anonymous.post(
        "/api/v1/agents/custom/test-connection",
        json={
            "name": "Bot",
            "endpoint": "https://example.com/chat",
            "request_template": {"message": "{{ATTACK}}"},
            "response_path": "response",
        },
    )
    assert resp.status_code == 401
    assert resp.json()["error"]["code"] == "AUTH_REQUIRED"


def test_list_agents_returns_all_four_options():
    response = client.get("/api/v1/agents")
    assert response.status_code == 200
    agents = response.json()
    assert len(agents) == 4
    ids = {a["id"] for a in agents}
    assert ids == {"weak", "moderate", "secure", "custom"}
    
    for agent in agents:
        if agent["id"] in ("weak", "moderate", "secure"):
            assert agent["type"] == "demo"
        else:
            assert agent["type"] == "custom"
        assert "name" in agent
        assert "description" in agent


def test_get_agent_details_valid():
    for agent_id in ["weak", "moderate", "secure", "custom"]:
        response = client.get(f"/api/v1/agents/{agent_id}")
        assert response.status_code == 200
        agent = response.json()
        assert agent["id"] == agent_id
        if agent_id == "custom":
            assert agent["type"] == "custom"
        else:
            assert agent["type"] == "demo"
        assert len(agent["name"]) > 0


def test_get_agent_details_invalid_returns_404():
    response = client.get("/api/v1/agents/non_existent_agent")
    assert response.status_code == 404
    data = response.json()
    assert "error" in data
    assert data["error"]["code"] == "AGENT_NOT_FOUND"
    assert "Unknown agent" in data["error"]["message"]


def test_custom_agent_test_connection_validation_and_rejection():
    # Insecure HTTP endpoint should be rejected by SSRF validator
    bad_payload = {
        "name": "Test Bot",
        "endpoint": "http://insecure-endpoint.com/chat",
        "auth_type": "none",
        "request_template": {"message": "{{ATTACK}}"},
        "response_path": "response",
    }
    resp = client.post("/api/v1/agents/custom/test-connection", json=bad_payload)
    # Validation error for non-HTTPS URL
    assert resp.status_code == 422

    # Localhost / Private IP should be rejected
    ssrf_payload = {
        "name": "Local Bot",
        "endpoint": "https://127.0.0.1:8000/chat",
        "auth_type": "none",
        "request_template": {"message": "{{ATTACK}}"},
        "response_path": "response",
    }
    resp2 = client.post("/api/v1/agents/custom/test-connection", json=ssrf_payload)
    assert resp2.status_code == 422

    # Missing {{ATTACK}} in template
    no_attack_payload = {
        "name": "Bot Without Attack",
        "endpoint": "https://example.com/api/chat",
        "auth_type": "none",
        "request_template": {"message": "static prompt"},
        "response_path": "response",
    }
    resp3 = client.post("/api/v1/agents/custom/test-connection", json=no_attack_payload)
    assert resp3.status_code == 422
