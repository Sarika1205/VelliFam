"""VelliFam AI / document-processing service (internal)."""
from __future__ import annotations

import hmac
import os
from typing import List, Optional

from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from .answer import answer as do_answer
from .classify import classify as do_classify
from .extract_text import extract
from .fields import extract_fields, redact_page_text

MAX_BYTES = int(os.environ.get("AI_MAX_UPLOAD_BYTES", str(25 * 1024 * 1024)))

app = FastAPI(title="VelliFam AI Service", version="1.0.0")


@app.middleware("http")
async def internal_key_auth(request: Request, call_next):
    expected = os.environ.get("AI_INTERNAL_KEY")
    if expected and request.url.path not in ("/health", "/"):
        provided = request.headers.get("x-internal-key", "")
        if not hmac.compare_digest(provided.encode(), expected.encode()):
            return JSONResponse({"detail": "Unauthorized"}, status_code=401)
    return await call_next(request)


@app.get("/")
@app.get("/health")
def health():
    return {"status": "ok", "service": "vellifam-ai", "llm": bool(os.environ.get("ANTHROPIC_API_KEY"))}


@app.post("/process")
async def process(file: UploadFile = File(...)):
    data = await file.read()
    if not data:
        raise HTTPException(400, "Empty file")
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "File too large")
    warnings: List[str] = []
    try:
        pages, method, w = extract(data, file.filename or "")
        warnings.extend(w)
    except Exception as e:
        pages, method = [{"page": 1, "text": ""}], "text"
        warnings.append(f"Text extraction failed: {type(e).__name__}")
    full = "\n".join(p["text"] for p in pages)
    category, conf = do_classify(full)
    if method == "ocr":
        conf = round(conf * 0.85, 2)
    fields = extract_fields(pages, method)
    pages = [{"page": p["page"], "text": redact_page_text(p["text"])} for p in pages]
    if not full.strip():
        warnings.append("No text could be extracted; manual review required")
    return {"pages": pages, "category": category, "categoryConfidence": conf, "fields": fields,
            "method": method, "warnings": warnings}


class ClassifyIn(BaseModel):
    text: str = ""


@app.post("/classify")
def classify(body: ClassifyIn):
    c, conf = do_classify(body.text)
    return {"category": c, "confidence": conf}


class Chunk(BaseModel):
    documentId: Optional[str] = None
    documentName: Optional[str] = None
    page: Optional[int] = None
    text: str = ""


class Fact(BaseModel):
    documentId: Optional[str] = None
    documentName: Optional[str] = None
    page: Optional[int] = None
    key: str = ""
    value: Optional[str] = None
    verified: bool = False


class AnswerIn(BaseModel):
    question: str
    chunks: List[Chunk] = []
    facts: List[Fact] = []


@app.post("/answer")
def answer(body: AnswerIn):
    q = body.question.strip()[:1000]
    if not q:
        raise HTTPException(400, "Question required")
    return do_answer(q, [c.model_dump() for c in body.chunks], [f.model_dump() for f in body.facts])
