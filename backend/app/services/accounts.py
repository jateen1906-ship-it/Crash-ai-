"""Account helpers: serialization of users/plans and usage (quota) computation."""

from backend.app.core import settings
from backend.app.core.plans import PRO_PLAN_ID, Plan, current_period, get_plan
from backend.app.db.models import UserRecord
from backend.app.db.repository import ACTIVE_SCAN_STATUSES, BILLABLE_SCAN_STATUSES, ScanRepository
from backend.app.schemas.auth import PlanResponse, UsageResponse, UserResponse


def plan_to_response(plan: Plan) -> PlanResponse:
    return PlanResponse(
        id=plan.id,
        name=plan.name,
        monthly_scans=plan.monthly_scans,
        allowed_modes=list(plan.allowed_modes),
        max_active_scans=plan.max_active_scans,
        max_schedules=plan.max_schedules,
        price_label=plan.price_label,
        features=list(plan.features),
    )


def effective_plan_id(user: UserRecord) -> str:
    """The plan a user gets: Pro if they pay, or if their email is on the free-Pro list."""
    if (user.email or "").lower() in settings.pro_emails():
        return PRO_PLAN_ID
    return user.plan or "free"


def user_to_response(user: UserRecord) -> UserResponse:
    return UserResponse(
        id=user.id,
        email=user.email,
        name=user.name,
        plan=effective_plan_id(user),
        subscription_status=user.subscription_status,
        created_at=user.created_at,
    )


async def compute_usage(user: UserRecord) -> UsageResponse:
    plan = get_plan(effective_plan_id(user))
    period_start, period_end = current_period()
    used = await ScanRepository.count_user_scans(user.id, BILLABLE_SCAN_STATUSES, since=period_start)
    active = await ScanRepository.count_user_scans(user.id, ACTIVE_SCAN_STATUSES)
    return UsageResponse(
        plan=plan_to_response(plan),
        period_start=period_start,
        period_end=period_end,
        scans_used=used,
        scans_remaining=max(0, plan.monthly_scans - used),
        active_scans=active,
    )
