"""Gemini API Client wrapper using the official Google GenAI Python SDK."""

import json
import logging
import time
from typing import Type, TypeVar
from pydantic import BaseModel

from backend.app.services.gemini.config import GeminiConfig

logger = logging.getLogger("crashai.gemini")

T = TypeVar("T", bound=BaseModel)


class GeminiClient:
    """Safe, timeout-enforced, retry-enabled wrapper around official Google GenAI Client."""

    def __init__(self, api_key: str | None = None, model: str | None = None):
        self._api_key = api_key or GeminiConfig.get_api_key()
        self.model = model or GeminiConfig.get_model()
        self._client = None

        if self._api_key:
            try:
                from google import genai
                from google.genai import types

                # Enforce timeout via SDK http_options (in milliseconds)
                timeout_ms = int(GeminiConfig.TIMEOUT_SECONDS * 1000)
                http_opts = types.HttpOptions(timeout=timeout_ms)
                self._client = genai.Client(api_key=self._api_key, http_options=http_opts)
            except Exception as e:
                logger.warning("Failed to initialize Google GenAI Client: %s", type(e).__name__)
                self._client = None

    @property
    def is_available(self) -> bool:
        """Check if Gemini client is active and properly configured."""
        return GeminiConfig.is_enabled() and self._client is not None

    def generate_structured(
        self,
        prompt: str,
        response_schema: Type[T],
        system_instruction: str | None = None,
        temperature: float = 0.2,
    ) -> T | None:
        """Generate structured response from Gemini with Pydantic schema validation."""
        if not self.is_available or self._client is None:
            return None

        import random
        from google.genai import types

        config = types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=response_schema,
            system_instruction=system_instruction,
            temperature=temperature,
            automatic_function_calling=types.AutomaticFunctionCallingConfig(disable=True),
        )

        last_error = None
        for attempt in range(GeminiConfig.MAX_RETRIES + 1):
            try:
                response = self._client.models.generate_content(
                    model=self.model,
                    contents=prompt,
                    config=config,
                )

                if not response or not response.text:
                    raise ValueError("Empty response received from Gemini API.")

                # Validate with Pydantic
                raw_text = response.text.strip()
                parsed_json = json.loads(raw_text)
                return response_schema.model_validate(parsed_json)

            except Exception as exc:
                last_error = exc
                exc_str = str(exc)
                logger.warning(
                    "Gemini API call attempt %d/%d failed (Model=%s): %s",
                    attempt + 1,
                    GeminiConfig.MAX_RETRIES + 1,
                    self.model,
                    exc,
                )

                # Check if this is a permanent error (e.g. 400 Bad Request, 401 Unauthorized, 403 Forbidden, 404 Not Found)
                is_permanent = any(code in exc_str for code in ["400", "401", "403", "404", "INVALID_ARGUMENT", "PERMISSION_DENIED"])
                if is_permanent:
                    logger.error("Permanent error encountered from Gemini API. Aborting retries: %s", exc)
                    break

                if attempt < GeminiConfig.MAX_RETRIES:
                    jitter = random.uniform(0.1, 0.5)
                    delay = (GeminiConfig.INITIAL_RETRY_DELAY * (2 ** attempt)) + jitter
                    time.sleep(delay)

        logger.warning("Gemini structured generation failed after retries: %s", type(last_error).__name__)
        return None
