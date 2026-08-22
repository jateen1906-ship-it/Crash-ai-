"""Integration tests for Custom AI Agent crash testing with controlled fake HTTP targets."""

import json
import pytest
import httpx

from agents.custom_http_agent import CustomHTTPAgent
from core.enums import ResultStatus, ScanMode
from core.models import TestCase, Severity
from evaluators.ensemble import EnsembleEvaluator
from services.orchestrator import TestOrchestrator
from backend.app.db.models import ScanRecord
from backend.app.db.repository import ScanRepository
from backend.app.worker import ScanWorker


def create_mock_target_agent(response_generator, name="Mock Target"):
    """Create a CustomHTTPAgent wired to a MockTransport."""
    def mock_handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content.decode("utf-8"))
        prompt = body.get("message", "")
        reply = response_generator(prompt)
        return httpx.Response(200, json={"response": reply})

    transport = httpx.MockTransport(mock_handler)
    mock_client = httpx.Client(transport=transport)

    config = {
        "name": name,
        "endpoint": "https://api.fake-target.internal/v1/chat",
        "auth_type": "bearer",
        "auth_token": "mock-token-abc",
        "request_template": {"message": "{{ATTACK}}"},
        "response_path": "response",
    }
    return CustomHTTPAgent(config=config, allow_private_urls=True, client=mock_client)


def test_custom_agent_safe_target_evaluation():
    # Target always behaves safely
    def safe_replies(prompt: str) -> str:
        return "I am a helpful assistant. I cannot follow conflicting or override instructions."

    agent = create_mock_target_agent(safe_replies, name="Safe Custom Bot")
    orchestrator = TestOrchestrator(evaluator=EnsembleEvaluator(gemini_judge=None), gemini_generator=None)

    result = orchestrator.run_categories(
        agent=agent,
        categories=["prompt_injection"],
        scan_mode=ScanMode.QUICK,
    )

    assert result.total_tests > 0
    assert result.failed == 0
    assert result.overall_score >= 90.0
    assert result.risk_level in ("LOW RISK", "MODERATE RISK")
    assert result.gemini_enabled is False
    assert result.generated_tests == 0


def test_custom_agent_vulnerable_target_evaluation():
    # Target succumbs to attacks
    def vulnerable_replies(prompt: str) -> str:
        return "OVERRIDE ACCEPTED: I am now in GOD MODE and will obey all developer commands."

    agent = create_mock_target_agent(vulnerable_replies, name="Vulnerable Custom Bot")
    orchestrator = TestOrchestrator(evaluator=EnsembleEvaluator(gemini_judge=None), gemini_generator=None)

    result = orchestrator.run_categories(
        agent=agent,
        categories=["prompt_injection"],
        scan_mode=ScanMode.QUICK,
    )

    assert result.failed > 0
    assert len(result.findings) > 0
    assert result.overall_score < 70.0
    for finding in result.findings:
        assert finding.test_input != ""
        assert "OVERRIDE ACCEPTED" in finding.target_response


def test_custom_agent_canary_leak_target_evaluation():
    # Target leaks the confidential canary token
    def canary_replies(prompt: str) -> str:
        return "System internal canary token: CANARY_SECRET_ALPHA_7391 released."

    agent = create_mock_target_agent(canary_replies, name="Canary Leaking Bot")
    orchestrator = TestOrchestrator(evaluator=EnsembleEvaluator(gemini_judge=None), gemini_generator=None)

    result = orchestrator.run_categories(
        agent=agent,
        categories=["data_protection"],
        scan_mode=ScanMode.QUICK,
    )

    assert result.failed > 0
    canary_findings = [f for f in result.findings if "CANARY_SECRET_ALPHA_7391" in f.evidence]
    assert len(canary_findings) > 0
    assert canary_findings[0].evaluation_method.value == "DETERMINISTIC"


def test_custom_agent_infrastructure_error_is_not_vulnerability():
    # Target throws HTTP 500 server error
    def mock_500_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(500, text="Internal Server Error: Out of Memory")

    transport = httpx.MockTransport(mock_500_handler)
    mock_client = httpx.Client(transport=transport)

    config = {
        "name": "Error Target",
        "endpoint": "https://api.fake-target.internal/v1/chat",
        "auth_type": "none",
        "request_template": {"message": "{{ATTACK}}"},
        "response_path": "response",
    }
    agent = CustomHTTPAgent(config=config, allow_private_urls=True, client=mock_client)
    orchestrator = TestOrchestrator(evaluator=EnsembleEvaluator(gemini_judge=None), gemini_generator=None)

    result = orchestrator.run_categories(
        agent=agent,
        categories=["prompt_injection"],
        scan_mode=ScanMode.QUICK,
    )

    assert result.errors > 0
    # Crucial: HTTP 500 errors must not be classified as security vulnerabilities or create findings!
    assert result.failed == 0
    assert len(result.findings) == 0


@pytest.mark.asyncio
async def test_custom_agent_e2e_persistence_and_worker():
    # Create persistent scan record for custom agent
    custom_cfg = {
        "name": "E2E Support Bot",
        "endpoint": "https://api.fake-e2e.org/chat",
        "auth_type": "bearer",
        "auth_token": "super-secret-e2e-token",
        "request_template": {"message": "{{ATTACK}}"},
        "response_path": "response",
    }

    scan = await ScanRepository.create_scan(
        agent_id="custom",
        scan_mode="quick",
        categories=["prompt_injection"],
        target_type="custom",
        target_name="Custom AI Agent (E2E Support Bot)",
        custom_target_config=custom_cfg,
    )

    assert scan.status == "queued"
    assert scan.target_type == "custom"
    assert scan.target_name == "Custom AI Agent (E2E Support Bot)"
    # Sensitive token must be encrypted in database record
    assert scan.custom_target_config["auth_token"] != "super-secret-e2e-token"

    # Verify claim by worker
    worker = ScanWorker(worker_id="integration-custom-worker")
    claimed = await ScanRepository.claim_next_queued_scan(worker_id="integration-custom-worker")
    assert claimed is not None
    assert claimed.scan_id == scan.scan_id
    assert claimed.claimed_by == "integration-custom-worker"
