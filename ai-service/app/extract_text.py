"""Text extraction from uploaded files. File content is untrusted input."""
from __future__ import annotations

import csv
import io
from typing import List, Tuple

Page = dict


def detect_kind(data: bytes, filename: str = "") -> str:
    head = data[:8]
    name = (filename or "").lower()
    if head.startswith(b"%PDF"):
        return "pdf"
    if head.startswith(b"\x89PNG") or head[:3] == b"\xff\xd8\xff" or head[:4] in (b"GIF8", b"II*\x00", b"MM\x00*") \
            or (head[:4] == b"RIFF" and data[8:12] == b"WEBP") or head[:2] == b"BM":
        return "image"
    if head.startswith(b"PK\x03\x04"):
        if name.endswith(".xlsx") or b"xl/" in data[:4000]:
            return "xlsx"
        if name.endswith(".docx") or b"word/" in data[:4000]:
            return "docx"
        # inspect zip
        try:
            import zipfile
            with zipfile.ZipFile(io.BytesIO(data)) as z:
                names = z.namelist()
            if any(n.startswith("word/") for n in names):
                return "docx"
            if any(n.startswith("xl/") for n in names):
                return "xlsx"
        except Exception:
            pass
        return "unknown"
    # text-ish
    try:
        data[:4096].decode("utf-8")
    except UnicodeDecodeError:
        try:
            data[:4096].decode("latin-1")
        except Exception:
            return "unknown"
        if b"\x00" in data[:4096]:
            return "unknown"
    if name.endswith(".csv"):
        return "csv"
    return "text"


def _ocr_image(img) -> Tuple[str, List[str]]:
    try:
        import pytesseract
        return pytesseract.image_to_string(img), []
    except Exception as e:  # tesseract missing or failure
        return "", [f"OCR unavailable: {type(e).__name__}"]


def extract(data: bytes, filename: str = "") -> Tuple[List[Page], str, List[str]]:
    kind = detect_kind(data, filename)
    warnings: List[str] = []
    if kind == "pdf":
        from pypdf import PdfReader
        reader = PdfReader(io.BytesIO(data))
        pages: List[Page] = []
        used_ocr = False
        empty_pages = []
        for i, p in enumerate(reader.pages, start=1):
            try:
                t = p.extract_text() or ""
            except Exception:
                t = ""
            if not t.strip():
                empty_pages.append(i)
            pages.append({"page": i, "text": t})
        if empty_pages:
            try:
                from pdf2image import convert_from_bytes  # optional
                for i in empty_pages:
                    imgs = convert_from_bytes(data, first_page=i, last_page=i, dpi=200)
                    if imgs:
                        t, w = _ocr_image(imgs[0])
                        warnings.extend(w)
                        pages[i - 1]["text"] = t
                        used_ocr = used_ocr or bool(t.strip())
            except Exception as e:
                warnings.append(f"Pages {empty_pages} have no text layer and OCR rasterisation is unavailable ({type(e).__name__})")
        return pages, ("ocr" if used_ocr else "pdf-text"), sorted(set(warnings))
    if kind == "image":
        from PIL import Image
        try:
            img = Image.open(io.BytesIO(data))
            img.load()
        except Exception as e:
            return [{"page": 1, "text": ""}], "ocr", [f"Could not open image: {type(e).__name__}"]
        t, w = _ocr_image(img)
        return [{"page": 1, "text": t}], "ocr", w
    if kind == "docx":
        import docx
        d = docx.Document(io.BytesIO(data))
        parts = [p.text for p in d.paragraphs]
        for table in d.tables:
            for row in table.rows:
                parts.append(" | ".join(c.text for c in row.cells))
        return [{"page": 1, "text": "\n".join(parts)}], "docx", warnings
    if kind == "xlsx":
        import openpyxl
        wb = openpyxl.load_workbook(io.BytesIO(data), read_only=True, data_only=True)
        pages = []
        for i, ws in enumerate(wb.worksheets, start=1):
            lines = []
            for row in ws.iter_rows(values_only=True):
                vals = [str(v) for v in row if v is not None]
                if vals:
                    lines.append(" | ".join(vals))
            pages.append({"page": i, "text": "\n".join(lines)})
        return pages or [{"page": 1, "text": ""}], "spreadsheet", warnings
    if kind == "csv":
        text = data.decode("utf-8", errors="replace")
        lines = [" | ".join(r) for r in csv.reader(io.StringIO(text)) if any(c.strip() for c in r)]
        return [{"page": 1, "text": "\n".join(lines)}], "spreadsheet", warnings
    if kind == "text":
        try:
            text = data.decode("utf-8")
        except UnicodeDecodeError:
            text = data.decode("latin-1", errors="replace")
        return [{"page": 1, "text": text}], "text", warnings
    return [{"page": 1, "text": ""}], "text", ["Unsupported or unrecognised file type"]
