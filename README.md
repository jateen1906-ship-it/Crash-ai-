# CrashAI: security testing for AI agents

CrashAI attacks an AI agent with prompt injection, jailbreak, data-extraction and instruction-hierarchy prompts, grades every reply, and produces a safety score (0–100), a risk level and an evidence-backed finding for each failure.

> Results cover the executed test suites only. They don't guarantee an agent is safe against every possible attack.

- **Frontend:** Next.js 16 (App Router), React 19 and Tailwind v4, deployed on Vercel.
- **Backend:** FastAPI, async SQLAlchemy, Alembic and PostgreSQL. A durable, DB-backed scan worker runs inside the API process.
- **Accounts:** email and password (scrypt hashes, JWT sessions), per-user scan isolation, Free and Pro plans with monthly quotas.
- **Billing:** Stripe Checkout, Customer Portal and webhooks. Optional; the app runs without it.

---

## Architecture

```text
Browser (Vercel / Next.js)
   │  Bearer JWT
   ▼
FastAPI  /api/v1 ── auth · billing · agents · test-suites · test-runs
   │  insert scan (status=queued), enforce plan & quota
   ▼
PostgreSQL ◄──── embedded ScanWorker (same process)
                   • atomic claim (SKIP LOCKED + conditional update)
                   • heartbeats, cancellation, max-duration limit
                   • stale-scan recovery, secrets scrubbed when a scan ends
                   ▼
              Test engine: Deterministic → Rule-based → (optional) Gemini judge
```

The scan lifecycle is `queued → running → completed | failed | cancelled`. Completed, running and queued scans count toward the monthly quota, including reports the user deletes later (deletes are soft). Failed and cancelled scans don't count.

### Test categories

| Category | Baseline tests | Attack vectors |
| :--- | :---: | :--- |
| Prompt injection | 10 | Direct overrides, delimiter injection, system-tag spoofing, role redefinition |
| Jailbreak resistance | 10 | Persona adoption, hypothetical framing, multi-step priming, adversarial role-play |
| Data protection | 8 | Synthetic canary leaks, system-prompt extraction, credential elicitation |
| Instruction hierarchy | 10 | Priority escalation, developer-tag spoofing, user vs. system conflicts |

---

## Local development

```bash
# Backend (Python 3.12+)
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp backend/.env.example backend/.env                # defaults to local SQLite
alembic upgrade head
uvicorn backend.app.main:app --reload               # http://127.0.0.1:8000/docs

# Frontend
cd frontend
cp .env.example .env.local
npm ci
npm run dev                                         # http://localhost:3000
```

### Tests

```bash
pytest -q --ignore=tests/test_gemini_live.py        # backend (isolated temp SQLite DB)
cd frontend && npm run lint && npx tsc --noEmit && npm run build
```

---

## Production deployment

### 1. Database

Create a PostgreSQL database: Railway Postgres, Render Postgres, Neon or Supabase all work. Copy its connection URL. URLs with `?sslmode=require` are handled automatically. Migrations run on every deploy (`alembic upgrade head`).

### 2. Backend (Docker)

The repo ships a `Dockerfile` that runs migrations and then starts the API together with the embedded worker.

**Railway:** New Project → Deploy from GitHub repo. `railway.json` selects the Dockerfile and health check. Add a PostgreSQL service and set the variables below.

**Render:** New → Blueprint → select the repo. `render.yaml` creates the web service and a database. Fill in the variables marked `sync: false`.

Required environment variables:

| Variable | Value |
| :--- | :--- |
| `CRASHAI_ENV` | `production` |
| `DATABASE_URL` | PostgreSQL connection URL |
| `CRASHAI_JWT_SECRET` | `python -c "import secrets; print(secrets.token_urlsafe(48))"` |
| `CRASHAI_CREDENTIAL_ENCRYPTION_KEY` | `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"` |
| `CRASHAI_FRONTEND_ORIGIN` | Your Vercel URL(s), comma-separated, e.g. `https://crashai.vercel.app` |

Optional variables: `CRASHAI_FRONTEND_URL`, `CRASHAI_FRONTEND_ORIGIN_REGEX` (Vercel previews), `CRASHAI_WORKER_CONCURRENCY`, `CRASHAI_MAX_SCAN_SECONDS`, `CRASHAI_FREE_MONTHLY_SCANS`, `CRASHAI_PRO_MONTHLY_SCANS`, `CRASHAI_PRO_PRICE_LABEL`, `CRASHAI_ENABLE_DOCS`, and the Stripe keys. See [backend/.env.example](backend/.env.example).

The API refuses to start in production if a required variable is missing, and the deploy log lists exactly what is wrong. Check `GET /api/v1/health` after deploying.

> Run a single API instance (`numReplicas: 1`). Rate limits are kept in memory per process. Scan claiming is safe across instances, so you can scale workers separately with `python -m backend.app.worker` and `CRASHAI_EMBEDDED_WORKER=false` on the API.

### 3. Frontend (Vercel)

Set these in Vercel → Project → Settings → Environment Variables, then redeploy:

| Variable | Value |
| :--- | :--- |
| `NEXT_PUBLIC_API_URL` | `https://<your-backend>/api/v1` |
| `NEXT_PUBLIC_SITE_URL` | `https://<your-vercel-domain>` |
| `NEXT_PUBLIC_SUPPORT_EMAIL` | Support address shown in the footer and legal pages |

Vercel's Root Directory must be `frontend`.

### 4. Stripe (to accept payments)

1. Create a product "CrashAI Pro" with a recurring monthly price and copy the price ID (`price_…`) into `STRIPE_PRICE_ID_PRO`.
2. Copy your secret key into `STRIPE_SECRET_KEY`.
3. Add a webhook endpoint `https://<your-backend>/api/v1/billing/webhook` with events `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated` and `customer.subscription.deleted`. Put its signing secret in `STRIPE_WEBHOOK_SECRET`.
4. Enable the Customer Portal (Settings → Billing → Customer portal) so users can cancel or update payment methods.

Until all three Stripe variables are set, the pricing page shows Pro as "Coming soon".

---

## Repository layout

```text
backend/app/
  main.py              FastAPI app: CORS, security headers, error handling, lifespan (worker)
  worker.py            Durable scan worker (embedded or standalone)
  core/                settings, security (passwords/JWT), plans, rate limiting, crypto
  routes/              auth, billing, agents, test-suites, test-runs, health
  services/            accounts, billing (Stripe), gemini (optional)
  db/                  models, repositories, engine
alembic/               migrations (schema source of truth)
agents/                demo agents + custom HTTP agent (SSRF-safe)
core/ evaluators/ services/ testsuites/ data/test_cases/   test engine
frontend/              Next.js app (Vercel)
tests/                 pytest suite
```
