"""Global test configuration and fixtures."""

from pathlib import Path
import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import text

from backend.app.db.database import get_db_session


@pytest.fixture(scope="session", autouse=True)
def setup_test_database():
    """Apply Alembic migrations to test database."""
    root = Path(__file__).resolve().parent.parent
    ini_path = root / "alembic.ini"
    alembic_cfg = Config(str(ini_path))
    command.upgrade(alembic_cfg, "head")


@pytest.fixture(autouse=True)
async def clean_scans_table():
    """Clean scans table to ensure test isolation."""
    async with get_db_session() as session:
        await session.execute(text("DELETE FROM scans"))
        await session.commit()
    yield
    async with get_db_session() as session:
        await session.execute(text("DELETE FROM scans"))
        await session.commit()
