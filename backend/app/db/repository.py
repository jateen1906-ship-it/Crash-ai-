"""Repositories for database-backed persistence of users and scans.

Scan mutations performed by workers are owner-verified (``claimed_by``) so that a
worker which lost ownership of a scan can never overwrite another worker's state.
"""

import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Sequence

from sqlalchemy import delete, desc, func, null, select, update

from core.models import TestRunResult
from backend.app.core.crypto import encrypt_secret
from backend.app.db.database import get_db_session
from backend.app.db.models import ScanRecord, ScheduleRecord, UserRecord

ACTIVE_SCAN_STATUSES: tuple[str, ...] = ("queued", "running")
BILLABLE_SCAN_STATUSES: tuple[str, ...] = ("queued", "running", "completed")
TERMINAL_SCAN_STATUSES: tuple[str, ...] = ("completed", "failed", "cancelled")

MAX_ERROR_MESSAGE_LENGTH = 2000


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


SECRET_CONFIG_FIELDS: tuple[str, ...] = ("auth_token", "api_key_value")


def strip_secrets(config: dict[str, Any] | None) -> dict[str, Any] | None:
    """Return a copy of a custom target config with credential values removed."""
    if not config:
        return config
    cleaned = dict(config)
    for field in SECRET_CONFIG_FIELDS:
        if cleaned.get(field):
            cleaned[field] = None
    return cleaned


def _truncate_error(message: str) -> str:
    message = (message or "").strip() or "Unknown error."
    if len(message) > MAX_ERROR_MESSAGE_LENGTH:
        return message[: MAX_ERROR_MESSAGE_LENGTH - 3] + "..."
    return message


