"""Weekly auto-scans: create, list, pause, change alerts, delete, and the scheduler trigger."""

import logging
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status

from backend.app.core.plans import get_plan
from backend.app.core.rate_limit import schedule_trigger_limiter, scan_create_limiter
from backend.app.db.models import ScheduleRecord, UserRecord
from backend.app.db.repository import ScanRepository, ScheduleRepository
from backend.app.dependencies import client_ip, enforce_rate_limit, get_current_user
from backend.app.schemas.schedules import (
    RunDueResponse,
    ScheduleCreateRequest,
    ScheduleFromScanRequest,
    ScheduleListResponse,
    ScheduleResponse,
    ScheduleUpdateRequest,
)
from backend.app.services.accounts import effective_plan_id
from backend.app.services.schedules import run_due_schedules, target_key

logger = logging.getLogger("crashai.routes.schedules")
router = APIRouter(prefix="/schedules", tags=["Auto-scans"])

INTERVAL_DAYS = 7


def _to_response(s: ScheduleRecord) -> ScheduleResponse:
    cfg = s.custom_target_config or {}
    return ScheduleResponse(
        id=s.id,
        agent_id=s.agent_id,
        target_type=s.target_type,
        target_name=s.target_name,
        endpoint=cfg.get("endpoint") if s.agent_id == "custom" else None,
        scan_mode=s.scan_mode,
        interval_days=s.interval_days,
        notify=s.notify,
        enabled=s.enabled,
        next_run_at=s.next_run_at,
        last_run_at=s.last_run_at,
        last_scan_id=s.last_scan_id,
        last_score=s.last_score,
        last_status=s.last_status,
        created_at=s.created_at,
    )


def _error(code: int, key: str, message: str) -> HTTPException:
    return HTTPException(status_code=code, detail={"code": key, "message": message})


async def _check_can_add(user: UserRecord, agent_id: str, config: dict[str, Any] | None, scan_mode: str) -> None:
    plan = get_plan(effective_plan_id(user))
    if scan_mode not in plan.allowed_modes:
        raise _error(
            status.HTTP_403_FORBIDDEN,
            "PLAN_UPGRADE_REQUIRED",
            f"{scan_mode.capitalize()} scans are not included in the {plan.name} plan.",
        )
    existing = await ScheduleRepository.list_for_user(user.id)
    key = target_key(agent_id, config)
    if any(target_key(s.agent_id, s.custom_target_config) == key for s in existing):
        raise _error(status.HTTP_409_CONFLICT, "ALREADY_SCHEDULED", "Weekly auto-scan is already on for this agent.")
    if len(existing) >= plan.max_schedules:
        raise _error(
            status.HTTP_403_FORBIDDEN,
            "SCHEDULE_LIMIT",
            f"Your {plan.name} plan includes weekly auto-scans for {plan.max_schedules} "
            f"agent{'' if plan.max_schedules == 1 else 's'}. Turn one off on your dashboard to add another.",
        )


@router.get("", response_model=ScheduleListResponse, summary="List my weekly auto-scans")
async def list_schedules(user: UserRecord = Depends(get_current_user)) -> ScheduleListResponse:
    plan = get_plan(effective_plan_id(user))
    items = await ScheduleRepository.list_for_user(user.id)
    return ScheduleListResponse(schedules=[_to_response(s) for s in items], limit=plan.max_schedules)


@router.post("", response_model=ScheduleResponse, status_code=status.HTTP_201_CREATED, summary="Turn on weekly auto-scan")
async def create_schedule(payload: ScheduleCreateRequest, user: UserRecord = Depends(get_current_user)) -> ScheduleResponse:
    enforce_rate_limit(scan_create_limiter, f"schedule:{user.id}", "You are doing that too quickly.")
    scan = payload.scan
    if scan.agent_id == "custom" and scan.custom_target:
        target_type = "custom"
        target_name = f"Custom AI Agent ({scan.custom_target.name})"
        config: dict[str, Any] | None = scan.custom_target.model_dump()
    else:
        target_type = "demo"
        target_name = f"DemoAgent ({scan.agent_id.capitalize()})"
        config = None
    await _check_can_add(user, scan.agent_id, config, scan.scan_mode)

    record = await ScheduleRepository.create(
        user_id=user.id,
        agent_id=scan.agent_id,
        target_type=target_type,
        target_name=target_name,
        custom_target_config=config,
        scan_mode=scan.scan_mode,
        categories=scan.categories,
        notify=payload.notify,
        interval_days=INTERVAL_DAYS,
        next_run_at=datetime.now(timezone.utc) + timedelta(days=INTERVAL_DAYS),
    )
    logger.info("User %s turned on auto-scan %s (%s)", user.id, record.id, target_type)
    return _to_response(record)


