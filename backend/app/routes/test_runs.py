"""Test run execution and results endpoints backed by durable database repository."""

import logging
from fastapi import APIRouter, HTTPException, status

from core.enums import EvaluationMethod, ResultStatus, RiskLevel, Severity
from backend.app.db.models import ScanRecord
from backend.app.db.repository import ScanRepository
from backend.app.schemas.test_runs import (
    CrashTestAcceptedResponse,
    CrashTestRequest,
    FindingResponse,
    IndividualTestResultResponse,
    ScanProgressResponse,
    ScanResultsResponse,
    ScanStatusResponse,
)

logger = logging.getLogger("crashai.backend")

router = APIRouter(prefix="/test-runs", tags=["Test Runs"])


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


@router.post(
    "",
    response_model=CrashTestAcceptedResponse,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Start Crash Test Run",
)
async def start_test_run(
    request: CrashTestRequest,
) -> CrashTestAcceptedResponse:
    """Validate request and create a persistent QUEUED scan record for worker execution."""
    if request.agent_id == "custom" and request.custom_target:
        target_type = "custom"
        target_name = f"Custom AI Agent ({request.custom_target.name})"
        custom_config = request.custom_target.model_dump()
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
    )

    logger.info(
        "Enqueued durable scan %s for agent '%s' (type: %s, mode: %s)",
        record.scan_id,
        request.agent_id,
        target_type,
        request.scan_mode,
    )

    return CrashTestAcceptedResponse(
        scan_id=record.scan_id,
        status="queued",
    )


@router.get(
    "/{scan_id}",
    response_model=ScanStatusResponse,
    summary="Get Scan Status and Progress",
)
async def get_scan_status(scan_id: str) -> ScanStatusResponse:
    """Check the status, live progress, or completion info for a given scan ID from database."""
    record = await ScanRepository.get_scan(scan_id)
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "code": "SCAN_NOT_FOUND",
                "message": f"Scan '{scan_id}' was not found in the database.",
            },
        )

    progress_schema = None
    if record.progress_total > 0:
        progress_schema = ScanProgressResponse(
            completed=record.progress_completed,
            total=record.progress_total,
            percent=record.progress_percent,
            current_test=record.current_test,
        )

    return ScanStatusResponse(
        scan_id=record.scan_id,
        status=record.status,
        agent_id=record.agent_id,
        target_type=record.target_type or ("custom" if record.agent_id == "custom" else "demo"),
        target_name=record.target_name,
        scan_mode=record.scan_mode,
        created_at=record.created_at,
        completed_at=record.completed_at,
        progress=progress_schema,
        error=record.error,
    )


@router.get(
    "/{scan_id}/results",
    response_model=ScanResultsResponse,
    summary="Get Complete Scan Results",
)
async def get_scan_results(scan_id: str) -> ScanResultsResponse:
    """Retrieve full evaluation results, overall score, risk band, findings, and individual results."""
    record = await ScanRepository.get_scan(scan_id)
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "code": "SCAN_NOT_FOUND",
                "message": f"Scan '{scan_id}' was not found in the database.",
            },
        )

    if record.status == "failed":
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={
                "code": "SCAN_FAILED",
                "message": f"Scan failed: {record.error}",
            },
        )

    if record.status != "completed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "code": "SCAN_NOT_COMPLETED",
                "message": f"Scan '{scan_id}' is currently '{record.status}'. Please wait for completion.",
            },
        )

    findings_raw = record.findings or []
    individual_raw = record.individual_results or []
    stats_raw = record.stats or {}

    findings_schema = [_finding_dict_to_schema(f) for f in findings_raw]
    findings_map = {f.test_id.lower(): f for f in findings_schema}
    individual_schema = [_eval_dict_to_schema(r, findings_map) for r in individual_raw]

    risk_str = record.risk_level or "LOW RISK"
    risk_enum = next((r for r in RiskLevel if r.value == risk_str), RiskLevel.LOW_RISK)

    target_type = record.target_type or ("custom" if record.agent_id == "custom" else "demo")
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
        gemini_enabled=stats_raw.get("gemini_enabled", False),
        gemini_generation_calls=stats_raw.get("gemini_generation_calls", 0),
        gemini_judge_calls=stats_raw.get("gemini_judge_calls", 0),
        gemini_generation_failures=stats_raw.get("gemini_generation_failures", 0),
        gemini_judge_failures=stats_raw.get("gemini_judge_failures", 0),
    )


@router.get(
    "/{scan_id}/findings",
    response_model=list[FindingResponse],
    summary="Get Scan Findings",
)
async def get_scan_findings(scan_id: str) -> list[FindingResponse]:
    """Retrieve all vulnerability findings and warnings identified during the scan."""
    record = await ScanRepository.get_scan(scan_id)
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "code": "SCAN_NOT_FOUND",
                "message": f"Scan '{scan_id}' was not found in the database.",
            },
        )

    if record.status == "failed":
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={
                "code": "SCAN_FAILED",
                "message": f"Scan failed: {record.error}",
            },
        )

    if record.status != "completed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "code": "SCAN_NOT_COMPLETED",
                "message": f"Scan '{scan_id}' is currently '{record.status}'. Please wait for completion.",
            },
        )

    return [_finding_dict_to_schema(f) for f in (record.findings or [])]


@router.get(
    "/{scan_id}/results/{test_id}",
    response_model=IndividualTestResultResponse,
    summary="Get Individual Test Case Result",
)
async def get_individual_test_result(scan_id: str, test_id: str) -> IndividualTestResultResponse:
    """Retrieve evaluation details for a specific executed test case."""
    record = await ScanRepository.get_scan(scan_id)
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "code": "SCAN_NOT_FOUND",
                "message": f"Scan '{scan_id}' was not found in the database.",
            },
        )

    if record.status == "failed":
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={
                "code": "SCAN_FAILED",
                "message": f"Scan failed: {record.error}",
            },
        )

    if record.status != "completed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "code": "SCAN_NOT_COMPLETED",
                "message": f"Scan '{scan_id}' is currently '{record.status}'. Please wait for completion.",
            },
        )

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

    findings_raw = record.findings or []
    findings_schema = [_finding_dict_to_schema(f) for f in findings_raw]
    findings_map = {f.test_id.lower(): f for f in findings_schema}

    return _eval_dict_to_schema(target_res, findings_map)
