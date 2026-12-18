"""In-memory extractors. Archive entries are read by name, never unpacked."""

import io
import sys
from pathlib import Path
from zipfile import ZipFile

from app.nlp.text import normalize
from defusedxml.ElementTree import fromstring
from pypdf import PdfReader

MAX_FILE = 5 * 1024 * 1024
MAX_RESUME = 40000
MAX_JOB = 16000
WORD = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"


class DocumentError(ValueError):
    """Suitable for showing directly to the person uploading."""


def docx(data: bytes) -> str:
    with ZipFile(io.BytesIO(data)) as package:
        if (
            len(package.infolist()) > 500
            or sum(f.file_size for f in package.infolist()) > 32 * 1024 * 1024
        ):
            raise DocumentError(
                "This document is too complex. Export a smaller DOCX or paste its text."
            )
        if (
            "[Content_Types].xml" not in package.namelist()
            or "word/document.xml" not in package.namelist()
        ):
            raise DocumentError("This file is not a Word DOCX document.")
        info = package.getinfo("word/document.xml")
        if info.file_size > 6 * 1024 * 1024:
            raise DocumentError("The Word document exceeds the extraction limit.")
        root = fromstring(package.read(info), forbid_dtd=True)
        if root.tag != WORD + "document":
            raise DocumentError("The Word document is malformed.")
        lines = []
        for p in root.iter(WORD + "p"):
            lines.append(
                "".join(
                    (el.text or "")
                    if el.tag == WORD + "t"
                    else " "
                    if el.tag in {WORD + "br", WORD + "tab"}
                    else ""
                    for el in p.iter()
                )
            )
        return "\n".join(lines)


def pdf(data: bytes) -> str:
    if not data.startswith(b"%PDF-"):
        raise DocumentError("The selected file is not a PDF.")
    reader = PdfReader(io.BytesIO(data))
    if reader.is_encrypted:
        raise DocumentError("Unlock the PDF first or paste your resume text.")
    if len(reader.pages) > 25:
        raise DocumentError("Choose a PDF with at most 25 pages.")
    lines = []
    size = 0
    for page in reader.pages:
        text = page.extract_text()
        size += len(text)
        if size > MAX_RESUME * 3:
            raise DocumentError("This PDF is too long. Trim the resume and try again.")
        lines.append(text)
    result = "\n".join(lines)
    if len(result.strip()) < 5:
        raise DocumentError(
            "No readable PDF text. Scanned pages need OCR. Paste text or upload a searchable PDF."
        )
    return result


def txt(data: bytes) -> str:
    encoding = "utf-16" if data.startswith((b"\xff\xfe", b"\xfe\xff")) else "utf-8-sig"
    value = data.decode(encoding)
    if "\0" in value or value.startswith(("%PDF-", "PK\x03\x04")):
        raise DocumentError("Upload a plain UTF-8 or UTF-16 text file.")
    return value


def parse(filename: str, data: bytes) -> str:
    reader = {".docx": docx, ".pdf": pdf, ".txt": txt}.get(Path(filename).suffix.lower())
    if not reader:
        raise DocumentError("Choose a PDF, DOCX or TXT file.")
    if not data or len(data) > MAX_FILE:
        raise DocumentError("Choose a non-empty file up to 5 MB.")
    try:
        value = normalize(reader(data))
    except DocumentError:
        raise
    except Exception as e:
        raise DocumentError(
            "Could not read this file. Check its format or paste the text instead."
        ) from e
    if not value or not any(c.isalpha() for c in value):
        raise DocumentError("No readable resume text was found.")
    if len(value) > MAX_RESUME:
        raise DocumentError("Trim your resume to 40,000 characters or less.")
    return value


if __name__ == "__main__":
    # The web worker runs untrusted binary parsing in a short-lived, time-limited process.
    import logging

    logging.disable(logging.CRITICAL)
    if sys.platform.startswith("linux"):
        import resource

        resource.setrlimit(resource.RLIMIT_AS, (512 * 1024**2, 512 * 1024**2))
    try:
        sys.stdout.buffer.write(parse(sys.argv[1], sys.stdin.buffer.read(MAX_FILE + 1)).encode())
    except DocumentError as exc:
        sys.stdout.buffer.write(str(exc).encode())
        sys.exit(2)
