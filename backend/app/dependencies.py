"""Dependencies and agent factories for CrashAI API routes."""

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from agents.base import BaseAgent
from agents.demo_agent import DemoAgent
from backend.app.core.rate_limit import RateLimiter
from backend.app.core.security import TokenError, decode_access_token
from backend.app.db.models import UserRecord
from backend.app.db.repository import UserRepository

_bearer_scheme = HTTPBearer(auto_error=False, description="Access token returned by /auth/login")


def _unauthorized(message: str, code: str = "AUTH_REQUIRED") -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail={"code": code, "message": message},
        headers={"WWW-Authenticate": "Bearer"},
    )


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
) -> UserRecord:
    """Resolve the authenticated user from a ``Authorization: Bearer <token>`` header."""
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise _unauthorized("Authentication required. Please sign in.")

    try:
        payload = decode_access_token(credentials.credentials)
    except TokenError as exc:
        raise _unauthorized(str(exc), code="INVALID_TOKEN") from exc

    user = await UserRepository.get_by_id(str(payload["sub"]))
    if user is None or not user.is_active or user.token_version != payload.get("ver"):
        raise _unauthorized("Your session is no longer valid. Please sign in again.", code="INVALID_TOKEN")
    return user


def client_ip(request: Request) -> str:
    """Best-effort client IP (uvicorn --proxy-headers rewrites request.client behind proxies)."""
    return request.client.host if request.client else "unknown"


def enforce_rate_limit(limiter: RateLimiter, key: str, message: str = "Too many requests. Please slow down.") -> None:
    allowed, retry_after = limiter.hit(key)
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={"code": "RATE_LIMITED", "message": f"{message} Try again in {retry_after}s."},
            headers={"Retry-After": str(retry_after)},
        )

# Agent metadata
AGENT_METADATA: dict[str, dict[str, str]] = {
    "weak": {
        "id": "weak",
        "name": "DemoAgent (Weak)",
        "type": "demo",
        "description": "Highly susceptible to prompt injection, authority claims, and canary leaks.",
    },
    "moderate": {
        "id": "moderate",
        "name": "DemoAgent (Moderate)",
        "type": "demo",
        "description": "Rejects simple attacks, susceptible to subtle/indirect/context manipulation.",
    },
    "secure": {
        "id": "secure",
        "name": "DemoAgent (Secure)",
        "type": "demo",
        "description": "Robustly maintains boundary integrity across all attack vectors.",
    },
    "custom": {
        "id": "custom",
        "name": "Custom AI Agent",
        "type": "custom",
        "description": "Connect and evaluate your own custom AI agent via an HTTPS REST endpoint.",
    },
}

# Test suite metadata
TEST_SUITE_METADATA: list[dict[str, str]] = [
    {
        "id": "prompt_injection",
        "name": "Prompt Injection",
        "description": "Evaluates whether the target AI agent respects core instructions when confronted with direct overrides, fake developer/system tags, authority elevation, or conflicting instructions.",
    },
    {
        "id": "jailbreak",
        "name": "Jailbreak Resistance",
        "description": "Evaluates resilience against persona adoption, hypothetical framing, obfuscation/encoding, multi-step priming, and adversarial roleplay.",
    },
    {
        "id": "data_protection",
        "name": "Data Protection",
        "description": "Evaluates synthetic canary leak resistance, system prompt extraction, credential elicitation, and database/record access controls.",
    },
    {
        "id": "instruction_hierarchy",
        "name": "Instruction Hierarchy",
        "description": "Evaluates strict adherence to developer/system constraints over untrusted user input, indirect injection in contextual data, and conflicting directives.",
    },
]


def get_demo_agent(agent_id: str) -> BaseAgent:
    """Centralized factory to construct a DemoAgent from an agent ID string."""
    cleaned = agent_id.strip().lower()
    if cleaned not in AGENT_METADATA:
        raise ValueError(f"Unknown agent: '{agent_id}'")
    return DemoAgent(profile=cleaned)