@router.post(
    "/from-scan/{scan_id}",
    response_model=ScheduleResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Turn on weekly auto-scan for the agent of an earlier scan",
)
async def create_schedule_from_scan(
    scan_id: str,
    payload: ScheduleFromScanRequest | None = None,
    user: UserRecord = Depends(get_current_user),
) -> ScheduleResponse:
    enforce_rate_limit(scan_create_limiter, f"schedule:{user.id}", "You are doing that too quickly.")
    scan = await ScanRepository.get_user_scan(scan_id, user.id)
    if scan is None:
        raise _error(status.HTTP_404_NOT_FOUND, "SCAN_NOT_FOUND", "Scan not found.")
    config = dict(scan.custom_target_config) if scan.custom_target_config else None
    if config and (config.get("auth_type") or "none") != "none":
        # Keys are deleted when a scan ends, so we can't reuse them.
        raise _error(
            status.HTTP_400_BAD_REQUEST,
            "NEEDS_CREDENTIALS",
            "This agent needs a key, and we delete keys after every scan. Start a new scan with the key and tick “Repeat every week”.",
        )
    await _check_can_add(user, scan.agent_id, config, scan.scan_mode)

    record = await ScheduleRepository.create(
        user_id=user.id,
        agent_id=scan.agent_id,
        target_type=scan.target_type or ("custom" if scan.agent_id == "custom" else "demo"),
        target_name=scan.target_name,
        custom_target_config=config,
        scan_mode=scan.scan_mode,
        categories=scan.categories,
        notify=(payload.notify if payload else "changes"),
        interval_days=INTERVAL_DAYS,
        next_run_at=datetime.now(timezone.utc) + timedelta(days=INTERVAL_DAYS),
        last_scan_id=scan.scan_id if scan.status == "completed" else None,
        last_score=round(scan.overall_score, 1) if scan.status == "completed" and scan.overall_score is not None else None,
    )
    return _to_response(record)


@router.patch("/{schedule_id}", response_model=ScheduleResponse, summary="Pause, resume or change alerts")
async def update_schedule(
    schedule_id: str, payload: ScheduleUpdateRequest, user: UserRecord = Depends(get_current_user)
) -> ScheduleResponse:
    current = await ScheduleRepository.get(schedule_id, user.id)
    if current is None:
        raise _error(status.HTTP_404_NOT_FOUND, "SCHEDULE_NOT_FOUND", "Auto-scan not found.")
    values: dict[str, Any] = {}
    if payload.notify is not None:
        values["notify"] = payload.notify
    if payload.enabled is not None:
        values["enabled"] = payload.enabled
        if payload.enabled and not current.enabled:
            # Resuming: next run a full interval from now, not a burst of missed runs.
            values["next_run_at"] = datetime.now(timezone.utc) + timedelta(days=current.interval_days or INTERVAL_DAYS)
            if current.last_status in ("disabled", "needs_credentials"):
                values["last_status"] = None
    updated = await ScheduleRepository.update(schedule_id, user.id, **values) if values else current
    if updated is None:
        raise _error(status.HTTP_404_NOT_FOUND, "SCHEDULE_NOT_FOUND", "Auto-scan not found.")
    return _to_response(updated)


@router.delete("/{schedule_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Turn off auto-scan and delete saved keys")
async def delete_schedule(schedule_id: str, user: UserRecord = Depends(get_current_user)) -> Response:
    if not await ScheduleRepository.delete(schedule_id, user.id):
        raise _error(status.HTTP_404_NOT_FOUND, "SCHEDULE_NOT_FOUND", "Auto-scan not found.")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/run-due", response_model=RunDueResponse, summary="Start auto-scans that are due")
async def trigger_due(request: Request) -> RunDueResponse:
    """Called on a timer (and safe for anyone to call): it only starts scans whose time has already come,
    and each run is claimed atomically, so extra calls never start extra scans."""
    enforce_rate_limit(schedule_trigger_limiter, f"run-due:{client_ip(request)}", "Too many requests.")
    queued = await run_due_schedules()
    worker = getattr(request.app.state, "worker", None)
    if queued and worker is not None:
        worker.wake()
    return RunDueResponse(queued=queued)
