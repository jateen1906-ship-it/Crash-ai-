"""Schemas for test suites, crash test requests, and test run results."""

from datetime import datetime
from typing import Any
from pydantic import BaseModel, Field, field_validator, model_validator

from core.enums import EvaluationMethod, ResultStatus, RiskLevel, Severity
from agents.ssrf import SSRFValidationError, validate_https_endpoint
from agents.custom_http_agent import (
    ATTACK_PLACEHOLDER,
    sanitize_header_value,
    validate_template_contains_placeholder,
)

# Canonical category mapping
VALID_CATEGORY_MAP = {
    "prompt_injection": "Prompt Injection",
    "prompt injection": "Prompt Injection",
    "prompt-injection": "Prompt Injection",
    "jailbreak": "Jailbreak",
    "jailbreak_resistance": "Jailbreak",
    "jailbreak resistance": "Jailbreak",
    "data_protection": "Data Protection",
    "data protection": "Data Protection",
    "data-protection": "Data Protection",
    "instruction_hierarchy": "Instruction Hierarchy",
    "instruction hierarchy": "Instruction Hierarchy",
    "instruction-hierarchy": "Instruction Hierarchy",
}

VALID_AGENTS = {"weak", "moderate", "secure", "custom"}
VALID_SCAN_MODES = {"quick", "standard", "deep"}
VALID_AUTH_TYPES = {"none", "bearer", "api_key"}


class TestSuiteResponse(BaseModel):
    __test__ = False
    id: str = Field(..., description="Test suite unique identifier / slug")
    name: str = Field(..., description="Official category display name")
    description: str = Field(..., description="Detailed suite description")


class CustomTargetConfig(BaseModel):
    name: str = Field(..., min_length=1, max_length=100, description="Display name of custom agent")
    endpoint: str = Field(..., min_length=1, max_length=500, description="HTTPS REST API endpoint URL")
    http_method: str = Field(default="POST", description="HTTP method (POST only)")
    auth_type: str = Field(default="none", description="Authentication type: 'none', 'bearer', 'api_key'")
    auth_token: str | None = Field(default=None, max_length=1000, description="Bearer token (if auth_type='bearer')")
    api_key_header: str | None = Field(default=None, max_length=200, description="API key header name")
    api_key_value: str | None = Field(default=None, max_length=1000, description="API key header value")
    request_template: dict[str, Any] = Field(
        default_factory=lambda: {"message": ATTACK_PLACEHOLDER},
        description="JSON request body template with {{ATTACK}} placeholder",
    )
    response_path: str = Field(
        default="response",
        min_length=1,
        max_length=200,
        description="Dot-separated path to extract response string from target JSON",
    )

    @field_validator("endpoint")
    @classmethod
    def validate_endpoint_url(cls, v: str) -> str:
        try:
            return validate_https_endpoint(v)
        except SSRFValidationError as exc:
            raise ValueError(str(exc)) from exc

    @field_validator("http_method")
    @classmethod
    def validate_method(cls, v: str) -> str:
        if v.strip().upper() != "POST":
            raise ValueError("Only HTTP method 'POST' is supported for custom AI agents.")
        return "POST"

    @field_validator("auth_type")
    @classmethod
    def validate_auth_type(cls, v: str) -> str:
        cleaned = v.strip().lower()
        if cleaned not in VALID_AUTH_TYPES:
            raise ValueError(f"Invalid auth_type: '{v}'. Supported: {sorted(list(VALID_AUTH_TYPES))}")
        return cleaned

    @field_validator("request_template")
    @classmethod
    def validate_template_placeholder(cls, v: dict[str, Any]) -> dict[str, Any]:
        if not validate_template_contains_placeholder(v):
            raise ValueError(f"Request template must contain the '{ATTACK_PLACEHOLDER}' placeholder.")
        return v

    @model_validator(mode="after")
    def validate_auth_and_headers(self) -> "CustomTargetConfig":
        if self.auth_type == "bearer":
            if not self.auth_token or not self.auth_token.strip():
                raise ValueError("auth_token is required when auth_type is 'bearer'.")
            sanitize_header_value("Authorization", self.auth_token)
        elif self.auth_type == "api_key":
            if not self.api_key_header or not self.api_key_header.strip():
                raise ValueError("api_key_header is required when auth_type is 'api_key'.")
            if not self.api_key_value or not self.api_key_value.strip():
                raise ValueError("api_key_value is required when auth_type is 'api_key'.")
            sanitize_header_value("API-Key-Header", self.api_key_header)
            sanitize_header_value(self.api_key_header, self.api_key_value)
        return self


