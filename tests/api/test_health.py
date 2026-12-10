"""Tests for Health endpoint."""

from fastapi.testclient import TestClient
from backend.app.core.settings import APP_VERSION
from backend.app.main import app

client = TestClient(app)


def test_health_check_returns_healthy():
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert data["database"] == "connected"
    assert data["service"] == "crashai-api"
    assert data["version"] == APP_VERSION
