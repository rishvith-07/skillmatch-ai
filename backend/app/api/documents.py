import subprocess
import sys
from pathlib import Path
from threading import BoundedSemaphore

from app.core.auth import Account
from app.core.config import ROOT
from app.nlp.skills import Mention, analyze_text
from app.parsers.documents import MAX_FILE, MAX_RESUME, DocumentError, parse
from fastapi import APIRouter, HTTPException, UploadFile
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api", tags=["Documents"])
slots = BoundedSemaphore(2)


class ParsedDocument(BaseModel):
    text: str
    characters: int
    sections: list[str]


class SkillInput(BaseModel):
    text: str = Field(min_length=1, max_length=MAX_RESUME)
    job: bool = False


@router.post("/skills")
def skills(body: SkillInput, user: Account) -> list[Mention]:
    return detect(body)


def detect(body: SkillInput) -> list[Mention]:
    if not body.text.strip():
        raise HTTPException(422, "Add some text first.")
    return list(analyze_text(body.text, job=body.job).skills.values())


def extract(suffix: str, data: bytes) -> str:
    if suffix not in {".docx", ".pdf"}:
        return parse("resume" + suffix, data)
    with slots:
        try:
            proc = subprocess.run(
                [sys.executable, "-m", "app.parsers.documents", "resume" + suffix],
                input=data,
                stdout=subprocess.PIPE,
                stderr=subprocess.DEVNULL,
                cwd=ROOT / "backend",
                timeout=12,
                check=False,
            )
        except subprocess.TimeoutExpired as e:
            raise DocumentError("This file took too long to read. Try pasting the text.") from e
    if proc.returncode == 2:
        raise DocumentError(proc.stdout.decode())
    if proc.returncode != 0:
        raise DocumentError("Could not extract this document safely. Paste the text instead.")
    return proc.stdout.decode()


@router.post("/parse")
def parse_resume(file: UploadFile, user: Account) -> ParsedDocument:
    return read_document(file)


def read_document(file: UploadFile) -> ParsedDocument:
    try:
        data = file.file.read(MAX_FILE + 1)
        if len(data) > MAX_FILE:
            raise HTTPException(413, "Choose a file up to 5 MB.")
        text = extract(Path(file.filename or "").suffix.lower(), data)
        return ParsedDocument(
            text=text, characters=len(text), sections=list(analyze_text(text).headings)
        )
    except DocumentError as e:
        raise HTTPException(422, str(e)) from e
    finally:
        file.file.close()
