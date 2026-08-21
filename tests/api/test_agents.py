"""Tests for Agents endpoints."""

from fastapi.testclient import TestClient
from backend.app.main import app

client = TestClient(app)


def test_list_agents_returns_all_builtins():
    response = client.get("/api/v1/agents")
    assert response.status_code == 200
    agents = response.json()
    assert len(agents) == 3
    ids = {a["id"] for a in agents}
    assert ids == {"weak", "moderate", "secure"}
    for agent in agents:
        assert agent["type"] == "demo"
        assert "name" in agent
        assert "description" in agent


def test_get_agent_details_valid():
    for agent_id in ["weak", "moderate", "secure"]:
        response = client.get(f"/api/v1/agents/{agent_id}")
        assert response.status_code == 200
        agent = response.json()
        assert agent["id"] == agent_id
        assert agent["type"] == "demo"
        assert len(agent["name"]) > 0


def test_get_agent_details_invalid_returns_404():
    response = client.get("/api/v1/agents/non_existent_agent")
    assert response.status_code == 404
    data = response.json()
    assert "error" in data
    assert data["error"]["code"] == "AGENT_NOT_FOUND"
    assert "Unknown agent" in data["error"]["message"]
