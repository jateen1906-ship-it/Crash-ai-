"""Health check route verifying actual database availability."""

from fastapi import APIRouter, status
from fastapi.responses import JSONResponse
from backend.app.core.settings import APP_VERSION
from backend.app.db.database import check_db_connectivity
from backend.app.schemas.common import HealthResponse

router = APIRouter(tags=["Health"])


@router.get("/health", response_model=HealthResponse, summary="API Health Check")
async def health_check():
    """Return health and status information for CrashAI API and underlying database."""
    try:
        is_connected = await check_db_connectivity()
        if is_connected:
            return HealthResponse(
                status="healthy",
                database="connected",
                service="crashai-api",
                version=APP_VERSION,
            )
    except Exception:
        pass

    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        content={
            "status": "unhealthy",
            "database": "disconnected",
            "service": "crashai-api",
            "version": APP_VERSION,
        },
    )
