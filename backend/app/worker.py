"""Durable background worker for executing queued CrashAI scans.

Features:
- Owner-verified progress, heartbeat, completion and failure writes.
- Configurable concurrency (``CRASHAI_WORKER_CONCURRENCY``).
- Periodic recovery of scans abandoned by crashed workers.
- User cancellation and a maximum scan duration (``CRASHAI_MAX_SCAN_SECONDS``).
- Can run standalone (``python -m backend.app.worker``) or embedded inside the API
  process (``CRASHAI_EMBEDDED_WORKER=true``) for single-service deployments.
"""

import asyncio
import logging
import os
import signal
import sys
import time
import uuid
from typing import Any

from agents.base import BaseAgent
from agents.custom_http_agent import CustomHTTPAgent
from agents.demo_agent import DemoAgent
from backend.app.core import settings
from backend.app.core.crypto import decrypt_secret
from backend.app.db.database import check_db_connectivity
from backend.app.db.models import ScanRecord
from backend.app.db.repository import ScanRepository
from backend.app.services.gemini.client import GeminiClient
from backend.app.services.gemini.judge import GeminiJudge
from core.enums import ScanMode
from core.models import EvaluationResult, TargetResponse, TestCase, TestRunResult
from evaluators.ensemble import EnsembleEvaluator
from services.orchestrator import TestOrchestrator

logger = logging.getLogger("crashai.worker")

# Worker timing configuration
HEARTBEAT_INTERVAL_SECONDS: float = 10.0
STALE_SCAN_THRESHOLD_SECONDS: int = 60
STALE_RECOVERY_INTERVAL_SECONDS: float = 60.0
IDLE_POLL_MIN_SECONDS: float = 1.0
ERROR_BACKOFF_SECONDS: float = 5.0
SCHEDULE_CHECK_SECONDS: float = 300.0  # how often a running worker looks for due auto-scans


def _env_float(name: str, default: float) -> float:
    try:
        return max(1.0, float(os.environ.get(name, "") or default))
    except ValueError:
        return default


# When nothing is happening the worker backs off to this poll interval. New scans
# created on this instance wake the worker immediately, so a long idle interval only
# affects scans created on *other* instances. A long interval also lets serverless
# Postgres (e.g. Neon) scale to zero instead of being kept awake by polling.
IDLE_POLL_MAX_SECONDS: float = _env_float("CRASHAI_WORKER_IDLE_POLL_MAX_SECONDS", 600.0)
# Stale-scan recovery runs every STALE_RECOVERY_INTERVAL_SECONDS while the worker is
# busy (or shortly after startup/activity), and every IDLE_RECOVERY_INTERVAL_SECONDS when idle.
IDLE_RECOVERY_INTERVAL_SECONDS: float = _env_float("CRASHAI_WORKER_IDLE_RECOVERY_SECONDS", 600.0)
ACTIVITY_WINDOW_SECONDS: float = 600.0


class ScanCancelledError(Exception):
    """Raised inside the scan thread when the scan was cancelled, deleted, or reclaimed."""


class ScanTimeoutError(Exception):
    """Raised inside the scan thread when the scan exceeds its maximum duration."""


def build_target_agent(scan_record: ScanRecord) -> BaseAgent:
    """Instantiate either a built-in DemoAgent or a decrypted CustomHTTPAgent based on scan record."""
    target_type = scan_record.target_type or ("custom" if scan_record.agent_id == "custom" else "demo")

    if target_type == "custom" or scan_record.agent_id == "custom":
        raw_config = dict(scan_record.custom_target_config or {})
        # Decrypt sensitive credential fields immediately before outbound execution
        if raw_config.get("auth_token"):
            raw_config["auth_token"] = decrypt_secret(raw_config["auth_token"])
        if raw_config.get("api_key_value"):
            raw_config["api_key_value"] = decrypt_secret(raw_config["api_key_value"])
        return CustomHTTPAgent(config=raw_config)

    cleaned_id = scan_record.agent_id.strip().lower()
    return DemoAgent(profile=cleaned_id)


