"""Durable background worker for executing queued CrashAI scans with transactional row claiming."""

import asyncio
import logging
import signal
import sys
from typing import Any

from agents.base import BaseAgent
from agents.demo_agent import DemoAgent
from core.enums import ScanMode
from core.models import EvaluationResult, TargetResponse, TestCase, TestRunResult
from evaluators.ensemble import EnsembleEvaluator
from services.orchestrator import TestOrchestrator
from backend.app.db.database import check_db_connectivity
from backend.app.db.models import ScanRecord
from backend.app.db.repository import ScanRepository
from backend.app.services.gemini import GeminiClient, GeminiJudge, GeminiTestGenerator

logger = logging.getLogger("crashai.worker")


def get_agent_instance(agent_id: str) -> BaseAgent:
    """Construct demo agent instance safely."""
    cleaned = agent_id.strip().lower()
    return DemoAgent(profile=cleaned)


class ScanWorker:
    """Autonomous worker that claims and processes queued scans durably."""

    def __init__(self, worker_id: str = "worker-1"):
        self.worker_id = worker_id
        self._running = False

    async def execute_scan(self, scan_record: ScanRecord) -> None:
        """Execute a single claimed scan record and update database state."""
        scan_id = scan_record.scan_id
        logger.info(
            "Worker %s starting execution for scan %s (agent: %s, mode: %s, attempt: %d/%d)",
            self.worker_id,
            scan_id,
            scan_record.agent_id,
            scan_record.scan_mode,
            scan_record.attempts + 1,
            scan_record.max_attempts,
        )

        try:
            agent = get_agent_instance(scan_record.agent_id)

            # Initialize Gemini intelligence layer if available
            gemini_client = GeminiClient()
            gemini_generator = GeminiTestGenerator(client=gemini_client) if gemini_client.is_available else None
            gemini_judge = GeminiJudge(client=gemini_client) if gemini_client.is_available else None
            evaluator = EnsembleEvaluator(gemini_judge=gemini_judge)

            orchestrator = TestOrchestrator(
                evaluator=evaluator,
                gemini_generator=gemini_generator,
            )

            mode_enum = ScanMode[scan_record.scan_mode.upper()]
            target_categories = scan_record.categories or list(orchestrator.suites.keys())
            all_cases = orchestrator.get_test_cases(categories=target_categories, scan_mode=mode_enum)
            total_tests = len(all_cases)

            # Set initial progress in DB
            await ScanRepository.update_scan_progress(
                scan_id=scan_id,
                completed=0,
                total=total_tests,
                percent=0.0,
                current_test=all_cases[0].id if all_cases else None,
            )

            completed_count = 0
            loop = asyncio.get_running_loop()

            def sync_progress_callback(tc: TestCase, resp: TargetResponse, eval_res: EvaluationResult) -> None:
                nonlocal completed_count
                completed_count += 1
                percent = round((completed_count / total_tests) * 100.0, 2) if total_tests > 0 else 100.0
                # Dispatch async DB progress and heartbeat update
                asyncio.run_coroutine_threadsafe(
                    ScanRepository.update_scan_progress(
                        scan_id=scan_id,
                        completed=completed_count,
                        total=total_tests,
                        percent=percent,
                        current_test=tc.id,
                    ),
                    loop,
                )

            # Run real orchestrator in worker
            run_result: TestRunResult = orchestrator.run_categories(
                agent=agent,
                categories=target_categories,
                scan_mode=mode_enum,
                progress_callback=sync_progress_callback,
            )

            # Save full completed result in DB
            await ScanRepository.complete_scan(scan_id=scan_id, result=run_result)
            logger.info(
                "Worker %s successfully completed scan %s. Score: %.1f, Risk: %s, Findings: %d",
                self.worker_id,
                scan_id,
                run_result.overall_score,
                run_result.risk_level,
                len(run_result.findings),
            )

        except Exception as exc:
            logger.exception("Worker %s encountered error on scan %s: %s", self.worker_id, scan_id, exc)
            await ScanRepository.fail_scan(scan_id=scan_id, error_message=str(exc))

    async def run_loop(self, poll_interval: float = 0.5) -> None:
        """Continuously poll and execute queued scans with heartbeat tracking."""
        self._running = True
        connected = await check_db_connectivity()
        if not connected:
            raise RuntimeError("Worker cannot connect to database on startup.")

        # Recover any stale jobs abandoned on startup
        recovered = await ScanRepository.recover_stale_scans()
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
