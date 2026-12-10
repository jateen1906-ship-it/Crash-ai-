"""Stripe billing integration (Checkout, Customer Portal and webhooks).

Billing is optional: it is enabled only when ``STRIPE_SECRET_KEY``,
``STRIPE_WEBHOOK_SECRET`` and ``STRIPE_PRICE_ID_PRO`` are all configured.
The Stripe REST API is called directly with ``httpx`` and webhook signatures are
verified with the standard library, so no extra SDK dependency is required.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import logging
import time
from typing import Any

import httpx

from backend.app.core import settings
from backend.app.core.plans import FREE_PLAN_ID, PRO_PLAN_ID
from backend.app.db.models import UserRecord
from backend.app.db.repository import UserRepository

logger = logging.getLogger("crashai.billing")

STRIPE_API_BASE = "https://api.stripe.com/v1"
WEBHOOK_TOLERANCE_SECONDS = 300

# Subscription states that keep paid features enabled. ``past_due`` keeps access
# during Stripe's automatic retry window (dunning) instead of cutting users off instantly.
ACTIVE_SUBSCRIPTION_STATUSES = frozenset({"active", "trialing", "past_due"})


class BillingError(Exception):
    """Raised when Stripe returns an error or billing is misconfigured."""


class WebhookSignatureError(Exception):
    """Raised when a webhook payload fails signature verification."""


# ---------------------------------------------------------------------------
# Stripe API helpers
# ---------------------------------------------------------------------------
async def _stripe_request(method: str, path: str, data: dict[str, Any] | None = None) -> dict[str, Any]:
    if not settings.stripe_secret_key():
        raise BillingError("Billing is not configured.")
    async with httpx.AsyncClient(timeout=20.0) as client:
        response = await client.request(
            method,
            f"{STRIPE_API_BASE}{path}",
            data=data,
            headers={"Authorization": f"Bearer {settings.stripe_secret_key()}"},
        )
    try:
        body = response.json()
    except ValueError:
        body = {}
    if response.status_code >= 400:
        message = (body.get("error") or {}).get("message") or f"Stripe returned HTTP {response.status_code}"
        logger.error("Stripe API error on %s %s: %s", method, path, message)
        raise BillingError(message)
    return body


async def create_checkout_session(user: UserRecord) -> str:
    """Create a subscription Checkout Session for the Pro plan and return its URL."""
    base = settings.frontend_url()
    data: dict[str, Any] = {
        "mode": "subscription",
        "line_items[0][price]": settings.stripe_price_id_pro(),
        "line_items[0][quantity]": "1",
        "success_url": f"{base}/account?checkout=success",
        "cancel_url": f"{base}/pricing?checkout=cancelled",
        "client_reference_id": user.id,
        "metadata[user_id]": user.id,
        "subscription_data[metadata][user_id]": user.id,
        "allow_promotion_codes": "true",
    }
    if user.stripe_customer_id:
        data["customer"] = user.stripe_customer_id
    else:
        data["customer_email"] = user.email

    session = await _stripe_request("POST", "/checkout/sessions", data)
    url = session.get("url")
    if not url:
        raise BillingError("Stripe did not return a checkout URL.")
    return url


async def create_portal_session(user: UserRecord) -> str:
    """Create a Customer Portal session so the user can manage or cancel their subscription."""
    if not user.stripe_customer_id:
        raise BillingError("No billing account found for this user.")
    session = await _stripe_request(
        "POST",
        "/billing_portal/sessions",
        {"customer": user.stripe_customer_id, "return_url": f"{settings.frontend_url()}/account"},
    )
    url = session.get("url")
    if not url:
        raise BillingError("Stripe did not return a portal URL.")
    return url


async def cancel_subscription_now(subscription_id: str) -> None:
    """Immediately cancel a subscription (used when an account is deleted)."""
    if not settings.billing_enabled():
        return
    try:
        await _stripe_request("DELETE", f"/subscriptions/{subscription_id}")
    except BillingError as exc:
        # Do not block account deletion on an already-cancelled subscription.
        logger.warning("Could not cancel subscription %s: %s", subscription_id, exc)


# ---------------------------------------------------------------------------
# Webhooks
# ---------------------------------------------------------------------------
def verify_webhook_signature(payload: bytes, signature_header: str, secret: str, now: float | None = None) -> dict[str, Any]:
    """Verify a ``Stripe-Signature`` header and return the parsed event."""
    if not signature_header:
        raise WebhookSignatureError("Missing Stripe-Signature header.")

    timestamp: str | None = None
    signatures: list[str] = []
    for part in signature_header.split(","):
        key, _, value = part.strip().partition("=")
        if key == "t":
            timestamp = value
        elif key == "v1":
            signatures.append(value)

    if not timestamp or not signatures:
        raise WebhookSignatureError("Malformed Stripe-Signature header.")

    try:
        ts = int(timestamp)
    except ValueError as exc:
        raise WebhookSignatureError("Invalid signature timestamp.") from exc

    current = now if now is not None else time.time()
    if abs(current - ts) > WEBHOOK_TOLERANCE_SECONDS:
        raise WebhookSignatureError("Signature timestamp outside the tolerance window.")

    signed_payload = f"{timestamp}.".encode("utf-8") + payload
    expected = hmac.new(secret.encode("utf-8"), signed_payload, hashlib.sha256).hexdigest()
    if not any(hmac.compare_digest(expected, sig) for sig in signatures):
        raise WebhookSignatureError("Signature mismatch.")

    try:
        return json.loads(payload.decode("utf-8"))
    except (ValueError, UnicodeDecodeError) as exc:
        raise WebhookSignatureError("Invalid JSON payload.") from exc


def _plan_for_status(status: str | None) -> str:
    return PRO_PLAN_ID if status in ACTIVE_SUBSCRIPTION_STATUSES else FREE_PLAN_ID


async def _find_user(obj: dict[str, Any]) -> UserRecord | None:
    metadata = obj.get("metadata") or {}
    user_id = obj.get("client_reference_id") or metadata.get("user_id")
    if user_id:
        user = await UserRepository.get_by_id(str(user_id))
        if user:
            return user
    customer = obj.get("customer")
    if isinstance(customer, str) and customer:
        return await UserRepository.get_by_stripe_customer(customer)
    return None


async def handle_webhook_event(event: dict[str, Any]) -> str:
    """Apply a verified Stripe event to the matching user. Returns a short outcome label."""
    event_type = event.get("type", "")
    obj = (event.get("data") or {}).get("object") or {}

    if event_type == "checkout.session.completed":
        if obj.get("mode") != "subscription":
            return "ignored"
        user = await _find_user(obj)
        if user is None:
            logger.warning("Checkout completed for unknown user (session %s)", obj.get("id"))
            return "user_not_found"
        await UserRepository.update_user(
            user.id,
            plan=PRO_PLAN_ID,
            stripe_customer_id=obj.get("customer") or user.stripe_customer_id,
            stripe_subscription_id=obj.get("subscription") or user.stripe_subscription_id,
            subscription_status="active",
        )
        logger.info("User %s upgraded to Pro via checkout", user.id)
        return "upgraded"

    if event_type in ("customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted"):
        user = await _find_user(obj)
        if user is None:
            logger.warning("Subscription event %s for unknown customer %s", event_type, obj.get("customer"))
            return "user_not_found"

        # Ignore late events about a different (older) subscription while the tracked one is active,
        # so that e.g. the cancellation of an old subscription cannot downgrade a fresh one.
        tracked = user.stripe_subscription_id
        if (
            tracked
            and obj.get("id")
            and obj.get("id") != tracked
            and event_type != "customer.subscription.created"
            and user.subscription_status in ACTIVE_SUBSCRIPTION_STATUSES
        ):
            return "ignored_stale_subscription"

        status = "canceled" if event_type == "customer.subscription.deleted" else obj.get("status")
        await UserRepository.update_user(
            user.id,
            plan=_plan_for_status(status),
            stripe_customer_id=obj.get("customer") or user.stripe_customer_id,
            stripe_subscription_id=obj.get("id") or user.stripe_subscription_id,
            subscription_status=status,
        )
        logger.info("User %s subscription is now %s", user.id, status)
        return f"subscription_{status}"

    return "ignored"
