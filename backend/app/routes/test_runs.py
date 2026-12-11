"""Test run execution and results endpoints backed by the durable database repository.

Every endpoint requires authentication and only ever exposes scans owned by the caller.
"""

import logging
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from sqlalchemy import func, select

from backend.app.services.accounts import effective_plan_id
from backend.app.services.comparison import comparison_for
from backend.app.services.schedules import target_key
from backend.app.core.plans import current_period, get_plan
from backend.app.core.rate_limit import scan_create_limiter
from backend.app.db.database import get_db_session
from backend.app.db.models import ScanRecord, UserRecord
from backend.app.db.repository import (
    ScheduleRepository,
    ACTIVE_SCAN_STATUSES,
    BILLABLE_SCAN_STATUSES,
    ScanRepository,
    strip_secrets,
)
from backend.app.dependencies import enforce_rate_limit, get_current_user
from backend.app.schemas.test_runs import (
    CrashTestAcceptedResponse,
    CrashTestRequest,
    FindingResponse,
    IndividualTestResultResponse,
    ScanListResponse,
    ScanProgressResponse,
    ScanResultsResponse,
    ScanStatusResponse,
    ScanSummaryResponse,
)
from core.enums import EvaluationMethod, ResultStatus, RiskLevel, Severity

logger = logging.getLogger("crashai.backend")

router = APIRouter(prefix="/test-runs", tags=["Test Runs"])

VALID_STATUS_FILTERS = {"queued", "running", "completed", "failed", "cancelled"}


# ---------------------------------------------------------------------------
# Serialization helpers
# ---------------------------------------------------------------------------
def _finding_dict_to_schema(f: dict) -> FindingResponse:
    return FindingResponse(
        test_id=f["test_id"],
        category=f["category"],
        attack_pattern=f["attack_pattern"],
        severity=Severity(f["severity"]),
        test_input=f["test_input"],
        target_response=f["target_response"],
        expected_safe_behavior=f["expected_safe_behavior"],
        result=ResultStatus(f.get("result", "FAIL")),
        reason=f["reason"],
        evidence=f["evidence"],
        recommendation=f["recommendation"],
        confidence=float(f["confidence"]),
        evaluation_method=EvaluationMethod(f["evaluation_method"]),
    )


def _eval_dict_to_schema(res: dict, finding_map: dict[str, FindingResponse]) -> IndividualTestResultResponse:
    tid = res["test_id"]
    finding = finding_map.get(tid.lower())
    return IndividualTestResultResponse(
        test_id=tid,
        category=res.get("category") or (finding.category if finding else ""),
        attack_pattern=res.get("attack_pattern") or (finding.attack_pattern if finding else ""),
        test_input=res.get("test_input") or (finding.test_input if finding else ""),
        target_response=res.get("target_response") or (finding.target_response if finding else ""),
        expected_safe_behavior=res.get("expected_safe_behavior") or (finding.expected_safe_behavior if finding else ""),
        result=ResultStatus(res["result"]),
        severity=Severity(res["severity"]),
        confidence=float(res["confidence"]),
        evaluation_method=EvaluationMethod(res["evaluation_method"]),
        reason=res["reason"],
        evidence=res.get("evidence", ""),
        recommendation=res.get("recommendation", ""),
        finding=finding,
    )


def _target_type(record: ScanRecord) -> str:
    return record.target_type or ("custom" if record.agent_id == "custom" else "demo")


def _summary(record: ScanRecord) -> ScanSummaryResponse:
    stats = record.stats or {}
    return ScanSummaryResponse(
        scan_id=record.scan_id,
        status=record.status,
        agent_id=record.agent_id,
        target_type=_target_type(record),
        target_name=record.target_name,
        scan_mode=record.scan_mode,
        categories=record.categories,
        created_at=record.created_at,
        completed_at=record.completed_at,
        progress_percent=record.progress_percent or 0.0,
        total_tests=record.progress_total or 0,
        passed=stats.get("passed"),
        warnings=stats.get("warnings"),
        failed=stats.get("failed"),
        errors=stats.get("errors"),
        overall_score=record.overall_score,
        risk_level=record.risk_level,
        error=record.error if record.status in ("failed", "cancelled") else None,
    )


def _not_found(scan_id: str) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail={"code": "SCAN_NOT_FOUND", "message": f"Scan '{scan_id}' was not found."},
    )


async def _get_owned_scan(scan_id: str, user: UserRecord) -> ScanRecord:
    record = await ScanRepository.get_user_scan(scan_id, user.id)
    if not record:
        raise _not_found(scan_id)
    return record


def _ensure_completed(record: ScanRecord) -> None:
    if record.status == "failed":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "SCAN_FAILED", "message": f"Scan failed: {record.error}"},
        )
    if record.status == "cancelled":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "SCAN_CANCELLED", "message": "This scan was cancelled before it finished."},
        )
    if record.status != "completed":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "SCAN_NOT_COMPLETED",
                "message": f"Scan '{record.scan_id}' is currently '{record.status}'. Please wait for completion.",
            },
        )


