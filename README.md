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

**Render:** New → Blueprint → select the repo. `render.yaml` creates the web service; use an external Postgres such as Neon for `DATABASE_URL`. Fill in the variables marked `sync: false`.

Required environment variables:

| Variable | Value |
| :--- | :--- |
| `CRASHAI_ENV` | `production` |
| `DATABASE_URL` | PostgreSQL connection URL |
| `CRASHAI_JWT_SECRET` | `python -c "import secrets; print(secrets.token_urlsafe(48))"` |
| `CRASHAI_CREDENTIAL_ENCRYPTION_KEY` | `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"` |
| `CRASHAI_FRONTEND_ORIGIN` | Your Vercel URL(s), comma-separated, e.g. `https://crashai.vercel.app` |

Optional variables: `CRASHAI_FRONTEND_URL`, `CRASHAI_FRONTEND_ORIGIN_REGEX` (Vercel previews), `CRASHAI_WORKER_CONCURRENCY`, `CRASHAI_MAX_SCAN_SECONDS`, `CRASHAI_FREE_MONTHLY_SCANS`, `CRASHAI_PRO_MONTHLY_SCANS`, `CRASHAI_PRO_PRICE_LABEL`, `CRASHAI_ENABLE_DOCS` (API docs are off in production unless this is `true`), the email and monitoring keys below, and the Stripe keys. See [backend/.env.example](backend/.env.example).

The API refuses to start in production if a required variable is missing, and the deploy log lists exactly what is wrong.

Probes:
- `GET /api/v1/live`: process liveness with no database access. Use it for platform health checks and uptime pings, so they don't keep a serverless database awake.
- `GET /api/v1/health`: also verifies the database connection.

### Scaling and reliability

- **Stateless API.** Sessions are JWTs, so any instance can serve any request. On Render, raising the instance count (paid plans) puts instances behind Render's built-in load balancer with no code changes.
- **Durable queue in Postgres.** Scans are claimed with `SELECT … FOR UPDATE SKIP LOCKED` plus a conditional update, so many workers on many instances never run the same scan twice.
- **Recovery.** Heartbeats mark running scans. Scans from a crashed or redeployed instance are re-queued automatically, cancels propagate within seconds, and each scan has a hard time limit (`CRASHAI_MAX_SCAN_SECONDS`).
- **Separate workers.** To scale scanning independently of the API, run `python -m backend.app.worker` as a separate service and set `CRASHAI_EMBEDDED_WORKER=false` on the API.
- **Low idle cost.** New scans wake the local worker instantly. When idle, the worker backs off its queue polling to `CRASHAI_WORKER_IDLE_POLL_MAX_SECONDS` (default 600), so Neon can scale to zero.
- **Rate limits** (login, sign-up, scan creation) are kept in memory per instance. Monthly quotas are enforced in the database and are exact across instances.
- **Responses** of 1 KB or more are gzip-compressed, and every response carries security headers and an `X-Request-ID`. Each API request is logged with its status, duration and request ID; a 500 response includes the same ID, so a user's report can be matched to the log line.
- **Free-tier cold starts.** `.github/workflows/keep-warm.yml` pings `/api/v1/live` every 10 minutes so the free Render instance doesn't sleep. The frontend also pings the API when the site opens, and retries read requests while the server wakes up. GitHub pauses scheduled workflows after 60 days without repository activity; re-enable it from the Actions tab if that happens.

### Email (password reset)

Password reset sends a single-use link that expires after 30 minutes. It's off until a provider key and a sender are set, and the "Forgot password?" link only appears once it's on.

**Brevo (no domain needed, free up to 300 emails a day):**
1. Create a free account at [brevo.com](https://www.brevo.com).
2. Under Senders, add and verify the address mail should come from (Brevo emails it a confirmation link).
3. Under SMTP & API → API keys, create a key and set it as `BREVO_API_KEY`.
4. Set `CRASHAI_EMAIL_FROM` to that verified sender, e.g. `CrashAI <you@gmail.com>`.

Mail sent from a free address such as Gmail through another service is more likely to land in spam. Moving to your own domain later fixes that.

**Resend (needs a domain you own):** verify the domain at [resend.com](https://resend.com), set `RESEND_API_KEY`, and set `CRASHAI_EMAIL_FROM` to an address on that domain. If both keys are set, Brevo is used.

Either way, make sure `CRASHAI_FRONTEND_URL` is your public site URL, because the reset link points there.

### Monitoring

- **Errors:** create a free project at [sentry.io](https://sentry.io) (platform: FastAPI) and set `SENTRY_DSN`. Unhandled exceptions are reported without personal data.
- **Traffic:** in Vercel → Project → Analytics, enable Web Analytics (and Speed Insights if you like), then set `NEXT_PUBLIC_ANALYTICS=vercel` and redeploy. Both are cookieless, so no consent banner is needed.
- **Uptime:** point a free monitor (for example UptimeRobot or Better Stack) at `GET /api/v1/health`, which checks the database too.
- **CI:** `.github/workflows/ci.yml` runs the backend tests and the frontend lint, type check and build on every push and pull request.

### 3. Frontend (Vercel)

Set these in Vercel → Project → Settings → Environment Variables, then redeploy:

| Variable | Value |
| :--- | :--- |
| `NEXT_PUBLIC_API_URL` | `https://<your-backend>/api/v1` |
| `NEXT_PUBLIC_SITE_URL` | `https://<your-vercel-domain>` |
| `NEXT_PUBLIC_SUPPORT_EMAIL` | Support address shown in the footer and legal pages |
| `NEXT_PUBLIC_ANALYTICS` | Optional: `vercel` to load Vercel Web Analytics and Speed Insights |

Vercel's Root Directory must be `frontend`.

### 4. Stripe (to accept payments)

1. Create a product "CrashAI Pro" with a recurring monthly price and copy the price ID (`price_…`) into `STRIPE_PRICE_ID_PRO`.
2. Copy your secret key into `STRIPE_SECRET_KEY`.
3. Add a webhook endpoint `https://<your-backend>/api/v1/billing/webhook` with events `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated` and `customer.subscription.deleted`. Put its signing secret in `STRIPE_WEBHOOK_SECRET`.
4. Enable the Customer Portal (Settings → Billing → Customer portal) so users can cancel or update payment methods.

Until all three Stripe variables are set, the pricing page shows Pro as "Coming soon".

### Weekly auto-scans

Users can have an agent re-scanned every week, and get an email when it gets less safe (or after every run, if they choose).

- Free plans get 1 auto-scan and Pro gets 10 (`CRASHAI_FREE_SCHEDULES`, `CRASHAI_PRO_SCHEDULES`). Each run uses one of the month's scans.
- The scan worker checks for due auto-scans every 5 minutes while it runs.
- Because Render's free plan sleeps, `.github/workflows/auto-scans.yml` calls `POST /api/v1/schedules/run-due` once an hour, which wakes the API and starts anything due. The endpoint is public: it only starts runs whose time has come, each exactly once. Set the repository variable `CRASHAI_API_URL` if the API lives somewhere else.
- Keys for agents with auto-scan on stay encrypted in the database until the auto-scan is turned off.
- Alerts are sent with the same email provider as password resets, so they need `BREVO_API_KEY` or `RESEND_API_KEY`.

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
