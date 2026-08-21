"""Health check route."""

from fastapi import APIRouter
from backend.app.schemas.common import HealthResponse

router = APIRouter(tags=["Health"])


@router.get("/health", response_model=HealthResponse, summary="API Health Check")
def health_check() -> HealthResponse:
    """Return health and status information for the CrashAI API service."""
    return HealthResponse(
        status="ok",
        service="crashai-api",
        version="1.0.0",
    )