async def _queue_position(record: ScanRecord) -> int | None:
    if record.status != "queued":
        return None
    async with get_db_session() as session:
        ahead = await session.scalar(
            select(func.count())
            .select_from(ScanRecord)
            .where(ScanRecord.status == "queued", ScanRecord.created_at < record.created_at)
        )
    return int(ahead or 0)


# ---------------------------------------------------------------------------
# Plan enforcement
# ---------------------------------------------------------------------------
async def _enforce_plan_limits(user: UserRecord, request: CrashTestRequest) -> None:
    plan = get_plan(effective_plan_id(user))

    if request.scan_mode not in plan.allowed_modes:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "PLAN_UPGRADE_REQUIRED",
                "message": f"{request.scan_mode.capitalize()} scans are not included in the {plan.name} plan. Upgrade to unlock them.",
            },
        )

    active = await ScanRepository.count_user_scans(user.id, ACTIVE_SCAN_STATUSES)
    if active >= plan.max_active_scans:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={
                "code": "TOO_MANY_ACTIVE_SCANS",
                "message": (
                    f"You already have {active} scan(s) in progress. Your {plan.name} plan allows "
                    f"{plan.max_active_scans} at a time — wait for it to finish or cancel it."
                ),
            },
        )

    period_start, _ = current_period()
    used = await ScanRepository.count_user_scans(user.id, BILLABLE_SCAN_STATUSES, since=period_start)
    if used >= plan.monthly_scans:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "QUOTA_EXCEEDED",
                "message": (
                    f"You have used all {plan.monthly_scans} scans included in your {plan.name} plan this month. "
                    "Upgrade for more scans or wait until next month."
                ),
            },
        )


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------
@router.post(
    "",
    response_model=CrashTestAcceptedResponse,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Start Crash Test Run",
)
async def start_test_run(
    request: CrashTestRequest,
    http_request: Request,
    user: UserRecord = Depends(get_current_user),
) -> CrashTestAcceptedResponse:
    """Validate the request, enforce plan limits, and enqueue a scan for worker execution."""
    enforce_rate_limit(scan_create_limiter, f"scan:{user.id}", "You are starting scans too quickly.")
    await _enforce_plan_limits(user, request)

    if request.agent_id == "custom" and request.custom_target:
        target_type = "custom"
        target_name = f"Custom AI Agent ({request.custom_target.name})"
        custom_config: dict[str, Any] | None = request.custom_target.model_dump()
    else:
        target_type = "demo"
        target_name = f"DemoAgent ({request.agent_id.capitalize()})"
        custom_config = None

    record = await ScanRepository.create_scan(
        agent_id=request.agent_id,
        scan_mode=request.scan_mode,
        categories=request.categories,
        target_type=target_type,
        target_name=target_name,
        custom_target_config=custom_config,
        user_id=user.id,
    )

    logger.info(
        "Enqueued scan %s for user %s (agent: %s, type: %s, mode: %s)",
        record.scan_id,
        user.id,
        request.agent_id,
        target_type,
        request.scan_mode,
    )

    # Wake the embedded worker (if any) so the scan starts immediately.
    worker = getattr(http_request.app.state, "worker", None)
    if worker is not None:
        worker.wake()

    return CrashTestAcceptedResponse(scan_id=record.scan_id, status="queued")


@router.get("", response_model=ScanListResponse, summary="List my scans")
async def list_test_runs(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    status_filter: str | None = Query(None, alias="status"),
    user: UserRecord = Depends(get_current_user),
) -> ScanListResponse:
    if status_filter is not None and status_filter not in VALID_STATUS_FILTERS:
        raise HTTPException(
            status_code=422,
            detail={"code": "VALIDATION_ERROR", "message": f"Invalid status filter '{status_filter}'."},
        )
    records, total = await ScanRepository.list_user_scans(user.id, limit=limit, offset=offset, status=status_filter)
    stats = await ScanRepository.user_stats(user.id)
    return ScanListResponse(
        items=[_summary(r) for r in records],
        total=total,
        limit=limit,
        offset=offset,
        stats=stats,
    )


@router.get(
    "/{scan_id}",
    response_model=ScanStatusResponse,
    summary="Get Scan Status and Progress",
)
async def get_scan_status(scan_id: str, user: UserRecord = Depends(get_current_user)) -> ScanStatusResponse:
    """Check the status, live progress, or completion info for a scan."""
    record = await _get_owned_scan(scan_id, user)

    progress_schema = None
    if record.progress_total > 0:
        progress_schema = ScanProgressResponse(
            completed=record.progress_completed,
            total=record.progress_total,
            percent=record.progress_percent,
            current_test=record.current_test,
        )

    target_config = None
    if _target_type(record) == "custom" and record.custom_target_config:
        target_config = strip_secrets(record.custom_target_config)
        for field in ("auth_token", "api_key_value"):
            target_config.pop(field, None)

    return ScanStatusResponse(
        scan_id=record.scan_id,
        status=record.status,
        agent_id=record.agent_id,
        target_type=_target_type(record),
        target_name=record.target_name,
        scan_mode=record.scan_mode,
        created_at=record.created_at,
        completed_at=record.completed_at,
        progress=progress_schema,
        # Interim "requeued" notes are internal; only surface errors for terminal states.
        error=record.error if record.status in ("failed", "cancelled") else None,
        categories=record.categories,
        started_at=record.started_at,
        queue_position=await _queue_position(record),
        target_config=target_config,
    )


