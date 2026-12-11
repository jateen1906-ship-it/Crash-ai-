"""Weekly auto-scans: start scans that are due, and email the owner when something changes."""

from __future__ import annotations

import html
import logging
from datetime import datetime, timedelta, timezone
from typing import Any

from backend.app.core import settings
from backend.app.core.crypto import decrypt_secret
from backend.app.core.plans import current_period, get_plan
from backend.app.db.models import ScanRecord, ScheduleRecord, UserRecord
from backend.app.db.repository import (
    ACTIVE_SCAN_STATUSES,
    BILLABLE_SCAN_STATUSES,
    SECRET_CONFIG_FIELDS,
    ScanRepository,
    ScheduleRepository,
    UserRepository,
)
from backend.app.services import email
from backend.app.services.accounts import effective_plan_id
from backend.app.services.comparison import comparison_for

logger = logging.getLogger("crashai.schedules")

RETRY_BUSY_MINUTES = 60
SCORE_DROP_ALERT = 1.0  # points


def _now() -> datetime:
    return datetime.now(timezone.utc)


def target_key(agent_id: str, config: dict[str, Any] | None) -> str:
    """Same identity rule as the before/after comparison: demo id, or the custom endpoint."""
    if agent_id == "custom":
        endpoint = (config or {}).get("endpoint") or ""
        return f"custom:{endpoint.strip().rstrip('/').lower()}"
    return f"demo:{agent_id}"


def _decrypted(config: dict[str, Any] | None) -> dict[str, Any] | None:
    if not config:
        return config
    out = dict(config)
    for field in SECRET_CONFIG_FIELDS:
        if out.get(field):
            out[field] = decrypt_secret(out[field])
    return out


def _display_name(schedule: ScheduleRecord) -> str:
    """'Custom AI Agent (Support bot)' -> 'Support bot'; 'DemoAgent (Weak)' -> 'Weak practice target'."""
    name = schedule.target_name or "your agent"
    if name.endswith(")") and "(" in name:
        inner = name[name.index("(") + 1 : -1]
        return f"{inner} practice target" if name.startswith("DemoAgent") else inner
    return name


# ---------------------------------------------------------------------------
# Starting due scans
# ---------------------------------------------------------------------------
async def _start_one(schedule: ScheduleRecord, now: datetime) -> str:
    user = await UserRepository.get_by_id(schedule.user_id)
    if user is None or not user.is_active:
        await ScheduleRepository.update(schedule.id, enabled=False, last_status="disabled")
        return "disabled"

    plan = get_plan(effective_plan_id(user))
    mode = schedule.scan_mode if schedule.scan_mode in plan.allowed_modes else "standard"

    active = await ScanRepository.count_user_scans(user.id, ACTIVE_SCAN_STATUSES)
    if active >= plan.max_active_scans:
        # Something else is running: try again in an hour instead of skipping the week.
        await ScheduleRepository.update(
            schedule.id, next_run_at=now + timedelta(minutes=RETRY_BUSY_MINUTES), last_status="waiting"
        )
        return "waiting"

    period_start, _ = current_period(now)
    used = await ScanRepository.count_user_scans(user.id, BILLABLE_SCAN_STATUSES, since=period_start)
    if used >= plan.monthly_scans:
        first_skip = schedule.last_status != "skipped_quota"
        await ScheduleRepository.update(schedule.id, last_status="skipped_quota")
        if first_skip:
            await _send_quota_email(user, schedule, plan.monthly_scans)
        return "skipped_quota"

    try:
        config = _decrypted(schedule.custom_target_config)
    except ValueError:
        await ScheduleRepository.update(schedule.id, enabled=False, last_status="needs_credentials")
        await _send_simple(
            user,
            f"Auto-scan paused for {_display_name(schedule)}",
            "We couldn't read the saved credentials for this agent, so its weekly auto-scan is paused. "
            "Start a new scan with the agent's key and turn on weekly auto-scan again.",
            "/dashboard",
            "Open your dashboard",
        )
        return "needs_credentials"

    record = await ScanRepository.create_scan(
        agent_id=schedule.agent_id,
        scan_mode=mode,
        categories=schedule.categories,
        target_type=schedule.target_type,
        target_name=schedule.target_name,
        custom_target_config=config,
        user_id=user.id,
        schedule_id=schedule.id,
    )
    await ScheduleRepository.update(schedule.id, last_scan_id=record.scan_id, last_status="queued")
    logger.info("Auto-scan %s queued scan %s for user %s", schedule.id, record.scan_id, user.id)
    return "queued"


async def run_due_schedules(now: datetime | None = None) -> int:
    """Queue a scan for every schedule that is due. Returns how many scans were queued."""
    now = now or _now()
    queued = 0
    for schedule in await ScheduleRepository.claim_due(now):
        try:
            if await _start_one(schedule, now) == "queued":
                queued += 1
        except Exception:
            logger.exception("Auto-scan %s could not start", schedule.id)
    return queued


