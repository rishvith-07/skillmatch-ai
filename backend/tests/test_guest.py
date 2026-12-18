from io import BytesIO
from unittest.mock import Mock

from app.api import analyses, guest
from app.models import Analysis, User
from conftest import HEADERS, PERSON
from fastapi.testclient import TestClient
from pypdf import PdfReader
from sqlalchemy import func, select
from test_analyses import BODY, CV, DATA, WEB

BASE = "/api/guest/"


def test_guest_documents_results_and_export(client, caplog):
    resume = client.post(BASE + "parse", files={"file": ("sample.txt", CV.encode(), "text/plain")})
    assert resume.status_code == 200
    assert "TypeScript" in resume.json()["text"]
    assert (
        client.post(BASE + "parse", files={"file": ("sample.exe", CV.encode())}).status_code == 422
    )
    assert (
        client.post(
            BASE + "parse", files={"file": ("sample.txt", b"x" * (5 * 1024 * 1024 + 1))}
        ).status_code
        == 413
    )
    assert client.post(BASE + "skills", json={"text": CV}).status_code == 200
    response = client.post(BASE + "analyses", json=BODY)
    assert response.status_code == 201 and "HttpOnly" in response.headers["set-cookie"]
    assert response.headers["cache-control"] == "no-store"
    snapshot = response.json()
    analysis = snapshot["analysis"]
    assert set(analysis["components"]) == {"required", "preferred", "keyword", "tfidf", "semantic"}
    assert analysis["recommendations"] and analysis["skills"]
    pdf = client.post(BASE + "report", json=snapshot)
    assert pdf.content.startswith(b"%PDF-")
    assert "GraphQL" in " ".join(p.extract_text() for p in PdfReader(BytesIO(pdf.content)).pages)
    assert client.get("/api/analyses").status_code == 401
    assert client.get("/api/analyses/" + analysis["id"]).status_code == 401
    assert (
        client.post(
            BASE + "save", json={**snapshot, "account_id": "none", "confirm": True}
        ).status_code
        == 401
    )
    with client.app.state.sessions() as db:
        for model in [User, Analysis]:
            assert db.scalar(select(func.count(model.id))) == 0
    assert "maya@example.com" not in caplog.text
    assert client.get("/api/auth/session").json() is None


def test_signed_snapshot_cannot_be_forged_reused_or_shared(client, monkeypatch):
    other = TestClient(client.app, headers=HEADERS)
    item = client.post(BASE + "analyses", json=BODY).json()
    other.post(BASE + "analyses", json=BODY)
    assert other.post(BASE + "report", json=item).status_code == 403
    owner = other.post("/api/auth/register", json=PERSON).json()
    assert (
        other.post(
            BASE + "save", json={**item, "confirm": True, "account_id": owner["id"]}
        ).status_code
        == 403
    )
    modified = {**item, "analysis": {**item["analysis"], "score": 99.7}}
    assert client.post(BASE + "report", json=modified).status_code == 403
    assert client.post(BASE + "report", json=item).status_code == 200
    monkeypatch.setattr(guest, "TTL", 0)
    assert client.post(BASE + "report", json=item).status_code == 403


def test_explicit_selected_save_after_sign_in_and_privacy_preference(client):
    guest_items = client.post(BASE + "compare", json={"resume": CV, "jobs": [DATA, WEB]}).json()
    profile = client.post("/api/auth/register", json=PERSON).json()
    client.patch("/api/profile", json={**profile, "save_evidence": False})
    item = guest_items[1]
    assert any(s["job_evidence"] for s in item["analysis"]["skills"])
    assert client.get("/api/analyses").json()["total"] == 0
    payload = {**item, "account_id": profile["id"], "confirm": True}
    assert client.post(BASE + "save", json={**payload, "confirm": False}).status_code == 400
    assert client.post(BASE + "save", json={**payload, "account_id": "other"}).status_code == 400
    assert client.get("/api/analyses").json()["total"] == 0
    saved = client.post(BASE + "save", json=payload)
    assert saved.status_code == 201
    assert saved.json()["score"] == item["analysis"]["score"]
    assert all(not s["evidence"] and not s["job_evidence"] for s in saved.json()["skills"])
    assert client.post(BASE + "save", json=payload).json()["id"] == saved.json()["id"]
    assert client.get("/api/analyses").json()["total"] == 1
    assert client.get("/api/analyses/" + guest_items[0]["analysis"]["id"]).status_code == 404
    client.post("/api/auth/logout", json={})
    assert client.post(BASE + "report", json=item).status_code == 403


def test_comparison_limits_and_identical_scores(client):
    payload = {"resume": CV, "jobs": [DATA, WEB, DATA]}
    ranked = client.post(BASE + "compare", json=payload).json()
    assert len(ranked) == 3 and ranked[0]["analysis"]["role"] == WEB["role"]
    for count in [1, 4, 10]:
        assert (
            client.post(BASE + "compare", json={"resume": CV, "jobs": [WEB] * count}).status_code
            == 422
        )
    client.post("/api/auth/register", json=PERSON)
    assert [r["analysis"]["score"] for r in ranked] == [
        r["score"] for r in client.post("/api/compare", json=payload).json()
    ]
    assert len(client.post("/api/compare", json={"resume": CV, "jobs": [DATA] * 10}).json()) == 10
    assert client.post("/api/compare", json={"resume": CV, "jobs": [DATA] * 11}).status_code == 422
    assert client.get("/api/analyses").json()["total"] == 13


def test_rate_and_concurrency(client, monkeypatch):
    monkeypatch.setattr(analyses, "inference_slots", Mock(acquire=Mock(return_value=False)))
    for _ in range(20):
        response = client.post(BASE + "analyses", json=BODY)
        assert response.status_code == 429 and response.headers["Retry-After"] == "5"
    assert "Too many" in client.post(BASE + "analyses", json=BODY).text
