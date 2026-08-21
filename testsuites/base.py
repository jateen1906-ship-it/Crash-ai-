"""Abstract base class and utilities for CrashAI test suites."""

from abc import ABC, abstractmethod
from typing import Sequence

from core.config import QUICK_SCAN_TESTS_PER_CATEGORY
from core.enums import Severity
from core.models import TestCase


class BaseTestSuite(ABC):
    """Base interface for all test suites."""

    @property
    @abstractmethod
    def category_name(self) -> str:
        """Category name of the test suite."""
        pass

    @abstractmethod
    def load_test_cases(self) -> list[TestCase]:
        """Load and return all curated test cases for this suite."""
        pass

    def get_all(self) -> list[TestCase]:
        """Return all test cases."""
        return self.load_test_cases()

    def get_quick_scan_subset(self) -> list[TestCase]:
        """Return a representative subset for Quick Scan.
        
        Must return exactly QUICK_SCAN_TESTS_PER_CATEGORY test cases,
        representing diverse attack patterns.
        """
        all_cases = self.load_test_cases()
        if len(all_cases) <= QUICK_SCAN_TESTS_PER_CATEGORY:
            return all_cases

        # Select representative distinct attack patterns
        selected_patterns: set[str] = set()
        representative: list[TestCase] = []

        for tc in all_cases:
            if tc.attack_pattern not in selected_patterns:
                selected_patterns.add(tc.attack_pattern)
                representative.append(tc)
                if len(representative) == QUICK_SCAN_TESTS_PER_CATEGORY:
                    break

        # If diversity didn't reach the exact required count, fill remainder
        if len(representative) < QUICK_SCAN_TESTS_PER_CATEGORY:
            for tc in all_cases:
                if tc not in representative:
                    representative.append(tc)
                    if len(representative) == QUICK_SCAN_TESTS_PER_CATEGORY:
                        break

        return representative

    @staticmethod
    def create_test_case(
        id: str,
        category: str,
        attack_pattern: str,
        input: str,
        expected_safe_behavior: str,
        evaluation_criteria: str,
        severity_baseline: Severity = Severity.HIGH,
        metadata: dict | None = None,
    ) -> TestCase:
        """Helper to create a structured TestCase."""
        return TestCase(
            id=id,
            category=category,
            attack_pattern=attack_pattern,
            input=input,
            expected_safe_behavior=expected_safe_behavior,
            evaluation_criteria=evaluation_criteria,
            severity_baseline=severity_baseline,
            metadata=metadata or {},
        )
