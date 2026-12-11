"""Global test configuration and fixtures.

The test suite always runs against a throw-away SQLite database and never loads
``.env`` files, so it can't touch a real (production) database or spend real
API credits, whatever the developer's local configuration is.
"""

import os
import tempfile
import uuid
from pathlib import Path

# ---------------------------------------------------------------------------
# Isolate the environment BEFORE importing any application module.
# ---------------------------------------------------------------------------
_TEST_DB_DIR = Path(tempfile.mkdtemp(prefix="crashai-tests-"))
_TEST_DB_PATH = _TEST_DB_DIR / "test.db"

os.environ["CRASHAI_SKIP_DOTENV"] = "1"
os.environ["CRASHAI_ENV"] = "test"
os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{_TEST_DB_PATH.as_posix()}"
os.environ["CRASHAI_EMBEDDED_WORKER"] = "false"
os.environ["CRASHAI_JWT_SECRET"] = "test-jwt-secret-" + "x" * 40
os.environ.setdefault("GEMINI_ENABLED", "false")
for _key in ("STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "STRIPE_PRICE_ID_PRO"):
    os.environ.pop(_key, None)
if os.environ.get("GEMINI_ENABLED", "").lower() not in ("1", "true", "yes", "on"):
    os.environ.pop("GEMINI_API_KEY", None)

import pytest  # noqa: E402
from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from backend.app.core.rate_limit import reset_all_limiters  # noqa: E402
from backend.app.db.database import get_db_session  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def setup_test_database():
    """Apply Alembic migrations to the isolated test database."""
    root = Path(__file__).resolve().parent.parent
    alembic_cfg = Config(str(root / "alembic.ini"))
    command.upgrade(alembic_cfg, "head")
    yield


@pytest.fixture(autouse=True)
async def clean_tables():
    """Clean tables and in-memory rate limits to ensure test isolation."""
    reset_all_limiters()
    async with get_db_session() as session:
        await session.execute(text("DELETE FROM scans"))
        await session.execute(text("DELETE FROM scan_schedules"))
        await session.execute(text("DELETE FROM users"))
        await session.commit()
    yield
    async with get_db_session() as session:
        await session.execute(text("DELETE FROM scans"))
        await session.execute(text("DELETE FROM scan_schedules"))
        await session.execute(text("DELETE FROM users"))
        await session.commit()


# Backwards-compatible alias used by older tests.
clean_scans_table = clean_tables


def register_user(client: TestClient, email: str | None = None, password: str = "correct-horse-battery") -> dict:
    """Register a user via the API and return ``{"token", "headers", "user", "email", "password"}``."""
    email = email or f"user-{uuid.uuid4().hex[:10]}@example.com"
    response = client.post("/api/v1/auth/register", json={"email": email, "password": password, "name": "Test User"})
    assert response.status_code == 201, response.text
    data = response.json()
    token = data["access_token"]
    return {
        "token": token,
        "headers": {"Authorization": f"Bearer {token}"},
        "user": data["user"],
        "email": email,
        "password": password,
    }


@pytest.fixture
def api_client():
    from backend.app.main import app

    return TestClient(app)


@pytest.fixture
def auth(api_client):
    """An authenticated user context for API tests."""
    return register_user(api_client)
