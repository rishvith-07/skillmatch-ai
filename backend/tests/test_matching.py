import numpy as np
import pytest
from app.core.config import Settings
from app.matching.lexical import coverage, tfidf_scores, tokenize, vectorizer
from app.matching.semantic import (
    MAX_CHUNKS,
    WINDOW,
    aggregate,
    encoder,
    masked_mean,
    semantic_scores,
    windows,
)
from app.nlp.skills import analyze_text


def test_alias_keyword_baseline():
    cv = analyze_text("React.js, Git and Postgres")
    job = analyze_text("Required: React, Git and JavaScript\nBonus: PostgreSQL", job=True)
    assert coverage(cv, job) == 0.75
    assert coverage(cv, job, "required") == pytest.approx(2 / 3)
    assert coverage(cv, job, "preferred") == 1
    assert coverage(cv, analyze_text("Greet visitors")) is None


def test_vectorizer_fixed_and_technical_tokens():
    vocab = dict(vectorizer().vocabulary_)
    assert tokenize("C++ C# .NET Node.js PostgreSQL") == [
        "skill_cplusplus",
        "skill_csharp",
        "skill_net",
        "skill_nodejs",
        "skill_postgresql",
    ]
    assert tokenize("React.js sklearn") == tokenize("React scikit-learn")
    identical, different, unknown = tfidf_scores(
        "PostgreSQL and Python", ["Postgres and Python", "C++ and Java", "zzxxnotincorpus"]
    )
    assert identical == pytest.approx(1)
    assert different == 0
    assert unknown is None
    assert vocab == vectorizer().vocabulary_
    assert "skill_postgresql skill_python" in vocab or any(" " in token for token in vocab)
    assert tfidf_scores("", ["Python"]) == [None]


def test_masked_pooling_and_asymmetric_cosine():
    hidden = np.array([[[0.0, 1.0], [1.0, 0.0], [12.0, 12.0]]])
    result = masked_mean(hidden, np.array([[1, 1, 0]]))
    assert result[0] == pytest.approx([2**-0.5, 2**-0.5])
    assert aggregate(np.array([[1.0, 0.0]]), np.eye(2)) == 0.5
    assert aggregate(np.eye(2), np.array([[1.0, 0.0]])) == 1
    assert aggregate(np.empty((0, 2)), np.eye(2)) is None


def test_chunk_limits_and_tail():
    tokens = list(range(39800))
    chunks = windows(tokens)
    assert len(chunks) == MAX_CHUNKS
    assert chunks[-1][-1] == tokens[-1] and chunks[0][0] == 0
    assert windows([]) == []
    assert len(windows(tokens[:WINDOW])) == 1
    assert windows(tokens[: WINDOW + 1])[1][0] == WINDOW - 32


def test_fallback(tmp_path):
    assert semantic_scores("Java", ["Java", "SQL"], Settings(model_dir=tmp_path)) == [None, None]
    assert semantic_scores("Java", ["Java"], Settings(semantic_enabled=False)) == [None]


def test_minilm_cpu():
    config = Settings(semantic_enabled=True)
    if not (config.model_dir / "model.onnx").exists():
        pytest.skip("Run scripts/fetch_model.py for the CPU integration test")
    model = encoder(config)
    assert model is not None and encoder(config) is model
    cv = "I built web services using Python and PostgreSQL for a retail team."
    same, related, unrelated = semantic_scores(
        cv,
        [
            cv,
            "Develop backend APIs in Python with relational databases.",
            "Maintain gardens, plant roses and prune trees.",
        ],
        config,
    )
    assert same == pytest.approx(1, abs=1e-5)
    assert 0 <= unrelated < related < same
    vectors = model.embed(("A note about gardening. " * 150) + cv)
    assert vectors.shape[0] > 1 and vectors.shape[1] == 384
    assert np.linalg.norm(vectors, axis=1) == pytest.approx(np.ones(len(vectors)), abs=1e-5)
