"""Database engine, connection pooling, and session management with strict production enforcement."""

import os
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, AsyncGenerator
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from sqlalchemy import pool, text
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

# Importing settings loads backend/.env and ./.env (without overriding real env vars).
from backend.app.core import settings as _settings  # noqa: F401

_engine: AsyncEngine | None = None
_session_factory: async_sessionmaker[AsyncSession] | None = None

# Query parameters that libpq understands but asyncpg rejects.
_LIBPQ_ONLY_PARAMS = {"sslmode", "channel_binding", "gssencmode", "target_session_attrs"}


def _raw_database_url() -> str:
    """Resolve the configured database URL with strict production PostgreSQL enforcement."""
    env_mode = os.environ.get("CRASHAI_ENV", "development").strip().lower()
    url = os.environ.get("DATABASE_URL", "").strip()

    # In production, PostgreSQL is mandatory. Reject absent or SQLite URLs.
    if env_mode == "production":
        if not url:
            raise RuntimeError(
                "CRASHAI_ENV=production requires a valid PostgreSQL DATABASE_URL. "
                "No DATABASE_URL was provided in the environment."
            )
        if "sqlite" in url.lower():
            raise RuntimeError(
                "CRASHAI_ENV=production cannot run with SQLite. "
                "A production PostgreSQL database connection (postgresql+asyncpg://...) is required."
            )

    if not url:
        # Default to local SQLite with async driver for development/test environments
        db_dir = Path(__file__).resolve().parent.parent.parent.parent / "data"
        db_dir.mkdir(parents=True, exist_ok=True)
        db_file = db_dir / "crashai.db"
        return f"sqlite+aiosqlite:///{db_file.as_posix()}"

    # Normalize postgresql schemes to the asyncpg driver
    if url.startswith("postgres://"):
        url = url.replace("postgres://", "postgresql+asyncpg://", 1)
    elif url.startswith("postgresql://"):
        url = url.replace("postgresql://", "postgresql+asyncpg://", 1)

    return url


def _split_libpq_params(url: str) -> tuple[str, dict[str, str]]:
    """Strip libpq-only query params (e.g. ``sslmode``) that asyncpg cannot parse."""
    parts = urlsplit(url)
    if not parts.query:
        return url, {}
    kept: list[tuple[str, str]] = []
    removed: dict[str, str] = {}
    for key, value in parse_qsl(parts.query, keep_blank_values=True):
        if key.lower() in _LIBPQ_ONLY_PARAMS:
            removed[key.lower()] = value
        else:
            kept.append((key, value))
    return urlunsplit(parts._replace(query=urlencode(kept))), removed


def get_database_url() -> str:
    """Return the normalized async SQLAlchemy URL (libpq-only params removed)."""
    url = _raw_database_url()
    if url.startswith("postgresql+asyncpg://"):
        url, _ = _split_libpq_params(url)
    return url


def _uses_transaction_pooler(url: str) -> bool:
    """Detect PgBouncer / Supabase transaction poolers that break prepared statements."""
    flag = os.environ.get("CRASHAI_DB_DISABLE_PREPARED_STATEMENTS", "").strip().lower()
    if flag in ("1", "true", "yes", "on"):
        return True
    if flag in ("0", "false", "no", "off"):
        return False
    parts = urlsplit(url)
    host = (parts.hostname or "").lower()
    return parts.port == 6543 or "pooler" in host or "pgbouncer" in host


def get_connect_args(url: str | None = None) -> dict[str, Any]:
    """Driver-level connection arguments for the configured database."""
    raw = url or _raw_database_url()
    if "sqlite" in raw:
        return {"check_same_thread": False, "timeout": 30.0}

    connect_args: dict[str, Any] = {}
    _, libpq_params = _split_libpq_params(raw)
    sslmode = libpq_params.get("sslmode", "").lower()
    if sslmode in ("require", "verify-ca", "verify-full", "prefer"):
        connect_args["ssl"] = "require" if sslmode in ("require", "prefer") else sslmode

    if _uses_transaction_pooler(raw):
        connect_args["statement_cache_size"] = 0
        connect_args["prepared_statement_cache_size"] = 0
        connect_args["prepared_statement_name_func"] = lambda: f"__asyncpg_{uuid.uuid4().hex}__"

    return connect_args


def create_engine_for_url(url: str | None = None, *, null_pool: bool = False) -> AsyncEngine:
    """Create an AsyncEngine with the correct driver arguments for SQLite or PostgreSQL."""
    raw = url or _raw_database_url()
    db_url = get_database_url() if url is None else url
    connect_args = get_connect_args(raw)

    if "sqlite" in db_url or null_pool:
        return create_async_engine(
            db_url,
            echo=False,
            poolclass=pool.NullPool,
            connect_args=connect_args,
        )

    return create_async_engine(
        db_url,
        echo=False,
        pool_size=int(os.environ.get("CRASHAI_DB_POOL_SIZE", "5")),
        max_overflow=int(os.environ.get("CRASHAI_DB_MAX_OVERFLOW", "10")),
        pool_pre_ping=True,
        pool_recycle=300,
        connect_args=connect_args,
    )


def get_engine() -> AsyncEngine:
    """Retrieve or initialize singleton AsyncEngine with connection pooling."""
    global _engine
    if _engine is None:
        _engine = create_engine_for_url()
    return _engine


def get_session_factory() -> async_sessionmaker[AsyncSession]:
    """Retrieve or initialize singleton session factory."""
    global _session_factory
    if _session_factory is None:
        engine = get_engine()
        _session_factory = async_sessionmaker(
            bind=engine,
            expire_on_commit=False,
            class_=AsyncSession,
        )
    return _session_factory


async def dispose_engine() -> None:
    """Close all pooled connections (called on application shutdown)."""
    global _engine, _session_factory
    if _engine is not None:
        await _engine.dispose()
    _engine = None
    _session_factory = None


@asynccontextmanager
async def get_db_session() -> AsyncGenerator[AsyncSession, None]:
    """Provide a transactional async session context."""
    factory = get_session_factory()
    async with factory() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise


async def check_db_connectivity() -> bool:
    """Verify active database connectivity by executing a lightweight query."""
    async with get_db_session() as session:
        result = await session.execute(text("SELECT 1"))
        return result.scalar() == 1
