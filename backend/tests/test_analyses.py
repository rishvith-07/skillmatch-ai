from io import BytesIO

from app.models import Analysis
from conftest import HEADERS, PERSON
from fastapi.testclient import TestClient
from pypdf import PdfReader
from sqlalchemy import select

CV = "Maya Chen\nEmail: maya@example.com\nSkills: React, TypeScript, SQL, CSS and Git\nProjects\nBuilt a site with React and Next.js."
WEB = {
    "role": "Web Engineer",
    "company": "A & B",
    "description": "Required: React, TypeScript, CSS and Git. Preferred: GraphQL, Jest and Next.js.",
}
DATA = {
    "role": "Data Engineer",
    "company": "Example Labs",
    "description": "Required: Spark, Kafka, SQL, Python. Preferred: Airflow and AWS.",
}
BODY = {"resume": CV, "job": WEB}


def test_public_demo_and_schema(client):
    demo = client.get("/api/demo").json()
    assert len(demo["examples"]) == 3
    assert demo["examples"][0]["result"]["score"] > demo["examples"][2]["result"]["score"]
    assert demo["examples"][0]["result"]["semantic_model"] is None
    metrics = client.get("/api/models").json()
    assert metrics["pairs"] == metrics["jobs"] * metrics["resumes"]
    assert "hybrid" in metrics["models"]
    assert client.post("/api/analyses", json=BODY).status_code == 401


def test_history_report_and_deletion(signed):
    assert signed.get("/api/dashboard").json()["average"] is None
    response = signed.post("/api/analyses", json=BODY)
    assert response.status_code == 201
    result = response.json()
    assert result["role"] == "Web Engineer" and result["components"]["required"]["score"] == 100
    path = f"/api/analyses/{result['id']}"
    assert signed.get(path).json() == result
    history = signed.get("/api/analyses?q=web").json()
    assert history["total"] == 1
    assert history["items"][0]["missing"] == 2
    assert signed.get("/api/analyses?q=%25").json()["total"] == 0
    assert signed.get("/api/analyses?q=unknown").json()["total"] == 0
    assert signed.get("/api/dashboard").json()["average"] == result["score"]
    pdf = signed.get(path + "/report")
    assert pdf.headers["content-type"] == "application/pdf"
    assert "attachment" in pdf.headers["content-disposition"]
    pages = PdfReader(BytesIO(pdf.content)).pages
    assert len(pages) >= 2
    text = " ".join(p.extract_text() for p in pages)
    assert "Web Engineer" in text and "A & B" in text and "GraphQL" in text
    assert f"{result['score']:g}%" in text and "Practice project" in text
    assert "(4/4)" in text and "(1/3)" in text and "(5/7)" in text
    assert "Text encoder" not in text and "unavailable" in text
    assert "maya@example.com" not in text
    assert signed.delete(path).status_code == 204
    assert signed.get(path).status_code == 404
    assert signed.get(path + "/report").status_code == 404


def test_account_isolation_and_ranking(signed):
    response = signed.post("/api/compare", json={"resume": CV, "jobs": [DATA, WEB]})
    assert response.status_code == 201
    best, second = response.json()
    assert best["role"] == WEB["role"] and best["score"] > second["score"]
    ascending = signed.get("/api/analyses?sort=lowest&limit=1").json()
    assert ascending["total"] == 2 and ascending["items"][0]["id"] == second["id"]
    assert signed.get("/api/analyses?band=limited").json()["total"] == 1
    dashboard = signed.get("/api/dashboard").json()
    assert dashboard["total"] == 2 and dashboard["best"] == best["score"]
    assert len(dashboard["trend"]) == 2 and dashboard["missing"]
    other = TestClient(signed.app, headers=HEADERS)
    assert (
        other.post("/api/auth/register", json={**PERSON, "email": "lee@example.com"}).status_code
        == 201
    )
    assert other.get("/api/dashboard").json()["total"] == 0
    assert other.get("/api/analyses").json()["items"] == []
    path = f"/api/analyses/{best['id']}"
    assert other.get(path).status_code == 404
    assert other.get(path + "/report").status_code == 404
    assert other.delete(path).status_code == 404
    assert other.post("/api/analyses", json=BODY).status_code == 201
    assert other.delete("/api/analyses").status_code == 400
    assert other.delete("/api/analyses?confirm=true").status_code == 204
    assert other.get("/api/analyses").json()["total"] == 0
    assert signed.get("/api/analyses").json()["total"] == 2
    other.close()


def test_no_raw_documents_or_private_excerpts(signed):
    signed.patch("/api/profile", json={**PERSON, "save_evidence": False})
    result = signed.post("/api/analyses", json=BODY).json()
    assert all(s["evidence"] is None and s["job_evidence"] is None for s in result["skills"])
    with signed.app.state.sessions() as db:
        stored = str(db.scalar(select(Analysis)).result)
        assert (
            "Built a site" not in stored
            and "maya@example.com" not in stored
            and "Required: React" not in stored
        )


def test_validation_and_atomicity(signed):
    for body in [
        {"resume": " " * 50, "job": WEB},
        {"resume": CV, "job": {**WEB, "description": "Empty"}},
        {"resume": CV, "job": {**WEB, "role": "z" * 101}},
        {"resume": "x" * 40001, "job": WEB},
    ]:
        response = signed.post("/api/analyses", json=body)
        assert response.status_code == 422 and CV not in response.text
    assert signed.post("/api/compare", json={"resume": CV, "jobs": [WEB]}).status_code == 422
    assert (
        signed.post(
            "/api/compare", json={"resume": CV, "jobs": [WEB, {"description": "bad"}]}
        ).status_code
        == 422
    )
    assert signed.post("/api/compare", json={"resume": CV, "jobs": [WEB] * 11}).status_code == 422
    assert signed.get("/api/analyses").json()["total"] == 0