class UserRepository:
    """Async persistence for user accounts."""

    @staticmethod
    def normalize_email(email: str) -> str:
        return email.strip().lower()

    @staticmethod
    async def create_user(email: str, password_hash: str, name: str | None = None) -> UserRecord:
        now = _utcnow()
        record = UserRecord(
            id=str(uuid.uuid4()),
            email=UserRepository.normalize_email(email),
            password_hash=password_hash,
            name=(name or "").strip() or None,
            plan="free",
            is_active=True,
            token_version=0,
            created_at=now,
            updated_at=now,
        )
        async with get_db_session() as session:
            session.add(record)
            await session.commit()
            await session.refresh(record)
            return record

    @staticmethod
    async def get_by_id(user_id: str) -> UserRecord | None:
        async with get_db_session() as session:
            return await session.get(UserRecord, user_id)

    @staticmethod
    async def get_by_email(email: str) -> UserRecord | None:
        async with get_db_session() as session:
            stmt = select(UserRecord).where(UserRecord.email == UserRepository.normalize_email(email))
            res = await session.execute(stmt)
            return res.scalar_one_or_none()

    @staticmethod
    async def get_by_stripe_customer(customer_id: str) -> UserRecord | None:
        async with get_db_session() as session:
            stmt = select(UserRecord).where(UserRecord.stripe_customer_id == customer_id)
            res = await session.execute(stmt)
            return res.scalars().first()

    @staticmethod
    async def update_user(user_id: str, **values: Any) -> UserRecord | None:
        if not values:
            return await UserRepository.get_by_id(user_id)
        values["updated_at"] = _utcnow()
        async with get_db_session() as session:
            await session.execute(update(UserRecord).where(UserRecord.id == user_id).values(**values))
            await session.commit()
            return await session.get(UserRecord, user_id, populate_existing=True)

    @staticmethod
    async def bump_token_version(user_id: str) -> UserRecord | None:
        async with get_db_session() as session:
            await session.execute(
                update(UserRecord)
                .where(UserRecord.id == user_id)
                .values(token_version=UserRecord.token_version + 1, updated_at=_utcnow())
            )
            await session.commit()
            return await session.get(UserRecord, user_id, populate_existing=True)

    @staticmethod
    async def delete_user_and_data(user_id: str) -> None:
        async with get_db_session() as session:
            await session.execute(delete(ScanRecord).where(ScanRecord.user_id == user_id))
            await session.execute(delete(ScheduleRecord).where(ScheduleRecord.user_id == user_id))
            await session.execute(delete(UserRecord).where(UserRecord.id == user_id))
            await session.commit()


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
        user_id: str | None = None,
        schedule_id: str | None = None,
    ) -> ScanRecord:
        """Create and persist a new queued scan record."""
        sid = scan_id or str(uuid.uuid4())
        now = _utcnow()

        # Encrypt secrets inside custom_target_config before persistence
        persisted_config = None
        if custom_target_config:
            persisted_config = dict(custom_target_config)
            if persisted_config.get("auth_token"):
                persisted_config["auth_token"] = encrypt_secret(persisted_config["auth_token"])
            if persisted_config.get("api_key_value"):
                persisted_config["api_key_value"] = encrypt_secret(persisted_config["api_key_value"])

        record = ScanRecord(
            scan_id=sid,
            user_id=user_id,
            agent_id=agent_id,
            target_type=target_type,
            target_name=target_name,
            custom_target_config=persisted_config,
            scan_mode=scan_mode,
            categories=categories,
            schedule_id=schedule_id,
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
    async def get_user_scan(scan_id: str, user_id: str) -> ScanRecord | None:
        """Retrieve a scan only if it belongs to ``user_id``."""
        async with get_db_session() as session:
            stmt = select(ScanRecord).where(
                ScanRecord.scan_id == scan_id,
                ScanRecord.user_id == user_id,
                ScanRecord.deleted_at.is_(None),
            )
            result = await session.execute(stmt)
            return result.scalar_one_or_none()

    @staticmethod
    async def list_user_scans(
        user_id: str,
        limit: int = 20,
        offset: int = 0,
        status: str | None = None,
    ) -> tuple[list[ScanRecord], int]:
        """Return a page of a user's scans (newest first) and the total count."""
        async with get_db_session() as session:
            filters = [ScanRecord.user_id == user_id, ScanRecord.deleted_at.is_(None)]
            if status:
                filters.append(ScanRecord.status == status)
            total = await session.scalar(select(func.count()).select_from(ScanRecord).where(*filters))
            stmt = (
                select(ScanRecord)
                .where(*filters)
                .order_by(desc(ScanRecord.created_at))
                .limit(limit)
                .offset(offset)
            )
            res = await session.execute(stmt)
            return list(res.scalars().all()), int(total or 0)

    @staticmethod
    async def previous_completed_scans(user_id: str, agent_id: str, before: datetime, limit: int = 25) -> list[ScanRecord]:
        """Completed scans of the same agent id made before ``before``, newest first."""
        async with get_db_session() as session:
            stmt = (
                select(ScanRecord)
                .where(
                    ScanRecord.user_id == user_id,
                    ScanRecord.agent_id == agent_id,
                    ScanRecord.status == "completed",
                    ScanRecord.deleted_at.is_(None),
                    ScanRecord.created_at < before,
                )
                .order_by(desc(ScanRecord.created_at))
                .limit(limit)
            )
            res = await session.execute(stmt)
            return list(res.scalars().all())

    @staticmethod
    async def count_user_scans(
        user_id: str,
        statuses: Sequence[str],
        since: datetime | None = None,
    ) -> int:
        """Count a user's scans, including soft-deleted ones (used for quota enforcement)."""
        async with get_db_session() as session:
            filters = [ScanRecord.user_id == user_id, ScanRecord.status.in_(list(statuses))]
            if since is not None:
                filters.append(ScanRecord.created_at >= since)
            total = await session.scalar(select(func.count()).select_from(ScanRecord).where(*filters))
            return int(total or 0)

    @staticmethod
    async def user_stats(user_id: str) -> dict[str, Any]:
        """Aggregate statistics across a user's completed scans."""
        async with get_db_session() as session:
            visible = (ScanRecord.user_id == user_id, ScanRecord.deleted_at.is_(None))
            total = await session.scalar(select(func.count()).select_from(ScanRecord).where(*visible))
            completed_filter = (*visible, ScanRecord.status == "completed")
            completed = await session.scalar(
                select(func.count()).select_from(ScanRecord).where(*completed_filter)
            )
            avg_score = await session.scalar(select(func.avg(ScanRecord.overall_score)).where(*completed_filter))
            return {
                "total_scans": int(total or 0),
                "completed_scans": int(completed or 0),
                "average_score": round(float(avg_score), 1) if avg_score is not None else None,
            }

    @staticmethod
    async def cancel_scan(scan_id: str, user_id: str) -> bool:
        """Cancel a queued or running scan owned by ``user_id``."""
        now = _utcnow()
        async with get_db_session() as session:
            stmt = (
                update(ScanRecord)
                .where(
                    ScanRecord.scan_id == scan_id,
                    ScanRecord.user_id == user_id,
                    ScanRecord.deleted_at.is_(None),
                    ScanRecord.status.in_(list(ACTIVE_SCAN_STATUSES)),
                )
                .values(
                    status="cancelled",
                    completed_at=now,
                    heartbeat_at=now,
                    current_test=None,
                    error="Cancelled by user.",
                )
            )
            result = await session.execute(stmt)
            return result.rowcount > 0

    @staticmethod
    async def scrub_secrets(scan_id: str) -> None:
        """Remove stored credentials from a scan that no longer needs them (terminal state)."""
        async with get_db_session() as session:
            record = await session.get(ScanRecord, scan_id)
            if record is None or record.status not in TERMINAL_SCAN_STATUSES:
                return
            cleaned = strip_secrets(record.custom_target_config)
            if cleaned != record.custom_target_config:
                record.custom_target_config = cleaned
                await session.commit()

    @staticmethod
    async def delete_scan(scan_id: str, user_id: str) -> bool:
        """Delete a scan owned by ``user_id``.

        The report data and any stored target configuration are purged immediately,
        but the row is kept (soft delete) so the scan still counts toward the
        user's monthly quota. An active scan is cancelled first, so a worker still
        executing it will see its owner-verified writes rejected.
        """
        now = _utcnow()
        owned_visible = (
            ScanRecord.scan_id == scan_id,
            ScanRecord.user_id == user_id,
            ScanRecord.deleted_at.is_(None),
        )
        async with get_db_session() as session:
            await session.execute(
                update(ScanRecord)
                .where(*owned_visible, ScanRecord.status.in_(list(ACTIVE_SCAN_STATUSES)))
                .values(status="cancelled", completed_at=now, heartbeat_at=now, error="Deleted by user.")
            )
            result = await session.execute(
                update(ScanRecord)
                .where(*owned_visible)
                .values(
                    deleted_at=now,
                    custom_target_config=null(),
                    findings=null(),
                    individual_results=null(),
                    category_scores=null(),
                    stats=null(),
                    current_test=None,
                )
            )
            await session.commit()
            return result.rowcount > 0

    @staticmethod
    async def claim_next_queued_scan(worker_id: str = "default_worker") -> ScanRecord | None:
        """Atomically claim the oldest queued scan.

        Uses ``SELECT ... FOR UPDATE SKIP LOCKED`` on PostgreSQL plus a conditional
        ``UPDATE ... WHERE status='queued'`` that is atomic on every backend, so two
        workers can never claim the same scan.
        """
        async with get_db_session() as session:
            stmt = (
                select(ScanRecord.scan_id)
                .where(
                    ScanRecord.status == "queued",
                    ScanRecord.attempts < ScanRecord.max_attempts,
                )
                .order_by(ScanRecord.created_at.asc())
                .limit(5)
            )

            bind = session.bind
            if bind is not None and bind.dialect.name == "postgresql":
                stmt = stmt.with_for_update(skip_locked=True)

            candidate_ids = list((await session.execute(stmt)).scalars().all())

            for candidate_id in candidate_ids:
                now = _utcnow()
                claim = (
                    update(ScanRecord)
                    .where(ScanRecord.scan_id == candidate_id, ScanRecord.status == "queued")
                    .values(
                        status="running",
                        claimed_by=worker_id,
                        started_at=now,
                        heartbeat_at=now,
                    )
                )
                result = await session.execute(claim)
                if result.rowcount == 1:
                    await session.commit()
                    return await session.get(ScanRecord, candidate_id, populate_existing=True)

            return None

    @staticmethod
    async def update_heartbeat(scan_id: str, worker_id: str | None = None) -> bool:
        """Update heartbeat timestamp for an active running scan, verifying worker ownership."""
        now = _utcnow()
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
        now = _utcnow()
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
        now = _utcnow()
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
                error=None,
            )
            result_exec = await session.execute(stmt)
            return result_exec.rowcount > 0

    @staticmethod
    async def fail_scan(scan_id: str, error_message: str, worker_id: str | None = None) -> bool:
        """Mark a scan as failed with error details if worker still owns it."""
        now = _utcnow()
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
                current_test=None,
                error=_truncate_error(error_message),
            )
            result_exec = await session.execute(stmt)
            return result_exec.rowcount > 0

    @staticmethod
    async def recover_stale_scans(stale_threshold_seconds: int = 60) -> list[str]:
        """Atomically find scans abandoned in RUNNING state past heartbeat threshold and re-queue or fail them."""
        cutoff = _utcnow() - timedelta(seconds=stale_threshold_seconds)
        async with get_db_session() as session:
            stmt = (
                select(ScanRecord)
                .where(
                    ScanRecord.status == "running",
                    ScanRecord.heartbeat_at <= cutoff,
                )
            )

            bind = session.bind
            if bind is not None and bind.dialect.name == "postgresql":
                stmt = stmt.with_for_update(skip_locked=True)

            res = await session.execute(stmt)
            stale_scans = res.scalars().all()
            recovered_ids = []

            for scan in stale_scans:
                scan.attempts += 1
                scan.heartbeat_at = _utcnow()
                if scan.attempts < scan.max_attempts:
                    # Requeue for retry
                    scan.status = "queued"
                    scan.claimed_by = None
                    scan.error = f"Worker interrupted during attempt {scan.attempts}. Requeued."
                else:
                    # Attempts exhausted -> mark failed
                    scan.status = "failed"
                    scan.completed_at = _utcnow()
                    scan.current_test = None
                    scan.custom_target_config = strip_secrets(scan.custom_target_config)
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


