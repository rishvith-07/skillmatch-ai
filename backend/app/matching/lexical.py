"""Two independent baselines. Every signal is a fraction in [0, 1] or unavailable."""

import re
from functools import lru_cache

from app.core.config import ROOT
from app.nlp.skills import ALIASES, CATEGORIES, SKILLS, Document, plausible
from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS, TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity


def coverage(resume: Document, job: Document, importance: str | None = None) -> float | None:
    target = {
        name
        for name, item in job.skills.items()
        if importance is None or item.importance == importance
    }
    return len(target.intersection(resume.skills)) / len(target) if target else None


def canonical(name: str) -> str:
    key = name.lower().replace("+", "plus").replace("#", "sharp")
    return "skill_" + re.sub(r"\W", "", key)


def tokenize(text: str) -> list[str]:
    def replace(match):
        alias = match.group()
        if plausible(alias, text, "", match.start()):
            return " " + canonical(ALIASES[alias.casefold()]) + " "
        return " "

    tokens = re.findall(r"[a-z][a-z0-9_]+", SKILLS.sub(replace, text).lower())
    return [token for token in tokens if token not in ENGLISH_STOP_WORDS]


@lru_cache(maxsize=1)
def vectorizer():
    reference = (ROOT / "data" / "reference.txt").read_text(encoding="utf-8").splitlines()
    # Add one short vocabulary document per category to retain less common canonical terms.
    groups = {}
    for name, category in CATEGORIES.items():
        groups.setdefault(category, []).append(canonical(name))
    reference.extend(" ".join(words) for words in groups.values())
    return TfidfVectorizer(
        tokenizer=tokenize,
        token_pattern=None,
        lowercase=False,
        ngram_range=(1, 2),
        sublinear_tf=True,
        norm="l2",
        smooth_idf=True,
    ).fit(reference)


def tfidf_scores(resume: str, jobs: list[str]) -> list[float | None]:
    if not jobs:
        return []
    vectors = vectorizer().transform([resume, *jobs])
    cosines = cosine_similarity(vectors[0:1], vectors[1:])[0]
    return [
        min(1.0, max(0.0, float(value))) if vectors[0].nnz and vectors[i + 1].nnz else None
        for i, value in enumerate(cosines)
    ]
