"""Account helpers: serialization of users/plans and usage (quota) computation."""

from backend.app.core.plans import Plan, current_period, get_plan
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
        price_label=plan.price_label,
        features=list(plan.features),
    )


def user_to_response(user: UserRecord) -> UserResponse:
    return UserResponse(
        id=user.id,
        email=user.email,
        name=user.name,
        plan=user.plan or "free",
        subscription_status=user.subscription_status,
        created_at=user.created_at,
    )


async def compute_usage(user: UserRecord) -> UsageResponse:
    plan = get_plan(user.plan)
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
