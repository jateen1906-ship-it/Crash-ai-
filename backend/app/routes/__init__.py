"""Aggregate and export all API routers."""

from fastapi import APIRouter
from backend.app.routes.agents import router as agents_router
from backend.app.routes.auth import router as auth_router
from backend.app.routes.billing import router as billing_router
from backend.app.routes.health import router as health_router
from backend.app.routes.schedules import router as schedules_router
from backend.app.routes.test_runs import router as test_runs_router
from backend.app.routes.test_suites import router as test_suites_router

api_router = APIRouter(prefix="/api/v1")

api_router.include_router(health_router)
api_router.include_router(auth_router)
api_router.include_router(billing_router)
api_router.include_router(agents_router)
api_router.include_router(test_suites_router)
api_router.include_router(test_runs_router)
api_router.include_router(schedules_router)

__all__ = ["api_router"]
