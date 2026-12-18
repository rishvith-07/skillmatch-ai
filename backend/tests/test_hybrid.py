import pytest
from app.core.config import Settings
from app.matching.engine import WEIGHTS, combine, evaluate, explain
from app.nlp.skills import analyze_text


def test_contributions_and_absent_components():
    assert sum(WEIGHTS.values()) == pytest.approx(1)
    total, c = combine(
        {"required": 1, "preferred": 0, "keyword": 0.5, "tfidf": 0.4, "semantic": 0.8}
    )
    assert total == 72.4
    assert sum(v.points for v in c.values()) == pytest.approx(total)
    total, c = combine(
        {"required": 1, "preferred": None, "keyword": 1, "tfidf": 0.5, "semantic": None}
    )
    assert total == 92.3
    assert c["semantic"].weight == 0 and c["preferred"].score is None
    assert sum(v.weight for v in c.values()) == pytest.approx(1, abs=0.00001)


def test_no_data_is_not_zero():
    with pytest.raises(ValueError):
        combine({"required": None, "tfidf": None})
    with pytest.raises(ValueError):
        combine({"required": 2})
    with pytest.raises(ValueError):
        evaluate("   ", ["Required Python"], Settings(semantic_enabled=False))
    assert combine({"required": 0})[0] == 0


def test_provenance_and_suggestions():
    result = explain(
        analyze_text("Skills: HTML, React, Git"),
        analyze_text("Required: React and TypeScript\nPreferred: GraphQL", job=True),
        0.2,
        0.5,
    )
    assert result.skills[0].matched and "React" in result.skills[0].evidence
    assert result.skills[1].importance == "required"
    assert [r.skill for r in result.recommendations[:2]] == ["TypeScript", "GraphQL"]
    assert "typed inputs" in result.recommendations[0].project
    assert result.recommendations[1].priority == "preferred"


def test_batch_reuses_resume_and_hides_evidence():
    results = evaluate(
        "Projects\nBuilt tools in Python, Flask and SQL.",
        ["Required: Flask and Python", "Required: React and HTML"],
        Settings(semantic_enabled=False),
        evidence=False,
    )
    assert results[0].score > results[1].score
    assert all(x.evidence is None and x.job_evidence is None for x in results[0].skills)
    assert results[0].semantic_model is None and results[0].warnings
    assert results[0].components["semantic"].score is None


def test_project_pairing_picks_a_related_skill_across_interleaved_categories():
    result = explain(
        analyze_text("Skills: SQL, Git"),
        analyze_text("Required: React, Python, CSS", job=True),
        0.3,
        0.4,
    )
    css = next(advice for advice in result.recommendations if advice.skill == "CSS")
    assert "React" in css.text and "Python" not in css.text
