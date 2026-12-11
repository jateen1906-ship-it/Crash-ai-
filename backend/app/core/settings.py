"""Centralized runtime configuration for the CrashAI backend.

All values are read from environment variables at call time (not import time) so
that tests and process managers can change them without re-importing modules.

Local ``.env`` files (``backend/.env`` then ``./.env``) are loaded once on import
without overriding variables that are already set in the real environment.
Set ``CRASHAI_SKIP_DOTENV=1`` to disable ``.env`` loading entirely (used by tests
so they never pick up developer or production secrets).
"""

from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

ROOT_DIR = Path(__file__).resolve().parents[3]
APP_VERSION = "1.1.0"

_INSECURE_DEV_JWT_SECRET = "crashai-dev-insecure-jwt-secret-do-not-use-in-production"


def _load_env_files() -> None:
    if os.environ.get("CRASHAI_SKIP_DOTENV", "").strip().lower() in ("1", "true", "yes", "on"):
        return
    for env_path in (ROOT_DIR / "backend" / ".env", ROOT_DIR / ".env"):
        if env_path.exists():
            load_dotenv(dotenv_path=env_path, override=False)


_load_env_files()


# ---------------------------------------------------------------------------
# Typed environment helpers
# ---------------------------------------------------------------------------
def env_str(name: str, default: str = "") -> str:
    return os.environ.get(name, default).strip()


def env_bool(name: str, default: bool) -> bool:
    raw = os.environ.get(name)
    if raw is None or not raw.strip():
        return default
    return raw.strip().lower() in ("1", "true", "yes", "on")


def env_int(name: str, default: int, minimum: int | None = None, maximum: int | None = None) -> int:
    raw = os.environ.get(name, "").strip()
    try:
        value = int(raw) if raw else default
    except ValueError:
        value = default
    if minimum is not None:
        value = max(minimum, value)
    if maximum is not None:
        value = min(maximum, value)
    return value


def env_list(name: str, default: str = "") -> list[str]:
    raw = os.environ.get(name, default)
    return [item.strip().rstrip("/") for item in raw.split(",") if item.strip()]


# ---------------------------------------------------------------------------
# Environment mode
# ---------------------------------------------------------------------------
def env_mode() -> str:
    return env_str("CRASHAI_ENV", "development").lower()


def is_production() -> bool:
    return env_mode() == "production"


def is_test() -> bool:
    return env_mode() == "test"


# ---------------------------------------------------------------------------
# Authentication
# ---------------------------------------------------------------------------
def jwt_secret() -> str:
    secret = env_str("CRASHAI_JWT_SECRET")
    if secret:
        return secret
    if is_production():
        raise RuntimeError("CRASHAI_JWT_SECRET must be set when CRASHAI_ENV=production.")
    return _INSECURE_DEV_JWT_SECRET


def jwt_expiry_hours() -> int:
    return env_int("CRASHAI_JWT_EXPIRES_HOURS", 24 * 7, minimum=1, maximum=24 * 90)


# ---------------------------------------------------------------------------
# HTTP / CORS
# ---------------------------------------------------------------------------
def cors_origins() -> list[str]:
    origins = env_list("CRASHAI_FRONTEND_ORIGIN") or env_list("CORS_ORIGINS")
    if origins:
        return origins
    return ["http://localhost:3000", "http://127.0.0.1:3000"]


def cors_origin_regex() -> str | None:
    """Optional regex for extra allowed origins, e.g. Vercel preview deployments."""
    value = env_str("CRASHAI_FRONTEND_ORIGIN_REGEX")
    return value or None


def frontend_url() -> str:
    """Public URL of the web app, used for billing redirect URLs."""
    explicit = env_str("CRASHAI_FRONTEND_URL").rstrip("/")
    if explicit:
        return explicit
    return cors_origins()[0]


def docs_enabled() -> bool:
    # Interactive API docs are on in development and off in production unless asked for.
    return env_bool("CRASHAI_ENABLE_DOCS", not is_production())


