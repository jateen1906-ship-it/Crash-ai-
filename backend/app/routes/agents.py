"""Supported target agent routes."""

from fastapi import APIRouter, HTTPException, status
from backend.app.dependencies import AGENT_METADATA, get_demo_agent
from backend.app.schemas.agents import AgentResponse

router = APIRouter(prefix="/agents", tags=["Agents"])


@router.get("", response_model=list[AgentResponse], summary="List Supported Target Agents")
def list_agents() -> list[AgentResponse]:
    """Retrieve all available built-in target agent profiles for testing."""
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
