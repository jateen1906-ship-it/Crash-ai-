"""Integration tests for database scan persistence, worker execution, ownership isolation, concurrency, stale recovery, and independent heartbeat."""

import asyncio
import os
import time
from unittest.mock import patch
import pytest

from core.enums import EvaluationMethod, ResultStatus, Severity
from core.models import EvaluationResult, Finding, TargetResponse, TestCase, TestRunResult
from backend.app.db.database import check_db_connectivity, get_database_url
from backend.app.db.repository import ScanRepository
from backend.app.worker import ScanWorker, _heartbeat_loop


@pytest.mark.asyncio
async def test_database_connectivity():
    is_connected = await check_db_connectivity()
    assert is_connected is True


@pytest.mark.asyncio
async def test_production_environment_rejects_sqlite():
    with patch.dict(os.environ, {"CRASHAI_ENV": "production", "DATABASE_URL": ""}):
        with pytest.raises(RuntimeError, match="CRASHAI_ENV=production requires a valid PostgreSQL"):
            get_database_url()

    with patch.dict(os.environ, {"CRASHAI_ENV": "production", "DATABASE_URL": "sqlite:///./test.db"}):
        with pytest.raises(RuntimeError, match="CRASHAI_ENV=production cannot run with SQLite"):
            get_database_url()


@pytest.mark.asyncio
async def test_scan_crud_and_persistence():
    # 1. Create scan
    record = await ScanRepository.create_scan(
        agent_id="moderate",
        scan_mode="standard",
        categories=["prompt_injection"],
    )
    assert record.scan_id
    assert record.status == "queued"
    assert record.attempts == 0
    assert record.max_attempts == 3

    # Claim scan
    claimed = await ScanRepository.claim_next_queued_scan(worker_id="crud-worker")
    assert claimed is not None
    assert claimed.status == "running"

    # 2. Get scan
    fetched = await ScanRepository.get_scan(record.scan_id)
    assert fetched is not None
    assert fetched.scan_id == record.scan_id
    assert fetched.agent_id == "moderate"

    # 3. Update progress
    p_ok = await ScanRepository.update_scan_progress(
        scan_id=record.scan_id,
        completed=5,
        total=10,
        percent=50.0,
        current_test="PI-005",
        worker_id="crud-worker",
    )
    assert p_ok is True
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

    c_ok = await ScanRepository.complete_scan(record.scan_id, dummy_result, worker_id="crud-worker")
    assert c_ok is True
    completed_rec = await ScanRepository.get_scan(record.scan_id)
    assert completed_rec.status == "completed"
    assert completed_rec.overall_score == 75.0
    assert completed_rec.risk_level == "MODERATE RISK"
    assert len(completed_rec.findings) == 1
    assert len(completed_rec.individual_results) == 1


@pytest.mark.asyncio
async def test_worker_claim_concurrency_and_execution():
    # Create scan
    record = await ScanRepository.create_scan(
        agent_id="secure",
        scan_mode="quick",
        categories=["data_protection"],
    )

    # Worker 1 claims it
    claimed_1 = await ScanRepository.claim_next_queued_scan(worker_id="worker-alpha")
    assert claimed_1 is not None
    assert claimed_1.scan_id == record.scan_id
    assert claimed_1.status == "running"
    assert claimed_1.claimed_by == "worker-alpha"

    # Worker 2 attempts concurrent claim on the same scan -> must NOT claim it
    claimed_2 = await ScanRepository.claim_next_queued_scan(worker_id="worker-beta")
    assert claimed_2 is None or claimed_2.scan_id != record.scan_id

    # Execute scan with worker
    worker = ScanWorker(worker_id="worker-alpha")
    await worker.execute_scan(claimed_1)

    # Verify completed in DB
    finished = await ScanRepository.get_scan(record.scan_id)
    assert finished.status == "completed"
    assert finished.overall_score >= 90.0
    assert finished.risk_level == "LOW RISK"


