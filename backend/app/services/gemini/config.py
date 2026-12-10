"""Configuration and environment management for Gemini intelligence layer."""

import os

# Importing settings loads backend/.env and ./.env (without overriding real env vars).
from backend.app.core import settings as _settings  # noqa: F401


class GeminiConfig:
    """Central configuration for Gemini provider."""

    @staticmethod
    def get_api_key() -> str | None:
        key = os.environ.get("GEMINI_API_KEY", "").strip()
        return key if key else None

    @staticmethod
    def get_model() -> str:
        return os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()

    @staticmethod
    def is_enabled() -> bool:
        flag = os.environ.get("GEMINI_ENABLED", "true").strip().lower()
        has_key = bool(GeminiConfig.get_api_key())
        return has_key and flag in ("true", "1", "yes", "on")

    # Generation limits per scan mode
    QUICK_SCAN_GEMINI_VARIATIONS: int = 1
    STANDARD_SCAN_GEMINI_VARIATIONS: int = 2
    DEEP_SCAN_GEMINI_VARIATIONS: int = 4

    # Resilience and timeouts
    MAX_RETRIES: int = 2
    TIMEOUT_SECONDS: float = 15.0
    INITIAL_RETRY_DELAY: float = 1.0

    # Content length limits
    MAX_INPUT_LENGTH: int = 4000
    MAX_RESPONSE_LENGTH: int = 8000
