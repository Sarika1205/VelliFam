"""Weighted keyword classifier for family documents (India-first, extensible)."""
from __future__ import annotations

import math
import re
from typing import Dict, Tuple

KEYWORDS: Dict[str, Dict[str, float]] = {
    "IDENTITY": {
        "passport": 3, "republic of india": 1.5, "permanent account number": 4, "income tax department": 1.5,
        "aadhaar": 4, "unique identification": 3, "uidai": 4, "driving licence": 4, "driving license": 4,
        "voter": 2, "election commission": 3, "elector": 2.5, "epic": 1, "nationality": 1.5,
        "date of birth": 1, "identity card": 3, "place of birth": 1.5, "pan card": 3,
    },
    "EDUCATION": {
        "university": 3, "certificate": 1, "degree": 2.5, "marks": 2, "grade": 1.5, "board of": 2,
        "examination": 2.5, "school": 2, "college": 2, "bachelor": 3, "master of": 2.5, "cgpa": 3,
        "transcript": 3, "marksheet": 4, "secondary": 2, "roll no": 2, "semester": 2,
    },
    "PROPERTY": {
        "sale deed": 5, "patta": 4, "khata": 4, "encumbrance": 5, "sub-registrar": 3, "sub registrar": 3,
        "survey no": 3, "survey number": 3, "property": 2, "plot": 2, "vendor": 2, "vendee": 3,
        "conveyance": 3, "mutation": 2.5, "property tax": 3, "flat no": 1.5, "land": 1.5, "sq ft": 2, "sq. ft": 2,
        "schedule of property": 4,
    },
    "INSURANCE": {
        "insurance": 3, "policy": 2, "premium": 3, "sum assured": 4, "insured": 2.5, "nominee": 2,
        "policyholder": 3, "policy holder": 3, "life insurance": 3, "health insurance": 3, "claim": 1.5,
        "irdai": 4, "coverage": 2, "maturity": 1.5, "rider": 1.5,
    },
    "BANK": {
        "bank": 3, "account number": 3, "a/c no": 3, "ifsc": 4, "branch": 1.5, "statement": 2,
        "balance": 2, "savings account": 3, "fixed deposit": 3, "passbook": 4, "debit": 1.5, "credit": 1,
        "cheque": 2, "micr": 3, "transaction": 1.5,
    },
    "TAX": {
        "form 16": 5, "itr": 4, "income tax return": 5, "assessment year": 4, "tds": 3, "taxable income": 4,
        "acknowledgement": 1.5, "26as": 4, "gst": 2.5, "tax deducted": 3, "financial year": 1.5, "refund": 1.5,
        "section 80c": 3,
    },
    "MEDICAL": {
        "patient": 3, "hospital": 3, "diagnosis": 4, "prescription": 4, "doctor": 2, "dr.": 1, "clinic": 2,
        "blood": 2, "medical": 2.5, "discharge summary": 5, "lab report": 4, "mg": 1, "tablet": 2,
        "vaccination": 3, "allergies": 2,
    },
    "EMPLOYMENT": {
        "employee": 3, "employer": 2.5, "salary": 3, "offer letter": 5, "appointment": 2.5, "designation": 3,
        "payslip": 5, "pay slip": 5, "relieving": 4, "experience letter": 5, "ctc": 3, "joining": 2,
        "provident fund": 3, "uan": 2, "basic pay": 3,
    },
    "VEHICLE": {
        "registration certificate": 5, "vehicle": 3, "chassis": 4, "engine no": 4, "engine number": 4,
        "rto": 3, "regional transport": 4, "fuel": 1.5, "motor": 2, "puc": 3, "pollution under control": 4,
        "maker": 1.5, "model": 1, "fitness": 1.5, "registration no": 2,
    },
    "LEGAL": {
        "agreement": 3, "affidavit": 5, "court": 3, "witness": 2, "hereby": 1.5, "whereas": 3,
        "power of attorney": 5, "will": 1, "testament": 4, "executor": 3, "notary": 3, "stamp": 2,
        "rental agreement": 4, "lease": 3, "party of the first part": 4, "jurisdiction": 2,
    },
}


def classify(text: str) -> Tuple[str, float]:
    t = (text or "").lower()
    if not t.strip():
        return "OTHER", 0.2
    scores = {}
    for cat, kws in KEYWORDS.items():
        s = 0.0
        for kw, w in kws.items():
            n = len(re.findall(r"(?<![a-z0-9])" + re.escape(kw) + r"(?![a-z0-9])", t))
            if n:
                s += w * (1 + math.log(n))
        scores[cat] = s
    best = max(scores, key=scores.get)
    if scores[best] < 3:
        return "OTHER", round(0.3 + scores[best] * 0.05, 2)
    # softmax with temperature
    temp = 2.0
    mx = scores[best]
    exps = {c: math.exp((s - mx) / temp) for c, s in scores.items()}
    exps["OTHER"] = math.exp((3 - mx) / temp)
    conf = exps[best] / sum(exps.values())
    # damp on weak absolute evidence
    conf *= min(1.0, 0.55 + scores[best] / 20)
    return best, round(max(0.05, min(conf, 0.99)), 2)
