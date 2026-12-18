import hashlib
import json

import pytest
from app.nlp.skills import analyze_text

from evaluation.benchmark import CHALLENGE, FILE, dcg, expand, markdown, metrics


def test_retrieval_metrics():
    assert dcg([3]) == 7
    assert metrics({"a": 3, "b": 2}, {"a": 4, "b": 3, "c": 1}) == pytest.approx(
        [2 / 3, 1, 0.8, 1, 1]
    )
    misses = metrics({"a": 3}, {"a": 1, "b": 2, "c": 3, "d": 4})
    assert misses == [0, 0, 0, 0, 0.25]
    with pytest.raises(ValueError):
        metrics({"a": 3}, {"b": 1})


def test_grades_complete():
    suite = json.loads(FILE.read_text(encoding="utf-8"))
    suite["cases"] += json.loads(CHALLENGE.read_text(encoding="utf-8"))
    assert len(suite["cases"]) == len({c["id"] for c in suite["cases"]})
    for case in suite["cases"]:
        assert set(case["relevance"]) <= set(suite["jobs"])
        assert max(case["relevance"].values()) >= 2
        assert all(0 <= g <= 3 for g in case["relevance"].values())
    assert max(len(expand(c)) for c in suite["cases"]) > 4000


def test_published_results_match_inputs_and_current_extraction():
    source = json.loads(FILE.read_text(encoding="utf-8"))
    cases = source["cases"] + json.loads(CHALLENGE.read_text(encoding="utf-8"))
    directory = FILE.parent / "results"
    report = json.loads((directory / "benchmark.json").read_text(encoding="utf-8"))
    fingerprint = hashlib.sha256(
        (FILE.read_bytes() + CHALLENGE.read_bytes()).replace(b"\r\n", b"\n")
    ).hexdigest()
    assert report["fixture_sha256"] == fingerprint
    assert report["pairs"] == len(cases) * len(source["jobs"])
    assert markdown(report) == (directory / "comparison.md").read_text(encoding="utf-8")
    correct = predicted = gold = 0
    for case in cases:
        predicted_names = set(analyze_text(expand(case)).skills)
        labels = set(case["skills"])
        predicted += len(predicted_names)
        gold += len(labels)
        correct += len(predicted_names & labels)
    assert report["extraction"] == {
        "correct": correct,
        "predicted": predicted,
        "gold": gold,
        "precision": round(correct / predicted, 4),
        "recall": round(correct / gold, 4),
        "f1": round(2 * correct / (predicted + gold), 4),
    }
