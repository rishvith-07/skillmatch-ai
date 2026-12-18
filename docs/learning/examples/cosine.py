"""A cosine is a dot product divided by both lengths. Standard library only."""

from math import isclose, sqrt


def cosine(a: list[float], b: list[float]) -> float | None:
    dot = sum(x * y for x, y in zip(a, b, strict=True))
    length_a = sqrt(sum(x * x for x in a))
    length_b = sqrt(sum(y * y for y in b))
    if not length_a or not length_b:
        return None
    return dot / (length_a * length_b)


if __name__ == "__main__":
    # The three coordinates represent Python, SQL and Docker, in that order.
    resume = [1, 1, 0]
    job = [0, 1, 1]
    score = cosine(resume, job)
    assert isclose(score, 0.5)
    assert isclose(cosine([2, 2, 0], job), score)
    assert cosine([0, 0, 0], job) is None
    print(f"Cosine = {score:.3f}   (dot = 1, product of lengths = 2)")
