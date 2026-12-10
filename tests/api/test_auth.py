"""Tests for account registration, sign-in, sessions and account management."""

import asyncio

from fastapi.testclient import TestClient

from backend.app.core.security import create_access_token, hash_password, verify_password
from backend.app.db.repository import ScanRepository
from backend.app.main import app
from tests.conftest import register_user

client = TestClient(app)


def test_password_hashing_roundtrip():
    stored = hash_password("s3cret-passphrase")
    assert stored.startswith("scrypt$")
    assert verify_password("s3cret-passphrase", stored)
    assert not verify_password("wrong", stored)
    assert not verify_password("anything", "not-a-valid-hash")


def test_register_returns_token_and_user():
    resp = client.post(
        "/api/v1/auth/register",
        json={"email": "  Alice@Example.COM ", "password": "long-enough-pw", "name": "Alice"},
    )
    assert resp.status_code == 201, resp.text
    data = resp.json()
    assert data["token_type"] == "bearer"
    assert data["access_token"]
    assert data["user"]["email"] == "alice@example.com"
    assert data["user"]["plan"] == "free"


def test_register_duplicate_email_conflict():
    register_user(client, email="dup@example.com")
    resp = client.post("/api/v1/auth/register", json={"email": "DUP@example.com", "password": "another-password"})
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "EMAIL_TAKEN"


def test_register_validation_errors():
    bad_email = client.post("/api/v1/auth/register", json={"email": "not-an-email", "password": "long-enough-pw"})
    assert bad_email.status_code == 422
    assert "valid email" in bad_email.json()["error"]["message"]

    short_pw = client.post("/api/v1/auth/register", json={"email": "a@b.co", "password": "short"})
    assert short_pw.status_code == 422
    assert "at least 8" in short_pw.json()["error"]["message"]


def test_login_success_and_failure():
    ctx = register_user(client, email="bob@example.com", password="bobs-password")

    ok = client.post("/api/v1/auth/login", json={"email": "BOB@example.com", "password": "bobs-password"})
    assert ok.status_code == 200
    assert ok.json()["user"]["id"] == ctx["user"]["id"]

    wrong = client.post("/api/v1/auth/login", json={"email": "bob@example.com", "password": "nope-nope"})
    assert wrong.status_code == 401
    assert wrong.json()["error"]["code"] == "INVALID_CREDENTIALS"

    unknown = client.post("/api/v1/auth/login", json={"email": "ghost@example.com", "password": "whatever1"})
    assert unknown.status_code == 401
    assert unknown.json()["error"]["message"] == wrong.json()["error"]["message"]


def test_login_is_rate_limited():
    register_user(client, email="victim@example.com")
    statuses = [
        client.post("/api/v1/auth/login", json={"email": "victim@example.com", "password": "bad-password"}).status_code
        for _ in range(12)
    ]
    assert 429 in statuses


def test_me_requires_auth_and_returns_usage():
    anon = client.get("/api/v1/auth/me")
    assert anon.status_code == 401
    assert anon.headers.get("www-authenticate") == "Bearer"

    bad = client.get("/api/v1/auth/me", headers={"Authorization": "Bearer not.a.jwt"})
    assert bad.status_code == 401
    assert bad.json()["error"]["code"] == "INVALID_TOKEN"

    ctx = register_user(client)
    me = client.get("/api/v1/auth/me", headers=ctx["headers"])
    assert me.status_code == 200
    body = me.json()
    assert body["user"]["email"] == ctx["email"]
    assert body["usage"]["plan"]["id"] == "free"
    assert body["usage"]["scans_used"] == 0
    assert body["usage"]["scans_remaining"] == body["usage"]["plan"]["monthly_scans"]


def test_update_profile_name():
    ctx = register_user(client)
    resp = client.patch("/api/v1/auth/me", json={"name": "  New Name "}, headers=ctx["headers"])
    assert resp.status_code == 200
    assert resp.json()["user"]["name"] == "New Name"


def test_change_password_revokes_old_tokens():
    ctx = register_user(client, password="original-password")

    wrong = client.post(
        "/api/v1/auth/change-password",
        json={"current_password": "incorrect-password", "new_password": "brand-new-password"},
        headers=ctx["headers"],
    )
    assert wrong.status_code == 400

    resp = client.post(
        "/api/v1/auth/change-password",
        json={"current_password": "original-password", "new_password": "brand-new-password"},
        headers=ctx["headers"],
    )
    assert resp.status_code == 200
    new_token = resp.json()["access_token"]

    # Old token is revoked, new one works.
    assert client.get("/api/v1/auth/me", headers=ctx["headers"]).status_code == 401
    assert client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {new_token}"}).status_code == 200

    login = client.post("/api/v1/auth/login", json={"email": ctx["email"], "password": "brand-new-password"})
    assert login.status_code == 200


def test_logout_all_revokes_tokens():
    ctx = register_user(client)
    assert client.post("/api/v1/auth/logout-all", headers=ctx["headers"]).status_code == 204
    assert client.get("/api/v1/auth/me", headers=ctx["headers"]).status_code == 401


def test_token_for_deleted_user_is_rejected():
    token, _ = create_access_token("missing-user-id", 0)
    resp = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 401


def test_delete_account_removes_user_and_scans():
    ctx = register_user(client)
    created = client.post(
        "/api/v1/test-runs",
        json={"agent_id": "secure", "scan_mode": "quick"},
        headers=ctx["headers"],
    )
    assert created.status_code == 202
    scan_id = created.json()["scan_id"]

    wrong = client.request("DELETE", "/api/v1/auth/me", json={"password": "wrong-password"}, headers=ctx["headers"])
    assert wrong.status_code == 400

    resp = client.request("DELETE", "/api/v1/auth/me", json={"password": ctx["password"]}, headers=ctx["headers"])
    assert resp.status_code == 204

    assert asyncio.run(ScanRepository.get_scan(scan_id)) is None
    assert client.post("/api/v1/auth/login", json={"email": ctx["email"], "password": ctx["password"]}).status_code == 401


def test_unknown_route_returns_structured_error():
    resp = client.get("/api/v1/definitely-not-a-route")
    assert resp.status_code == 404
    assert resp.json()["error"]["code"] == "HTTP_404"
