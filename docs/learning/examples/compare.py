"""Run the real scoring engine without a web server, database or account."""

import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "backend"))

from app.core.config import Settings  # noqa: E402
from app.matching.engine import evaluate  # noqa: E402


def sample(key: str) -> str:
    return (ROOT / "data" / "samples" / f"{key}.txt").read_text(encoding="utf-8").strip()


def show(value: float | None) -> str:
    return "N/A" if value is None else f"{value:.1f}%"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--baseline", action="store_true", help="Disable semantic inference")
    args = parser.parse_args()
    settings = Settings()
    if args.baseline:
        settings.semantic_enabled = False
    jobs = [sample(key) for key in ("frontend", "fullstack", "data")]
    results = evaluate(sample("resume"), jobs, settings, evidence=False)
    print(f"{'Role':26} {'Keyword':>9} {'TF-IDF':>9} {'Semantic':>9} {'Hybrid':>9}")
    for job, result in zip(jobs, results, strict=True):
        signals = [result.components[key].score for key in ("keyword", "tfidf", "semantic")]
        values = " ".join(f"{show(value):>9}" for value in [*signals, result.score])
        print(f"{job.splitlines()[0]:26} {values}")
    first = results[0]
    print("First job contributions in points")
    for name, component in first.components.items():
        print(
            f"  {name:10} {show(component.score):>7} x {component.weight:.3f} = {component.points:.3f}"
        )
    for warning in first.warnings:
        print(warning)
