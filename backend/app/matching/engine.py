"""Transparent, renormalized heuristics. No training or network access occurs here."""

from typing import Literal

from app.core.config import Settings
from app.matching.explain import Advice, project, recommend
from app.matching.lexical import coverage, tfidf_scores
from app.matching.semantic import MODEL_NAME, semantic_scores
from app.nlp.skills import Document, analyze_text
from pydantic import BaseModel

WEIGHTS = {"required": 0.45, "preferred": 0.12, "keyword": 0.10, "tfidf": 0.10, "semantic": 0.23}


class Component(BaseModel):
    score: float | None
    weight: float
    points: float


class SkillResult(BaseModel):
    name: str
    category: str
    importance: Literal["required", "preferred"]
    matched: bool
    section: str | None
    evidence: str | None
    job_evidence: str | None
    project: str | None


class Result(BaseModel):
    score: float
    interpretation: str
    components: dict[str, Component]
    skills: list[SkillResult]
    recommendations: list[Advice]
    semantic_model: str | None
    warnings: list[str]
    sections: list[str]


def combine(signals: dict[str, float | None]) -> tuple[float, dict[str, Component]]:
    denom = sum(WEIGHTS[name] for name, v in signals.items() if v is not None)
    if not denom:
        raise ValueError(
            "No comparable terms found. Include specific skills and responsibilities in both texts."
        )
    contributions = {}
    total = 0.0
    for name, value in signals.items():
        if value is not None and not 0 <= value <= 1:
            raise ValueError("Expected a normalized score.")
        factor = WEIGHTS[name] / denom if value is not None else 0.0
        contribution = (value or 0.0) * factor * 100
        total += contribution
        contributions[name] = Component(
            score=None if value is None else round(value * 100, 2),
            weight=round(factor, 6),
            points=round(contribution, 3),
        )
    return round(total, 1), contributions


def explain(
    resume: Document,
    job: Document,
    tfidf: float | None,
    semantic: float | None,
    *,
    evidence: bool = True,
) -> Result:
    score, components = combine(
        {
            "required": coverage(resume, job, "required"),
            "preferred": coverage(resume, job, "preferred"),
            "keyword": coverage(resume, job),
            "tfidf": tfidf,
            "semantic": semantic,
        }
    )
    warnings = []
    if semantic is None:
        warnings.append(
            "Semantic similarity is unavailable. This estimate uses only the remaining signals."
        )
    if not job.skills:
        warnings.append(
            "No recognized job skills. Only text similarity contributes to this estimate."
        )
    if not resume.skills:
        warnings.append(
            "No recognized resume skills. Review the extracted text for missing content."
        )
    if tfidf is None:
        warnings.append("Insufficient vocabulary overlap with the reference corpus for TF-IDF.")
    skills = []
    for name, target in job.skills.items():
        match = resume.skills.get(name)
        skills.append(
            SkillResult(
                name=name,
                category=target.category,
                importance=target.importance,
                matched=match is not None,
                section=match.section if match else None,
                evidence=match.evidence if match and evidence else None,
                job_evidence=target.evidence if evidence else None,
                project=None if match else project(target),
            )
        )
    return Result(
        score=score,
        interpretation="Strong alignment"
        if score >= 75
        else "Partial alignment"
        if score >= 45
        else "Limited alignment",
        components=components,
        skills=skills,
        recommendations=recommend(resume, job),
        semantic_model=MODEL_NAME if semantic is not None else None,
        warnings=warnings,
        sections=list(resume.headings),
    )


def evaluate(
    resume_text: str, descriptions: list[str], settings: Settings, *, evidence: bool = True
) -> list[Result]:
    resume = analyze_text(resume_text)
    jobs = [analyze_text(desc, job=True) for desc in descriptions]
    if not resume.text or not jobs or any(not job.text for job in jobs):
        raise ValueError("Provide meaningful resume and job text after removing contact details.")
    targets = [job.text for job in jobs]
    tfidf = tfidf_scores(resume.text, targets)
    semantic = semantic_scores(resume.text, targets, settings)
    return [
        explain(resume, job, t, s, evidence=evidence)
        for job, t, s in zip(jobs, tfidf, semantic, strict=True)
    ]
