"""Run from the repository root with python -m evaluation.benchmark."""

# ruff: noqa: E402
import argparse
import hashlib
import json
import math
import platform
import subprocess
import sys
from pathlib import Path
from time import perf_counter_ns

import numpy as np
import psutil

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.core.config import Settings
from app.matching.engine import evaluate
from app.matching.lexical import coverage, tfidf_scores
from app.matching.semantic import semantic_scores
from app.nlp.skills import analyze_text

FILE = ROOT / "evaluation" / "cases.json"
CHALLENGE = FILE.with_name("challenge.json")
MODELS = ("keyword", "tfidf", "semantic", "hybrid")
METRICS = ("precision_at_3", "recall_at_3", "f1_at_3", "ndcg_at_3", "mrr")
SETTINGS = Settings()


def expand(case):
    background = "\n".join(
        f"Week {i + 1}: helped coordinate workshops, prepared minutes and answered questions about the annual community event."
        for i in range(case.get("background_repeats", 0))
    )
    return (background + "\n" + case["text"]).strip()


def dcg(values):
    return sum((2**value - 1) / math.log2(rank + 2) for rank, value in enumerate(values))


def metrics(truth: dict[str, int], scores: dict[str, float]):
    if not set(truth) <= set(scores) or not any(v >= 2 for v in truth.values()):
        raise ValueError(
            "Every graded role must be scored and each query must have a relevant role."
        )
    order = sorted(scores, key=lambda name: (-scores[name], name))
    grades = [truth.get(name, 0) for name in order]
    hits = sum(g >= 2 for g in grades[:3])
    precision = hits / 3
    recall = hits / sum(g >= 2 for g in grades)
    f1 = 2 * precision * recall / (precision + recall) if hits else 0.0
    ndcg = dcg(grades[:3]) / dcg(sorted(grades, reverse=True)[:3])
    mrr = 1 / next(i for i, g in enumerate(grades, start=1) if g >= 2)
    return [precision, recall, f1, ndcg, mrr]


def measure(name):
    # One independent process per method, after Python imports but before the first request.
    sample = ROOT / "data" / "samples"
    resume = (sample / "resume.txt").read_text(encoding="utf-8")
    job = (sample / "frontend.txt").read_text(encoding="utf-8")

    def run():
        if name == "hybrid":
            return evaluate(resume, [job], SETTINGS)[0].score
        left = analyze_text(resume)
        right = analyze_text(job, job=True)
        if name == "keyword":
            return coverage(left, right)
        if name == "tfidf":
            return tfidf_scores(left.text, [right.text])[0]
        return semantic_scores(left.text, [right.text], SETTINGS)[0]

    def timed():
        start = perf_counter_ns()
        value = run()
        elapsed = (perf_counter_ns() - start) / 1e6
        if value is None:
            raise RuntimeError("Cannot time an unavailable signal")
        return elapsed

    cold = timed()
    warm = [timed() for _ in range(30)]
    return {
        "cold_ms": round(cold, 2),
        "median_ms": round(float(np.median(warm)), 2),
        "p95_ms": round(float(np.percentile(warm, 95)), 2),
        "rss_mib": round(psutil.Process().memory_info().rss / 2**20, 1),
    }


def benchmark():
    data = json.loads(FILE.read_text(encoding="utf-8"))
    jobs = data["jobs"]
    cases = data["cases"] + json.loads(CHALLENGE.read_text(encoding="utf-8"))
    measures = {k: [] for k in MODELS}
    top_hits = {k: 0 for k in MODELS}
    correct = extracted = expected = 0
    for case in cases:
        resume = expand(case)
        found = set(analyze_text(resume).skills)
        gold = set(case["skills"])
        correct += len(found & gold)
        extracted += len(found)
        expected += len(gold)
        results = evaluate(resume, list(jobs.values()), SETTINGS, evidence=False)
        for method in MODELS:
            scores = {
                name: result.score if method == "hybrid" else result.components[method].score
                for name, result in zip(jobs, results, strict=True)
            }
            if any(s is None for s in scores.values()):
                continue
            values = metrics(case["relevance"], scores)
            top_hits[method] += int(values[-1] == 1)
            measures[method].append(values)
    summary = {}
    for name, rows in measures.items():
        if len(rows) != len(cases):
            continue
        mean = np.mean(rows, axis=0)
        timing = subprocess.check_output(
            [sys.executable, "-m", "evaluation.benchmark", "--measure", name], cwd=ROOT, text=True
        )
        summary[name] = {
            **{key: round(float(v), 4) for key, v in zip(METRICS, mean, strict=True)},
            "top1_hits": top_hits[name],
            **json.loads(timing),
        }
    extraction = {
        "precision": round(correct / extracted, 4),
        "recall": round(correct / expected, 4),
        "f1": round(2 * correct / (extracted + expected), 4),
        "correct": correct,
        "predicted": extracted,
        "gold": expected,
    }
    return {
        "dataset": "Controlled synthetic v2",
        "resumes": len(cases),
        "jobs": len(jobs),
        "pairs": len(cases) * len(jobs),
        "fixture_sha256": hashlib.sha256(
            (FILE.read_bytes() + CHALLENGE.read_bytes()).replace(b"\r\n", b"\n")
        ).hexdigest(),
        "platform": f"{platform.system()} {platform.machine()} · Python {platform.python_version()} · {SETTINGS.cpu_threads} inference threads",
        "warm_runs": 30,
        "semantic_available": "semantic" in summary,
        "models": summary,
        "extraction": extraction,
    }


def markdown(report):
    rows = [
        "# Controlled synthetic retrieval results",
        "",
        f"{report['resumes']} fictional resumes × {report['jobs']} jobs. {report['platform']}.",
        "",
        "| Method | P@3 | R@3 | F1@3 | nDCG@3 | MRR | First ms | Median ms | p95 ms | RSS MiB |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for name, values in report["models"].items():
        cols = [f"{values[k]:.4f}" for k in METRICS] + [
            str(values[k]) for k in ("cold_ms", "median_ms", "p95_ms", "rss_mib")
        ]
        rows.append("| " + name + " | " + " | ".join(cols) + " |")
    e = report["extraction"]
    rows.extend(
        [
            "",
            f"Skill extraction across resumes (micro) — precision {e['precision']:.4f}, recall {e['recall']:.4f}, F1 {e['f1']:.4f}.",
            "",
            "Semantic inference enabled."
            if report["semantic_available"]
            else "Semantic model absent. Hybrid weights were renormalized.",
            "",
            "These measurements describe a small authored test suite. See the [protocol and limitations](../README.md).",
        ]
    )
    return "\n".join(rows) + "\n"


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--measure", choices=MODELS)
    parser.add_argument("--output", type=Path, default=ROOT / "evaluation" / "results")
    args = parser.parse_args()
    if args.measure:
        print(json.dumps(measure(args.measure)))
    else:
        report = benchmark()
        args.output.mkdir(exist_ok=True, parents=True)
        (args.output / "benchmark.json").write_text(
            json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n"
        )
        (args.output / "comparison.md").write_text(markdown(report), encoding="utf-8", newline="\n")
        print(markdown(report).encode("ascii", "replace").decode())
