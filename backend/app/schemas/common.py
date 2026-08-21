"""Common API response schemas."""

from typing import Any
from pydantic import BaseModel, Field


class ErrorDetail(BaseModel):
    code: str = Field(..., description="Machine-readable error code")
    message: str = Field(..., description="Human-readable error explanation")
    details: Any | None = Field(default=None, description="Optional extra error details")


class ErrorResponse(BaseModel):
    error: ErrorDetail


class HealthResponse(BaseModel):
    status: str = Field(default="healthy", description="Service health status")
    database: str = Field(default="connected", description="Database connectivity status")
    service: str = Field(default="crashai-api", description="Service identifier")
    version: str = Field(default="1.0.0", description="API version")