async def _heartbeat_loop(scan_id: str, worker_id: str, stop_event: asyncio.Event) -> None:
    """Independent background heartbeat coroutine verifying worker ownership periodically.

    Sets ``stop_event`` when ownership is lost — which also happens when the user
    cancels or deletes the scan — so the running scan aborts promptly.
    """
    while not stop_event.is_set():
        try:
            try:
                await asyncio.wait_for(stop_event.wait(), timeout=HEARTBEAT_INTERVAL_SECONDS)
                break
            except asyncio.TimeoutError:
                pass

            if stop_event.is_set():
                break

            success = await ScanRepository.update_heartbeat(scan_id, worker_id=worker_id)
            if not success:
                logger.info(
                    "Worker %s no longer owns scan %s (cancelled, deleted or reclaimed). Stopping.",
                    worker_id,
                    scan_id,
                )
                stop_event.set()
                break

            logger.debug("Worker %s updated heartbeat for scan %s", worker_id, scan_id)
        except asyncio.CancelledError:
            break
        except Exception as exc:
            logger.warning("Heartbeat update error on scan %s for worker %s: %s", scan_id, worker_id, exc)


class ScanWorker:
    """Autonomous worker that claims and processes queued scans durably with owner verification."""

    def __init__(self, worker_id: str | None = None, concurrency: int | None = None):
        self.worker_id = worker_id or f"worker-{uuid.uuid4().hex[:12]}"
        self.concurrency = concurrency or settings.worker_concurrency()
        self._running = False
        self._tasks: set[asyncio.Task] = set()
        self._wakeup: asyncio.Event | None = None

    # ------------------------------------------------------------------
    # Signals
    # ------------------------------------------------------------------
    def wake(self) -> None:
        """Ask the polling loop to look for new work immediately (same event loop only)."""
        if self._wakeup is not None:
            self._wakeup.set()

    def stop(self) -> None:
        """Signal the worker to stop gracefully."""
        self._running = False
        self.wake()

    @property
    def active_scans(self) -> int:
        return len(self._tasks)

    # ------------------------------------------------------------------
    # Execution
    # ------------------------------------------------------------------
    async def execute_scan(self, scan_record: ScanRecord) -> None:
        """Execute a claimed scan in a background thread while enforcing strict worker ownership."""
        scan_id = scan_record.scan_id
        target_type = scan_record.target_type or ("custom" if scan_record.agent_id == "custom" else "demo")
        logger.info(
            "Worker %s starting scan %s (agent: %s, type: %s, mode: %s, attempt: %d/%d)",
            self.worker_id,
            scan_id,
            scan_record.agent_id,
            target_type,
            scan_record.scan_mode,
            scan_record.attempts + 1,
            scan_record.max_attempts,
        )

        stop_heartbeat = asyncio.Event()
        heartbeat_task = asyncio.create_task(_heartbeat_loop(scan_id, self.worker_id, stop_heartbeat))
        agent: BaseAgent | None = None
        started_monotonic = time.monotonic()
        max_seconds = settings.max_scan_seconds()

        try:
            # Construct target agent (DemoAgent or CustomHTTPAgent)
            agent = build_target_agent(scan_record)

            gemini_client = GeminiClient()
            gemini_judge = GeminiJudge(client=gemini_client) if gemini_client.is_available else None
            if gemini_judge is None:
                logger.info(
                    "Gemini judge unavailable — using deterministic + rule-based evaluation only for scan %s.",
                    scan_id,
                )
            evaluator = EnsembleEvaluator(gemini_judge=gemini_judge)
            orchestrator = TestOrchestrator(evaluator=evaluator, gemini_generator=None)

            mode_enum = ScanMode[scan_record.scan_mode.upper()]
            target_categories = scan_record.categories or list(orchestrator.suites.keys())
            all_cases = orchestrator.get_test_cases(categories=target_categories, scan_mode=mode_enum)
            total_tests = len(all_cases)

            initial_ok = await ScanRepository.update_scan_progress(
                scan_id=scan_id,
                completed=0,
                total=total_tests,
                percent=0.0,
                current_test=all_cases[0].id if all_cases else None,
                worker_id=self.worker_id,
            )
            if not initial_ok:
                raise ScanCancelledError("Scan is no longer owned by this worker.")

            completed_count = 0
            loop = asyncio.get_running_loop()

            def checkpoint(_tc: TestCase) -> None:
                # Runs in the scan thread before each test case.
                if stop_heartbeat.is_set():
                    raise ScanCancelledError("Scan was cancelled or reclaimed.")
                if time.monotonic() - started_monotonic > max_seconds:
                    raise ScanTimeoutError(
                        f"Scan exceeded the maximum allowed duration of {max_seconds // 60} minutes. "
                        "Your target may be responding too slowly; try a smaller scan."
                    )

            def sync_progress_callback(tc: TestCase, resp: TargetResponse, eval_res: EvaluationResult) -> None:
                nonlocal completed_count
                completed_count += 1
                percent = round((completed_count / total_tests) * 100.0, 2) if total_tests > 0 else 100.0
                done = completed_count

                async def _update_prog() -> None:
                    if stop_heartbeat.is_set():
                        return
                    success = await ScanRepository.update_scan_progress(
                        scan_id=scan_id,
                        completed=done,
                        total=total_tests,
                        percent=percent,
                        current_test=tc.id,
                        worker_id=self.worker_id,
                    )
                    if not success:
                        logger.info(
                            "Worker %s lost ownership of scan %s during progress update. Stopping.",
                            self.worker_id,
                            scan_id,
                        )
                        stop_heartbeat.set()

                # Dispatch async DB progress update back to the main event loop thread-safely
                asyncio.run_coroutine_threadsafe(_update_prog(), loop)

            # Run blocking orchestrator in a background thread to prevent event-loop blocking
            run_result: TestRunResult = await asyncio.to_thread(
                orchestrator.run_categories,
                agent=agent,
                categories=target_categories,
                scan_mode=mode_enum,
                progress_callback=sync_progress_callback,
                test_cases=all_cases,
                before_each=checkpoint,
            )

            # Cleanly stop heartbeat loop before finalizing scan record
            stop_heartbeat.set()
            await self._await_cancelled(heartbeat_task)

            saved = await ScanRepository.complete_scan(scan_id=scan_id, result=run_result, worker_id=self.worker_id)
            if saved:
                logger.info(
                    "Worker %s completed scan %s. Score: %.1f, Risk: %s, Findings: %d, Errors: %d",
                    self.worker_id,
                    scan_id,
                    run_result.overall_score,
                    run_result.risk_level,
                    len(run_result.findings),
                    run_result.errors,
                )
            else:
                logger.warning(
                    "Worker %s finished scan %s but no longer owns it (cancelled/reclaimed). Result discarded.",
                    self.worker_id,
                    scan_id,
                )

        except ScanCancelledError:
            logger.info("Worker %s stopped scan %s (cancelled, deleted or reclaimed).", self.worker_id, scan_id)
        except ScanTimeoutError as exc:
            logger.warning("Worker %s timed out scan %s: %s", self.worker_id, scan_id, exc)
            await ScanRepository.fail_scan(scan_id=scan_id, error_message=str(exc), worker_id=self.worker_id)
        except Exception as exc:
            logger.exception("Worker %s encountered error on scan %s: %s", self.worker_id, scan_id, exc)
            failed = await ScanRepository.fail_scan(
                scan_id=scan_id,
                error_message=str(exc),
                worker_id=self.worker_id,
            )
            if not failed:
                logger.warning(
                    "Worker %s could not record failure for scan %s (ownership lost). Failure write discarded.",
                    self.worker_id,
                    scan_id,
                )
        finally:
            stop_heartbeat.set()
            await self._await_cancelled(heartbeat_task)
            close = getattr(agent, "close", None)
            if callable(close):
                try:
                    close()
                except Exception:
                    pass
            try:
                await ScanRepository.scrub_secrets(scan_id)
            except Exception as exc:
                logger.warning("Failed to scrub credentials for scan %s: %s", scan_id, exc)
            if scan_record.schedule_id:
                try:
                    from backend.app.services.schedules import notify_scan_finished

                    await notify_scan_finished(scan_id)
                except Exception as exc:
                    logger.warning("Auto-scan alert for scan %s failed: %s", scan_id, exc)

    @staticmethod
    async def _await_cancelled(task: asyncio.Task) -> None:
        if task.done():
            return
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass

    # ------------------------------------------------------------------
    # Polling loop
    # ------------------------------------------------------------------
    async def _recover_stale(self) -> None:
        try:
            recovered = await ScanRepository.recover_stale_scans(stale_threshold_seconds=STALE_SCAN_THRESHOLD_SECONDS)
            if recovered:
                logger.warning("Worker %s recovered %d stale scans: %s", self.worker_id, len(recovered), recovered)
        except Exception as exc:
            logger.warning("Stale scan recovery failed: %s", exc)

    def _spawn(self, record: ScanRecord) -> None:
        task = asyncio.create_task(self.execute_scan(record), name=f"scan-{record.scan_id}")
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)
        # A finished scan frees a slot: look for queued work right away.
        task.add_done_callback(lambda _t: self.wake())

    async def _run_due_schedules(self) -> None:
        try:
            from backend.app.services.schedules import run_due_schedules

            queued = await run_due_schedules()
            if queued:
                logger.info("Worker %s queued %d auto-scan(s).", self.worker_id, queued)
        except Exception as exc:
            logger.warning("Checking auto-scans failed: %s", exc)

    async def run_loop(self, poll_interval: float | None = None) -> None:
        """Continuously claim and execute queued scans with bounded concurrency."""
        self._running = True
        self._wakeup = asyncio.Event()

        connected = await check_db_connectivity()
        if not connected:
            raise RuntimeError("Worker cannot connect to database on startup.")

        await self._recover_stale()
        last_recovery = time.monotonic()
        last_activity = time.monotonic()
        last_schedule_check = 0.0

        idle_delay = poll_interval or IDLE_POLL_MIN_SECONDS
        logger.info("Worker %s polling for queued scans (concurrency=%d)...", self.worker_id, self.concurrency)

        try:
            while self._running:
                try:
                    now = time.monotonic()
                    busy = bool(self._tasks) or now - last_activity < ACTIVITY_WINDOW_SECONDS
                    recovery_interval = STALE_RECOVERY_INTERVAL_SECONDS if busy else IDLE_RECOVERY_INTERVAL_SECONDS
                    if now - last_recovery >= recovery_interval:
                        await self._recover_stale()
                        last_recovery = time.monotonic()

                    if now - last_schedule_check >= SCHEDULE_CHECK_SECONDS:
                        last_schedule_check = now
                        await self._run_due_schedules()

                    if len(self._tasks) < self.concurrency:
                        claimed = await ScanRepository.claim_next_queued_scan(worker_id=self.worker_id)
                        if claimed:
                            self._spawn(claimed)
                            last_activity = time.monotonic()
                            idle_delay = poll_interval or IDLE_POLL_MIN_SECONDS
                            continue

                    # Idle (or at capacity): wait for a wake-up signal or the poll interval.
                    self._wakeup.clear()
                    try:
                        await asyncio.wait_for(self._wakeup.wait(), timeout=idle_delay)
                        last_activity = time.monotonic()
                        idle_delay = poll_interval or IDLE_POLL_MIN_SECONDS
                    except asyncio.TimeoutError:
                        if poll_interval is None:
                            # Stay responsive while busy; back off fully only when idle.
                            ceiling = 5.0 if (self._tasks or time.monotonic() - last_activity < 60) else IDLE_POLL_MAX_SECONDS
                            idle_delay = min(idle_delay * 1.5, ceiling)
                except asyncio.CancelledError:
                    raise
                except Exception as exc:
                    logger.error("Worker loop exception: %s", exc)
                    await asyncio.sleep(ERROR_BACKOFF_SECONDS)
        finally:
            self._running = False
            if self._tasks:
                logger.info("Worker %s waiting for %d running scan(s) to stop...", self.worker_id, len(self._tasks))
                for task in list(self._tasks):
                    task.cancel()
                await asyncio.gather(*self._tasks, return_exceptions=True)


async def main() -> None:
    """CLI entrypoint for running a standalone scan worker."""
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
        handlers=[logging.StreamHandler(sys.stdout)],
    )
    settings.validate_production_config()

    worker = ScanWorker()

    def handle_signal(*args: Any) -> None:
        logger.info("Shutdown signal received, stopping worker...")
        worker.stop()

    try:
        signal.signal(signal.SIGINT, handle_signal)
        signal.signal(signal.SIGTERM, handle_signal)
    except Exception:
        pass

    await worker.run_loop()


if __name__ == "__main__":
    asyncio.run(main())