def encrypt_config_secrets(config: dict[str, Any] | None) -> dict[str, Any] | None:
    if not config:
        return config
    out = dict(config)
    for field in SECRET_CONFIG_FIELDS:
        if out.get(field):
            out[field] = encrypt_secret(out[field])
    return out


class ScheduleRepository:
    """Weekly auto-scans. Every read and write is scoped to the owning user, except the scheduler's claim."""

    @staticmethod
    async def create(
        *,
        user_id: str,
        agent_id: str,
        target_type: str,
        target_name: str | None,
        custom_target_config: dict[str, Any] | None,
        scan_mode: str,
        categories: list[str] | None,
        next_run_at: datetime,
        notify: str = "changes",
        interval_days: int = 7,
        last_scan_id: str | None = None,
        last_score: float | None = None,
    ) -> ScheduleRecord:
        """``custom_target_config`` credentials must be plaintext here; they are encrypted before storing."""
        record = ScheduleRecord(
            id=str(uuid.uuid4()),
            user_id=user_id,
            agent_id=agent_id,
            target_type=target_type,
            target_name=target_name,
            custom_target_config=encrypt_config_secrets(custom_target_config),
            scan_mode=scan_mode,
            categories=categories,
            interval_days=interval_days,
            notify=notify,
            enabled=True,
            next_run_at=next_run_at,
            last_scan_id=last_scan_id,
            last_score=last_score,
            created_at=_utcnow(),
        )
        async with get_db_session() as session:
            session.add(record)
            await session.commit()
            await session.refresh(record)
            return record

    @staticmethod
    async def list_for_user(user_id: str) -> list[ScheduleRecord]:
        async with get_db_session() as session:
            stmt = select(ScheduleRecord).where(ScheduleRecord.user_id == user_id).order_by(ScheduleRecord.created_at.asc())
            return list((await session.execute(stmt)).scalars().all())

    @staticmethod
    async def get(schedule_id: str, user_id: str | None = None) -> ScheduleRecord | None:
        async with get_db_session() as session:
            stmt = select(ScheduleRecord).where(ScheduleRecord.id == schedule_id)
            if user_id is not None:
                stmt = stmt.where(ScheduleRecord.user_id == user_id)
            return (await session.execute(stmt)).scalar_one_or_none()

    @staticmethod
    async def update(schedule_id: str, user_id: str | None = None, **values: Any) -> ScheduleRecord | None:
        async with get_db_session() as session:
            stmt = update(ScheduleRecord).where(ScheduleRecord.id == schedule_id)
            if user_id is not None:
                stmt = stmt.where(ScheduleRecord.user_id == user_id)
            result = await session.execute(stmt.values(**values))
            await session.commit()
            if result.rowcount == 0:
                return None
        return await ScheduleRepository.get(schedule_id, user_id)

    @staticmethod
    async def delete(schedule_id: str, user_id: str) -> bool:
        async with get_db_session() as session:
            result = await session.execute(
                delete(ScheduleRecord).where(ScheduleRecord.id == schedule_id, ScheduleRecord.user_id == user_id)
            )
            await session.commit()
            return result.rowcount > 0

    @staticmethod
    async def claim_due(now: datetime | None = None, limit: int = 20) -> list[ScheduleRecord]:
        """Take enabled schedules whose time has come and move their next run forward.

        The conditional UPDATE on ``next_run_at`` makes the claim atomic, so two workers
        (or a worker and the HTTP trigger) never start the same run twice.
        """
        now = now or _utcnow()
        claimed: list[ScheduleRecord] = []
        async with get_db_session() as session:
            stmt = (
                select(ScheduleRecord)
                .where(ScheduleRecord.enabled.is_(True), ScheduleRecord.next_run_at <= now)
                .order_by(ScheduleRecord.next_run_at.asc())
                .limit(limit)
            )
            bind = session.bind
            if bind is not None and bind.dialect.name == "postgresql":
                stmt = stmt.with_for_update(skip_locked=True)
            candidates = list((await session.execute(stmt)).scalars().all())
            for cand in candidates:
                due_at = cand.next_run_at
                result = await session.execute(
                    update(ScheduleRecord)
                    .where(ScheduleRecord.id == cand.id, ScheduleRecord.next_run_at == due_at)
                    .values(next_run_at=now + timedelta(days=cand.interval_days or 7), last_run_at=now)
                )
                if result.rowcount:
                    claimed.append(cand)
            await session.commit()
        return claimed