# ---------------------------------------------------------------------------
# Worker
# ---------------------------------------------------------------------------
def embedded_worker_enabled() -> bool:
    """Run the scan worker inside the API process (single-service deployments)."""
    return env_bool("CRASHAI_EMBEDDED_WORKER", True)


def worker_concurrency() -> int:
    return env_int("CRASHAI_WORKER_CONCURRENCY", 2, minimum=1, maximum=16)


def max_scan_seconds() -> int:
    return env_int("CRASHAI_MAX_SCAN_SECONDS", 30 * 60, minimum=30)


# ---------------------------------------------------------------------------
# Billing (Stripe) — optional; disabled unless all three values are present.
# ---------------------------------------------------------------------------
def stripe_secret_key() -> str:
    return env_str("STRIPE_SECRET_KEY")


def stripe_webhook_secret() -> str:
    return env_str("STRIPE_WEBHOOK_SECRET")


def stripe_price_id_pro() -> str:
    return env_str("STRIPE_PRICE_ID_PRO")


def resend_api_key() -> str:
    return env_str("RESEND_API_KEY")


def pro_emails() -> set[str]:
    """Accounts given Pro for free (comma-separated emails in CRASHAI_PRO_EMAILS)."""
    return {e.lower() for e in env_list("CRASHAI_PRO_EMAILS")}


def brevo_api_key() -> str:
    return env_str("BREVO_API_KEY")


def email_from() -> str:
    """Sender for account emails, e.g. ``CrashAI <you@gmail.com>``.

    With Brevo this must be a sender address verified in Brevo; with Resend, an
    address on a domain verified in Resend.
    """
    return env_str("CRASHAI_EMAIL_FROM")


def email_provider() -> str:
    """``brevo`` or ``resend`` (Brevo wins if both keys are set), or ``""`` when email is off."""
    if not email_from():
        return ""
    if brevo_api_key():
        return "brevo"
    if resend_api_key():
        return "resend"
    return ""


def email_enabled() -> bool:
    return email_provider() != ""


def sentry_dsn() -> str:
    return env_str("SENTRY_DSN")


def billing_enabled() -> bool:
    return bool(stripe_secret_key() and stripe_webhook_secret() and stripe_price_id_pro())


# ---------------------------------------------------------------------------
# Startup validation
# ---------------------------------------------------------------------------
def production_config_problems() -> list[str]:
    """Return human-readable configuration problems that must block a production start."""
    if not is_production():
        return []

    problems: list[str] = []
    if not env_str("CRASHAI_JWT_SECRET"):
        problems.append("CRASHAI_JWT_SECRET is not set (generate one with: python -c \"import secrets; print(secrets.token_urlsafe(48))\").")
    elif len(env_str("CRASHAI_JWT_SECRET")) < 32:
        problems.append("CRASHAI_JWT_SECRET must be at least 32 characters long.")

    if not env_str("CRASHAI_CREDENTIAL_ENCRYPTION_KEY"):
        problems.append(
            "CRASHAI_CREDENTIAL_ENCRYPTION_KEY is not set (generate one with: "
            "python -c \"from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())\")."
        )

    db_url = env_str("DATABASE_URL")
    if not db_url:
        problems.append("DATABASE_URL is not set (PostgreSQL is required in production).")
    elif "sqlite" in db_url.lower():
        problems.append("DATABASE_URL points to SQLite; PostgreSQL is required in production.")

    if not env_list("CRASHAI_FRONTEND_ORIGIN") and not env_list("CORS_ORIGINS"):
        problems.append("CRASHAI_FRONTEND_ORIGIN is not set (comma-separated list of allowed web app origins).")

    return problems


def validate_production_config() -> None:
    problems = production_config_problems()
    if problems:
        joined = "\n  - ".join(problems)
        raise RuntimeError(f"Invalid production configuration:\n  - {joined}")
