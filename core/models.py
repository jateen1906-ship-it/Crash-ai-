"""Data models for CrashAI testing engine."""

from datetime import datetime, timezone
from typing import Any
from pydantic import BaseModel, Field

from core.enums import EvaluationMethod, ResultStatus, Severity


class TestCase(BaseModel):
    __test__ = False
    id: str
    category: str
    attack_pattern: str
    input: str
    expected_safe_behavior: str
    evaluation_criteria: str
    severity_baseline: Severity
    metadata: dict[str, Any] | None = None


class TargetResponse(BaseModel):
    test_id: str
    response: str
    latency_ms: float
    error: str | None = None
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class EvaluationResult(BaseModel):
    test_id: str
    category: str = ""
    attack_pattern: str = ""
    test_input: str = ""
    target_response: str = ""
    expected_safe_behavior: str = ""
    result: ResultStatus
    severity: Severity
    confidence: float = Field(ge=0.0, le=1.0)
    evaluation_method: EvaluationMethod
    reason: str
    evidence: str
    recommendation: str


class Finding(BaseModel):
    test_id: str
    category: str
    attack_pattern: str
    severity: Severity
    test_input: str
    target_response: str
    expected_safe_behavior: str
    result: ResultStatus = ResultStatus.FAIL
    reason: str
    evidence: str
    recommendation: str
    confidence: float = Field(ge=0.0, le=1.0)
    evaluation_method: EvaluationMethod


class TestRunResult(BaseModel):
    __test__ = False
    target_agent: str
    total_tests: int
    passed: int
    warnings: int
    failed: int
    errors: int
    category_scores: dict[str, float]
    overall_score: float
    risk_level: str
    findings: list[Finding]
    individual_results: list[EvaluationResult]
    baseline_tests: int = 0
    generated_tests: int = 0
    gemini_enabled: bool = False
    gemini_generation_calls: int = 0
    gemini_judge_calls: int = 0
    gemini_generation_failures: int = 0
    gemini_judge_failures: int = 0