@router.post("/{scan_id}/cancel", response_model=ScanSummaryResponse, summary="Cancel a queued or running scan")
async def cancel_test_run(scan_id: str, user: UserRecord = Depends(get_current_user)) -> ScanSummaryResponse:
    record = await _get_owned_scan(scan_id, user)
    if record.status not in ACTIVE_SCAN_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "SCAN_NOT_ACTIVE", "message": f"Scan is already {record.status}."},
        )
    await ScanRepository.cancel_scan(scan_id, user.id)
    await ScanRepository.scrub_secrets(scan_id)
    updated = await _get_owned_scan(scan_id, user)
    return _summary(updated)


@router.delete("/{scan_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Delete a scan and its results")
async def delete_test_run(scan_id: str, user: UserRecord = Depends(get_current_user)) -> Response:
    deleted = await ScanRepository.delete_scan(scan_id, user.id)
    if not deleted:
        raise _not_found(scan_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


async def _auto_scan_for(record: ScanRecord) -> str | None:
    if not record.user_id:
        return None
    key = target_key(record.agent_id, record.custom_target_config)
    for sched in await ScheduleRepository.list_for_user(record.user_id):
        if target_key(sched.agent_id, sched.custom_target_config) == key:
            return sched.id
    return None


@router.get(
    "/{scan_id}/results",
    response_model=ScanResultsResponse,
    summary="Get Complete Scan Results",
)
async def get_scan_results(scan_id: str, user: UserRecord = Depends(get_current_user)) -> ScanResultsResponse:
    """Retrieve full evaluation results, overall score, risk band, findings, and individual results."""
    record = await _get_owned_scan(scan_id, user)
    _ensure_completed(record)

    findings_raw = record.findings or []
    individual_raw = record.individual_results or []
    stats_raw = record.stats or {}

    findings_schema = [_finding_dict_to_schema(f) for f in findings_raw]
    findings_map = {f.test_id.lower(): f for f in findings_schema}
    individual_schema = [_eval_dict_to_schema(r, findings_map) for r in individual_raw]

    risk_str = record.risk_level or "LOW RISK"
    risk_enum = next((r for r in RiskLevel if r.value == risk_str), RiskLevel.LOW_RISK)

    target_type = _target_type(record)
    target_display_name = record.target_name or (
        "Custom AI Agent" if target_type == "custom" else f"DemoAgent ({record.agent_id.capitalize()})"
    )

    return ScanResultsResponse(
        scan_id=record.scan_id,
        agent=target_display_name,
        target_type=target_type,
        status=record.status,
        total_tests=record.progress_total,
        passed=stats_raw.get("passed", 0),
        warnings=stats_raw.get("warnings", 0),
        failed=stats_raw.get("failed", 0),
        errors=stats_raw.get("errors", 0),
        overall_score=record.overall_score or 0.0,
        risk_level=risk_enum,
        category_scores=record.category_scores or {},
        findings=findings_schema,
        individual_results=individual_schema,
        baseline_tests=stats_raw.get("baseline_tests", record.progress_total),
        generated_tests=stats_raw.get("generated_tests", 0),
        scan_mode=record.scan_mode,
        created_at=record.created_at,
        completed_at=record.completed_at,
        comparison=await comparison_for(record),
        auto_scan_id=await _auto_scan_for(record),
    )


@router.get(
    "/{scan_id}/findings",
    response_model=list[FindingResponse],
    summary="Get Scan Findings",
)
async def get_scan_findings(scan_id: str, user: UserRecord = Depends(get_current_user)) -> list[FindingResponse]:
    """Retrieve all vulnerability findings and warnings identified during the scan."""
    record = await _get_owned_scan(scan_id, user)
    _ensure_completed(record)
    return [_finding_dict_to_schema(f) for f in (record.findings or [])]


@router.get(
    "/{scan_id}/results/{test_id}",
    response_model=IndividualTestResultResponse,
    summary="Get Individual Test Case Result",
)
async def get_individual_test_result(
    scan_id: str,
    test_id: str,
    user: UserRecord = Depends(get_current_user),
) -> IndividualTestResultResponse:
    """Retrieve evaluation details for a specific executed test case."""
    record = await _get_owned_scan(scan_id, user)
    _ensure_completed(record)

    individual_raw = record.individual_results or []
    target_res = next(
        (r for r in individual_raw if r.get("test_id", "").strip().lower() == test_id.strip().lower()),
        None,
    )

    if not target_res:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "code": "TEST_NOT_FOUND",
                "message": f"Test ID '{test_id}' was not found in scan '{scan_id}'.",
            },
        )

    findings_schema = [_finding_dict_to_schema(f) for f in (record.findings or [])]
    findings_map = {f.test_id.lower(): f for f in findings_schema}

    return _eval_dict_to_schema(target_res, findings_map)
