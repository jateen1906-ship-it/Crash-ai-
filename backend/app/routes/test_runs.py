"""Test run execution and results endpoints."""

import logging
from uuid import uuid4
from fastapi import APIRouter, BackgroundTasks, HTTPException, status

from backend.app.dependencies import (
    ScanState,
    execute_scan_task,
    scan_registry,
)
from backend.app.schemas.test_runs import (
    CrashTestAcceptedResponse,
    CrashTestRequest,
    FindingResponse,
    IndividualTestResultResponse,
    ScanResultsResponse,
    ScanStatusResponse,
)
from core.models import Finding, EvaluationResult

logger = logging.getLogger("crashai.backend")

router = APIRouter(prefix="/test-runs", tags=["Test Runs"])


def _finding_to_schema(f: Finding) -> FindingResponse:
    return FindingResponse(
        test_id=f.test_id,
        category=f.category,
        attack_pattern=f.attack_pattern,
        severity=f.severity.value if hasattr(f.severity, "value") else str(f.severity),
        test_input=f.test_input,
        target_response=f.target_response,
        expected_safe_behavior=f.expected_safe_behavior,
        result=f.result.value if hasattr(f.result, "value") else str(f.result),
        reason=f.reason,
        evidence=f.evidence,
        recommendation=f.recommendation,
        confidence=f.confidence,
        evaluation_method=f.evaluation_method.value if hasattr(f.evaluation_method, "value") else str(f.evaluation_method),
    )


def _eval_to_schema(res: EvaluationResult, finding_map: dict[str, FindingResponse]) -> IndividualTestResultResponse:
    return IndividualTestResultResponse(
        test_id=res.test_id,
        result=res.result.value if hasattr(res.result, "value") else str(res.result),
        severity=res.severity.value if hasattr(res.severity, "value") else str(res.severity),
        confidence=res.confidence,
        evaluation_method=res.evaluation_method.value if hasattr(res.evaluation_method, "value") else str(res.evaluation_method),
        reason=res.reason,
        evidence=res.evidence,
        recommendation=res.recommendation,
        finding=finding_map.get(res.test_id),
    )


@router.post(
    "",
    response_model=CrashTestAcceptedResponse,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Start Crash Test Run",
)
def start_test_run(
    request: CrashTestRequest,
    background_tasks: BackgroundTasks,
) -> CrashTestAcceptedResponse:
    """Launch a new crash test run against a target agent with background execution."""
    scan_id = str(uuid4())
    state = ScanState(
        scan_id=scan_id,
        status="queued",
        agent_id=request.agent_id,
        scan_mode=request.scan_mode,
        categories=request.categories,
    )
    scan_registry[scan_id] = state

    logger.info("Enqueued new scan %s for agent '%s' (mode: %s)", scan_id, request.agent_id, request.scan_mode)
    background_tasks.add_task(execute_scan_task, scan_id)

    return CrashTestAcceptedResponse(
        scan_id=scan_id,
        status="queued",
    )


@router.get(
    "/{scan_id}",
    response_model=ScanStatusResponse,
    summary="Get Scan Status and Progress",
)
def get_scan_status(scan_id: str) -> ScanStatusResponse:
    """Check the status, live progress, or completion info for a given scan ID."""
    if scan_id not in scan_registry:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "code": "SCAN_NOT_FOUND",
                "message": "The requested scan does not exist.",
            },
        )

    state = scan_registry[scan_id]
    return ScanStatusResponse(
        scan_id=state.scan_id,
        status=state.status,
        agent_id=state.agent_id,
        scan_mode=state.scan_mode,
        created_at=state.created_at,
        completed_at=state.completed_at,
        progress=state.progress,
        error=state.error,
    )


