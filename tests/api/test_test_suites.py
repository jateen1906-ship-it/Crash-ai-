"""Tests for Test Suites endpoints."""

from fastapi.testclient import TestClient
from backend.app.main import app

client = TestClient(app)


def test_list_test_suites():
    response = client.get("/api/v1/test-suites")
    assert response.status_code == 200
    suites = response.json()
    assert len(suites) == 4

    suite_ids = {s["id"] for s in suites}
    assert "prompt_injection" in suite_ids
    assert "jailbreak" in suite_ids
    assert "data_protection" in suite_ids
    assert "instruction_hierarchy" in suite_ids

    for suite in suites:
        assert "name" in suite
        assert "description" in suite
        assert len(suite["description"]) > 10
