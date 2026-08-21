"""Agent response schemas."""

from pydantic import BaseModel, Field


class AgentResponse(BaseModel):
    id: str = Field(..., description="Unique agent identifier")
    name: str = Field(..., description="Display name of the agent")
    type: str = Field(default="demo", description="Agent implementation type")
    description: str | None = Field(default=None, description="Detailed profile description")
