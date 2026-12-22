# VelliFam: AI Document Guardian for Families

VelliFam keeps track of a family's important paperwork: passports, PAN and Aadhaar records, insurance policies, property deeds, bank and loan documents, vehicle papers. It reads each document, pulls out the key fields with their source page, connects them in a **family knowledge graph**, and points out what has expired, what is missing and which documents contradict each other.

It is not a cloud drive or a PDF chatbot. Every extracted value has a confidence score and a link back to the page it came from. Uncertain values stay in `NEEDS_REVIEW` until a person checks them.

[![CI](https://github.com/Sarika1205/VelliFam/actions/workflows/ci.yml/badge.svg)](https://github.com/Sarika1205/VelliFam/actions/workflows/ci.yml)

## Status

| Part | State |
|---|---|
| Web app | Live at **https://vellifam.vercel.app** (landing page and UI) |
| API and AI service | Not deployed yet. The Render blueprint (`render.yaml`) is ready, but the hosted API does not exist, so sign-up and login on the live site fail. |
| Live end-to-end demo | **Coming soon.** For now, run the full stack locally (see [Local setup](#local-setup)). |

## Features

- **Secure vault:** uploads PDF, image, DOCX, XLSX and CSV files. Each file is validated (size, extension allowlist, magic-byte sniffing, SHA-256), encrypted with AES-256-GCM and versioned.
- **OCR and classification:** text extraction with pypdf, python-docx and openpyxl, Tesseract OCR for scans, and classification into 11 categories (identity, property, insurance, bank, tax, medical and more), each with a confidence score.
- **Structured extraction with provenance:** each field records its value, confidence, page and source text. Corrections made by users are flagged and audited. Aadhaar is stored as the last 4 digits only, and PAN and account numbers are masked.
- **Family knowledge graph:** links people, documents, properties, policies, accounts, loans, vehicles and life events (React Flow visualisation).
- **Consistency engine:** finds contradictions across documents, such as a date of birth or name that differs between a passport and a PAN record, ranked by severity.
- **Missing-document checklists and life events:** rule-based checklists (for example, what a home loan or a marriage requires) report each item as confirmed, missing, expired or needs-verification.
- **Tasks and reminders:** generated from expiry dates. Users can subscribe to them as an ICS calendar feed.
- **Grounded assistant:** answers only from the family's own documents and cites its sources. It is extractive by default, can optionally use an LLM, and guards against prompt injection.
- **Emergency access:** an OWNER can grant someone read-only access to a curated emergency workspace for a limited time.
- **Audit log:** records every change and every file access, with user, IP and timestamp.

## Architecture

```mermaid
flowchart LR
  W["Web app<br/>React + TypeScript + Tailwind<br/>(Vercel)"] -- "HTTPS + JWT" --> A["API<br/>Spring Boot 3 / Java 21<br/>auth · RBAC · vault · graph · rules"]
  A -- "JPA" --> P[("PostgreSQL<br/>metadata + encrypted file blobs")]
  A -- "HTTPS + X-Internal-Key" --> I["AI service<br/>FastAPI<br/>OCR · classify · extract · QA"]
  I -. "optional" .-> L["LLM API"]
```

1. The browser talks only to the Spring Boot API.
2. The API checks access, encrypts the file and stores it in PostgreSQL (`bytea`). It then sends the bytes to the AI service's `/process` endpoint.
3. The AI service returns per-page text, a category and the extracted fields. The API saves them, updates the graph, re-runs the contradiction rules and creates tasks.
4. For a question, the API collects candidate passages within the workspace and calls `/answer`. The answer comes back with citations.

More detail is in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) (pipeline, STRIDE threat model, schema) and [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md).

## Security design

| Concern | Implementation |
|---|---|
| Tenant isolation | Every `/workspaces/{wid}/...` route calls `Access.requireRole(wid, minRole)`, and every query is scoped by `workspaceId`. A non-member gets **404**, so other workspaces cannot be discovered. `IsolationTest` checks this in CI. |
| Roles | `OWNER > ADMIN > MEMBER > VIEWER > EMERGENCY`, with a minimum role enforced on each endpoint. |
| Authentication | BCrypt password hashes and stateless JWT bearer tokens (7-day expiry). A 401 response logs the client out. |
| Encryption at rest | AES-256-GCM with a random 96-bit IV per file (`service/Crypto.java`). The key comes from `FILE_ENCRYPTION_KEY`. |
| File links | HMAC-signed, short-lived tokens tied to a single document. Each access is audited. |
| Service-to-service | The AI service rejects any request without a matching `X-Internal-Key`, compared in constant time. |
| Prompt injection | Document text is treated as untrusted data and lines that look like instructions are removed. Answers must cite sources (covered by tests). |
| Containers | Both Dockerfiles run as a non-root user. |

## Tech stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, React Router, React Flow, lucide-react
- **Backend:** Java 21, Spring Boot 3.3, Spring Security, Spring Data JPA (Hibernate), JJWT, PostgreSQL (H2 in-memory for local dev and tests), Maven
- **AI service:** Python 3.12, FastAPI, Tesseract (pytesseract and pdf2image), pypdf, python-docx, openpyxl, RapidFuzz, httpx
- **Infra:** Docker, Render blueprint, Vercel, GitHub Actions

## Local setup

Prerequisites: Java 21 and Maven, Python 3.12, Node 20 or later, and Tesseract (plus poppler for scanned PDFs) for OCR.

```bash
# 1. AI service  (http://localhost:8000)
cd ai-service
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --port 8000

# 2. API  (http://localhost:8080). Uses in-memory H2 when DATABASE_URL is unset.
cd backend
mvn spring-boot:run

# 3. Web app  (http://localhost:5173)
cd frontend
npm ci
npm run dev          # VITE_API_URL defaults to http://localhost:8080

# 4. Optional: seed demo accounts and synthetic documents
python scripts/seed_demo.py http://localhost:8080
```

After seeding, open `http://localhost:5173/demo/owner` (or `/demo/member`) to sign in as a demo user. All seed data is synthetic.

To use PostgreSQL locally, set `DATABASE_URL`. Both `postgresql://user:pass@host:5432/db` and `jdbc:postgresql://...` work.

## Configuration

Placeholder templates: [`backend/.env.example`](backend/.env.example), [`ai-service/.env.example`](ai-service/.env.example), [`frontend/.env.example`](frontend/.env.example).

| Variable | Service | Required | Description |
|---|---|---|---|
| `DATABASE_URL` | API | prod | PostgreSQL URL. When unset, the API uses in-memory H2. |
| `JWT_SECRET` | API | prod | JWT signing secret. The dev default is insecure. |
| `FILE_ENCRYPTION_KEY` | API | recommended | Base64 32-byte AES key. Derived from `JWT_SECRET` when empty. |
| `AI_SERVICE_URL` | API | yes | AI service base URL (default `http://localhost:8000`). |
| `AI_INTERNAL_KEY` | API, AI | prod | Shared service-to-service key. Must be the same value on both services. |
| `CORS_ORIGINS` | API | prod | Allowed web origin(s), for example the Vercel URL (default `*`). |
| `PORT` | API, AI | no | HTTP port (8080 / 8000). |
| `ANTHROPIC_API_KEY` | AI | no | Turns on LLM answers. Without it, answers are extractive. |
| `ANTHROPIC_MODEL` | AI | no | Model name used when the key is set. |
| `AI_MAX_UPLOAD_BYTES` | AI | no | Upload limit (default 25 MB). |
| `VITE_API_URL` | Web | yes | API base URL, set when the web app is built. |

## Tests

```bash
cd backend && mvn -B verify                         # Spring Boot integration tests (tenant isolation)
cd ai-service && python -m pytest -q                # extraction, masking, file formats, grounded QA, injection, auth
cd frontend && npm run build                        # TypeScript type-check + production build
```

GitHub Actions ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs all three jobs on every push and pull request.

## Deployment

1. **Render (API, AI service, PostgreSQL):** create a Blueprint from this repo. `render.yaml` provisions `vellifam-db`, `vellifam-api` (Docker, health check `/actuator/health`) and `vellifam-ai` (Docker, health check `/health`). `JWT_SECRET` is generated for you. Set `AI_INTERNAL_KEY` to the same value on both services, set `AI_SERVICE_URL` and `CORS_ORIGINS`, and optionally `ANTHROPIC_API_KEY`.
2. **Vercel (web app):** set the root directory to `frontend` and `VITE_API_URL` to the API URL. `vercel.json` sends every path to `index.html` so client-side routes work.

## Project structure

```
.
├── frontend/          React + TS app (pages: dashboard, vault, graph, consistency, checklists,
│                      life events, tasks, assistant, emergency, audit, settings)
├── backend/           Spring Boot API
│   └── src/main/java/com/vellifam/
│       ├── config/    DataSource (Postgres URL parsing / H2 fallback)
│       ├── domain/    JPA entities
│       ├── security/  JWT filter, security config
│       ├── service/   access control, crypto, documents, rules, contradictions, AI client
│       └── web/       REST controllers, error handling
├── ai-service/        FastAPI: app/ (extract_text, classify, fields, answer), tests/
├── docs/              architecture, threat model, API contract
├── scripts/           seed_demo.py (synthetic demo data)
└── render.yaml        Render blueprint
```

## Limitations and roadmap

- The hosted API and AI service are not deployed yet, so the live site is UI only.
- Files are stored as encrypted blobs in PostgreSQL. The next step is object storage (S3 or R2) and KMS-managed keys.
- There are no refresh tokens or MFA yet. JWTs last 7 days.
- The schema is managed with `ddl-auto=update`. Flyway migrations should replace it before production.
- Checklists and life-event rules are hand-written and India-focused. They should be backed by cited official sources.
- Planned: ClamAV upload scanning, email and push reminders, and embeddings-based retrieval (pgvector).

Checklists and life-event guidance are informational only, not legal or financial advice. Use synthetic documents for development.

## License

No license file is included yet. All rights are reserved by the author until one is added.
