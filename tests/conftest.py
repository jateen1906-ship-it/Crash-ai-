"""Global test configuration and fixtures."""

import asyncio
import pytest
from backend.app.db.database import init_db


@pytest.fixture(scope="session", autouse=True)
def setup_test_database():
    """Ensure database tables exist before running test suite."""
    asyncio.run(init_db())
