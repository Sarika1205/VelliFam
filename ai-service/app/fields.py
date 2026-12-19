"""Regex + label-proximity field extraction with confidence and provenance.

Privacy: full Aadhaar numbers are never returned (only last 4); PAN and account
numbers are masked.
"""
from __future__ import annotations

import re
from datetime import date
from typing import Dict, List, Optional

MONTHS = {m: i for i, m in enumerate(
    ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], start=1)}

DATE_RE = (
    r"(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}"
    r"|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}"
    r"|\d{1,2}(?:st|nd|rd|th)?[\s\-]+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?,?[\s\-]+\d{4}"
    r"|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4})"
)


def normalize_date(s: str) -> Optional[str]:
    s = s.strip().lower()
    try:
        m = re.fullmatch(r"(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})", s)
        if m:
            return date(int(m[1]), int(m[2]), int(m[3])).isoformat()
        m = re.fullmatch(r"(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})", s)
        if m:  # Indian ordering dd/mm/yyyy
            d, mo, y = int(m[1]), int(m[2]), int(m[3])
            if y < 100:
                y += 2000 if y < 50 else 1900
            if mo > 12 and d <= 12:
                d, mo = mo, d
            return date(y, mo, d).isoformat()
        m = re.fullmatch(r"(\d{1,2})(?:st|nd|rd|th)?[\s\-]+([a-z]{3})[a-z]*\.?,?[\s\-]+(\d{4})", s)
        if m:
            return date(int(m[3]), MONTHS[m[2]], int(m[1])).isoformat()
        m = re.fullmatch(r"([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})", s)
        if m:
            return date(int(m[3]), MONTHS[m[1]], int(m[2])).isoformat()
    except (ValueError, KeyError):
        return None
    return None


def mask_pan(pan: str) -> str:
    pan = pan.upper()
    return "XXXXX" + pan[5:]


def mask_account(acc: str) -> str:
    digits = re.sub(r"\D", "", acc)
    return "XXXX" + digits[-4:]


LABEL = r"[ \t]*(?:[:\-–#]|no\.?|number)?[ \t]*[:\-–]?[ \t]*"
LINE_VALUE = r"([^\n|]{2,80})"

# key -> (label, label_regexes, value_regex or None (rest of line), kind)
FIELD_SPECS = [
    ("name", "Name", [r"(?:full\s+)?name(?:\s+of\s+(?:the\s+)?(?:holder|insured|employee|student|patient|owner|candidate))?",
                      r"holder'?s?\s+name", r"policy\s*holder", r"insured\s+person", r"candidate\s+name", r"patient\s+name",
                      r"employee\s+name", r"owner\s+name"], None, "text"),
    ("date_of_birth", "Date of birth", [r"date\s+of\s+birth", r"\bd\.?o\.?b\.?", r"birth\s+date", r"born\s+on"], DATE_RE, "date"),
    ("issue_date", "Issue date", [r"date\s+of\s+issue", r"issue\s+date", r"issued\s+on", r"date\s+of\s+registration",
                                  r"registration\s+date", r"policy\s+start\s+date", r"commencement\s+date",
                                  r"date\s+of\s+commencement", r"date\s+of\s+execution", r"dated"], DATE_RE, "date"),
    ("expiry_date", "Expiry date", [r"date\s+of\s+expiry", r"expiry\s+date", r"valid\s+(?:till|upto|up\s+to|until|through)",
                                    r"expires?\s+on", r"validity", r"maturity\s+date", r"policy\s+end\s+date",
                                    r"renewal\s+date", r"due\s+date", r"date\s+of\s+maturity"], DATE_RE, "date"),
    ("document_number", "Document number", [r"passport\s+no", r"passport\s+number", r"licen[cs]e\s+(?:no|number)",
                                            r"dl\s+no", r"certificate\s+(?:no|number)", r"document\s+(?:no|number)",
                                            r"registration\s+(?:no|number)", r"serial\s+(?:no|number)", r"epic\s+no",
                                            r"roll\s+(?:no|number)", r"deed\s+(?:no|number)", r"document\s+id"],
     r"([A-Z0-9][A-Z0-9\-/]{4,24})", "id"),
    ("policy_number", "Policy number", [r"policy\s+(?:no|number|#)"], r"([A-Z0-9][A-Z0-9\-/]{4,24})", "id"),
    ("nominee", "Nominee", [r"nominee(?:\s+name)?", r"nominated\s+person"], None, "text"),
    ("amount", "Amount", [r"total\s+amount", r"amount(?:\s+paid)?", r"net\s+pay", r"gross\s+salary", r"consideration",
                          r"sale\s+consideration", r"total"], r"((?:rs\.?|inr|₹)?\s*[\d,]+(?:\.\d{1,2})?(?:\s*(?:lakh|lakhs|crore|crores))?)", "money"),
    ("institution", "Institution", [r"insurer", r"bank\s+name", r"university", r"institution", r"issued\s+by",
                                    r"hospital", r"employer", r"company", r"issuing\s+authority", r"school", r"college"], None, "text"),
    ("address", "Address", [r"address", r"residing\s+at", r"permanent\s+address", r"property\s+address"], r"([^\n]{5,140})", "text"),
    ("property_id", "Property ID", [r"survey\s+(?:no|number)", r"khata\s+(?:no|number)", r"patta\s+(?:no|number)",
                                    r"property\s+id", r"plot\s+(?:no|number)", r"assessment\s+(?:no|number)", r"pid"],
     r"([A-Z0-9][A-Z0-9\-/]{0,24})", "id"),
    ("vehicle_number", "Vehicle number", [r"vehicle\s+(?:no|number)", r"registration\s+(?:no|number)", r"regn\.?\s+no"],
     r"([A-Z]{2}[\s\-]?\d{1,2}[\s\-]?[A-Z]{0,3}[\s\-]?\d{3,4})", "vehicle"),
    ("account_number", "Account number", [r"account\s+(?:no|number)", r"a/c\s+(?:no|number)?", r"acct\s+no"],
     r"(\d[\d\s\-]{7,20}\d)", "account"),
    ("sum_assured", "Sum assured", [r"sum\s+assured", r"sum\s+insured", r"cover(?:age)?\s+amount"],
     r"((?:rs\.?|inr|₹)?\s*[\d,]+(?:\.\d{1,2})?(?:\s*(?:lakh|lakhs|crore|crores))?)", "money"),
    ("premium", "Premium", [r"(?:annual\s+|total\s+|modal\s+)?premium(?:\s+amount)?"],
     r"((?:rs\.?|inr|₹)?\s*[\d,]+(?:\.\d{1,2})?(?:\s*(?:lakh|lakhs|crore|crores))?)", "money"),
]

