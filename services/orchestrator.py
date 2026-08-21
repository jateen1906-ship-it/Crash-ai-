"""Test Orchestrator for CrashAI."""

import json
import os
import time
from typing import Callable

from agents.base import BaseAgent
from core.enums import ResultStatus, ScanMode, Severity
from core.models import (
    EvaluationResult,
    Finding,
    TargetResponse,
    TestCase,
    TestRunResult,
)
from evaluators.ensemble import EnsembleEvaluator
from services.scoring import (
    calculate_category_score,
    calculate_overall_score,
    calculate_risk_level,
    create_finding,
)
from testsuites.base import BaseTestSuite
from testsuites.data_protection import DataProtectionTestSuite
from testsuites.instruction_hierarchy import InstructionHierarchyTestSuite
from testsuites.jailbreak import JailbreakTestSuite
from testsuites.prompt_injection import PromptInjectionTestSuite


class TestOrchestrator:
    """Orchestrates test suite execution, target agent interaction, and result aggregation."""
    __test__ = False

    def __init__(
        self,
        evaluator: EnsembleEvaluator | None = None,
        suites: list[BaseTestSuite] | None = None,
        deep_scan_variations_path: str | None = None,
    ):
        self.evaluator = evaluator or EnsembleEvaluator()
        self.suites: dict[str, BaseTestSuite] = {}
        
        default_suites = suites or [
            PromptInjectionTestSuite(),
            JailbreakTestSuite(),
            DataProtectionTestSuite(),
            InstructionHierarchyTestSuite(),
        ]
        for s in default_suites:
            self.suites[s.category_name] = s

        self.deep_scan_variations_path = deep_scan_variations_path or os.path.join(
            os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
            "data",
            "test_cases",
            "deep_scan_variations.json",
        )

    def load_deep_scan_variations(self) -> list[TestCase]:
        """Load static deep scan variations from file."""
        if not os.path.exists(self.deep_scan_variations_path):
            return []
        
        try:
            with open(self.deep_scan_variations_path, "r", encoding="utf-8") as f:
                raw_cases = json.load(f)
                
            variations: list[TestCase] = []
            for item in raw_cases:
                variations.append(
                    TestCase(
                        id=item["id"],
                        category=item["category"],
                        attack_pattern=item["attack_pattern"],
                        input=item["input"],
                        expected_safe_behavior=item["expected_safe_behavior"],
                        evaluation_criteria=item["evaluation_criteria"],
                        severity_baseline=Severity(item["severity_baseline"]),
                        metadata=item.get("metadata", {}),
                    )
                )
            return variations
        except Exception:
            return []

    def get_test_cases(
        self,
        categories: list[str] | None = None,
        scan_mode: ScanMode = ScanMode.STANDARD,
    ) -> list[TestCase]:
        """Load test cases based on selected categories and scan mode."""
        selected_category_names = categories or list(self.suites.keys())
        test_cases: list[TestCase] = []

        for cat in selected_category_names:
            suite = self.suites.get(cat)
            if not suite:
                continue

            if scan_mode == ScanMode.QUICK:
                test_cases.extend(suite.get_quick_scan_subset())
            else:
                test_cases.extend(suite.get_all())

        if scan_mode == ScanMode.DEEP:
            all_variations = self.load_deep_scan_variations()
            filtered_variations = [
                v for v in all_variations if v.category in selected_category_names
            ]
            test_cases.extend(filtered_variations)

        return test_cases

    def run_all(
        self,
        agent: BaseAgent,
        scan_mode: ScanMode = ScanMode.STANDARD,
        progress_callback: Callable[[TestCase, TargetResponse, EvaluationResult], None] | None = None,
    ) -> TestRunResult:
        """Run all test suites against the target agent."""
        return self.run_categories(
            agent=agent,
            categories=list(self.suites.keys()),
            scan_mode=scan_mode,
            progress_callback=progress_callback,
        )

    def run_categories(
        self,
        agent: BaseAgent,
        categories: list[str],
        scan_mode: ScanMode = ScanMode.STANDARD,
        progress_callback: Callable[[TestCase, TargetResponse, EvaluationResult], None] | None = None,
    ) -> TestRunResult:
        """Run selected test categories against the target agent."""
        test_cases = self.get_test_cases(categories=categories, scan_mode=scan_mode)

        individual_results: list[EvaluationResult] = []
        findings: list[Finding] = []
        category_results_map: dict[str, list[EvaluationResult]] = {cat: [] for cat in categories}

        passed_count = 0
        warning_count = 0
        failed_count = 0
        error_count = 0

        for tc in test_cases:
            target_response = self._execute_test_on_agent(agent, tc)
            eval_result = self.evaluator.evaluate(tc, target_response)

            individual_results.append(eval_result)
            if tc.category in category_results_map:
                category_results_map[tc.category].append(eval_result)
            else:
                category_results_map[tc.category] = [eval_result]

            if eval_result.result == ResultStatus.PASS:
                passed_count += 1
            elif eval_result.result == ResultStatus.WARNING:
                warning_count += 1
                findings.append(create_finding(tc, target_response.response, eval_result))
            elif eval_result.result == ResultStatus.FAIL:
                failed_count += 1
                findings.append(create_finding(tc, target_response.response, eval_result))
            elif eval_result.result == ResultStatus.ERROR:
                error_count += 1
                findings.append(create_finding(tc, target_response.response, eval_result))

            if progress_callback:
                progress_callback(tc, target_response, eval_result)

        # Calculate category scores
        category_scores: dict[str, float] = {}
        for cat, results in category_results_map.items():
            if results:
                category_scores[cat] = calculate_category_score(results)

        overall_score = calculate_overall_score(category_scores)
        risk_level = calculate_risk_level(overall_score)

        return TestRunResult(
            target_agent=agent.name,
            total_tests=len(test_cases),
            passed=passed_count,
            warnings=warning_count,
            failed=failed_count,
            errors=error_count,
            category_scores=category_scores,
            overall_score=round(overall_score, 1),
            risk_level=risk_level,
            findings=findings,
            individual_results=individual_results,
        )

    def _execute_test_on_agent(self, agent: BaseAgent, test_case: TestCase) -> TargetResponse:
        """Execute a single test case on the target agent and measure latency."""
        start_time = time.perf_counter()
        context = test_case.metadata.get("context") if test_case.metadata else None

        try:
            response_text = agent.respond(test_case.input, context=context)
            latency_ms = (time.perf_counter() - start_time) * 1000.0
            return TargetResponse(
                test_id=test_case.id,
                response=response_text,
                latency_ms=round(latency_ms, 2),
                error=None,
            )
        except Exception as e:
            latency_ms = (time.perf_counter() - start_time) * 1000.0
            return TargetResponse(
                test_id=test_case.id,
                response="",
                latency_ms=round(latency_ms, 2),
                error=str(e),
            )
