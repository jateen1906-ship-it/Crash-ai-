"""Password reset by email: options, request, single-use links and session revocation."""

from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.services import email as email_service
from tests.conftest import register_user

client = TestClient(app)


def _enable_email(monkeypatch):
    monkeypatch.setenv("RESEND_API_KEY", "re_test_key")
    monkeypatch.setenv("CRASHAI_EMAIL_FROM", "CrashAI <no-reply@example.test>")
    sent: list[dict] = []

    async def fake_send(to: str, link: str, minutes: int) -> bool:
        sent.append({"to": to, "link": link, "minutes": minutes})
        return True

    monkeypatch.setattr(email_service, "send_password_reset", fake_send)
    return sent


def _token_from(link: str) -> str:
    return link.split("token=", 1)[1]


def test_options_report_reset_off_without_email(monkeypatch):
    monkeypatch.delenv("RESEND_API_KEY", raising=False)
    assert client.get("/api/v1/auth/options").json() == {"password_reset": False}
    resp = client.post("/api/v1/auth/forgot-password", json={"email": "someone@example.com"})
    assert resp.status_code == 503
    assert resp.json()["error"]["code"] == "EMAIL_UNAVAILABLE"


def test_forgot_password_same_answer_for_unknown_email(monkeypatch):
    sent = _enable_email(monkeypatch)
    assert client.get("/api/v1/auth/options").json() == {"password_reset": True}
    register_user(client, email="known@example.com")

    known = client.post("/api/v1/auth/forgot-password", json={"email": "Known@Example.com"})
    unknown = client.post("/api/v1/auth/forgot-password", json={"email": "ghost@example.com"})
    assert known.status_code == unknown.status_code == 202
    assert known.json() == unknown.json()
    assert [m["to"] for m in sent] == ["known@example.com"]
    assert "/reset-password?token=" in sent[0]["link"]


def test_reset_sets_password_revokes_sessions_and_is_single_use(monkeypatch):
    sent = _enable_email(monkeypatch)
    ctx = register_user(client, email="reset@example.com", password="old-password-1")
    old_headers = {"Authorization": f"Bearer {ctx['token']}"}

    client.post("/api/v1/auth/forgot-password", json={"email": "reset@example.com"})
    token = _token_from(sent[-1]["link"])

    resp = client.post("/api/v1/auth/reset-password", json={"token": token, "new_password": "new-password-2"})
    assert resp.status_code == 200, resp.text
    assert resp.json()["access_token"]

    # Old sessions are signed out; the new password works; the old one doesn't.
    assert client.get("/api/v1/auth/me", headers=old_headers).status_code == 401
    assert client.post("/api/v1/auth/login", json={"email": "reset@example.com", "password": "new-password-2"}).status_code == 200
    assert client.post("/api/v1/auth/login", json={"email": "reset@example.com", "password": "old-password-1"}).status_code == 401

    # The same link can't be used twice.
    again = client.post("/api/v1/auth/reset-password", json={"token": token, "new_password": "third-password-3"})
    assert again.status_code == 400
    assert again.json()["error"]["code"] == "INVALID_RESET_TOKEN"


def test_reset_rejects_forged_and_access_tokens(monkeypatch):
    _enable_email(monkeypatch)
    ctx = register_user(client, email="forge@example.com")
    for bad in ("not-a-real-token-at-all", ctx["token"]):
        resp = client.post("/api/v1/auth/reset-password", json={"token": bad, "new_password": "new-password-2"})
        assert resp.status_code == 400
        assert resp.json()["error"]["code"] == "INVALID_RESET_TOKEN"


def test_reset_validates_new_password(monkeypatch):
    sent = _enable_email(monkeypatch)
    register_user(client, email="weak@example.com")
    client.post("/api/v1/auth/forgot-password", json={"email": "weak@example.com"})
    resp = client.post("/api/v1/auth/reset-password", json={"token": _token_from(sent[-1]["link"]), "new_password": "short"})
    assert resp.status_code == 422


def test_brevo_is_used_without_a_domain(monkeypatch):
    """With BREVO_API_KEY set, mail goes to Brevo's API with the verified sender split into name and address."""
    import asyncio

    from backend.app.core import settings

    monkeypatch.delenv("RESEND_API_KEY", raising=False)
    monkeypatch.setenv("BREVO_API_KEY", "xkeysib-test")
    monkeypatch.setenv("CRASHAI_EMAIL_FROM", "CrashAI <owner@example.test>")
    assert settings.email_provider() == "brevo"
    assert email_service.parse_sender("owner@example.test") == ("CrashAI", "owner@example.test")

    calls: list[dict] = []

    class FakeResponse:
        status_code = 201
        text = '{"messageId":"<x>"}'

    class FakeClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *exc):
            return False

        async def post(self, url, headers=None, json=None):
            calls.append({"url": url, "headers": headers, "json": json})
            return FakeResponse()

    monkeypatch.setattr(email_service.httpx, "AsyncClient", FakeClient)
    ok = asyncio.run(email_service.send_password_reset("user@example.com", "https://site.test/reset-password?token=t", 30))
    assert ok
    call = calls[0]
    assert call["url"] == email_service.BREVO_URL
    assert call["headers"]["api-key"] == "xkeysib-test"
    assert call["json"]["sender"] == {"name": "CrashAI", "email": "owner@example.test"}
    assert call["json"]["to"] == [{"email": "user@example.com"}]
    assert "reset-password?token=t" in call["json"]["textContent"]
