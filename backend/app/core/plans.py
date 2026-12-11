"""Subscription plans and their usage limits.

Limits can be tuned per deployment with environment variables, e.g.
``CRASHAI_FREE_MONTHLY_SCANS=20`` or ``CRASHAI_PRO_MONTHLY_SCANS=500``.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone

from backend.app.core.settings import env_int, env_str

FREE_PLAN_ID = "free"
PRO_PLAN_ID = "pro"


@dataclass(frozen=True)
class Plan:
    id: str
    name: str
    monthly_scans: int
    allowed_modes: tuple[str, ...]
    max_active_scans: int
    max_schedules: int
    price_label: str
    features: tuple[str, ...]


def _free_plan() -> Plan:
    monthly = env_int("CRASHAI_FREE_MONTHLY_SCANS", 10, minimum=0)
    return Plan(
        id=FREE_PLAN_ID,
        name="Free",
        monthly_scans=monthly,
        allowed_modes=("quick", "standard"),
        max_active_scans=1,
        max_schedules=env_int("CRASHAI_FREE_SCHEDULES", 1, minimum=0),
        price_label="$0",
        features=(
            f"{monthly} scans per month",
            "Quick & Standard scan depth",
            "Built-in demo agents",
            "Test your own HTTPS agent",
            "Weekly auto-scan of 1 agent, with email alerts",
            "Full findings & evidence reports",
        ),
    )


def _pro_plan() -> Plan:
    monthly = env_int("CRASHAI_PRO_MONTHLY_SCANS", 300, minimum=0)
    return Plan(
        id=PRO_PLAN_ID,
        name="Pro",
        monthly_scans=monthly,
        allowed_modes=("quick", "standard", "deep"),
        max_active_scans=3,
        max_schedules=env_int("CRASHAI_PRO_SCHEDULES", 10, minimum=0),
        price_label=env_str("CRASHAI_PRO_PRICE_LABEL", "$29/mo"),
        features=(
            f"{monthly} scans per month",
            "Deep scans with adversarial variations",
            "Up to 3 scans running in parallel",
            "Weekly auto-scans of up to 10 agents",
            "Everything in Free",
        ),
    )


def all_plans() -> list[Plan]:
    return [_free_plan(), _pro_plan()]


def get_plan(plan_id: str | None) -> Plan:
    for plan in all_plans():
        if plan.id == (plan_id or FREE_PLAN_ID):
            return plan
    return _free_plan()


def current_period(now: datetime | None = None) -> tuple[datetime, datetime]:
    """Return the current UTC calendar-month usage window ``[start, end)``."""
    now = now or datetime.now(timezone.utc)
    start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    if start.month == 12:
        end = start.replace(year=start.year + 1, month=1)
    else:
        end = start.replace(month=start.month + 1)
    return start, end
