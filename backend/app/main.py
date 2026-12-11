"""Main FastAPI Application Entrypoint for CrashAI API."""

import asyncio
import logging
import sys
import time
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from backend.app.core import settings
from backend.app.db.database import check_db_connectivity, dispose_engine
from backend.app.db.repository import ScanRepository
from backend.app.routes import api_router

APP_VERSION = settings.APP_VERSION
MAX_REQUEST_BODY_BYTES = 256 * 1024

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    handlers=[logging.StreamHandler(sys.stdout)],
)
logger = logging.getLogger("crashai.backend")
access_logger = logging.getLogger("crashai.access")


def _init_error_tracking() -> None:
    """Report unhandled errors to Sentry when SENTRY_DSN is set. No personal data is sent."""
    dsn = settings.sentry_dsn()
    if not dsn:
        return
    try:
        import sentry_sdk
    except ImportError:
        logger.warning("SENTRY_DSN is set but sentry-sdk is not installed; error tracking is off.")
        return
    sentry_sdk.init(
        dsn=dsn,
        environment=settings.env_mode(),
        release=f"crashai-api@{APP_VERSION}",
        send_default_pii=False,
        traces_sample_rate=0.0,
    )
    logger.info("Error tracking enabled.")


_init_error_tracking()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup/shutdown: validate config, verify the database, start the embedded worker."""
    settings.validate_production_config()

    logger.info("Verifying database connectivity on startup...")
    try:
        is_connected = await check_db_connectivity()
        if not is_connected:
            raise RuntimeError("Database connection test query failed.")
        logger.info("Database connection verified successfully.")
    except Exception as exc:
        logger.critical("Fatal: Unable to connect to database on startup: %s", exc)
        raise RuntimeError(f"Fatal database initialization error: {exc}") from exc

    try:
        recovered = await ScanRepository.recover_stale_scans()
        if recovered:
            logger.info("Recovered %d abandoned running scans on startup: %s", len(recovered), recovered)
    except Exception as exc:
        logger.warning("Notice recovering stale scans: %s", exc)

    worker_task: asyncio.Task | None = None
    app.state.worker = None
    if settings.embedded_worker_enabled():
        from backend.app.worker import ScanWorker

        worker = ScanWorker()
        app.state.worker = worker
        worker_task = asyncio.create_task(worker.run_loop(), name="crashai-embedded-worker")
        logger.info("Embedded scan worker started (id=%s, concurrency=%d).", worker.worker_id, worker.concurrency)

    try:
        yield
    finally:
        logger.info("CrashAI application shutting down.")
        if worker_task is not None:
            app.state.worker.stop()
            worker_task.cancel()
            try:
                await worker_task
            except (asyncio.CancelledError, Exception):
                pass
        await dispose_engine()


app = FastAPI(
    title="CrashAI API",
    description="AI Agent Crash Testing and Safety Evaluation API",
    version=APP_VERSION,
    docs_url="/docs" if settings.docs_enabled() else None,
    redoc_url="/redoc" if settings.docs_enabled() else None,
    openapi_url="/openapi.json" if settings.docs_enabled() else None,
    lifespan=lifespan,
)

# Compress larger JSON payloads (scan reports can be tens of KB).
app.add_middleware(GZipMiddleware, minimum_size=1024)

# CORS: explicit origin list (CRASHAI_FRONTEND_ORIGIN) plus an optional regex for preview deployments.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins(),
    allow_origin_regex=settings.cors_origin_regex(),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept", "X-Request-ID"],
    expose_headers=["X-Request-ID"],
    max_age=600,
)


# Paths hit by health checks and keep-warm pings; logging them would drown everything else.
_QUIET_PATHS = {"/", "/api/v1/live", "/api/v1/health"}


@app.middleware("http")
async def security_and_size_middleware(request: Request, call_next):
    """Reject oversized bodies, tag each request with an ID, log it, and add security headers."""
    incoming_id = request.headers.get("x-request-id", "")
    request_id = incoming_id if 0 < len(incoming_id) <= 64 and incoming_id.isprintable() else uuid.uuid4().hex[:16]
    request.state.request_id = request_id

    content_length = request.headers.get("content-length")
    if content_length and content_length.isdigit() and int(content_length) > MAX_REQUEST_BODY_BYTES:
        return JSONResponse(
            status_code=413,
            content={"error": {"code": "PAYLOAD_TOO_LARGE", "message": "Request body is too large."}},
            headers={"X-Request-ID": request_id},
        )

    started = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = (time.perf_counter() - started) * 1000
    if request.url.path not in _QUIET_PATHS and request.method != "OPTIONS":
        access_logger.info(
            "%s %s -> %d in %.0fms [req %s]", request.method, request.url.path, response.status_code, elapsed_ms, request_id
        )

    response.headers["X-Request-ID"] = request_id
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    if settings.is_production():
        response.headers["Strict-Transport-Security"] = "max-age=63072000; includeSubDomains"
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(StarletteHTTPException)
async def custom_http_exception_handler(request: Request, exc: StarletteHTTPException):
    """Ensure standard structured JSON format for all HTTP errors (including unknown routes)."""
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
        headers=getattr(exc, "headers", None),
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    """Ensure standard structured JSON format for validation errors."""
    error_messages = []
    clean_details = []
    for err in exc.errors():
        loc_parts = [str(part) for part in err.get("loc", []) if part not in ("body", "query", "path")]
        loc = " -> ".join(loc_parts)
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
    request_id = getattr(request.state, "request_id", "")
    logger.exception("Unhandled server exception on %s %s [req %s]: %s", request.method, request.url.path, request_id, exc)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "error": {
                "code": "INTERNAL_SERVER_ERROR",
                "message": "An unexpected internal server error occurred.",
                "request_id": request_id,
            }
        },
        headers={"X-Request-ID": request_id} if request_id else None,
    )


@app.api_route("/", methods=["GET", "HEAD"], include_in_schema=False)
async def root() -> dict[str, str]:
    return {"service": "crashai-api", "version": APP_VERSION, "health": "/api/v1/health"}


# Include API router
app.include_router(api_router)
