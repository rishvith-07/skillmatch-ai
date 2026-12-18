"""Contracts shared by history, comparison, reports and the public demo."""

from typing import Annotated

from pydantic import BaseModel, Field, StringConstraints, field_validator

from app.matching.engine import Result
from app.nlp.text import normalize
from app.parsers.documents import MAX_JOB, MAX_RESUME

Label = Annotated[
    str, StringConstraints(strip_whitespace=True, max_length=100, pattern=r"^[^\x00-\x1F\x7F]*$")
]


def meaningful(value: str) -> str:
    value = normalize(value)
    if len(value) < 20 or sum(c.isalpha() for c in value) < 8:
        raise ValueError("Enter at least 20 characters of readable text.")
    return value


class Job(BaseModel):
    role: Label = ""
    company: Label = ""
    description: str = Field(max_length=MAX_JOB)
    _check = field_validator("description")(meaningful)


class ResumeInput(BaseModel):
    resume: str = Field(max_length=MAX_RESUME)
    _check = field_validator("resume")(meaningful)


class SingleInput(ResumeInput):
    job: Job


class CompareInput(ResumeInput):
    jobs: list[Job] = Field(min_length=2, max_length=10)


class GuestCompareInput(ResumeInput):
    jobs: list[Job] = Field(min_length=2, max_length=3)


class Record(BaseModel):
    id: str
    created_at: int
    role: str
    company: str
    score: float
    favorite: bool = False


class Summary(Record):
    matched: int
    missing: int


class Saved(Record, Result):
    pass


class History(BaseModel):
    items: list[Summary]
    total: int


class SkillCount(BaseModel):
    name: str
    count: int


class Dashboard(BaseModel):
    total: int
    average: float | None
    best: float | None
    recent: list[Summary]
    trend: list[Summary]
    favorites: int
    matched: list[SkillCount]
    missing: list[SkillCount]
    sample_size: int


class BenchmarkRow(BaseModel):
    precision_at_3: float
    recall_at_3: float
    f1_at_3: float
    ndcg_at_3: float
    mrr: float
    top1_hits: int
    cold_ms: float
    median_ms: float
    p95_ms: float
    rss_mib: float


class Benchmark(BaseModel):
    dataset: str
    resumes: int
    jobs: int
    pairs: int
    fixture_sha256: str
    platform: str
    warm_runs: int
    semantic_available: bool
    models: dict[str, BenchmarkRow]
    extraction: dict[str, float | int]


class Example(BaseModel):
    job: Job
    result: Result


class Demo(BaseModel):
    resume: str
    examples: list[Example]
