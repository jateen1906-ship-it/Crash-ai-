"""Tests for Stripe webhook verification and plan synchronisation."""

import hashlib
import hmac
import json
import time

import pytest
from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.services import billing
from tests.conftest import register_user

client = TestClient(app)
SECRET = "whsec_test_secret"


def _sign(payload: bytes, secret: str = SECRET, timestamp: int | None = None) -> str:
    ts = timestamp if timestamp is not None else int(time.time())
    sig = hmac.new(secret.encode(), f"{ts}.".encode() + payload, hashlib.sha256).hexdigest()
    return f"t={ts},v1={sig}"


@pytest.fixture
def billing_env(monkeypatch):
    monkeypatch.setenv("STRIPE_SECRET_KEY", "sk_test_dummy")
    monkeypatch.setenv("STRIPE_WEBHOOK_SECRET", SECRET)
    monkeypatch.setenv("STRIPE_PRICE_ID_PRO", "price_dummy")


def test_signature_verification():
    payload = json.dumps({"type": "ping"}).encode()
    assert billing.verify_webhook_signature(payload, _sign(payload), SECRET)["type"] == "ping"

    with pytest.raises(billing.WebhookSignatureError):
        billing.verify_webhook_signature(payload, _sign(payload, secret="other"), SECRET)
    with pytest.raises(billing.WebhookSignatureError):
        billing.verify_webhook_signature(payload, _sign(payload, timestamp=int(time.time()) - 3600), SECRET)
    with pytest.raises(billing.WebhookSignatureError):
        billing.verify_webhook_signature(payload, "garbage", SECRET)
    with pytest.raises(billing.WebhookSignatureError):
        billing.verify_webhook_signature(payload + b" ", _sign(payload), SECRET)


def test_billing_config_reports_disabled_without_keys():
    body = client.get("/api/v1/billing/config").json()
    assert body["enabled"] is False
    assert {p["id"] for p in body["plans"]} == {"free", "pro"}

    ctx = register_user(client)
    resp = client.post("/api/v1/billing/checkout", headers=ctx["headers"])
    assert resp.status_code == 503
    assert resp.json()["error"]["code"] == "BILLING_DISABLED"


def test_webhook_rejects_bad_signature(billing_env):
    payload = json.dumps({"type": "checkout.session.completed"}).encode()
    resp = client.post(
        "/api/v1/billing/webhook",
        content=payload,
        headers={"stripe-signature": _sign(payload, secret="wrong")},
    )
    assert resp.status_code == 400


def _post_event(event: dict):
    payload = json.dumps(event).encode()
    return client.post("/api/v1/billing/webhook", content=payload, headers={"stripe-signature": _sign(payload)})


def test_checkout_and_subscription_lifecycle(billing_env):
    ctx = register_user(client)
    user_id = ctx["user"]["id"]

    completed = _post_event(
        {
            "type": "checkout.session.completed",
            "data": {
                "object": {
                    "id": "cs_1",
                    "mode": "subscription",
                    "client_reference_id": user_id,
                    "customer": "cus_123",
                    "subscription": "sub_123",
                }
            },
        }
    )
    assert completed.status_code == 200
    assert completed.json()["outcome"] == "upgraded"

    me = client.get("/api/v1/auth/me", headers=ctx["headers"]).json()
    assert me["user"]["plan"] == "pro"
    assert me["usage"]["plan"]["id"] == "pro"
    assert "deep" in me["usage"]["plan"]["allowed_modes"]

    # Late event for an unrelated old subscription must not downgrade the user.
    stale = _post_event(
        {
            "type": "customer.subscription.updated",
            "data": {"object": {"id": "sub_old", "customer": "cus_123", "status": "canceled"}},
        }
    )
    assert stale.json()["outcome"] == "ignored_stale_subscription"
    assert client.get("/api/v1/auth/me", headers=ctx["headers"]).json()["user"]["plan"] == "pro"

    # Payment failure keeps access during the retry window.
    past_due = _post_event(
        {
            "type": "customer.subscription.updated",
            "data": {"object": {"id": "sub_123", "customer": "cus_123", "status": "past_due"}},
        }
    )
    assert past_due.status_code == 200
    assert client.get("/api/v1/auth/me", headers=ctx["headers"]).json()["user"]["plan"] == "pro"

    deleted = _post_event(
        {
            "type": "customer.subscription.deleted",
            "data": {"object": {"id": "sub_123", "customer": "cus_123", "status": "canceled"}},
        }
    )
    assert deleted.status_code == 200
    me = client.get("/api/v1/auth/me", headers=ctx["headers"]).json()
    assert me["user"]["plan"] == "free"
    assert me["user"]["subscription_status"] == "canceled"


def test_unrelated_events_are_ignored(billing_env):
    resp = _post_event({"type": "invoice.paid", "data": {"object": {}}})
    assert resp.status_code == 200
    assert resp.json()["outcome"] == "ignored"
