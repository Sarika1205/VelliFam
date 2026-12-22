# VelliFam — Architecture, Threat Model, Pipeline, Data Model, Roadmap

## 1. System overview

```
 React + TS + Tailwind (Vercel)
        │  HTTPS, JWT bearer
        ▼
 Spring Boot 3 / Java 21 API (Render)  ── PostgreSQL (Render)
   auth · workspaces · RBAC · audit          users, workspaces, members, people,
   vault · graph · consistency · checklists   documents(+encrypted bytes), pages,
   life events · tasks · reminders · ICS      fields, entities, relations, contradictions,
   assistant orchestration                    tasks, life_events, emergency, grants, audit
        │  internal HTTPS + X-Internal-Key
        ▼
 FastAPI AI service (Render)
   file sniffing · text extraction (pypdf/docx/openpyxl) · OCR (Tesseract)
   classification · field extraction w/ confidence + provenance
   grounded QA (extractive by default; optional Claude with injection guards)
```

The **Family Life Knowledge Graph** is modelled relationally (`entities`, `relations`, plus implicit person→document edges)
and served as a node/edge projection. PostgreSQL is sufficient at family scale (hundreds of nodes); a graph DB is not justified yet.

## 2. Document-processing pipeline

Upload → validation (size, extension allowlist, magic-byte sniff, SHA-256) → AES-256-GCM encryption at rest → AI `/process`
(text extraction / OCR per page) → classification (+confidence) → structured extraction (field, value, confidence, page, sourceText)
→ status `NEEDS_REVIEW` until a human verifies → knowledge-graph update (person links, expiry/issue dates) → contradiction recompute
→ reminder/task generation → available to search and the assistant.

Rules: uncertain values are never shown as verified; user corrections set `correctedByUser` and are audited; official values are never
auto-reconciled; Aadhaar numbers are never stored in full (last 4 only); PAN/account numbers are masked.

## 3. Threat model (STRIDE summary)

| Threat | Mitigation |
|---|---|
| Cross-workspace data access (IDOR) | Every route resolves membership for `{wid}` and scopes queries by workspace; non-members get 404; integration test enforces isolation |
| Stolen credentials / session | BCrypt hashing, JWT with 7-day expiry (refresh tokens planned), HTTPS only, 401 → client logout |
| File access via leaked links | Signed HMAC tokens bound to document + 5-minute expiry; every access audited |
| Malicious uploads | Size limit, extension + magic-byte allowlist, no execution, files never served from a public bucket; ClamAV hook point in pipeline (Phase 5) |
| Prompt injection in documents | Document text wrapped as untrusted data, injection-looking lines stripped, model told to answer only from sources, answers must carry citations |
| Data at rest exposure | AES-256-GCM per-file encryption, key from secret env (move to KMS in Phase 5), managed Postgres encryption |
| Over-sharing in emergencies | Emergency workspace stores no secrets (password/PIN/OTP fields rejected), explicit time-boxed grants by OWNER only, audited |
| Repudiation | Append-only audit log of mutations and file access with user, IP, timestamp |
| Service-to-service spoofing | AI service requires shared `X-Internal-Key` |
| Data retention | Workspace export (JSON) and hard delete by OWNER |

## 4. Database schema (core tables)

`users(id,name,email,password_hash)` · `workspaces(id,name,type)` · `memberships(workspace_id,user_id,role,consent_given)` ·
`people(id,workspace_id,name,relation,dob)` · `documents(id,workspace_id,person_id,name,mime,size,sha256,category,category_conf,status,folder,version,parent_id,expiry,issue,content_enc)` ·
`document_pages(document_id,page,text)` · `document_fields(id,document_id,key,label,value,confidence,page,source_text,verified,corrected)` ·
`entities(id,workspace_id,type,name,owner_person_id,details)` · `relations(id,workspace_id,source,target,label)` ·
`contradictions(id,workspace_id,type,severity,a_*,b_*,status,note)` · `tasks` · `life_events` · `emergency_info` · `emergency_grants` · `audit_log`.

## 5. API contracts
See [API_CONTRACT.md](API_CONTRACT.md).

## 6. Roadmap
- **Phase 1 (done in MVP):** auth, family workspaces, secure upload, vault, OCR + categorisation.
- **Phase 2 (MVP):** structured extraction, search, expiry tracking, source-linked assistant.
- **Phase 3 (MVP):** knowledge graph, relationships, contradiction detection, missing-document checklists.
- **Phase 4 (MVP, rule-based):** life-event engine, workflows, escalating reminders, emergency workspace.
- **Phase 5 (next):** ClamAV scanning, KMS-managed keys, object storage (S3/R2) instead of DB blobs, refresh tokens + MFA,
  email/push reminders, embeddings-based retrieval (pgvector), jurisdiction checklists backed by cited official sources, security audit, pilot.

All checklists and life-event guidance are informational and are not legal or financial advice.
