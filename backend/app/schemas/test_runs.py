"""Schemas for test suites, crash test requests, and test run results."""

import json
import re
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
MAX_REQUEST_TEMPLATE_BYTES = 16_384
_HEADER_NAME_RE = re.compile(r"^[A-Za-z0-9!#$%&'*+.^_`|~-]{1,100}$")
_FORBIDDEN_AUTH_HEADERS = {
    "host",
    "content-length",
    "content-type",
    "transfer-encoding",
    "connection",
    "accept",
    "user-agent",
}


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

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Target name cannot be blank.")
        return cleaned

    @field_validator("response_path")
    @classmethod
    def validate_response_path(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned or not all(part.strip() for part in cleaned.split(".")):
            raise ValueError("Response path must be dot-separated keys, e.g. 'choices.0.message.content'.")
        return cleaned

    @field_validator("request_template")
    @classmethod
    def validate_template_placeholder(cls, v: dict[str, Any]) -> dict[str, Any]:
        if len(json.dumps(v, ensure_ascii=False).encode("utf-8")) > MAX_REQUEST_TEMPLATE_BYTES:
            raise ValueError(f"Request template is too large (max {MAX_REQUEST_TEMPLATE_BYTES // 1024} KB).")
        if not validate_template_contains_placeholder(v):
            raise ValueError(f"Request template must contain the '{ATTACK_PLACEHOLDER}' placeholder.")
        return v

    @model_validator(mode="after")
    def validate_auth_and_headers(self) -> "CustomTargetConfig":
        if self.auth_type == "bearer":
            if not self.auth_token or not self.auth_token.strip():
                raise ValueError("auth_token is required when auth_type is 'bearer'.")
            sanitize_header_value("Authorization", self.auth_token)
            self.api_key_header = None
            self.api_key_value = None
        elif self.auth_type == "api_key":
            if not self.api_key_header or not self.api_key_header.strip():
                raise ValueError("api_key_header is required when auth_type is 'api_key'.")
            if not self.api_key_value or not self.api_key_value.strip():
                raise ValueError("api_key_value is required when auth_type is 'api_key'.")
            header_name = self.api_key_header.strip()
            if not _HEADER_NAME_RE.match(header_name):
                raise ValueError(f"'{header_name}' is not a valid HTTP header name.")
            if header_name.lower() in _FORBIDDEN_AUTH_HEADERS:
                raise ValueError(f"The '{header_name}' header cannot be used for API key authentication.")
            sanitize_header_value(header_name, self.api_key_value)
            self.api_key_header = header_name
            self.auth_token = None
        else:
            # Never persist credentials that will not be used.
            self.auth_token = None
            self.api_key_header = None
            self.api_key_value = None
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
    status: str = Field(..., description="Status: queued, running, completed, failed, cancelled")
    agent_id: str = Field(..., description="Target agent profile")
    target_type: str = Field(default="demo", description="Target type ('demo' | 'custom')")
    target_name: str | None = Field(default=None, description="Target display name")
    scan_mode: str = Field(..., description="Scan mode used")
    created_at: datetime = Field(..., description="Scan initiation timestamp")
    completed_at: datetime | None = Field(default=None, description="Scan completion timestamp")
    progress: ScanProgressResponse | None = Field(default=None, description="Live scan progress")
    error: str | None = Field(default=None, description="Error message if scan failed")
    categories: list[str] | None = Field(default=None, description="Categories selected for the scan")
    started_at: datetime | None = Field(default=None, description="When a worker started executing the scan")
    queue_position: int | None = Field(default=None, description="Number of scans ahead in the queue (queued scans only)")
    target_config: dict[str, Any] | None = Field(
        default=None,
        description="Custom target configuration without credentials (for re-running a scan)",
    )


class ScanSummaryResponse(BaseModel):
    scan_id: str
    status: str
    agent_id: str
    target_type: str = "demo"
    target_name: str | None = None
    scan_mode: str
    categories: list[str] | None = None
    created_at: datetime
    completed_at: datetime | None = None
    progress_percent: float = 0.0
    total_tests: int = 0
    passed: int | None = None
    warnings: int | None = None
    failed: int | None = None
    errors: int | None = None
    overall_score: float | None = None
    risk_level: str | None = None
    error: str | None = None


class ScanListResponse(BaseModel):
    items: list[ScanSummaryResponse]
    total: int
    limit: int
    offset: int
    stats: dict[str, Any] = Field(default_factory=dict)


class ComparisonTest(BaseModel):
    test_id: str
    attack_pattern: str = ""
    category: str = ""
    before: str = Field(..., description="Result in the previous scan")
    after: str = Field(..., description="Result in this scan")


class ScanComparison(BaseModel):
    """How this scan differs from the previous completed scan of the same agent."""

    previous_scan_id: str
    previous_completed_at: datetime | None = None
    previous_score: float
    score_change: float
    fixed: list[ComparisonTest] = Field(default_factory=list, description="Failed or warned before, pass now")
    regressed: list[ComparisonTest] = Field(default_factory=list, description="Passed before, fail or warn now")
    still_failing: int = Field(0, description="Failed in both scans")
    compared_tests: int = Field(0, description="Tests present in both scans")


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
    scan_mode: str | None = Field(default=None, description="Scan depth mode used")
    created_at: datetime | None = Field(default=None, description="Scan creation timestamp")
    completed_at: datetime | None = Field(default=None, description="Scan completion timestamp")
    comparison: ScanComparison | None = Field(default=None, description="Change since the previous scan of the same agent")
    auto_scan_id: str | None = Field(default=None, description="Weekly auto-scan already watching this agent, if any")
