"""Fit on a tiny reference set, then transform a different text. Standard library only."""

from collections import Counter
from math import isclose, log, sqrt


def fit(documents: list[str]) -> dict[str, float]:
    document_frequency = Counter()
    for text in documents:
        document_frequency.update(set(text.lower().split()))
    n = len(documents)
    return {word: 1 + log((1 + n) / (1 + df)) for word, df in document_frequency.items()}


def transform(text: str, idf: dict[str, float]) -> dict[str, float]:
    counts = Counter(text.lower().split())
    weights = {word: (1 + log(count)) * idf[word] for word, count in counts.items() if word in idf}
    length = sqrt(sum(value**2 for value in weights.values()))
    return {word: weight / length for word, weight in weights.items()} if length else {}


if __name__ == "__main__":
    idf = fit(["python sql sql", "python api", "python report"])
    resume = transform("python sql sql pandas", idf)
    job = transform("python sql", idf)
    assert idf["python"] == 1 and isclose(idf["sql"], 1 + log(2))
    assert "pandas" not in resume and not transform("pandas", idf)
    assert isclose(sum(x * x for x in resume.values()), 1)
    similarity = sum(weight * job.get(word, 0) for word, weight in resume.items())
    print(f"IDF for python = {idf['python']:.3f}, sql = {idf['sql']:.3f}")
    print("Resume weights", {word: round(value, 3) for word, value in resume.items()})
    print(f"TF-IDF cosine = {similarity:.3f}")
