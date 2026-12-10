# CrashAI backend (FastAPI API + embedded scan worker)
FROM python:3.12-slim AS base

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    CRASHAI_ENV=production \
    PORT=8000

WORKDIR /app

# Install runtime dependencies only (test tools are skipped).
COPY requirements.txt .
RUN grep -vE '^(pytest|pytest-asyncio)' requirements.txt > requirements.runtime.txt \
    && pip install -r requirements.runtime.txt

# Application code
COPY alembic.ini ./
COPY alembic ./alembic
COPY agents ./agents
COPY backend ./backend
COPY core ./core
COPY evaluators ./evaluators
COPY services ./services
COPY testsuites ./testsuites
COPY data/test_cases ./data/test_cases

# Run as an unprivileged user.
RUN useradd --create-home --uid 10001 crashai \
    && mkdir -p /app/data/generated_tests \
    && chown -R crashai:crashai /app
USER crashai

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
    CMD python -c "import os,urllib.request; urllib.request.urlopen(f'http://127.0.0.1:{os.environ.get(\"PORT\",\"8000\")}/api/v1/health', timeout=4)" || exit 1

# Apply migrations, then start the API (which also runs the scan worker).
CMD ["sh", "-c", "alembic upgrade head && exec uvicorn backend.app.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips='*' --timeout-graceful-shutdown 20"]
