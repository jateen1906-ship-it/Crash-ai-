"""Billing routes: plan catalogue, Stripe Checkout, Customer Portal and webhooks."""

import logging

from fastapi import APIRouter, Depends, HTTPException, Request, status

from backend.app.core import settings
from backend.app.core.plans import PRO_PLAN_ID, all_plans
from backend.app.db.models import UserRecord
from backend.app.dependencies import get_current_user
from backend.app.schemas.auth import BillingConfigResponse, BillingSessionResponse
from backend.app.services import billing
from backend.app.services.accounts import plan_to_response

logger = logging.getLogger("crashai.routes.billing")

router = APIRouter(prefix="/billing", tags=["Billing"])


def _require_billing() -> None:
    if not settings.billing_enabled():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"code": "BILLING_DISABLED", "message": "Online payments are not enabled yet. Please contact support to upgrade."},
        )


@router.get("/config", response_model=BillingConfigResponse, summary="Plans and billing availability")
async def billing_config() -> BillingConfigResponse:
    return BillingConfigResponse(
        enabled=settings.billing_enabled(),
        plans=[plan_to_response(p) for p in all_plans()],
    )


@router.post("/checkout", response_model=BillingSessionResponse, summary="Start a Pro subscription checkout")
async def start_checkout(user: UserRecord = Depends(get_current_user)) -> BillingSessionResponse:
    _require_billing()
    if user.plan == PRO_PLAN_ID and user.subscription_status in billing.ACTIVE_SUBSCRIPTION_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "ALREADY_SUBSCRIBED", "message": "You already have an active Pro subscription."},
        )
    try:
        url = await billing.create_checkout_session(user)
    except billing.BillingError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail={"code": "BILLING_ERROR", "message": f"Could not start checkout: {exc}"},
        ) from exc
    return BillingSessionResponse(url=url)


@router.post("/portal", response_model=BillingSessionResponse, summary="Open the billing portal")
async def open_portal(user: UserRecord = Depends(get_current_user)) -> BillingSessionResponse:
    _require_billing()
    try:
        url = await billing.create_portal_session(user)
    except billing.BillingError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "BILLING_ERROR", "message": str(exc)},
        ) from exc
    return BillingSessionResponse(url=url)


@router.post("/webhook", include_in_schema=False)
async def stripe_webhook(request: Request) -> dict[str, str]:
    secret = settings.stripe_webhook_secret()
    if not secret:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"code": "BILLING_DISABLED", "message": "Billing webhooks are not configured."},
        )

    payload = await request.body()
    try:
        event = billing.verify_webhook_signature(payload, request.headers.get("stripe-signature", ""), secret)
    except billing.WebhookSignatureError as exc:
        logger.warning("Rejected Stripe webhook: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "INVALID_SIGNATURE", "message": "Invalid webhook signature."},
        ) from exc

    outcome = await billing.handle_webhook_event(event)
    return {"status": "ok", "outcome": outcome}