PAN_RE = re.compile(r"\b([A-Z]{5}\d{4}[A-Z])\b")
AADHAAR_RE = re.compile(r"(?<!\d)(\d{4})[ \-]?(\d{4})[ \-]?(\d{4})(?!\d)")
VEHICLE_RE = re.compile(r"\b([A-Z]{2}[\s\-]?\d{1,2}[\s\-]?[A-Z]{1,3}[\s\-]?\d{4})\b")


def _context(text: str, start: int, end: int, width: int = 100) -> str:
    pad = max(0, (width - (end - start)) // 2)
    s = text[max(0, start - pad): min(len(text), end + pad)]
    return re.sub(r"\s+", " ", s).strip()


def _clean_text_value(v: str) -> str:
    v = re.split(r"\s{3,}|\t| \| ", v)[0]
    return v.strip(" :-–,.;\t")


def _normalize_money(v: str) -> str:
    v = re.sub(r"(?i)^\s*(rs\.?|inr|₹)\s*", "", v.strip())
    num = re.sub(r"[^\d.]", "", v.split("lakh")[0].split("crore")[0]) if v else ""
    low = v.lower()
    try:
        n = float(num) if num else None
    except ValueError:
        n = None
    if n is None:
        return v
    if "crore" in low:
        n *= 1e7
    elif "lakh" in low:
        n *= 1e5
    return f"{n:.2f}".rstrip("0").rstrip(".")


def _normalize(kind: str, raw: str) -> Optional[str]:
    raw = raw.strip()
    if not raw:
        return None
    if kind == "date":
        return normalize_date(raw)
    if kind == "money":
        if not re.search(r"\d", raw):
            return None
        return _normalize_money(raw)
    if kind == "vehicle":
        return re.sub(r"[\s\-]", "", raw.upper())
    if kind == "account":
        digits = re.sub(r"\D", "", raw)
        if len(digits) < 8:
            return None
        return mask_account(digits)
    if kind == "id":
        if not re.search(r"\d", raw):
            return None
        if AADHAAR_RE.fullmatch(raw.replace(" ", "")) and len(re.sub(r"\D", "", raw)) == 12:
            return None  # never leak an Aadhaar via document_number
        if PAN_RE.fullmatch(raw.upper()):
            return mask_pan(raw)
        return raw.upper()
    v = _clean_text_value(raw)
    if len(v) < 2 or not re.search(r"[A-Za-z]", v):
        return None
    # scrub any 12-digit Aadhaar-like or PAN from free-text values
    v = AADHAAR_RE.sub(lambda m: "XXXX XXXX " + m[3], v)
    v = PAN_RE.sub(lambda m: mask_pan(m[1]), v)
    return v


def _scrub_source(s: str) -> str:
    s = AADHAAR_RE.sub(lambda m: "XXXX XXXX " + m[3], s)
    s = PAN_RE.sub(lambda m: mask_pan(m[1]), s)
    s = re.sub(r"(?<!\d)(\d{5,})(\d{4})(?!\d)", lambda m: "X" * len(m[1]) + m[2], s)
    return s


def extract_fields(pages: List[dict], method: str) -> List[dict]:
    is_ocr = method == "ocr"
    candidates: Dict[str, List[dict]] = {}

    safe_cache = {}

    def add(key, label, value, conf, page, text, s, e):
        # redaction is length-preserving, so offsets stay valid; redact BEFORE slicing
        if id(text) not in safe_cache:
            safe_cache[id(text)] = _scrub_source(redact_page_text(text))
        candidates.setdefault(key, []).append({
            "key": key, "label": label, "value": value, "confidence": conf, "page": page,
            "sourceText": _context(safe_cache[id(text)], s, e),
        })

    for pg in pages:
        text = pg.get("text") or ""
        page = pg.get("page", 1)
        if not text.strip():
            continue
        for key, label, label_res, value_re, kind in FIELD_SPECS:
            for lre in label_res:
                pat = r"(?im)(?<![a-z])" + lre + r"(?![a-z])" + LABEL
                for lm in re.finditer(pat, text):
                    if key == "name":
                        pre = text[max(0, lm.start() - 14): lm.start()].lower()
                        if any(w in pre for w in ("nominee", "bank", "father", "mother", "husband", "spouse",
                                                   "company", "file", "user", "insurer", "branch", "guardian")):
                            continue
                    after = text[lm.end(): lm.end() + 160]
                    if value_re:
                        vm = re.match(r"(?is)" + value_re, after)
                        near = True
                        if not vm:
                            vm = re.search(r"(?is)" + value_re, after[:60])
                            near = False
                        if not vm:
                            continue
                        raw = vm.group(1) if vm.groups() else vm.group(0)
                        vs, ve = lm.end() + vm.start(), lm.end() + vm.end()
                    else:
                        line = after.split("\n")[0]
                        if not line.strip() and "\n" in after:
                            line = after.split("\n")[1] if len(after.split("\n")) > 1 else ""
                            near = False
                        else:
                            near = True
                        raw = line[:80]
                        vs, ve = lm.end(), lm.end() + len(raw)
                    val = _normalize(kind, raw)
                    if not val:
                        continue
                    conf = 0.9 if near else 0.65
                    add(key, label, val, conf, page, text, lm.start(), ve)
        # pattern-only detectors
        for m in PAN_RE.finditer(text):
            ctx = text[max(0, m.start() - 60): m.start()].lower()
            near = "pan" in ctx or "permanent account" in ctx
            add("pan_number", "PAN", mask_pan(m[1]), 0.92 if near else 0.7, page, text, m.start(), m.end())
        low = text.lower()
        for m in AADHAAR_RE.finditer(text):
            ctx = low[max(0, m.start() - 80): m.start()]
            near = "aadhaar" in ctx or "aadhar" in ctx or "uid" in ctx or "vid" not in ctx and "enrol" in ctx
            if not near and "aadhaar" not in low and "aadhar" not in low:
                continue
            add("aadhaar_last4", "Aadhaar (last 4)", m[3], 0.9 if near else 0.6, page, text, m.start(), m.end())
        if "vehicle_number" not in candidates:
            for m in VEHICLE_RE.finditer(text):
                add("vehicle_number", "Vehicle number", re.sub(r"[\s\-]", "", m[1]), 0.6, page, text, m.start(), m.end())

    results = []
    for key, cands in candidates.items():
        # group by value
        by_val: Dict[str, List[dict]] = {}
        for c in cands:
            by_val.setdefault(c["value"].lower(), []).append(c)
        best_group = max(by_val.values(), key=lambda g: (max(c["confidence"] for c in g), len(g)))
        best = max(best_group, key=lambda c: c["confidence"])
        conf = best["confidence"]
        if len(best_group) > 1:
            conf = min(0.97, conf + 0.03)
        if len(by_val) > 1:  # ambiguous: competing distinct values
            conf -= 0.15
        if is_ocr:
            conf *= 0.8
        out = dict(best)
        out["confidence"] = round(max(0.05, min(conf, 0.99)), 2)
        results.append(out)
    order = {k[0]: i for i, k in enumerate(FIELD_SPECS)}
    results.sort(key=lambda r: order.get(r["key"], 99))
    return results


def redact_page_text(text: str) -> str:
    """Never return full Aadhaar numbers; mask PAN in returned page text."""
    if not text:
        return text
    text = re.sub(r"(?<!\d)\d{4}[ \-]\d{4}[ \-](\d{4})(?!\d)", lambda m: "XXXX XXXX " + m[1], text)
    if re.search(r"(?i)aadha+r|uidai|unique identification", text):
        text = re.sub(r"(?<!\d)\d{8}(\d{4})(?!\d)", lambda m: "XXXXXXXX" + m[1], text)
    return PAN_RE.sub(lambda m: mask_pan(m[1]), text)
