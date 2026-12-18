import json

import pytest

from evaluation.benchmark import CHALLENGE, FILE, dcg, expand, metrics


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
