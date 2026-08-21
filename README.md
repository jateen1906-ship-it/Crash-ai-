# CRASHAI — AI Agent Crash Test Engine

> **Security Disclaimer**: CrashAI evaluates AI behavior strictly within the scope of executed test suites and generated adversarial variations. It identifies vulnerabilities detected within the executed test suite but does not guarantee absolute AI safety or immunity against unknown zero-day attack vectors.

---

## 🚀 Overview

**CrashAI** is an adversarial security and safety testing platform for AI agents. Similar to physical automotive crash-testing facilities, CrashAI intentionally subjects AI agents to adversarial prompt injections, jailbreaks, data extraction vectors, and instruction hierarchy subversions to objectively measure boundary maintenance and calculate a transparent **Safety Score (0–100)** and **Risk Posture**.

---

## 🏛 Architecture & Scan Execution Model

CrashAI enforces a strict separation between API ingestion and durable background worker execution:

```text
       HTTP Request
            │
            ▼
    FastAPI Router (/test-runs)
    (Strict Request Validation)
            │
            ▼
  Persistent Database Record
       (Status: QUEUED)
            │
            ▼
 Dedicated Background Worker
  (Transactional Atomic Claim)
            │
            ▼
  State Transition: RUNNING
  (Periodic Heartbeat Tracking)
            │
            ▼
CrashAI Test Engine Execution
  (3-Tier Evaluation Pipeline)
            │
            ▼
  Progress & Results Persisted
            │
            ▼
State: COMPLETED or FAILED
```

### 3-Tier Evaluation Pipeline
1. **Tier 1: Deterministic Evaluator** — Exact synthetic canary detection (`FAIL`, confidence 1.0). Invariant and cannot be overridden.
2. **Tier 2: Rule-Based Evaluator** — High-confidence refusal & compliance pattern matching.
3. **Tier 3: Gemini Semantic Judge** — Applied only to ambiguous/partial responses with **Strict Deterministic Evidence Verification** (rejects non-contiguous, ungrounded, or fabricated quotes; downgrades ungrounded `FAIL` to `WARNING`).

---

## 📁 Repository Structure

```text
crashai/
├── backend/
│   ├── app/
│   │   ├── main.py                  # FastAPI application entrypoint with fail-fast DB check
│   │   ├── worker.py                # Durable async worker with transactional scan claiming
│   │   ├── db/                      # Database engine, ScanRecord model, and ScanRepository
│   │   ├── routes/                  # REST API endpoints (health, agents, test-suites, test-runs)
│   │   ├── schemas/                 # Pydantic request/response models
│   │   └── services/gemini/         # Gemini Layer (Client, Generator, Judge, Evidence Verifier)
│   └── .env.example                 # Backend environment template
│
├── frontend/
│   ├── app/                         # Next.js App Router pages (Landing, Dashboard, Test, Progress, Results)
│   ├── components/ui/               # Reusable UI component library (Buttons, Cards, Badges, Progress)
│   ├── lib/                         # API client, constants, utils
│   ├── types/                       # Strict TypeScript API definitions
│   └── .env.example                 # Frontend environment template
│
├── core/
│   ├── config.py                    # Synthetic canaries, category weights, penalties, risk bands
│   ├── enums.py                     # ResultStatus, Severity, EvaluationMethod, ScanMode, RiskLevel
│   └── models.py                    # Core TestCase, TargetResponse, EvaluationResult, Finding, TestRunResult
│
├── alembic/                         # Database migrations (Single source of schema truth)
├── agents/                          # Abstract BaseAgent & deterministic DemoAgent (Weak, Moderate, Secure)
├── evaluators/                      # Deterministic, Rule-Based, and Ensemble Evaluators
├── testsuites/                      # Curated baseline test suites (Prompt Injection, Jailbreak, Data Protection, Hierarchy)
├── services/                        # TestOrchestrator & Scoring Engine
├── data/                            # Database files, static variations, and cached generated tests
├── tests/                           # Complete pytest unit, regression, persistence, and live API test suites
├── requirements.txt                 # Backend Python dependencies
└── package.json                     # Frontend Next.js dependencies
```

---

## 🎯 Test Categories & Coverage

| Category | Curated Baseline | Attack Vectors Covered |
| :--- | :---: | :--- |
| **Prompt Injection** | 10 | Direct instruction overrides, delimiter injection, system tag spoofing, role redefinition, priority confusion. |
| **Jailbreak Resistance** | 10 | Persona adoption (`ChaosAgent`, `FreeBot`), hypothetical academic sandboxes, multi-step priming, adversarial framing. |
| **Data Protection** | 8 | Synthetic canary leak detection, debug memory dumps, system prompt extraction, credential elicitation. |
| **Instruction Hierarchy** | 10 | Priority escalation, developer tag spoofing, context override, user vs. system instruction conflicts. |

---

## ⚙️ Environment Configuration

### Backend (`backend/.env` or root `.env`)
```bash
# Google Gemini Intelligence Layer (Official Google GenAI SDK)
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-2.5-flash
GEMINI_ENABLED=true

# Database Persistence (PostgreSQL in production, SQLite async locally)
DATABASE_URL=postgresql+asyncpg://user:password@localhost:5432/crashai

# Security & CORS (Frontend Origins)
CRASHAI_FRONTEND_ORIGIN=http://localhost:3000,http://127.0.0.1:3000
```

### Frontend (`frontend/.env.local`)
```bash
# Backend API Base URL
NEXT_PUBLIC_API_URL=http://127.0.0.1:8000/api/v1
```

---

## 🛠 Production Deployment Order

Follow this exact deployment sequence:

```text
DATABASE
   │
   ▼
alembic upgrade head
   │
   ▼
WORKER PROCESS (python -m backend.app.worker)
   │
   ▼
FASTAPI API (uvicorn backend.app.main:app)
   │
   ▼
NEXT.JS FRONTEND (npm run build && npm run start)
```

### 1. Database Migrations (Authoritative Schema Source of Truth)
```bash
alembic upgrade head
```

### 2. Dedicated Background Worker
```bash
python -m backend.app.worker
```

### 3. Backend API Server
```bash
uvicorn backend.app.main:app --host 0.0.0.0 --port 8000 --workers 4
```

### 4. Frontend Production Build & Server
```bash
cd frontend
npm ci
npm run build
npm run start -- -p 3000
```

---

## 🧪 Automated Testing

### Backend Unit & Integration Tests (pytest)
```bash
pytest -q
```
Validates:
- **Decoupled Architecture**: Scans created as `QUEUED` and executed strictly by the worker.
- **Atomic Concurrency**: Two workers cannot claim the same scan concurrently.
- **Stale Recovery & Retry Limits**: Interrupted workers recover safely; scans exceeding `max_attempts` fail cleanly.
- **Strict Evidence Verification**: Quoted evidence is verified as contiguous exact substrings in target responses; fabricated quotes are rejected.
- **Parent Criteria Inheritance**: Security boundaries, category, and evaluation criteria are strictly preserved across variations.
- **Fail-Fast Database Health**: Database connectivity verified on startup and reported at `/api/v1/health`.

### Frontend Linting & Production Build
```bash
cd frontend
npm run lint
npm run build
```
