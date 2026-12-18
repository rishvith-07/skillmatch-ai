"""Stateless guest reports. Only a signed, browser-bound snapshot may be exported or saved."""

import hmac
import json
import secrets
import time
from uuid import uuid4

from app.api import analyses, documents
from app.core.auth import Account, cookie_name, throttle
from app.core.database import Db
from app.matching.engine import Result
from app.models import Analysis
from app.nlp.skills import Mention
from app.schemas import GuestCompareInput, Job, Saved, SingleInput
from fastapi import APIRouter, HTTPException, Request, Response, UploadFile
from pydantic import BaseModel, Field, StrictBool
from sqlalchemy.exc import IntegrityError

router = APIRouter(prefix="/api/guest", tags=["Guest"])
TTL = 3600


class Snapshot(BaseModel):
    analysis: Saved
    signature: str = Field(pattern=r"^[0-9a-f]{64}$")


class SaveRequest(Snapshot):
    confirm: StrictBool
    account_id: str


def signature(request: Request, binding: str, report: Saved) -> str:
    secret = request.app.state.settings.secret_key.get_secret_value().encode()
    # The envelope never travels in a URL or browser storage. Canonicalize
    # numeric types and key order after the browser's JSON round trip.
    data = json.dumps(report.model_dump(mode="json"), sort_keys=True, separators=(",", ":"))
    return hmac.digest(secret, f"guest:v2:{binding}:{data}".encode(), "sha256").hex()


def verify(request: Request, body: Snapshot) -> Saved:
    binding = request.cookies.get(cookie_name(request) + "-guest")
    age = time.time_ns() // 1_000_000 - body.analysis.created_at
    if (
        not binding
        or not 0 <= age < TTL * 1000
        or not hmac.compare_digest(body.signature, signature(request, binding, body.analysis))
    ):
        raise HTTPException(403, "This guest report is unavailable or expired. Run a new analysis.")
    return body.analysis


@router.post("/parse")
def parse(file: UploadFile, request: Request, db: Db) -> documents.ParsedDocument:
    throttle(request, db, "guest-upload", 20)
    return documents.read_document(file)


@router.post("/skills")
def skills(body: documents.SkillInput, request: Request, db: Db) -> list[Mention]:
    throttle(request, db, "guest-preview", 120)
    return documents.detect(body)


def snapshots(request: Request, response: Response, db: Db, resume: str, jobs: list[Job]):
    throttle(request, db, "guest-match", 20)
    pairs = analyses.match_jobs(request, resume, jobs, evidence=True)
    key = cookie_name(request) + "-guest"
    binding = request.cookies.get(key) or secrets.token_urlsafe(32)
    response.set_cookie(
        key,
        binding,
        max_age=TTL,
        secure=request.app.state.settings.production,
        httponly=True,
        samesite="strict",
    )
    rows = []
    for job, result in pairs:
        item = Saved(
            id=uuid4().hex,
            created_at=time.time_ns() // 1_000_000,
            role=job.role,
            company=job.company,
            **result.model_dump(),
        )
        rows.append(Snapshot(analysis=item, signature=signature(request, binding, item)))
    return sorted(rows, key=lambda row: row.analysis.score, reverse=True)


@router.post("/analyses", status_code=201)
def single(body: SingleInput, request: Request, response: Response, db: Db) -> Snapshot:
    return snapshots(request, response, db, body.resume, [body.job])[0]


@router.post("/compare", status_code=201)
def compare(
    body: GuestCompareInput, request: Request, response: Response, db: Db
) -> list[Snapshot]:
    return snapshots(request, response, db, body.resume, body.jobs)


@router.post(
    "/report", response_class=Response, responses={200: {"content": {"application/pdf": {}}}}
)
def report(body: Snapshot, request: Request, db: Db) -> Response:
    throttle(request, db, "guest-report", 20)
    return analyses.download(verify(request, body))


@router.post("/save", status_code=201)
def save(body: SaveRequest, request: Request, user: Account, db: Db) -> Saved:
    if not body.confirm or user.id != body.account_id:
        raise HTTPException(400, "Confirm the destination account before saving.")
    throttle(request, db, "guest-save", 20, user.id)
    item = verify(request, body)
    data = Result.model_validate(item.model_dump())
    if not user.save_evidence:
        for skill in data.skills:
            skill.evidence = None
            skill.job_evidence = None
    row = Analysis(
        id=item.id,
        user_id=user.id,
        role=item.role,
        company=item.company,
        score=item.score,
        result=data.model_dump(mode="json"),
    )
    db.add(row)
    try:
        db.commit()
    except IntegrityError:
        # Retrying a confirmed save cannot duplicate the report or transfer ownership.
        db.rollback()
        row = analyses.owned(db, user, item.id)
    return analyses.saved(row)
