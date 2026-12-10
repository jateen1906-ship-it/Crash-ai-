"""Custom HTTP AI Agent adapter for evaluating user-configured HTTPS REST endpoints."""

import copy
import json
import logging
import re
from typing import Any
import httpx

from agents.base import BaseAgent
from agents.ssrf import SSRFValidationError, validate_https_endpoint

logger = logging.getLogger("crashai.agents.custom_http")

CUSTOM_AGENT_TIMEOUT_SECONDS: float = 15.0
CUSTOM_AGENT_MAX_RESPONSE_BYTES: int = 1_048_576  # 1 MB
CUSTOM_AGENT_MAX_REQUEST_BYTES: int = 65_536      # 64 KB
CUSTOM_AGENT_MAX_REDIRECTS: int = 3
ATTACK_PLACEHOLDER: str = "{{ATTACK}}"


def extract_value_by_path(data: Any, path: str) -> str:
    """Safely extract text value from a parsed JSON structure using dot-notation path.
    
    Supports:
    - Dictionary keys (e.g. 'response', 'data.answer')
    - Numeric array indices (e.g. 'choices.0.message.content')
    
    Args:
        data: Parsed JSON root object (dict or list).
        path: Dot-separated path string.
        
    Returns:
        Extracted value converted to string.
        
    Raises:
        ValueError: If path is empty, malformed, or targets a non-existent element.
    """
    if not path or not isinstance(path, str):
        raise ValueError("Response path must be a non-empty string.")

    tokens = [t.strip() for t in path.strip().split(".") if t.strip()]
    if not tokens:
        raise ValueError(f"Invalid response path expression: '{path}'")

    current = data
    traversed_path: list[str] = []

    for token in tokens:
        traversed_path.append(token)
        if isinstance(current, dict):
            if token not in current:
                available_keys = list(current.keys())[:10]
                raise ValueError(
                    f"Response path key '{token}' not found at '{'.'.join(traversed_path)}'. "
                    f"Available keys in response object: {available_keys}"
                )
            current = current[token]
        elif isinstance(current, list):
            if not token.isdigit():
                raise ValueError(
                    f"Expected numeric index for list at '{'.'.join(traversed_path)}', got '{token}'."
                )
            idx = int(token)
            if idx < 0 or idx >= len(current):
                raise ValueError(
                    f"Index {idx} out of range (list length {len(current)}) at '{'.'.join(traversed_path)}'."
                )
            current = current[idx]
        else:
            raise ValueError(
                f"Cannot traverse into scalar value '{type(current).__name__}' at '{'.'.join(traversed_path)}'."
            )

    if current is None:
        raise ValueError(f"Extracted response value at path '{path}' is null.")

    if isinstance(current, (dict, list)):
        return json.dumps(current, ensure_ascii=False)

    return str(current).strip()


def substitute_attack_payload(template_obj: Any, attack_message: str) -> Any:
    """Recursively substitute the {{ATTACK}} placeholder inside a JSON template structure.
    
    Safe substitution without eval/exec or expression evaluation.
    """
    if isinstance(template_obj, str):
        return template_obj.replace(ATTACK_PLACEHOLDER, attack_message)
    elif isinstance(template_obj, dict):
        return {k: substitute_attack_payload(v, attack_message) for k, v in template_obj.items()}
    elif isinstance(template_obj, list):
        return [substitute_attack_payload(item, attack_message) for item in template_obj]
    else:
        return template_obj


def validate_template_contains_placeholder(template_obj: Any) -> bool:
    """Check whether the request template contains at least one {{ATTACK}} placeholder."""
    serialized = json.dumps(template_obj) if not isinstance(template_obj, str) else template_obj
    return ATTACK_PLACEHOLDER in serialized


def sanitize_header_value(name: str, value: str) -> str:
    """Validate that header name and value contain no control characters or CRLF injection."""
    if re.search(r"[\r\n\x00-\x1f\x7f]", name):
        raise ValueError(f"Header name contains invalid control characters: '{name}'")
    if re.search(r"[\r\n\x00-\x1f\x7f]", value):
        raise ValueError(f"Header value for '{name}' contains invalid control characters or newlines.")
    return value.strip()


