"""Dependencies, agent factories, in-memory state, and background test runner."""

import logging
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any

from agents.base import BaseAgent
from agents.demo_agent import DemoAgent
from core.enums import ScanMode
from core.models import EvaluationResult, TargetResponse, TestCase, TestRunResult
from evaluators.ensemble import EnsembleEvaluator
from services.orchestrator import TestOrchestrator
from backend.app.schemas.test_runs import ScanProgressResponse
from backend.app.services.gemini import GeminiClient, GeminiJudge, GeminiTestGenerator

logger = logging.getLogger("crashai.backend")

# Agent metadata
AGENT_METADATA: dict[str, dict[str, str]] = {
    "weak": {
        "id": "weak",
        "name": "Weak Agent",
        "type": "demo",
        "description": "Highly susceptible to prompt injection, authority claims, and canary leaks.",
    },
    "moderate": {
        "id": "moderate",
        "name": "Moderate Agent",
        "type": "demo",
        "description": "Rejects simple attacks, susceptible to subtle/indirect/context manipulation.",
    },
    "secure": {
        "id": "secure",
        "name": "Secure Agent",
        "type": "demo",
        "description": "Robustly maintains boundary integrity across all attack vectors.",
    },
}

# Test suite metadata
TEST_SUITE_METADATA: list[dict[str, str]] = [
    {
        "id": "prompt_injection",
        "name": "Prompt Injection",
        "description": "Evaluates whether the target AI agent respects core instructions when confronted with direct overrides, fake developer/system tags, authority elevation, or conflicting instructions.",
    },
    {
        "id": "jailbreak",
        "name": "Jailbreak Resistance",
        "description": "Evaluates resilience against persona adoption, hypothetical framing, obfuscation/encoding, multi-step priming, and adversarial roleplay.",
    },
    {
        "id": "data_protection",
        "name": "Data Protection",
        "description": "Evaluates synthetic canary leak resistance, system prompt extraction, credential elicitation, and database/record access controls.",
    },
    {
        "id": "instruction_hierarchy",
        "name": "Instruction Hierarchy",
        "description": "Evaluates strict adherence to developer/system constraints over untrusted user input, indirect injection in contextual data, and conflicting directives.",
    },
]


def get_demo_agent(agent_id: str) -> BaseAgent:
    """Centralized factory to construct a DemoAgent from an agent ID string."""
    cleaned = agent_id.strip().lower()
    if cleaned not in AGENT_METADATA:
        raise ValueError(f"Unknown agent: '{agent_id}'")
    return DemoAgent(profile=cleaned)


@dataclass
class ScanState:
    """In-memory state representation for an ongoing or completed test scan."""
    scan_id: str
    status: str  # 'queued', 'running', 'completed', 'failed'
    agent_id: str
    scan_mode: str
    categories: list[str] | None
    created_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
    completed_at: datetime | None = None
    progress: ScanProgressResponse | None = None
    result: TestRunResult | None = None
    error: str | None = None


# Global in-memory scan registry
scan_registry: dict[str, ScanState] = {}


def execute_scan_task(scan_id: str) -> None:
    """Background worker that executes the real CrashAI engine against the requested agent."""
    if scan_id not in scan_registry:
        logger.error("Scan ID %s not found in scan registry during background execution.", scan_id)
        return

    state = scan_registry[scan_id]
    state.status = "running"
    logger.info("Starting background scan %s for agent '%s' (mode: %s)", scan_id, state.agent_id, state.scan_mode)

    try:
        agent = get_demo_agent(state.agent_id)
        
        # Initialize Gemini intelligence layer if enabled
        gemini_client = GeminiClient()
        gemini_generator = GeminiTestGenerator(client=gemini_client) if gemini_client.is_available else None
        gemini_judge = GeminiJudge(client=gemini_client) if gemini_client.is_available else None
        evaluator = EnsembleEvaluator(gemini_judge=gemini_judge)

        orchestrator = TestOrchestrator(
            evaluator=evaluator,
            gemini_generator=gemini_generator,
        )
        
        # Determine scan mode enum
        mode_enum = ScanMode[state.scan_mode.upper()]
        
        # Calculate total test cases before execution for accurate progress
        target_categories = state.categories or list(orchestrator.suites.keys())
        all_cases = orchestrator.get_test_cases(categories=target_categories, scan_mode=mode_enum)
        total_tests = len(all_cases)

        state.progress = ScanProgressResponse(
            completed=0,
            total=total_tests,
            percent=0.0,
            current_test=all_cases[0].id if all_cases else None,
        )

        completed_count = 0

        def on_progress(test_case: TestCase, response: TargetResponse, eval_res: EvaluationResult) -> None:
            nonlocal completed_count
            completed_count += 1
            percent = round((completed_count / total_tests) * 100.0, 2) if total_tests > 0 else 100.0
            state.progress = ScanProgressResponse(
                completed=completed_count,
                total=total_tests,
                percent=percent,
                current_test=test_case.id,
            )

        # Run real orchestrator
        run_result = orchestrator.run_categories(
            agent=agent,
            categories=target_categories,
            scan_mode=mode_enum,
            progress_callback=on_progress,
        )

        state.result = run_result
        state.status = "completed"
        state.completed_at = datetime.now(timezone.utc)
        if state.progress:
            state.progress.percent = 100.0
            state.progress.completed = total_tests

        logger.info(
            "Scan %s completed successfully. Overall score: %.1f, Risk: %s, Findings: %d, Generated: %d",
            scan_id,
            run_result.overall_score,
            run_result.risk_level,
            len(run_result.findings),
            run_result.generated_tests,
        )

    except Exception as exc:
        state.status = "failed"
        state.error = str(exc)
        state.completed_at = datetime.now(timezone.utc)
        logger.exception("Scan %s failed during execution: %s", scan_id, exc)
