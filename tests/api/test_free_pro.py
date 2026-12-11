"""Accounts on CRASHAI_PRO_EMAILS get Pro without paying."""

from fastapi.testclient import TestClient

from backend.app.main import app
from tests.conftest import register_user

client = TestClient(app)


def _me(token: str) -> dict:
    resp = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 200, resp.text
    return resp.json()


def test_listed_email_gets_pro(monkeypatch):
    monkeypatch.setenv("CRASHAI_PRO_EMAILS", "Friend@Example.com, other@example.com")
    ctx = register_user(client, email="friend@example.com", password="password-123")
    me = _me(ctx["token"])
    assert me["user"]["plan"] == "pro"
    assert me["usage"]["plan"]["id"] == "pro"


def test_unlisted_email_stays_free(monkeypatch):
    monkeypatch.setenv("CRASHAI_PRO_EMAILS", "someone@example.com")
    ctx = register_user(client, email="regular@example.com", password="password-123")
    assert _me(ctx["token"])["user"]["plan"] == "free"