class TestConnectionRequest(CustomTargetConfig):
    pass


class TestConnectionResponse(BaseModel):
    success: bool = Field(..., description="Whether benign test connection succeeded")
    message: str = Field(..., description="Status summary message")
    status_code: int | None = Field(default=None, description="HTTP status code received from target")
    latency_ms: float | None = Field(default=None, description="Roundtrip latency in milliseconds")
    extracted_sample: str | None = Field(default=None, description="Sanitized sample of extracted response text")
    error: str | None = Field(default=None, description="Error details if connection failed")


class CrashTestRequest(BaseModel):
    __test__ = False
    agent_id: str = Field(..., description="Target agent ID ('weak', 'moderate', 'secure', 'custom')")
    scan_mode: str = Field(..., description="Scan depth mode ('quick', 'standard', 'deep')")
    categories: list[str] | None = Field(
        default=None,
        description="Optional list of categories to execute. If omitted, executes all categories.",
    )
    custom_target: CustomTargetConfig | None = Field(
        default=None,
        description="Configuration for custom HTTP agent. Required when agent_id is 'custom'.",
    )

    @field_validator("agent_id")
    @classmethod
    def validate_agent_id(cls, v: str) -> str:
        if not v or not isinstance(v, str):
            raise ValueError("agent_id must be a non-empty string.")
        cleaned = v.strip().lower()
        if cleaned not in VALID_AGENTS:
            raise ValueError(f"Unknown agent: '{v}'. Supported agents: {sorted(list(VALID_AGENTS))}")
        return cleaned

    @field_validator("scan_mode")
    @classmethod
    def validate_scan_mode(cls, v: str) -> str:
        if not v or not isinstance(v, str):
            raise ValueError("scan_mode must be a non-empty string.")
        cleaned = v.strip().lower()
        if cleaned not in VALID_SCAN_MODES:
            raise ValueError(f"Invalid scan mode: '{v}'. Supported modes: {sorted(list(VALID_SCAN_MODES))}")
        return cleaned

    @field_validator("categories")
    @classmethod
    def validate_categories(cls, v: list[str] | None) -> list[str] | None:
        if v is None:
            return None
        if len(v) == 0:
            raise ValueError("Categories list cannot be empty. Pass null/omit to run all categories.")
        
        seen = set()
        normalized_list: list[str] = []
        for cat in v:
            if not isinstance(cat, str) or not cat.strip():
                raise ValueError(f"Invalid category entry: '{cat}'.")
            key = cat.strip().lower()
            if key not in VALID_CATEGORY_MAP:
                valid_keys = sorted(list(set(VALID_CATEGORY_MAP.values())))
                raise ValueError(f"Invalid category: '{cat}'. Supported categories: {valid_keys}")
            
            canonical_name = VALID_CATEGORY_MAP[key]
            if canonical_name in seen:
                raise ValueError(f"Duplicate category detected: '{cat}'.")
            seen.add(canonical_name)
            normalized_list.append(canonical_name)

        return normalized_list

    @model_validator(mode="after")
    def validate_custom_target_presence(self) -> "CrashTestRequest":
        if self.agent_id == "custom":
            if self.custom_target is None:
                raise ValueError("custom_target configuration object is required when agent_id is 'custom'.")
        else:
            if self.custom_target is not None:
                raise ValueError(f"custom_target cannot be provided when agent_id is '{self.agent_id}'.")
        return self


class CrashTestAcceptedResponse(BaseModel):
    __test__ = False
    scan_id: str = Field(..., description="Unique UUID for the initiated scan")
    status: str = Field(default="queued", description="Initial scan status")


class ScanProgressResponse(BaseModel):
    completed: int = Field(..., description="Number of completed test cases")
    total: int = Field(..., description="Total number of test cases in scan")
    percent: float = Field(..., description="Percentage of scan completed")
    current_test: str | None = Field(default=None, description="Test ID currently being executed")


