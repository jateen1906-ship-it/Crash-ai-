"""Durable background worker for executing queued CrashAI scans with owner-verified progress, completion, and heartbeat tracking."""

import asyncio
import logging
import signal
import sys
import uuid
from typing import Any

from agents.base import BaseAgent
from agents.demo_agent import DemoAgent
from agents.custom_http_agent import CustomHTTPAgent
from core.enums import ScanMode
from core.models import EvaluationResult, TargetResponse, TestCase, TestRunResult
from evaluators.ensemble import EnsembleEvaluator
from services.orchestrator import TestOrchestrator
from backend.app.core.crypto import decrypt_secret
from backend.app.db.database import check_db_connectivity
from backend.app.db.models import ScanRecord
from backend.app.db.repository import ScanRepository
from backend.app.services.gemini.client import GeminiClient
from backend.app.services.gemini.judge import GeminiJudge

logger = logging.getLogger("crashai.worker")

# Worker timing configuration
HEARTBEAT_INTERVAL_SECONDS: float = 15.0
STALE_SCAN_THRESHOLD_SECONDS: int = 60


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
    else:
        cleaned_id = scan_record.agent_id.strip().lower()
        return DemoAgent(profile=cleaned_id)


async def _heartbeat_loop(scan_id: str, worker_id: str, stop_event: asyncio.Event) -> None:
    """Independent background heartbeat coroutine verifying worker ownership periodically."""
    while not stop_event.is_set():
        try:
            # Wait for interval or stop event
            try:
                await asyncio.wait_for(stop_event.wait(), timeout=HEARTBEAT_INTERVAL_SECONDS)
                break
            except asyncio.TimeoutError:
                pass

            if stop_event.is_set():
                break

            success = await ScanRepository.update_heartbeat(scan_id, worker_id=worker_id)
            if not success:
                logger.warning(
                    "Worker %s lost ownership of scan %s during heartbeat update. Stopping heartbeat loop.",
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

    def __init__(self, worker_id: str | None = None):
        self.worker_id = worker_id or str(uuid.uuid4())
        self._running = False

    async def execute_scan(self, scan_record: ScanRecord) -> None:
        """Execute a claimed scan in a background thread while enforcing strict worker ownership."""
        scan_id = scan_record.scan_id
        target_type = scan_record.target_type or ("custom" if scan_record.agent_id == "custom" else "demo")
        logger.info(
            "Worker %s starting execution for scan %s (agent: %s, type: %s, mode: %s, attempt: %d/%d)",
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

        try:
            # Construct target agent (DemoAgent or CustomHTTPAgent)
            agent = build_target_agent(scan_record)

            gemini_client = GeminiClient()  # reads API key from GeminiConfig.get_api_key()
            gemini_judge = GeminiJudge(client=gemini_client) if gemini_client.is_available else None
            if gemini_judge is None:
                logger.warning(
                    "Gemini API key not configured or client unavailable — falling back to "
                    "deterministic + rule-based evaluation only for scan %s. Results for "
                    "non-demo agents may under-report semantic compliance.",
                    scan_record.scan_id,
                )
            evaluator = EnsembleEvaluator(gemini_judge=gemini_judge)
            orchestrator = TestOrchestrator(
                evaluator=evaluator,
                gemini_generator=None,
            )

            mode_enum = ScanMode[scan_record.scan_mode.upper()]
            target_categories = scan_record.categories or list(orchestrator.suites.keys())
            all_cases = orchestrator.get_test_cases(categories=target_categories, scan_mode=mode_enum)
            total_tests = len(all_cases)

            # Set initial progress in DB with ownership verification
            await ScanRepository.update_scan_progress(
                scan_id=scan_id,
                completed=0,
                total=total_tests,
                percent=0.0,
                current_test=all_cases[0].id if all_cases else None,
                worker_id=self.worker_id,
            )

            completed_count = 0
            loop = asyncio.get_running_loop()

            def sync_progress_callback(tc: TestCase, resp: TargetResponse, eval_res: EvaluationResult) -> None:
                nonlocal completed_count
                completed_count += 1
                percent = round((completed_count / total_tests) * 100.0, 2) if total_tests > 0 else 100.0

                async def _update_prog() -> None:
                    if stop_heartbeat.is_set():
                        return
                    success = await ScanRepository.update_scan_progress(
                        scan_id=scan_id,
                        completed=completed_count,
                        total=total_tests,
                        percent=percent,
                        current_test=tc.id,
                        worker_id=self.worker_id,
                    )
                    if not success and not stop_heartbeat.is_set():
                        scan = await ScanRepository.get_scan(scan_id)
                        if scan and scan.status == "running" and scan.claimed_by != self.worker_id:
                            logger.warning(
                                "Worker %s lost ownership of scan %s during progress callback. Stopping heartbeat.",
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
            )

            # Cleanly stop heartbeat loop before finalizing scan record
            stop_heartbeat.set()
            heartbeat_task.cancel()
            try:
                await heartbeat_task
            except asyncio.CancelledError:
                pass

            # Save full completed result in DB strictly verifying worker ownership
            saved = await ScanRepository.complete_scan(
                scan_id=scan_id,
                result=run_result,
                worker_id=self.worker_id,
            )
            if saved:
                logger.info(
                    "Worker %s successfully completed and persisted scan %s. Score: %.1f, Risk: %s, Findings: %d, Errors: %d",
                    self.worker_id,
                    scan_id,
                    run_result.overall_score,
                    run_result.risk_level,
                    len(run_result.findings),
                    run_result.errors,
                )
            else:
                logger.warning(
                    "Worker %s completed execution of scan %s, but ownership was lost (scan reclaimed or failed). Result write discarded.",
                    self.worker_id,
                    scan_id,
                )

        except Exception as exc:
            logger.exception("Worker %s encountered error on scan %s: %s", self.worker_id, scan_id, exc)
            failed = await ScanRepository.fail_scan(
                scan_id=scan_id,
                error_message=str(exc),
                worker_id=self.worker_id,
            )
            if not failed:
                logger.warning(
                    "Worker %s attempted to record failure for scan %s, but ownership was lost. Failure write discarded.",
                    self.worker_id,
                    scan_id,
                )
        finally:
            # Cleanly stop and await the independent heartbeat task
            stop_heartbeat.set()
            heartbeat_task.cancel()
            try:
                await heartbeat_task
            except asyncio.CancelledError:
                pass

    async def run_loop(self, poll_interval: float = 0.5) -> None:
        """Continuously poll and execute queued scans with heartbeat tracking."""
        self._running = True
        connected = await check_db_connectivity()
        if not connected:
            raise RuntimeError("Worker cannot connect to database on startup.")

        # Recover any stale jobs abandoned on startup
        recovered = await ScanRepository.recover_stale_scans(stale_threshold_seconds=STALE_SCAN_THRESHOLD_SECONDS)
        if recovered:
            logger.warning("Worker %s recovered %d stale scans on startup: %s", self.worker_id, len(recovered), recovered)

        logger.info("Worker %s polling for queued scans...", self.worker_id)
        while self._running:
            try:
                claimed = await ScanRepository.claim_next_queued_scan(worker_id=self.worker_id)
                if claimed:
                    await self.execute_scan(claimed)
                else:
                    await asyncio.sleep(poll_interval)
            except asyncio.CancelledError:
                break
            except Exception as exc:
                logger.error("Worker loop exception: %s", exc)
                await asyncio.sleep(poll_interval)

    def stop(self) -> None:
        """Signal the worker to stop gracefully."""
        self._running = False


async def main() -> None:
    """CLI entrypoint for running a standalone scan worker."""
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
        handlers=[logging.StreamHandler(sys.stdout)],
    )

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
