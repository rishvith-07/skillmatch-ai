from app.models import Favorite, RoadmapStep
from conftest import HEADERS, PERSON
from fastapi.testclient import TestClient
from sqlalchemy import select
from test_analyses import BODY, CV, DATA


def test_owned_progress_favorites_preferences_and_cascade(signed):
    other = TestClient(signed.app, headers=HEADERS)
    for path in ("/api/preferences", "/api/roadmap"):
        assert other.get(path).status_code == 401
    other.post("/api/auth/register", json={**PERSON, "email": "other@example.com"})
    saved = signed.post("/api/analyses", json=BODY).json()
    path = "/api/analyses/" + saved["id"]
    second = signed.post("/api/analyses", json={"resume": CV, "job": DATA}).json()
    assert not saved["favorite"]
    choices = {"appearance": "system", "onboarding_dismissed": True}
    assert signed.patch("/api/preferences", json=choices).json() == choices
    assert signed.patch("/api/preferences", json={"appearance": "dark"}).json() == {
        **choices,
        "appearance": "dark",
    }
    assert signed.patch("/api/preferences", json={"appearance": "bad"}).status_code == 422
    assert other.get("/api/preferences").json() == {
        "appearance": None,
        "onboarding_dismissed": False,
    }
    for key, body in [("favorite", {"favorite": True}), ("roadmap", {"skill": "GraphQL"})]:
        assert other.patch(path + "/" + key, json=body).status_code == 404
        for _ in range(2):
            assert signed.patch(path + "/" + key, json=body).is_success
    assert signed.get(path).json()["favorite"]
    assert signed.get("/api/analyses?favorites_only=true").json()["total"] == 1
    assert signed.get("/api/analyses?favorites_only=true&q=data").json()["total"] == 0
    assert signed.get("/api/dashboard").json()["favorites"] == 1
    assert not other.get("/api/dashboard").json()["favorites"]
    assert not other.get("/api/roadmap").json()
    assert not other.get("/api/analyses?favorites_only=true").json()["total"]
    for name in ["React", "made-up"]:
        assert signed.patch(path + "/roadmap", json={"skill": name}).status_code == 422
    assert (
        signed.patch(path + "/roadmap", json={"skill": "GraphQL", "completed": True}).status_code
        == 204
    )
    assert signed.patch(path + "/roadmap", json={}).status_code == 204
    assert signed.patch("/api/analyses/" + second["id"] + "/roadmap", json={}).status_code == 204
    signed.post("/api/auth/logout", json={})
    signed.post("/api/auth/login", json=PERSON)
    steps = signed.get("/api/roadmap").json()
    assert {item["priority"] for item in steps} == {"high", "medium", "optional"}
    assert [item["skill"] for item in steps if item["completed"]] == ["GraphQL"]
    assert all(item["project"] for item in steps)
    assert signed.get("/api/preferences").json()["appearance"] == "dark"
    assert signed.get(path).json()["favorite"]
    assert signed.patch(path + "/favorite", json={"favorite": False}).status_code == 200
    assert not signed.get(path).json()["favorite"]
    signed.patch(path + "/favorite", json={"favorite": True})
    signed.patch(path + "/roadmap", json={"skill": "Jest", "selected": False})
    assert all(item["skill"] != "Jest" for item in signed.get("/api/roadmap").json())
    signed.delete(path)
    assert all(item["analysis_id"] == second["id"] for item in signed.get("/api/roadmap").json())
    assert signed.delete("/api/analyses?confirm=true").status_code == 204
    with signed.app.state.sessions() as db:
        assert db.scalar(select(Favorite)) is None
        assert db.scalar(select(RoadmapStep)) is None
