"""Global test configuration and fixtures."""

from pathlib import Path
import pytest
from alembic import command
from alembic.config import Config


@pytest.fixture(scope="session", autouse=True)
def setup_test_database():
    """Apply Alembic migrations to test database."""
    root = Path(__file__).resolve().parent.parent
    ini_path = root / "alembic.ini"
    alembic_cfg = Config(str(ini_path))
    command.upgrade(alembic_cfg, "head")
