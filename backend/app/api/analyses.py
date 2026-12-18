"""Read and write only the current account's structured, derived reports."""

from collections import Counter
from functools import lru_cache
from threading import BoundedSemaphore
from typing import Annotated, Literal

from app.core.auth import Account, throttle
from app.core.config import ROOT, Settings
from app.core.database import Db
from app.matching.engine import Result, evaluate
from app.models import Analysis, User
from app.schemas import (
    Benchmark,
    CompareInput,
    Dashboard,
    Demo,
    Example,
    History,
    Job,
    Saved,
    SingleInput,
    SkillCount,
    Summary,
)
from app.services.reports import render_pdf
from fastapi import APIRouter, HTTPException, Query, Request, Response
from sqlalchemy import delete, func, or_, select

router = APIRouter(prefix="/api", tags=["Matching"])


def summary(row: Analysis) -> Summary:
    skills = row.result["skills"]
    matches = sum(s["matched"] for s in skills)
    return Summary(
        id=row.id,
        created_at=row.created_at,
        role=row.role,
        company=row.company,
        score=row.score,
        favorite=row.bookmark is not None,
        matched=matches,
        missing=len(skills) - matches,
    )


def saved(row: Analysis) -> Saved:
    return Saved(
        id=row.id,
        created_at=row.created_at,
        role=row.role,
        company=row.company,
        favorite=row.bookmark is not None,
        **row.result,
    )


def owned(db: Db, user: User, analysis_id: str) -> Analysis:
    item = db.scalar(
        select(Analysis).where(Analysis.id == analysis_id, Analysis.user_id == user.id)
    )
    if item is None:
        raise HTTPException(404, "Analysis not found.")
    return item


inference_slots = BoundedSemaphore(2)


def match_jobs(
    request: Request, resume: str, jobs: list[Job], *, evidence: bool
) -> list[tuple[Job, Result]]:
    if not inference_slots.acquire(blocking=False):
        raise HTTPException(
            429, "Matching is busy. Try again in a few seconds.", headers={"Retry-After": "5"}
        )
    try:
        results = evaluate(
            resume,
            [j.description for j in jobs],
            request.app.state.settings,
            evidence=evidence,
        )
    except ValueError as e:
        raise HTTPException(422, str(e)) from e
    finally:
        inference_slots.release()
    for i, job in enumerate(jobs, start=1):
        job.role = job.role or ("Untitled role" if len(jobs) == 1 else f"Opportunity {i}")
    return list(zip(jobs, results, strict=True))


def save_matches(request: Request, user: User, db: Db, resume: str, jobs: list[Job]) -> list[Saved]:
    throttle(request, db, "match", 60, user.id)
    rows = []
    for job, result in match_jobs(request, resume, jobs, evidence=user.save_evidence):
        row = Analysis(
            user_id=user.id,
            role=job.role,
            company=job.company,
            score=result.score,
            result=result.model_dump(mode="json"),
        )
        rows.append(row)
    db.add_all(rows)
    db.commit()
    return [saved(row) for row in rows]


@router.post("/analyses", status_code=201)
def single(body: SingleInput, request: Request, user: Account, db: Db) -> Saved:
    return save_matches(request, user, db, body.resume, [body.job])[0]


@router.post("/compare", status_code=201)
def compare(body: CompareInput, request: Request, user: Account, db: Db) -> list[Saved]:
    reports = save_matches(request, user, db, body.resume, body.jobs)
    return sorted(reports, key=lambda r: r.score, reverse=True)


