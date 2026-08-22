"""Database engine, connection pooling, and session management with strict production enforcement."""

import os
from pathlib import Path
from contextlib import asynccontextmanager
from typing import AsyncGenerator
from sqlalchemy import pool, text
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

# Search for .env in backend/ or root
from backend.app.services.gemini.config import GeminiConfig  # triggers dotenv loading

_engine: AsyncEngine | None = None
_session_factory: async_sessionmaker[AsyncSession] | None = None


def get_database_url() -> str:
    """Resolve and normalize async database URL with strict production PostgreSQL enforcement."""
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

    # Normalize postgresql schemas to asyncpg
    if url.startswith("postgres://"):
        url = url.replace("postgres://", "postgresql+asyncpg://", 1)
    elif url.startswith("postgresql://") and not url.startswith("postgresql+asyncpg://"):
        url = url.replace("postgresql://", "postgresql+asyncpg://", 1)

    return url


def get_engine() -> AsyncEngine:
    """Retrieve or initialize singleton AsyncEngine with connection pooling."""
    global _engine
    if _engine is None:
        db_url = get_database_url()
        is_sqlite = "sqlite" in db_url

        if is_sqlite:
            _engine = create_async_engine(
                db_url,
                echo=False,
                poolclass=pool.NullPool,
                connect_args={"check_same_thread": False, "timeout": 30.0},
            )
        else:
            _engine = create_async_engine(
                db_url,
                echo=False,
                pool_size=10,
                max_overflow=20,
                pool_pre_ping=True,
            )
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
