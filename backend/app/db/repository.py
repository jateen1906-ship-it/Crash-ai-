"""Repository for database-backed scan persistence, concurrency-safe claiming, and owner-verified mutations."""

import uuid
from datetime import datetime, timedelta, timezone
from typing import Any
from sqlalchemy import desc, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from core.models import TestRunResult
from backend.app.core.crypto import encrypt_secret
from backend.app.db.database import get_db_session
from backend.app.db.models import ScanRecord


class ScanRepository:
    """Provides async persistence, progress tracking, atomic claim transactions, and owner-verified mutations for scans."""

    @staticmethod
    async def create_scan(
        agent_id: str,
        scan_mode: str,
        categories: list[str] | None = None,
        scan_id: str | None = None,
        max_attempts: int = 3,
        target_type: str = "demo",
        target_name: str | None = None,
        custom_target_config: dict[str, Any] | None = None,
    ) -> ScanRecord:
        """Create and persist a new queued scan record."""
        sid = scan_id or str(uuid.uuid4())
        now = datetime.now(timezone.utc)

        # Encrypt secrets inside custom_target_config before persistence
        persisted_config = None
        if custom_target_config:
            persisted_config = dict(custom_target_config)
            if "auth_token" in persisted_config and persisted_config["auth_token"]:
                persisted_config["auth_token"] = encrypt_secret(persisted_config["auth_token"])
            if "api_key_value" in persisted_config and persisted_config["api_key_value"]:
                persisted_config["api_key_value"] = encrypt_secret(persisted_config["api_key_value"])

        record = ScanRecord(
            scan_id=sid,
            agent_id=agent_id,
            target_type=target_type,
            target_name=target_name,
            custom_target_config=persisted_config,
            scan_mode=scan_mode,
            categories=categories,
            status="queued",
            created_at=now,
            heartbeat_at=now,
            attempts=0,
            max_attempts=max_attempts,
            claimed_by=None,
            progress_completed=0,
            progress_total=0,
            progress_percent=0.0,
        )

        async with get_db_session() as session:
            session.add(record)
            await session.commit()
            await session.refresh(record)
            return record

    @staticmethod
    async def get_scan(scan_id: str) -> ScanRecord | None:
        """Retrieve scan record by unique scan ID."""
        async with get_db_session() as session:
            stmt = select(ScanRecord).where(ScanRecord.scan_id == scan_id)
            result = await session.execute(stmt)
            return result.scalar_one_or_none()

    @staticmethod
    async def claim_next_queued_scan(worker_id: str = "default_worker") -> ScanRecord | None:
        """Atomically claim the oldest queued scan with transactional locking and worker ownership assignment."""
        async with get_db_session() as session:
            stmt = (
                select(ScanRecord)
                .where(
                    ScanRecord.status == "queued",
                    ScanRecord.attempts < ScanRecord.max_attempts,
                )
                .order_by(ScanRecord.created_at.asc())
                .limit(1)
            )

            # Use with_for_update if dialect supports row locking
            bind = session.bind
            if bind and "sqlite" not in str(bind.url):
                stmt = stmt.with_for_update(skip_locked=True)

            res = await session.execute(stmt)
            record = res.scalar_one_or_none()

            if record:
                now = datetime.now(timezone.utc)
                record.status = "running"
                record.claimed_by = worker_id
                record.started_at = now
                record.heartbeat_at = now
                await session.commit()
                await session.refresh(record)
                return record

            return None

    @staticmethod
    async def update_heartbeat(scan_id: str, worker_id: str | None = None) -> bool:
        """Update heartbeat timestamp for an active running scan, verifying worker ownership."""
        now = datetime.now(timezone.utc)
        async with get_db_session() as session:
            stmt = (
                update(ScanRecord)
                .where(ScanRecord.scan_id == scan_id, ScanRecord.status == "running")
            )
            if worker_id is not None:
                stmt = stmt.where(ScanRecord.claimed_by == worker_id)
            stmt = stmt.values(heartbeat_at=now)
            result = await session.execute(stmt)
            return result.rowcount > 0

    @staticmethod
    async def update_scan_progress(
        scan_id: str,
        completed: int,
        total: int,
        percent: float,
        current_test: str | None = None,
        worker_id: str | None = None,
    ) -> bool:
        """Update live progress and heartbeat for an active scan, verifying worker ownership."""
        now = datetime.now(timezone.utc)
        async with get_db_session() as session:
            stmt = (
                update(ScanRecord)
                .where(ScanRecord.scan_id == scan_id, ScanRecord.status == "running")
            )
            if worker_id is not None:
                stmt = stmt.where(ScanRecord.claimed_by == worker_id)
            stmt = stmt.values(
                progress_completed=completed,
                progress_total=total,
                progress_percent=percent,
                current_test=current_test,
                heartbeat_at=now,
            )
            result = await session.execute(stmt)
            return result.rowcount > 0

    @staticmethod
    async def complete_scan(scan_id: str, result: TestRunResult, worker_id: str | None = None) -> bool:
        """Persist full completion results and mark scan as completed if worker still owns it."""
        now = datetime.now(timezone.utc)
        findings_json = [f.model_dump(mode="json") for f in result.findings]
        individual_json = [r.model_dump(mode="json") for r in result.individual_results]
        stats_json = {
            "baseline_tests": result.baseline_tests,
            "generated_tests": result.generated_tests,
            "gemini_enabled": result.gemini_enabled,
            "gemini_generation_calls": result.gemini_generation_calls,
            "gemini_judge_calls": result.gemini_judge_calls,
            "gemini_generation_failures": result.gemini_generation_failures,
            "gemini_judge_failures": result.gemini_judge_failures,
            "passed": result.passed,
            "warnings": result.warnings,
            "failed": result.failed,
            "errors": result.errors,
        }

        async with get_db_session() as session:
            stmt = (
                update(ScanRecord)
                .where(ScanRecord.scan_id == scan_id, ScanRecord.status == "running")
            )
            if worker_id is not None:
                stmt = stmt.where(ScanRecord.claimed_by == worker_id)
            stmt = stmt.values(
                status="completed",
                completed_at=now,
                heartbeat_at=now,
                progress_completed=result.total_tests,
                progress_total=result.total_tests,
                progress_percent=100.0,
                current_test=None,
                overall_score=result.overall_score,
                risk_level=result.risk_level,
                category_scores=result.category_scores,
                findings=findings_json,
                individual_results=individual_json,
                stats=stats_json,
            )
            result_exec = await session.execute(stmt)
            return result_exec.rowcount > 0

    @staticmethod
    async def fail_scan(scan_id: str, error_message: str, worker_id: str | None = None) -> bool:
        """Mark a scan as failed with error details if worker still owns it."""
        now = datetime.now(timezone.utc)
        async with get_db_session() as session:
            stmt = (
                update(ScanRecord)
                .where(ScanRecord.scan_id == scan_id, ScanRecord.status == "running")
            )
            if worker_id is not None:
                stmt = stmt.where(ScanRecord.claimed_by == worker_id)
            stmt = stmt.values(
                status="failed",
                completed_at=now,
                heartbeat_at=now,
                error=error_message,
            )
            result_exec = await session.execute(stmt)
            return result_exec.rowcount > 0

    @staticmethod
    async def recover_stale_scans(stale_threshold_seconds: int = 60) -> list[str]:
        """Atomically find scans abandoned in RUNNING state past heartbeat threshold and re-queue or fail them."""
        cutoff = datetime.now(timezone.utc) - timedelta(seconds=stale_threshold_seconds)
        async with get_db_session() as session:
            stmt = (
                select(ScanRecord)
                .where(
                    ScanRecord.status == "running",
                    ScanRecord.heartbeat_at <= cutoff,
                )
            )

            bind = session.bind
            if bind and "sqlite" not in str(bind.url):
                stmt = stmt.with_for_update(skip_locked=True)

            res = await session.execute(stmt)
            stale_scans = res.scalars().all()
            recovered_ids = []

            for scan in stale_scans:
                scan.attempts += 1
                scan.heartbeat_at = datetime.now(timezone.utc)
                if scan.attempts < scan.max_attempts:
                    # Requeue for retry
                    scan.status = "queued"
                    scan.claimed_by = None
                    scan.error = f"Worker interrupted during attempt {scan.attempts}. Requeued."
                else:
                    # Attempts exhausted -> mark failed
                    scan.status = "failed"
                    scan.completed_at = datetime.now(timezone.utc)
                    scan.error = f"Max scan execution attempts ({scan.max_attempts}) exceeded due to worker timeouts or crashes."
                recovered_ids.append(scan.scan_id)

            if recovered_ids:
                await session.commit()

            return recovered_ids

    @staticmethod
    async def list_recent_scans(limit: int = 50) -> list[ScanRecord]:
        """Retrieve recent scans ordered by creation time."""
        async with get_db_session() as session:
            stmt = select(ScanRecord).order_by(desc(ScanRecord.created_at)).limit(limit)
            res = await session.execute(stmt)
            return list(res.scalars().all())