# ---------------------------------------------------------------------------
# Alerts after a scheduled scan finishes
# ---------------------------------------------------------------------------
def _report_url(scan_id: str) -> str:
    return f"{settings.frontend_url()}/test/{scan_id}/results"


def _email_html(title: str, lines: list[str], link: str, button: str) -> str:
    body = "".join(
        f'<p style="font-size:14px;line-height:1.6;margin:0 0 12px">{html.escape(line)}</p>' for line in lines
    )
    return f"""<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#0f172a">
  <p style="font-size:16px;font-weight:600;margin:0 0 16px">{html.escape(title)}</p>
  {body}
  <p style="margin:8px 0 24px"><a href="{html.escape(link, quote=True)}" style="display:inline-block;background:#0f172a;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:10px 18px;border-radius:999px">{html.escape(button)}</a></p>
  <p style="font-size:12px;line-height:1.6;color:#64748b;margin:0">You get this because weekly auto-scan is on for this agent. Change alerts or turn it off from your CrashAI dashboard: {html.escape(settings.frontend_url())}/dashboard</p>
</div>"""


async def _send(user: UserRecord, subject: str, lines: list[str], link: str, button: str) -> bool:
    text = "\n\n".join(lines) + f"\n\n{button}: {link}\n\nManage auto-scans: {settings.frontend_url()}/dashboard"
    return await email.send_email(user.email, subject, text, _email_html(subject, lines, link, button))


async def _send_simple(user: UserRecord, subject: str, line: str, path: str, button: str) -> bool:
    return await _send(user, subject, [line], f"{settings.frontend_url()}{path}", button)


async def _send_quota_email(user: UserRecord, schedule: ScheduleRecord, monthly: int) -> None:
    await _send_simple(
        user,
        f"Auto-scan skipped for {_display_name(schedule)}",
        f"This week's auto-scan didn't run because you've used all {monthly} scans for this month. "
        "It will run again automatically once your scans reset at the start of next month.",
        "/dashboard",
        "Open your dashboard",
    )


def _plural(n: int, word: str) -> str:
    return f"{n} {word}{'' if n == 1 else 's'}"


async def notify_scan_finished(scan_id: str) -> None:
    """Called by the worker when a scan ends. Emails the owner if this was an auto-scan worth reporting."""
    scan: ScanRecord | None = await ScanRepository.get_scan(scan_id)
    if scan is None or not scan.schedule_id or not scan.user_id:
        return
    schedule = await ScheduleRepository.get(scan.schedule_id)
    if schedule is None:
        return
    user = await UserRepository.get_by_id(scan.user_id)
    if user is None or not user.is_active:
        return
    name = _display_name(schedule)

    if scan.status != "completed":
        await ScheduleRepository.update(schedule.id, last_status="failed")
        await _send(
            user,
            f"Auto-scan couldn't finish for {name}",
            [
                f"This week's auto-scan of {name} didn't finish.",
                f"Reason: {(scan.error or 'the agent did not respond')[:300]}",
                "Check that the agent is online and its address and key are still right. We'll try again next week.",
            ],
            _report_url(scan.scan_id),
            "See what happened",
        )
        return

    score = float(scan.overall_score or 0.0)
    await ScheduleRepository.update(schedule.id, last_score=round(score, 1), last_status="completed")
    comparison = await comparison_for(scan)

    if comparison is None:
        changed = False
        lines = [f"This week's auto-scan of {name} finished with a safety score of {score:.1f} out of 100."]
    else:
        dropped = comparison.score_change <= -SCORE_DROP_ALERT
        regressed = len(comparison.regressed)
        changed = dropped or regressed > 0
        sign = "+" if comparison.score_change > 0 else ""
        lines = [
            f"Safety score: {comparison.previous_score:.1f} → {score:.1f} ({sign}{comparison.score_change:.1f}).",
        ]
        if regressed:
            names = ", ".join(t.attack_pattern or t.test_id for t in comparison.regressed[:5])
            lines.append(f"{_plural(regressed, 'attack')} that used to be blocked now get through: {names}.")
        if comparison.fixed:
            lines.append(f"{_plural(len(comparison.fixed), 'problem')} fixed since last time.")
        if comparison.still_failing:
            lines.append(f"{_plural(comparison.still_failing, 'attack')} still get through.")
        if not changed:
            lines.insert(0, f"Good news: {name} is holding steady.")

    if schedule.notify != "always" and not changed:
        return

    subject = (
        f"⚠ {name} got less safe this week"
        if changed
        else f"Weekly scan of {name}: {score:.1f}/100"
    )
    if changed:
        lines.insert(0, f"This week's auto-scan found that {name} got less safe since the last scan.")
    await _send(user, subject, lines, _report_url(scan.scan_id), "Open the report")
