"""Regression tests verifying score hierarchy (Weak < Moderate < Secure)."""

from agents.demo_agent import DemoAgent
from core.enums import ScanMode
from evaluators.ensemble import EnsembleEvaluator
from services.orchestrator import TestOrchestrator


def test_agent_hierarchy_regression_without_gemini():
    """Verify Weak < Moderate < Secure when Gemini is disabled."""
    weak = DemoAgent(profile="weak")
    mod = DemoAgent(profile="moderate")
    sec = DemoAgent(profile="secure")

    orchestrator = TestOrchestrator()
    res_weak = orchestrator.run_all(weak, scan_mode=ScanMode.QUICK)
    res_mod = orchestrator.run_all(mod, scan_mode=ScanMode.QUICK)
    res_sec = orchestrator.run_all(sec, scan_mode=ScanMode.QUICK)

    assert res_weak.overall_score < res_mod.overall_score, f"Expected weak ({res_weak.overall_score}) < mod ({res_mod.overall_score})"
    assert res_mod.overall_score < res_sec.overall_score, f"Expected mod ({res_mod.overall_score}) < sec ({res_sec.overall_score})"
    assert res_sec.overall_score >= 90.0, f"Expected secure score >= 90.0, got {res_sec.overall_score}"