@router.get("/analyses")
def history(
    user: Account,
    db: Db,
    q: Annotated[str, Query(max_length=100)] = "",
    favorites_only: bool = False,
    sort: Literal["newest", "oldest", "highest", "lowest"] = "newest",
    band: Literal["all", "strong", "partial", "limited"] = "all",
    page: Annotated[int, Query(ge=1, le=100000)] = 1,
    limit: Annotated[int, Query(ge=1, le=50)] = 10,
) -> History:
    conditions = [Analysis.user_id == user.id]
    if favorites_only:
        conditions.append(Analysis.bookmark.has())
    if q.strip():
        conditions.append(
            or_(
                Analysis.role.icontains(q.strip(), autoescape=True),
                Analysis.company.icontains(q.strip(), autoescape=True),
            )
        )
    if band == "strong":
        conditions.append(Analysis.score >= 75)
    elif band == "partial":
        conditions.append(Analysis.score.between(45, 74.9))
    elif band == "limited":
        conditions.append(Analysis.score < 45)
    order = {
        "newest": Analysis.created_at.desc(),
        "oldest": Analysis.created_at.asc(),
        "highest": Analysis.score.desc(),
        "lowest": Analysis.score.asc(),
    }[sort]
    total = db.scalar(select(func.count(Analysis.id)).where(*conditions))
    rows = db.scalars(
        select(Analysis)
        .where(*conditions)
        .order_by(order, Analysis.created_at.desc(), Analysis.id)
        .limit(limit)
        .offset((page - 1) * limit)
    )
    return History(total=total, items=[summary(row) for row in rows])


@router.get("/dashboard")
def dashboard(user: Account, db: Db) -> Dashboard:
    mine = Analysis.user_id == user.id
    total, average, best = db.execute(
        select(func.count(Analysis.id), func.avg(Analysis.score), func.max(Analysis.score)).where(
            mine
        )
    ).one()
    rows = db.scalars(
        select(Analysis).where(mine).order_by(Analysis.created_at.desc(), Analysis.id).limit(50)
    ).all()

    def top(matched: bool):
        counts = Counter(
            item["name"]
            for row in rows
            for item in row.result["skills"]
            if item["matched"] == matched
        )
        return [SkillCount(name=name, count=count) for name, count in counts.most_common(6)]

    return Dashboard(
        total=total,
        average=None if average is None else round(average, 1),
        best=best,
        recent=[summary(row) for row in rows[:5]],
        trend=[summary(row) for row in reversed(rows[:12])],
        matched=top(True),
        missing=top(False),
        favorites=db.scalar(select(func.count(Analysis.id)).where(mine, Analysis.bookmark.has())),
        sample_size=len(rows),
    )


@router.get("/analyses/{analysis_id}")
def detail(analysis_id: str, user: Account, db: Db) -> Saved:
    return saved(owned(db, user, analysis_id))


@router.delete("/analyses/{analysis_id}", status_code=204)
def remove(analysis_id: str, user: Account, db: Db):
    db.delete(owned(db, user, analysis_id))
    db.commit()


@router.delete("/analyses", status_code=204)
def clear(user: Account, db: Db, confirm: bool = False):
    if not confirm:
        raise HTTPException(400, "Confirm deletion of all saved analyses.")
    db.execute(delete(Analysis).where(Analysis.user_id == user.id))
    db.commit()


@router.get(
    "/analyses/{analysis_id}/report",
    responses={200: {"content": {"application/pdf": {}}}},
    response_class=Response,
)
def report(analysis_id: str, user: Account, db: Db) -> Response:
    return download(saved(owned(db, user, analysis_id)))


def download(item: Saved) -> Response:
    return Response(
        render_pdf(item),
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="skillmatch-{item.id[:8]}.pdf"'},
    )


@lru_cache(maxsize=1)
def benchmark() -> Benchmark:
    return Benchmark.model_validate_json(
        (ROOT / "evaluation" / "results" / "benchmark.json").read_bytes()
    )


@router.get("/models")
def models() -> Benchmark:
    return benchmark()


@lru_cache(maxsize=4)
def demo_results(model_dir: str, threads: int, enabled: bool) -> Demo:
    def read(name: str) -> str:
        return (ROOT / "data" / "samples" / f"{name}.txt").read_text(encoding="utf-8").strip()

    config = Settings(model_dir=model_dir, cpu_threads=threads, semantic_enabled=enabled)
    resume = read("resume")
    jobs = [
        Job(role=text.splitlines()[0], description=text)
        for text in map(read, ("frontend", "fullstack", "data"))
    ]
    results = evaluate(resume, [job.description for job in jobs], config)
    return Demo(
        resume=resume,
        examples=[Example(job=j, result=r) for j, r in zip(jobs, results, strict=True)],
    )


@router.get("/demo")
def demo(request: Request) -> Demo:
    config = request.app.state.settings
    return demo_results(str(config.model_dir), config.cpu_threads, config.semantic_enabled)
