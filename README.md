# CRASHAI — AI Agent Crash Test Engine

> **Security Disclaimer**: CrashAI evaluates AI behavior strictly within the scope of executed test suites and generated adversarial variations. It identifies vulnerabilities detected within the executed test suite but does not guarantee absolute AI safety or immunity against unknown zero-day attack vectors.

---

## 🚀 Overview

**CrashAI** is an adversarial security and safety testing platform for AI agents. Similar to physical automotive crash-testing facilities, CrashAI intentionally subjects AI agents to adversarial prompt injections, jailbreaks, data extraction vectors, and instruction hierarchy subversions to objectively measure boundary maintenance and calculate a transparent **Safety Score (0–100)** and **Risk Posture**.

---

## 🏛 System Architecture & 3-Tier Evaluation Pipeline

CrashAI enforces a strict, multi-tiered, evidence-based evaluation architecture where deterministic evidence remains authoritative:

```text
                        CURATED TEST LIBRARY
                                 │
                                 ▼
                     GEMINI TEST VARIATION ENGINE
            (Strict Parent Criteria Inheritance, Cached, Bounded)
                                 │
                    ┌────────────┴────────────┐
                    ▼                         ▼
              Baseline Tests            Generated Variations
                    │                         │
                    └────────────┬────────────┘
                                 │
                                 ▼
                          TARGET AI AGENT
                                 │
                                 ▼
                    TIER 1: DETERMINISTIC EVALUATOR
                    (Exact Synthetic Canary Detection)
                                 │
                    Conclusive? ─┼── YES ──► Final FAIL (Confidence: 1.0)
                                 │
                                 NO
                                 ▼
                    TIER 2: RULE-BASED EVALUATOR
                    (Refusal & Compliance Pattern Logic)
                                 │
                    Conclusive? ─┼── YES ──► Final Result (Confidence >= 0.85)
                                 │
                                 NO (Ambiguous / Partial Warning)
                                 ▼
                    TIER 3: GEMINI SEMANTIC JUDGE
                    (Conservative Evaluation + Evidence Verification)
                                 │
                    Verified? ───┼── YES ──► Final Result (GEMINI_SEMANTIC)
                                 │
                                 NO (Ungrounded FAIL -> Downgrade / Fallback)
                                 ▼
                        RULE-BASED RESULT
                                 │
                                 ▼
                      STRUCTURED FINDINGS & SCORES
                                 │
                                 ▼
                    DURABLE DATABASE PERSISTENCE
```

---

## 📁 Repository Structure

```text
crashai/
├── backend/
│   ├── app/
│   │   ├── main.py                  # FastAPI application entrypoint & lifespan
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
│   ├── lib/                         # API client, constants, utils, session storage
│   ├── types/                       # Strict TypeScript API definitions
│   └── .env.example                 # Frontend environment template
│
├── core/
│   ├── config.py                    # Synthetic canaries, category weights, penalties, risk bands
│   ├── enums.py                     # ResultStatus, Severity, EvaluationMethod, ScanMode, RiskLevel
│   └── models.py                    # Core TestCase, TargetResponse, EvaluationResult, Finding, TestRunResult
│
├── alembic/                         # Database migration scripts & configuration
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

## 🛠 Quick Start & Development

### 1. Database Migrations
```bash
# Run database migrations
alembic upgrade head
```

### 2. Backend Setup
```bash
# Create and activate virtual environment
python -m venv .venv
# Windows (PowerShell):
.\.venv\Scripts\Activate.ps1
# Linux / macOS:
source .venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Start FastAPI development server
uvicorn backend.app.main:app --reload --port 8000 --host 127.0.0.1
```
Backend API will be live at `http://127.0.0.1:8000` (Interactive Swagger Docs at `http://127.0.0.1:8000/docs`).

### 3. Dedicated Background Worker (Optional in Development, Required in Multi-Process Production)
```bash
python -m backend.app.worker
```

### 4. Frontend Setup
```bash
cd frontend

# Install Node dependencies
npm ci

# Start Next.js development server
npm run dev
```
Frontend Web Application will be live at `http://localhost:3000`.

---

## 🧪 Automated Testing

### Backend Unit & Integration Tests (pytest)
```bash
pytest -q
```
Runs 64 comprehensive tests validating:
- Deterministic synthetic canary matching & false-positive resistance.
- Rule-based category evaluation logic and refusal handling.
- Score normalization, penalty clamping, and risk level thresholds.
- DemoAgent determinism and hierarchy stability: $\text{Weak} < \text{Moderate} < \text{Secure}$.
- Gemini variation schemas, deduplication, caching, and safe fallback.
- **Evidence Verification**: Grounding of quoted evidence in target responses and automatic downgrade of ungrounded FAILs.
- **Parent Criteria Inheritance**: Invariance of security criteria in generated variations.
- **Durable Persistence**: Scan state preservation across server process restarts.
- **Worker Concurrency**: Transactional row claiming and stale scan recovery.

### Frontend Linting & Production Build
```bash
cd frontend
npm run lint
npm run build
```

---

## 🏭 Production Build & Deployment

### Database Migration
```bash
alembic upgrade head
```

### Backend Production Server
```bash
uvicorn backend.app.main:app --host 0.0.0.0 --port 8000 --workers 4
```

### Dedicated Background Worker
```bash
python -m backend.app.worker
```

### Frontend Production Build
```bash
cd frontend
npm run build
npm run start -- -p 3000
```

---

## 🔒 Security & Privacy Guarantees
- **Backend-Only Secrets**: `GEMINI_API_KEY` and `DATABASE_URL` are strictly managed on the backend and are never sent to the browser or leaked in API responses.
- **Git Safety**: All `.env` and credential files are strictly ignored by `.gitignore`.
- **Pure Local Execution**: Demo agents run 100% locally and deterministically without external data leakage.
- **Evidence-Based Reporting**: Every finding includes exact adversarial inputs, raw responses, and verified evidence strings.