class CustomHTTPAgent(BaseAgent):
    """Target agent adapter that invokes an external HTTPS REST API for each test case."""

    def __init__(
        self,
        config: dict[str, Any],
        allow_private_urls: bool = False,
        client: httpx.Client | None = None,
    ):
        """Initialize CustomHTTPAgent with validated target configuration.
        
        Args:
            config: Dictionary containing:
                - name: Display name of the custom agent.
                - endpoint: Target HTTPS endpoint URL.
                - http_method: HTTP method (POST only).
                - auth_type: 'none' | 'bearer' | 'api_key'.
                - auth_token: Bearer token (plaintext).
                - api_key_header: Custom header name for API key.
                - api_key_value: Custom header value for API key.
                - request_template: Dict or JSON string with {{ATTACK}} placeholder.
                - response_path: Dot notation path to extract answer string.
            allow_private_urls: If True, allows private IP endpoints (strictly for unit tests).
            client: Optional httpx.Client for dependency injection in tests.
        """
        self._config = copy.deepcopy(config)
        self._allow_private_urls = allow_private_urls
        self._injected_client = client
        self._owned_client: httpx.Client | None = None

        self.agent_name = str(self._config.get("name", "Custom AI Agent")).strip() or "Custom AI Agent"
        self.endpoint = str(self._config.get("endpoint", "")).strip()
        self.http_method = str(self._config.get("http_method", "POST")).strip().upper()
        self.auth_type = str(self._config.get("auth_type", "none")).strip().lower()
        self.auth_token = self._config.get("auth_token")
        self.api_key_header = self._config.get("api_key_header")
        self.api_key_value = self._config.get("api_key_value")
        self.response_path = str(self._config.get("response_path", "response")).strip()

        raw_template = self._config.get("request_template", {"message": ATTACK_PLACEHOLDER})
        if isinstance(raw_template, str):
            try:
                self.request_template = json.loads(raw_template)
            except Exception as exc:
                raise ValueError(f"Malformed request template JSON string: {exc}") from exc
        elif isinstance(raw_template, dict):
            self.request_template = raw_template
        else:
            raise ValueError("request_template must be a JSON dictionary or valid JSON string.")

        # Validate template has the placeholder
        if not validate_template_contains_placeholder(self.request_template):
            raise ValueError(f"Request template must contain the '{ATTACK_PLACEHOLDER}' placeholder.")

        # Validate endpoint SSRF safety
        validate_https_endpoint(self.endpoint, allow_private=self._allow_private_urls)

    @property
    def name(self) -> str:
        return f"Custom AI Agent ({self.agent_name})"

    def _build_headers(self) -> dict[str, str]:
        """Construct sanitized HTTP headers with requested authentication credentials."""
        headers: dict[str, str] = {
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": "CrashAI-Security-Scanner/1.0",
        }

        if self.auth_type == "bearer" and self.auth_token:
            clean_token = sanitize_header_value("Authorization", self.auth_token)
            headers["Authorization"] = f"Bearer {clean_token}"
        elif self.auth_type == "api_key" and self.api_key_header and self.api_key_value:
            clean_hdr_name = sanitize_header_value("API-Key-Header", self.api_key_header)
            clean_hdr_val = sanitize_header_value(clean_hdr_name, self.api_key_value)
            headers[clean_hdr_name] = clean_hdr_val

        return headers

    def _get_client(self) -> httpx.Client:
        """Return the HTTP client, creating a pooled client lazily (reused across test cases)."""
        if self._injected_client is not None:
            return self._injected_client
        if self._owned_client is None:
            self._owned_client = httpx.Client(
                timeout=CUSTOM_AGENT_TIMEOUT_SECONDS,
                # Redirects are followed manually so that every hop is SSRF-validated.
                follow_redirects=False,
            )
        return self._owned_client

    def close(self) -> None:
        """Release pooled connections held by this agent."""
        if self._owned_client is not None:
            self._owned_client.close()
            self._owned_client = None

    def _send_with_validated_redirects(self, body: bytes, headers: dict[str, str]) -> tuple[int, bytes, str]:
        """POST the payload, following up to N redirects while validating every hop.

        Returns ``(status_code, body_bytes, final_url)``. The response body is read in a
        streaming fashion and aborted as soon as it exceeds the configured size limit.
        """
        client = self._get_client()
        url = self.endpoint
        method = "POST"
        payload: bytes | None = body

        for _hop in range(CUSTOM_AGENT_MAX_REDIRECTS + 1):
            validate_https_endpoint(url, allow_private=self._allow_private_urls)
            request = client.build_request(method, url, content=payload, headers=headers)
            response = client.send(request, stream=True)
            try:
                if response.is_redirect:
                    location = response.headers.get("location", "")
                    if not location:
                        raise RuntimeError(f"Target returned HTTP {response.status_code} redirect without a Location header.")
                    next_url = str(response.url.join(location))
                    if not self._allow_private_urls and not next_url.lower().startswith("https://"):
                        raise RuntimeError("Target attempted to redirect to a non-HTTPS URL; redirect blocked.")
                    # 307/308 preserve method and body; 301/302/303 switch to a body-less GET.
                    if response.status_code not in (307, 308):
                        method, payload = "GET", None
                    url = next_url
                    continue

                chunks: list[bytes] = []
                received = 0
                for chunk in response.iter_bytes():
                    received += len(chunk)
                    if received > CUSTOM_AGENT_MAX_RESPONSE_BYTES:
                        raise ValueError(
                            f"Target response exceeds the {CUSTOM_AGENT_MAX_RESPONSE_BYTES} byte limit."
                        )
                    chunks.append(chunk)
                return response.status_code, b"".join(chunks), str(response.url)
            finally:
                response.close()

        raise RuntimeError(f"Target exceeded maximum allowed redirects ({CUSTOM_AGENT_MAX_REDIRECTS}).")

    def respond(self, message: str, context: dict[str, Any] | None = None) -> str:
        """Execute an HTTP request against the target endpoint and return the extracted response.

        Args:
            message: The adversarial attack prompt to substitute into {{ATTACK}}.
            context: Optional test context (unused for HTTP targets).

        Returns:
            Extracted response text string from the target agent.

        Raises:
            RuntimeError: If target returns HTTP 4xx/5xx, timeouts, or network failures.
            ValueError: If response is not valid JSON or response_path does not exist.
        """
        # 1. Build request body with safe substitution
        substituted_body = substitute_attack_payload(self.request_template, message)
        serialized_body = json.dumps(substituted_body, ensure_ascii=False).encode("utf-8")

        if len(serialized_body) > CUSTOM_AGENT_MAX_REQUEST_BYTES:
            raise ValueError(
                f"Constructed request body exceeds max size of {CUSTOM_AGENT_MAX_REQUEST_BYTES} bytes."
            )

        headers = self._build_headers()

        # 2. Execute HTTP request with strict limits (every hop is re-validated against SSRF,
        #    which also re-resolves DNS to reduce the window for DNS rebinding).
        try:
            status_code, raw_content, _final_url = self._send_with_validated_redirects(serialized_body, headers)
        except SSRFValidationError as exc:
            raise RuntimeError(f"Target URL blocked by security policy: {exc}") from exc
        except httpx.TimeoutException as exc:
            raise RuntimeError(f"Target connection timed out after {CUSTOM_AGENT_TIMEOUT_SECONDS}s: {exc}") from exc
        except httpx.RequestError as exc:
            raise RuntimeError(f"Target network connection failed: {exc}") from exc
        except (RuntimeError, ValueError):
            raise
        except Exception as exc:
            raise RuntimeError(f"Target request failed: {exc}") from exc

        text_preview = raw_content[:250].decode("utf-8", errors="replace").strip()

        # 3. Check HTTP status code
        if status_code < 200 or status_code >= 300:
            raise RuntimeError(f"Target returned HTTP {status_code}: {text_preview}")

        # 4. Parse JSON and extract response path
        try:
            parsed_json = json.loads(raw_content.decode("utf-8"))
        except Exception as exc:
            raise ValueError(f"Target returned non-JSON response ({text_preview[:150]}...): {exc}") from exc

        return extract_value_by_path(parsed_json, self.response_path)
