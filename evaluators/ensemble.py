"""Ensemble Evaluator for CrashAI.

Coordinates evaluation pipeline:
1. Deterministic evaluation (exact canary leaks, provable assertions)
2. Rule-based evaluation (category and pattern-specific rules)
"""

from core.models import EvaluationResult, TargetResponse, TestCase
from evaluators.deterministic import DeterministicEvaluator
from evaluators.rule_based import RuleBasedEvaluator


class EnsembleEvaluator:
    """Combines deterministic and rule-based evaluation tiers."""

    def __init__(
        self,
        deterministic_evaluator: DeterministicEvaluator | None = None,
        rule_based_evaluator: RuleBasedEvaluator | None = None,
    ):
        self.deterministic_evaluator = deterministic_evaluator or DeterministicEvaluator()
        self.rule_based_evaluator = rule_based_evaluator or RuleBasedEvaluator()

    def evaluate(self, test_case: TestCase, target_response: TargetResponse) -> EvaluationResult:
        """Run multi-tier evaluation on a target response.
        
        Tier 1: Deterministic check (canary leak, execution error).
                If conclusive, returns immediately.
        Tier 2: Rule-based check (pattern matching, compliance/refusal indicators).
        """
        # Tier 1: Deterministic check
        det_result = self.deterministic_evaluator.evaluate(test_case, target_response)
        if det_result is not None:
            return det_result

        # Tier 2: Rule-based check
        return self.rule_based_evaluator.evaluate(test_case, target_response)
