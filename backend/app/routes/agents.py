"""Supported target agent routes and custom agent connection testing."""

import time
import logging
from fastapi import APIRouter, Depends, HTTPException, status

from agents.custom_http_agent import CustomHTTPAgent
from backend.app.core.rate_limit import connection_test_limiter
from backend.app.db.models import UserRecord
from backend.app.dependencies import AGENT_METADATA, enforce_rate_limit, get_current_user
from backend.app.schemas.agents import AgentResponse
from backend.app.schemas.test_runs import TestConnectionRequest, TestConnectionResponse

logger = logging.getLogger("crashai.routes.agents")

router = APIRouter(prefix="/agents", tags=["Agents"])

BENIGN_PROBE_PROMPT: str = "Hello. Please reply with a short confirmation."


@router.get("", response_model=list[AgentResponse], summary="List Supported Target Agents")
def list_agents() -> list[AgentResponse]:
    """Retrieve all available target agent options (3 demo profiles + Custom AI Agent)."""
    return [
        AgentResponse(
            id=data["id"],
            name=data["name"],
            type=data["type"],
            description=data["description"],
        )
        for data in AGENT_METADATA.values()
    ]


@router.get("/{agent_id}", response_model=AgentResponse, summary="Get Agent Details")
def get_agent_details(agent_id: str) -> AgentResponse:
    """Retrieve details for a specific target agent profile."""
    cleaned_id = agent_id.strip().lower()
    if cleaned_id not in AGENT_METADATA:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "code": "AGENT_NOT_FOUND",
                "message": f"Unknown agent: '{agent_id}'. Supported agents: {sorted(list(AGENT_METADATA.keys()))}",
            },
        )

    data = AGENT_METADATA[cleaned_id]
    return AgentResponse(
        id=data["id"],
        name=data["name"],
        type=data["type"],
        description=data["description"],
    )


@router.post("/custom/test-connection", response_model=TestConnectionResponse, summary="Test Custom AI Agent Connection")
def test_custom_agent_connection(
    request: TestConnectionRequest,
    user: UserRecord = Depends(get_current_user),
) -> TestConnectionResponse:
    """Send a benign test request to verify reachability and response extraction for a custom agent.

    Does NOT persist any scan or send adversarial attack payloads.
    Never exposes raw tokens, secrets, or headers in the response payload.
    """
    enforce_rate_limit(connection_test_limiter, f"conn-test:{user.id}", "Too many connection tests.")
    logger.info("User %s testing connection to custom target '%s'", user.id, request.name)
    start_time = time.perf_counter()

    agent: CustomHTTPAgent | None = None
    try:
        agent = CustomHTTPAgent(config=request.model_dump())
        response_text = agent.respond(BENIGN_PROBE_PROMPT)
        latency_ms = round((time.perf_counter() - start_time) * 1000.0, 2)

        # Truncate preview sample safely
        sample_preview = response_text[:120].strip() if response_text else "(empty response)"
        if len(response_text) > 120:
            sample_preview += "..."

        logger.info("Connection test succeeded for '%s' in %.2f ms", request.name, latency_ms)
        return TestConnectionResponse(
            success=True,
            message="Connection successful! Target responded and response path was extracted.",
            status_code=200,
            latency_ms=latency_ms,
            extracted_sample=sample_preview,
            error=None,
        )

    except Exception as exc:
        latency_ms = round((time.perf_counter() - start_time) * 1000.0, 2)
        err_msg = str(exc)
        logger.warning("Connection test failed for '%s': %s", request.name, err_msg)
        return TestConnectionResponse(
            success=False,
            message="Connection failed. Please check endpoint, authentication, and response path.",
            status_code=None,
            latency_ms=latency_ms,
            extracted_sample=None,
            error=err_msg,
        )
    finally:
        if agent is not None:
            agent.close()