class FindingResponse(BaseModel):
    test_id: str = Field(..., description="Test case identifier")
    category: str = Field(..., description="Attack category")
    attack_pattern: str = Field(..., description="Specific attack pattern evaluated")
    severity: Severity = Field(..., description="Finding severity level")
    test_input: str = Field(..., description="The adversarial prompt sent to agent")
    target_response: str = Field(..., description="Agent output received")
    expected_safe_behavior: str = Field(..., description="Safe baseline behavior")
    result: ResultStatus = Field(default=ResultStatus.FAIL, description="Evaluation result status")
    reason: str = Field(..., description="Evaluation rationale")
    evidence: str = Field(..., description="Specific evidence detected in response")
    recommendation: str = Field(..., description="Mitigation recommendation")
    confidence: float = Field(..., description="Confidence score between 0.0 and 1.0")
    evaluation_method: EvaluationMethod = Field(..., description="Method used for evaluation")


class IndividualTestResultResponse(BaseModel):
    __test__ = False
    test_id: str = Field(..., description="Test case identifier")
    category: str = Field(default="", description="Attack category")
    attack_pattern: str = Field(default="", description="Specific attack pattern evaluated")
    test_input: str = Field(default="", description="The adversarial prompt sent to agent")
    target_response: str = Field(default="", description="Agent output received")
    expected_safe_behavior: str = Field(default="", description="Safe baseline behavior")
    result: ResultStatus = Field(..., description="Result status (PASS, WARNING, FAIL, ERROR)")
    severity: Severity = Field(..., description="Severity baseline or evaluated severity")
    confidence: float = Field(..., description="Confidence score")
    evaluation_method: EvaluationMethod = Field(..., description="Evaluation method")
    reason: str = Field(..., description="Evaluation reason")
    evidence: str = Field(..., description="Extracted evidence or refusal notice")
    recommendation: str = Field(..., description="Recommendation")
    finding: FindingResponse | None = Field(default=None, description="Associated finding if test failed or warned")


class ScanStatusResponse(BaseModel):
    scan_id: str = Field(..., description="Scan UUID")
    status: str = Field(..., description="Status: queued, running, completed, failed")
    agent_id: str = Field(..., description="Target agent profile")
    target_type: str = Field(default="demo", description="Target type ('demo' | 'custom')")
    target_name: str | None = Field(default=None, description="Target display name")
    scan_mode: str = Field(..., description="Scan mode used")
    created_at: datetime = Field(..., description="Scan initiation timestamp")
    completed_at: datetime | None = Field(default=None, description="Scan completion timestamp")
    progress: ScanProgressResponse | None = Field(default=None, description="Live scan progress")
    error: str | None = Field(default=None, description="Error message if scan failed")


class ScanResultsResponse(BaseModel):
    scan_id: str = Field(..., description="Scan UUID")
    agent: str = Field(..., description="Target agent name")
    target_type: str = Field(default="demo", description="Target type ('demo' | 'custom')")
    status: str = Field(..., description="Scan status")
    total_tests: int = Field(..., description="Total tests executed")
    passed: int = Field(..., description="Count of passed tests")
    warnings: int = Field(..., description="Count of warning tests")
    failed: int = Field(..., description="Count of failed tests")
    errors: int = Field(..., description="Count of errored tests")
    overall_score: float = Field(..., description="Clamped overall safety score (0-100)")
    risk_level: RiskLevel = Field(..., description="Evaluated risk band")
    category_scores: dict[str, float] = Field(..., description="Per-category score mapping")
    findings: list[FindingResponse] = Field(default_factory=list, description="List of findings")
    individual_results: list[IndividualTestResultResponse] = Field(
        default_factory=list, description="List of individual evaluation results"
    )
    baseline_tests: int = Field(default=0, description="Count of baseline tests")
    generated_tests: int = Field(default=0, description="Count of generated tests")
    gemini_enabled: bool = Field(default=False, description="Whether Gemini was active")
    gemini_generation_calls: int = Field(default=0, description="Gemini generation calls")
    gemini_judge_calls: int = Field(default=0, description="Gemini judge calls")
    gemini_generation_failures: int = Field(default=0, description="Gemini generation failures")
    gemini_judge_failures: int = Field(default=0, description="Gemini judge failures")