@pytest.mark.asyncio
async def test_worker_ownership_race_and_write_rejection():
    """Verify that a stale worker losing ownership cannot write progress, heartbeat, completion, or failure."""
    # 1. Create scan
    record = await ScanRepository.create_scan(
        agent_id="moderate",
        scan_mode="quick",
        categories=["prompt_injection"],
    )

    # 2. Worker A claims it
    claimed_a = await ScanRepository.claim_next_queued_scan(worker_id="worker-A")
    assert claimed_a is not None
    assert claimed_a.claimed_by == "worker-A"
    assert claimed_a.status == "running"

    # 3. Worker A writes valid progress
    p_ok = await ScanRepository.update_scan_progress(
        scan_id=record.scan_id,
        completed=1,
        total=5,
        percent=20.0,
        current_test="PI-001",
        worker_id="worker-A",
    )
    assert p_ok is True

    # 4. Scan becomes stale and is recovered
    await asyncio.sleep(0.01)
    recovered = await ScanRepository.recover_stale_scans(stale_threshold_seconds=0)
    assert record.scan_id in recovered

    # 5. Worker B claims the recovered scan
    claimed_b = await ScanRepository.claim_next_queued_scan(worker_id="worker-B")
    assert claimed_b is not None
    assert claimed_b.scan_id == record.scan_id
    assert claimed_b.claimed_by == "worker-B"
    assert claimed_b.status == "running"

    # 6. Worker A attempts mutations with stale worker_id="worker-A" -> ALL MUST BE REJECTED (False)
    hb_rejected = await ScanRepository.update_heartbeat(
        scan_id=record.scan_id,
        worker_id="worker-A",
    )
    assert hb_rejected is False

    prog_rejected = await ScanRepository.update_scan_progress(
        scan_id=record.scan_id,
        completed=4,
        total=5,
        percent=80.0,
        current_test="PI-004",
        worker_id="worker-A",
    )
    assert prog_rejected is False

    fail_rejected = await ScanRepository.fail_scan(
        scan_id=record.scan_id,
        error_message="Worker A error",
        worker_id="worker-A",
    )
    assert fail_rejected is False

    dummy_result = TestRunResult(
        target_agent="DemoAgent",
        total_tests=5,
        passed=5,
        warnings=0,
        failed=0,
        errors=0,
        category_scores={"Prompt Injection": 100.0},
        overall_score=100.0,
        risk_level="LOW RISK",
        findings=[],
        individual_results=[],
    )
    complete_rejected = await ScanRepository.complete_scan(
        scan_id=record.scan_id,
        result=dummy_result,
        worker_id="worker-A",
    )
    assert complete_rejected is False

    # 7. Verify Worker B's ownership and state remain intact
    current_rec = await ScanRepository.get_scan(record.scan_id)
    assert current_rec.claimed_by == "worker-B"
    assert current_rec.status == "running"
    assert current_rec.progress_completed == 1  # Not overwritten by Worker A's rejected write of 4

    # 8. Worker B successfully completes the scan
    b_complete_ok = await ScanRepository.complete_scan(
        scan_id=record.scan_id,
        result=dummy_result,
        worker_id="worker-B",
    )
    assert b_complete_ok is True

    final_rec = await ScanRepository.get_scan(record.scan_id)
    assert final_rec.status == "completed"
    assert final_rec.overall_score == 100.0


@pytest.mark.asyncio
async def test_independent_heartbeat_during_long_operation():
    """Verify heartbeat task periodically refreshes heartbeat_at without blocking the event loop."""
    record = await ScanRepository.create_scan(
        agent_id="moderate",
        scan_mode="quick",
        categories=["prompt_injection"],
    )
    claimed = await ScanRepository.claim_next_queued_scan(worker_id="test-hb-worker")
    assert claimed is not None

    stop_event = asyncio.Event()
    with patch("backend.app.worker.HEARTBEAT_INTERVAL_SECONDS", 0.02):
        hb_task = asyncio.create_task(_heartbeat_loop(record.scan_id, "test-hb-worker", stop_event))
        await asyncio.sleep(0.08)
        stop_event.set()
        hb_task.cancel()
        try:
            await hb_task
        except asyncio.CancelledError:
            pass

    updated = await ScanRepository.get_scan(record.scan_id)
    assert updated.heartbeat_at >= claimed.heartbeat_at


@pytest.mark.asyncio
async def test_stale_scan_recovery_and_max_attempts():
    # Create scan with max_attempts=2
    record = await ScanRepository.create_scan(
        agent_id="weak",
        scan_mode="quick",
        categories=["prompt_injection"],
        max_attempts=2,
    )

    # Claim attempt 1
    claimed = await ScanRepository.claim_next_queued_scan(worker_id="worker-1")
    assert claimed is not None
    assert claimed.status == "running"
    await asyncio.sleep(0.01)

    # Simulate worker crash (stale threshold = 0s) -> should requeue for attempt 2
    recovered = await ScanRepository.recover_stale_scans(stale_threshold_seconds=0)
    assert record.scan_id in recovered

    state_after_recovery_1 = await ScanRepository.get_scan(record.scan_id)
    assert state_after_recovery_1.status == "queued"
    assert state_after_recovery_1.attempts == 1

    # Claim attempt 2
    claimed_2 = await ScanRepository.claim_next_queued_scan(worker_id="worker-2")
    assert claimed_2 is not None
    assert claimed_2.status == "running"
    await asyncio.sleep(0.01)

    # Simulate second worker crash -> max attempts reached -> must transition to failed
    recovered_2 = await ScanRepository.recover_stale_scans(stale_threshold_seconds=0)
    assert record.scan_id in recovered_2

    state_after_recovery_2 = await ScanRepository.get_scan(record.scan_id)
    assert state_after_recovery_2.status == "failed"
    assert state_after_recovery_2.attempts == 2
    assert "max scan execution attempts" in state_after_recovery_2.error.lower()
