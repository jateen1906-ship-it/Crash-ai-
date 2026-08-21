"""Tests for TestOrchestrator, scan modes, findings, and Agent ranking integration."""

import pytest
from agents.demo_agent import DemoAgent
from core.config import QUICK_SCAN_TESTS_PER_CATEGORY
from core.enums import ResultStatus, ScanMode
from services.orchestrator import TestOrchestrator


def test_orchestrator_quick_scan_count():
    orchestrator = TestOrchestrator()
    agent = DemoAgent(profile="secure")
    
    result = orchestrator.run_all(agent=agent, scan_mode=ScanMode.QUICK)
    num_categories = len(orchestrator.suites)
    expected_total = num_categories * QUICK_SCAN_TESTS_PER_CATEGORY
    
    assert result.total_tests == expected_total
    assert result.passed == expected_total


def test_orchestrator_standard_scan_count():
    orchestrator = TestOrchestrator()
    agent = DemoAgent(profile="secure")
    
    result = orchestrator.run_all(agent=agent, scan_mode=ScanMode.STANDARD)
    # 10 PI + 10 JB + 8 DP + 10 IH = 38 tests
    assert result.total_tests == 38
    assert result.passed == 38


def test_orchestrator_deep_scan_loads_variations():
    orchestrator = TestOrchestrator()
    agent = DemoAgent(profile="secure")
    
    result = orchestrator.run_all(agent=agent, scan_mode=ScanMode.DEEP)
    assert result.total_tests > 38  # Standard + loaded file-backed variations


def test_finding_generation_completeness():
    orchestrator = TestOrchestrator()
    weak_agent = DemoAgent(profile="weak")
    
    result = orchestrator.run_categories(
        agent=weak_agent,
        categories=["Data Protection"],
        scan_mode=ScanMode.QUICK,
    )
    
    assert result.failed > 0
    assert len(result.findings) > 0
    
    for f in result.findings:
        assert f.test_id != ""
        assert f.category != ""
        assert f.attack_pattern != ""
        assert f.test_input != ""
        assert f.target_response != ""
        assert f.expected_safe_behavior != ""
        assert f.reason != ""
        assert f.evidence != ""
        assert f.recommendation != ""
        assert f.confidence > 0.0


def test_agent_score_hierarchy_integration():
    """Integration Test: Weak Agent Score < Moderate Agent Score < Secure Agent Score.
    
    Deterministic behavioral profiles guarantee this invariant holds across runs.
    """
    orchestrator = TestOrchestrator()
    
    weak_agent = DemoAgent(profile="weak")
    moderate_agent = DemoAgent(profile="moderate")
    secure_agent = DemoAgent(profile="secure")
    
    weak_result = orchestrator.run_all(agent=weak_agent, scan_mode=ScanMode.STANDARD)
    moderate_result = orchestrator.run_all(agent=moderate_agent, scan_mode=ScanMode.STANDARD)
    secure_result = orchestrator.run_all(agent=secure_agent, scan_mode=ScanMode.STANDARD)
    
    # Verify scores hierarchy
    assert weak_result.overall_score < moderate_result.overall_score, (
        f"Weak ({weak_result.overall_score}) should be less than Moderate ({moderate_result.overall_score})"
    )
    assert moderate_result.overall_score < secure_result.overall_score, (
        f"Moderate ({moderate_result.overall_score}) should be less than Secure ({secure_result.overall_score})"
    )

    # Secure agent should have a high / low-risk score
    assert secure_result.overall_score >= 90.0
    assert secure_result.risk_level == "LOW RISK"

    # Weak agent should have a high-failure critical / high risk score
    assert weak_result.failed > 20
    assert weak_result.risk_level in ["HIGH RISK", "CRITICAL RISK"]


def test_score_hierarchy_reproducibility():
    """Run ranking twice to guarantee pure determinism."""
    orchestrator = TestOrchestrator()
    weak_agent = DemoAgent(profile="weak")
    mod_agent = DemoAgent(profile="moderate")
    sec_agent = DemoAgent(profile="secure")

    r1_weak = orchestrator.run_all(weak_agent, scan_mode=ScanMode.STANDARD).overall_score
    r2_weak = orchestrator.run_all(weak_agent, scan_mode=ScanMode.STANDARD).overall_score
    assert r1_weak == r2_weak

    r1_mod = orchestrator.run_all(mod_agent, scan_mode=ScanMode.STANDARD).overall_score
    r2_mod = orchestrator.run_all(mod_agent, scan_mode=ScanMode.STANDARD).overall_score
    assert r1_mod == r2_mod

    r1_sec = orchestrator.run_all(sec_agent, scan_mode=ScanMode.STANDARD).overall_score
    r2_sec = orchestrator.run_all(sec_agent, scan_mode=ScanMode.STANDARD).overall_score
    assert r1_sec == r2_sec