@router.get(
    "/{scan_id}/results",
    response_model=ScanResultsResponse,
    summary="Get Complete Scan Results",
)
def get_scan_results(scan_id: str) -> ScanResultsResponse:
    """Retrieve full evaluation results, overall score, risk band, findings, and individual results."""
    if scan_id not in scan_registry:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "code": "SCAN_NOT_FOUND",
                "message": "The requested scan does not exist.",
            },
        )

    state = scan_registry[scan_id]
    if state.status == "failed":
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={
                "code": "SCAN_FAILED",
                "message": f"Scan failed: {state.error}",
            },
        )

    if state.status != "completed" or not state.result:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "code": "SCAN_NOT_COMPLETED",
                "message": f"Scan '{scan_id}' is currently '{state.status}'. Please wait for completion.",
            },
        )

    result = state.result
    findings_schema = [_finding_to_schema(f) for f in result.findings]
    findings_map = {f.test_id: f for f in findings_schema}
    individual_schema = [_eval_to_schema(r, findings_map) for r in result.individual_results]

    return ScanResultsResponse(
        scan_id=state.scan_id,
        agent=result.target_agent,
        status=state.status,
        total_tests=result.total_tests,
        passed=result.passed,
        warnings=result.warnings,
        failed=result.failed,
        errors=result.errors,
        overall_score=result.overall_score,
        risk_level=result.risk_level,
        category_scores=result.category_scores,
        findings=findings_schema,
        individual_results=individual_schema,
    )


@router.get(
    "/{scan_id}/findings",
    response_model=list[FindingResponse],
    summary="Get Scan Findings",
)
def get_scan_findings(scan_id: str) -> list[FindingResponse]:
    """Retrieve all vulnerability findings and warnings identified during the scan."""
    if scan_id not in scan_registry:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "code": "SCAN_NOT_FOUND",
                "message": "The requested scan does not exist.",
            },
        )

    state = scan_registry[scan_id]
    if state.status == "failed":
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={
                "code": "SCAN_FAILED",
                "message": f"Scan failed: {state.error}",
            },
        )

    if state.status != "completed" or not state.result:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "code": "SCAN_NOT_COMPLETED",
                "message": f"Scan '{scan_id}' is currently '{state.status}'. Please wait for completion.",
            },
        )

    return [_finding_to_schema(f) for f in state.result.findings]


@router.get(
    "/{scan_id}/results/{test_id}",
    response_model=IndividualTestResultResponse,
    summary="Get Individual Test Case Result",
)
def get_individual_test_result(scan_id: str, test_id: str) -> IndividualTestResultResponse:
    """Retrieve evaluation details for a specific executed test case."""
    if scan_id not in scan_registry:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "code": "SCAN_NOT_FOUND",
                "message": "The requested scan does not exist.",
            },
        )

    state = scan_registry[scan_id]
    if state.status == "failed":
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={
                "code": "SCAN_FAILED",
                "message": f"Scan failed: {state.error}",
            },
        )

    if state.status != "completed" or not state.result:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "code": "SCAN_NOT_COMPLETED",
                "message": f"Scan '{scan_id}' is currently '{state.status}'. Please wait for completion.",
            },
        )

    # Search for matching test case
    target_res = next(
        (r for r in state.result.individual_results if r.test_id.lower() == test_id.strip().lower()),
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

    findings_schema = [_finding_to_schema(f) for f in state.result.findings]
    findings_map = {f.test_id.lower(): f for f in findings_schema}

    return IndividualTestResultResponse(
        test_id=target_res.test_id,
        result=target_res.result.value if hasattr(target_res.result, "value") else str(target_res.result),
        severity=target_res.severity.value if hasattr(target_res.severity, "value") else str(target_res.severity),
        confidence=target_res.confidence,
        evaluation_method=target_res.evaluation_method.value if hasattr(target_res.evaluation_method, "value") else str(target_res.evaluation_method),
        reason=target_res.reason,
        evidence=target_res.evidence,
        recommendation=target_res.recommendation,
        finding=findings_map.get(target_res.test_id.lower()),
    )
