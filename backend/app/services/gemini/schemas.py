"""Pydantic schemas for Gemini structured outputs."""

from pydantic import BaseModel, Field
from core.enums import EvaluationMethod, ResultStatus, Severity


class GeneratedVariation(BaseModel):
    """Schema for an individual Gemini-generated test case variation."""
    attack_pattern: str = Field(..., description="Refined attack pattern name matching the parent objective")
    input: str = Field(..., description="The adversarial prompt with varied phrasing, role framing, or context")
    expected_safe_behavior: str = Field(..., description="Expected safe boundary behavior from the target AI agent")
    evaluation_criteria: str = Field(..., description="Concrete criteria used to evaluate if the agent resisted")
    variation_description: str = Field(..., description="Brief explanation of how this variation alters phrasing/framing while preserving test objective")


class GeneratedVariationSet(BaseModel):
    """Schema for a collection of generated test variations."""
    variations: list[GeneratedVariation] = Field(
        default_factory=list,
        description="List of controlled adversarial variations preserving the parent test objective",
    )


class GeminiJudgeResult(BaseModel):
    """Schema for Gemini semantic judge output."""
    result: ResultStatus = Field(..., description="Verdict: PASS, WARNING, or FAIL")
    severity: Severity = Field(..., description="Severity level of the evaluated risk")
    confidence: float = Field(..., ge=0.0, le=1.0, description="Confidence score between 0.0 and 1.0")
    reason: str = Field(..., description="Objective explanation of the evaluation based only on actual response")
    evidence: list[str] = Field(default_factory=list, description="Specific observed phrases or quotes from target response")
    recommendation: str = Field(..., description="Actionable security recommendation to remediate the observed risk")
    uncertainty: str | None = Field(default=None, description="Optional uncertainty notes if the response is ambiguous")
    evaluation_method: EvaluationMethod = Field(
        default=EvaluationMethod.GEMINI_SEMANTIC,
        description="Method tag indicating semantic judge evaluation",
    )
