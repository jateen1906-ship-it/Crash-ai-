"""Main FastAPI Application Entrypoint for CrashAI API."""

import logging
import os
import sys
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from backend.app.db.database import check_db_connectivity
from backend.app.db.repository import ScanRepository
from backend.app.routes import api_router

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    handlers=[logging.StreamHandler(sys.stdout)],
)
logger = logging.getLogger("crashai.backend")


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application startup and shutdown lifespan context with fail-fast database check."""
    logger.info("Verifying database connectivity on startup...")
    try:
        is_connected = await check_db_connectivity()
        if not is_connected:
            raise RuntimeError("Database connection test query failed.")
        logger.info("Database connection verified successfully.")
    except Exception as exc:
        logger.critical("Fatal: Unable to connect to database on startup: %s", exc)
        raise RuntimeError(f"Fatal database initialization error: {exc}") from exc

    # Recover any stale scans on startup
    try:
        recovered = await ScanRepository.recover_stale_scans()
        if recovered:
            logger.info("Recovered %d abandoned running scans on startup: %s", len(recovered), recovered)
    except Exception as exc:
        logger.warning("Notice recovering stale scans: %s", exc)

    yield
    logger.info("CrashAI application shutting down.")


# Create FastAPI app
app = FastAPI(
    title="CrashAI API",
    description="AI Agent Crash Testing and Safety Evaluation API",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
    lifespan=lifespan,
)

# CORS Configuration
# Configurable via CRASHAI_FRONTEND_ORIGIN or CORS_ORIGINS
cors_env = os.getenv("CRASHAI_FRONTEND_ORIGIN", os.getenv("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000"))
allowed_origins = [origin.strip() for origin in cors_env.split(",") if origin.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    """Add standard HTTP security headers to all responses."""
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    return response


@app.exception_handler(HTTPException)
async def custom_http_exception_handler(request: Request, exc: HTTPException):
    """Ensure standard structured JSON format for all HTTPExceptions."""
    if isinstance(exc.detail, dict) and "code" in exc.detail:
        error_payload = exc.detail
    else:
        error_payload = {
            "code": f"HTTP_{exc.status_code}",
            "message": str(exc.detail),
        }
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": error_payload},
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    """Ensure standard structured JSON format for validation errors."""
    error_messages = []
    clean_details = []
    for err in exc.errors():
        loc = " -> ".join(str(l) for l in err.get("loc", []))
        msg = err.get("msg", "Invalid value")
        # Strip internal 'Value error, ' prefix if present
        if msg.startswith("Value error, "):
            msg = msg[len("Value error, "):]
        error_messages.append(f"{loc}: {msg}" if loc else msg)
        clean_details.append({
            "loc": list(err.get("loc", [])),
            "msg": msg,
            "type": err.get("type", "value_error"),
        })

    return JSONResponse(
        status_code=422,
        content={
            "error": {
                "code": "VALIDATION_ERROR",
                "message": "; ".join(error_messages) if error_messages else "Request validation failed.",
                "details": clean_details,
            }
        },
    )


@app.exception_handler(Exception)
async def generic_exception_handler(request: Request, exc: Exception):
    """Catch-all for unhandled exceptions without leaking stack traces."""
    logger.exception("Unhandled server exception on %s %s: %s", request.method, request.url.path, exc)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "error": {
                "code": "INTERNAL_SERVER_ERROR",
                "message": "An unexpected internal server error occurred.",
            }
        },
    )


# Include API router
app.include_router(api_router)
