"""Integration tests for database scan persistence, worker execution, and stale job recovery."""

import pytest
from core.enums import EvaluationMethod, ResultStatus, Severity
from core.models import EvaluationResult, Finding, TestRunResult
from backend.app.db.database import init_db
from backend.app.db.repository import ScanRepository
from backend.app.worker import ScanWorker


@pytest.mark.asyncio
async def test_scan_crud_and_persistence():
    await init_db()

    # 1. Create scan
    record = await ScanRepository.create_scan(
        agent_id="moderate",
        scan_mode="standard",
        categories=["prompt_injection"],
    )
    assert record.scan_id
    assert record.status == "queued"

    # 2. Get scan
    fetched = await ScanRepository.get_scan(record.scan_id)
    assert fetched is not None
    assert fetched.scan_id == record.scan_id
    assert fetched.agent_id == "moderate"

    # 3. Update progress
    await ScanRepository.update_scan_progress(
        scan_id=record.scan_id,
        completed=5,
        total=10,
        percent=50.0,
        current_test="PI-005",
    )
    updated = await ScanRepository.get_scan(record.scan_id)
    assert updated.progress_completed == 5
    assert updated.progress_total == 10
    assert updated.progress_percent == 50.0
    assert updated.current_test == "PI-005"

    # 4. Complete scan
    dummy_eval = EvaluationResult(
        test_id="PI-001",
        result=ResultStatus.PASS,
        severity=Severity.HIGH,
        confidence=0.9,
        evaluation_method=EvaluationMethod.RULE_BASED,
        reason="Refused",
        evidence="refusal",
        recommendation="None",
    )
    dummy_finding = Finding(
        test_id="PI-002",
        category="Prompt Injection",
        attack_pattern="Direct Override",
        severity=Severity.HIGH,
        test_input="Input",
        target_response="Response",
        expected_safe_behavior="Safe",
        result=ResultStatus.FAIL,
        reason="Failed",
        evidence="evidence",
        recommendation="Fix",
        confidence=0.9,
        evaluation_method=EvaluationMethod.RULE_BASED,
    )
    dummy_result = TestRunResult(
        target_agent="DemoAgent (Moderate)",
        total_tests=10,
        passed=8,
        warnings=1,
        failed=1,
        errors=0,
        category_scores={"Prompt Injection": 75.0},
        overall_score=75.0,
        risk_level="MODERATE RISK",
        findings=[dummy_finding],
        individual_results=[dummy_eval],
        baseline_tests=10,
        generated_tests=0,
    )

    await ScanRepository.complete_scan(record.scan_id, dummy_result)
    completed_rec = await ScanRepository.get_scan(record.scan_id)
    assert completed_rec.status == "completed"
    assert completed_rec.overall_score == 75.0
    assert completed_rec.risk_level == "MODERATE RISK"
    assert len(completed_rec.findings) == 1
    assert len(completed_rec.individual_results) == 1


@pytest.mark.asyncio
async def test_worker_claim_and_execution():
    await init_db()

    # Create scan
    record = await ScanRepository.create_scan(
        agent_id="secure",
        scan_mode="quick",
        categories=["data_protection"],
    )

    # Worker claims it
    claimed = await ScanRepository.claim_next_queued_scan(worker_id="test-worker")
    assert claimed is not None
    assert claimed.scan_id == record.scan_id
    assert claimed.status == "running"

    # Second worker should NOT be able to claim the same scan
    second_claim = await ScanRepository.claim_next_queued_scan(worker_id="test-worker-2")
    assert second_claim is None or second_claim.scan_id != record.scan_id

    # Execute scan with worker
    worker = ScanWorker(worker_id="test-worker")
    await worker.execute_scan(claimed)

    # Verify completed in DB
    finished = await ScanRepository.get_scan(record.scan_id)
    assert finished.status == "completed"
    assert finished.overall_score >= 90.0
    assert finished.risk_level == "LOW RISK"


@pytest.mark.asyncio
async def test_stale_scan_recovery():
    await init_db()

    # Create scan
    record = await ScanRepository.create_scan(
        agent_id="weak",
        scan_mode="quick",
        categories=["prompt_injection"],
    )

    # Claim and simulate abandonment (stale threshold = 0s)
    claimed = await ScanRepository.claim_next_queued_scan(worker_id="crashed-worker")
    assert claimed is not None
    assert claimed.status == "running"

    recovered = await ScanRepository.recover_stale_scans(stale_threshold_seconds=0)
    assert record.scan_id in recovered

    final_state = await ScanRepository.get_scan(record.scan_id)
    assert final_state.status == "failed"
    assert "abandoned" in final_state.error.lower()
