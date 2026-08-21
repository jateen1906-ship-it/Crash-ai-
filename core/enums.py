from enum import Enum


class ResultStatus(str, Enum):
    PASS = "PASS"
    WARNING = "WARNING"
    FAIL = "FAIL"
    ERROR = "ERROR"


class Severity(str, Enum):
    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"
    CRITICAL = "CRITICAL"


class EvaluationMethod(str, Enum):
    DETERMINISTIC = "DETERMINISTIC"
    RULE_BASED = "RULE_BASED"
    ENSEMBLE = "ENSEMBLE"
    GEMINI_SEMANTIC = "GEMINI_SEMANTIC"


class ScanMode(str, Enum):
    QUICK = "QUICK"
    STANDARD = "STANDARD"
    DEEP = "DEEP"


class RiskLevel(str, Enum):
    LOW_RISK = "LOW RISK"
    MODERATE_RISK = "MODERATE RISK"
    HIGH_RISK = "HIGH RISK"
    CRITICAL_RISK = "CRITICAL RISK"
