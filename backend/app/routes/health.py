"""Health check route verifying actual database availability."""

from fastapi import APIRouter, status
from fastapi.responses import JSONResponse
from backend.app.core.settings import APP_VERSION
from backend.app.db.database import check_db_connectivity
from backend.app.schemas.common import HealthResponse

router = APIRouter(tags=["Health"])


@router.api_route("/health", methods=["GET", "HEAD"], response_model=HealthResponse, summary="API Health Check")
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


@router.api_route("/live", methods=["GET", "HEAD"], summary="Liveness probe (no database access)")
async def liveness() -> dict[str, str]:
    """Cheap process-level liveness check.

    Used by the platform health check and uptime pings so they don't keep a
    serverless database awake. ``/health`` still verifies database connectivity.
    """
    return {"status": "alive", "service": "crashai-api", "version": APP_VERSION}
