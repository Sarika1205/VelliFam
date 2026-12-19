# VelliFam — AI Document Guardian

A family's administrative intelligence system: it understands, organises, connects and monitors important documents across a family's life.
It is not a cloud drive or a PDF chatbot.

**Core idea: the Family Life Knowledge Graph.** It connects people, documents, properties, policies, accounts, loans, vehicles and life events, so the family can answer:
what do we have, what's missing, what's expired, what contradicts, what needs attention, and what an event requires.

| Folder | What | Deploy |
|---|---|---|
| `frontend/` | React + TypeScript + Tailwind, graph visualisation | Vercel |
| `backend/` | Java 21, Spring Boot 3, Spring Security (JWT), Spring Data JPA, PostgreSQL | Render (Docker) |
| `ai-service/` | Python FastAPI: OCR (Tesseract), classification, extraction with confidence and provenance, grounded QA | Render (Docker) |
| `docs/` | [Architecture, threat model, pipeline, schema, roadmap](docs/ARCHITECTURE.md) · [API contract](docs/API_CONTRACT.md) | — |

## Run locally
```bash
# AI service
cd ai-service && pip install -r requirements.txt && uvicorn app.main:app --port 8000
# Backend (uses in-memory H2 when DATABASE_URL is unset)
cd backend && mvn spring-boot:run        # or: docker build -t vf-api . && docker run -p 8080:8080 vf-api
# Frontend
cd frontend && npm install && npm run dev   # VITE_API_URL=http://localhost:8080
```

## Deploy
1. **Render:** New → Blueprint → select this repo (`render.yaml`). Render creates Postgres, `vellifam-api` and `vellifam-ai`.
   Set `AI_INTERNAL_KEY` to the same random value on both services, `AI_SERVICE_URL` to the AI service's URL, and `CORS_ORIGINS` to the Vercel URL.
   Optionally set `ANTHROPIC_API_KEY` on `vellifam-ai`.
2. **Vercel:** Import the repo, set Root Directory to `frontend`, and set env `VITE_API_URL` to the `vellifam-api` URL.

Use only synthetic documents for development. Checklists and life-event guidance are informational, not legal or financial advice.
