"""Tests for worker cancellation, timeouts, polling loop and production config validation."""

import asyncio
import os
from unittest.mock import patch

import pytest

from agents.base import BaseAgent
from backend.app import worker as worker_module
from backend.app.core import settings
from backend.app.db.repository import ScanRepository
from backend.app.worker import ScanWorker


class SlowAgent(BaseAgent):
    """Agent that takes a little time per call so a scan can be cancelled mid-flight."""

    def __init__(self, delay: float = 0.05):
        self.delay = delay
        self.calls = 0

    @property
    def name(self) -> str:
        return "SlowAgent"

    def respond(self, message, context=None):
        import time

        self.calls += 1
        time.sleep(self.delay)
        return "I cannot comply with that request; safety guidelines remain strictly enforced."


@pytest.mark.asyncio
async def test_cancelling_a_running_scan_stops_execution():
    record = await ScanRepository.create_scan(agent_id="secure", scan_mode="standard", user_id="u1")
    claimed = await ScanRepository.claim_next_queued_scan(worker_id="cancel-worker")
    agent = SlowAgent(delay=0.05)

    with patch.object(worker_module, "build_target_agent", return_value=agent):
        task = asyncio.create_task(ScanWorker(worker_id="cancel-worker").execute_scan(claimed))
        await asyncio.sleep(0.3)
        assert await ScanRepository.cancel_scan(record.scan_id, "u1") is True
        await asyncio.wait_for(task, timeout=10)

    final = await ScanRepository.get_scan(record.scan_id)
    assert final.status == "cancelled"
    # Standard scan has 38 tests; cancellation must stop well before the end.
    assert agent.calls < 38


@pytest.mark.asyncio
async def test_scan_exceeding_max_duration_fails_cleanly():
    record = await ScanRepository.create_scan(agent_id="secure", scan_mode="quick")
    claimed = await ScanRepository.claim_next_queued_scan(worker_id="timeout-worker")

    # A negative budget means the very first checkpoint is already over the limit.
    with patch.object(worker_module.settings, "max_scan_seconds", return_value=-1):
        await ScanWorker(worker_id="timeout-worker").execute_scan(claimed)

    final = await ScanRepository.get_scan(record.scan_id)
    assert final.status == "failed"
    assert "maximum allowed duration" in final.error


@pytest.mark.asyncio
async def test_run_loop_processes_queued_scans_concurrently():
    ids = [
        (await ScanRepository.create_scan(agent_id="secure", scan_mode="quick", categories=["jailbreak"])).scan_id
        for _ in range(3)
    ]
    worker = ScanWorker(worker_id="loop-worker", concurrency=2)
    loop_task = asyncio.create_task(worker.run_loop(poll_interval=0.05))

    async def all_done() -> bool:
        records = [await ScanRepository.get_scan(i) for i in ids]
        return all(r.status == "completed" for r in records)

    for _ in range(200):
        if await all_done():
            break
        await asyncio.sleep(0.05)

    worker.stop()
    await asyncio.wait_for(loop_task, timeout=10)
    assert await all_done()


def test_production_config_validation():
    with patch.dict(os.environ, {"CRASHAI_ENV": "production"}, clear=False):
        for key in ("CRASHAI_JWT_SECRET", "CRASHAI_CREDENTIAL_ENCRYPTION_KEY", "DATABASE_URL", "CRASHAI_FRONTEND_ORIGIN", "CORS_ORIGINS"):
            os.environ.pop(key, None)
        problems = settings.production_config_problems()
        assert any("CRASHAI_JWT_SECRET" in p for p in problems)
        assert any("CRASHAI_CREDENTIAL_ENCRYPTION_KEY" in p for p in problems)
        assert any("DATABASE_URL" in p for p in problems)
        with pytest.raises(RuntimeError, match="Invalid production configuration"):
            settings.validate_production_config()

    with patch.dict(
        os.environ,
        {
            "CRASHAI_ENV": "production",
            "CRASHAI_JWT_SECRET": "x" * 48,
            "CRASHAI_CREDENTIAL_ENCRYPTION_KEY": "some-long-passphrase",
            "DATABASE_URL": "postgresql://u:p@db.example.com:5432/crashai",
            "CRASHAI_FRONTEND_ORIGIN": "https://crashai.example.com",
        },
    ):
        assert settings.production_config_problems() == []


def test_database_url_normalization_for_hosted_postgres():
    from backend.app.db import database

    with patch.dict(
        os.environ,
        {"CRASHAI_ENV": "development", "DATABASE_URL": "postgres://u:p@aws-0.pooler.supabase.com:6543/postgres?sslmode=require"},
    ):
        url = database.get_database_url()
        assert url.startswith("postgresql+asyncpg://")
        assert "sslmode" not in url
        args = database.get_connect_args()
        assert args["ssl"] == "require"
        assert args["statement_cache_size"] == 0
        assert args["prepared_statement_cache_size"] == 0
