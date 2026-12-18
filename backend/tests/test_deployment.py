"""Repeat this smoke test on CI's disposable pg_virtualenv cluster."""

import os
import secrets
from uuid import uuid4

from app.core.config import Settings
from app.main import create_app
from fastapi.testclient import TestClient


def test_v1_upgrade_twice(tmp_path):
    from app.core.database import build_engine
    from app.core.migrations import upgrade
    from app.models import Analysis, Base, LoginSession, RateBucket, User
    from sqlalchemy import inspect, select

    if os.environ.get("SKILLMATCH_CI_POSTGRES") == "1":
        assert os.environ.get("PGPORT") and os.environ.get("PGUSER")
        url = "postgresql://"
    else:
        url = f"sqlite:///{(tmp_path / 'v1.db').as_posix()}"
    engine = build_engine(url)
    tables = [obj.__table__ for obj in (User, LoginSession, RateBucket, Analysis)]
    Base.metadata.create_all(engine, tables=tables)
    owner = uuid4().hex
    with engine.begin() as conn:
        conn.execute(
            User.__table__.insert().values(
                id=owner,
                email=owner + "@example.org",
                name="Test user",
                password_hash="preserve-me",
            )
        )
        conn.execute(
            LoginSession.__table__.insert().values(digest=owner, user_id=owner, expires=1234567)
        )
        conn.execute(
            Analysis.__table__.insert().values(
                id=owner,
                user_id=owner,
                role="Analyst",
                company="Test",
                score=74.2,
                result={"skills": []},
            )
        )
        before = [conn.execute(select(t)).all() for t in tables]
    upgrade(engine)
    upgrade(engine)
    with engine.connect() as conn:
        assert {
            "provider_identities",
            "google_challenges",
            "preferences",
            "favorites",
            "roadmap_steps",
        } <= set(inspect(conn).get_table_names())
        assert [conn.execute(select(t)).all() for t in tables] == before
        if engine.dialect.name == "sqlite":
            assert not conn.exec_driver_sql("PRAGMA foreign_key_check").all()
    engine.dispose()


def test_https_account_and_report():
    origin = "https://skillmatch.example.org"
    cluster = os.environ.get("SKILLMATCH_CI_POSTGRES") == "1"
    if cluster:
        assert os.environ.get("PGPORT") and os.environ.get("PGUSER")
    settings = Settings(
        environment="production",
        secret_key=secrets.token_urlsafe(48),
        app_origins=origin,
        session_hours=2,
        semantic_enabled=False,
        database_url="postgresql://" if cluster else "sqlite://",
    )
    credentials = {
        "email": f"trial-{uuid4().hex}@example.org",
        "password": secrets.token_urlsafe(20),
        "name": "Demo User",
    }
    headers = {"Origin": origin, "X-SkillMatch": "1"}
    with TestClient(create_app(settings), base_url=origin, headers=headers) as client:
        assert client.get("/api/docs").status_code == 404
        assert client.get("/api/openapi.json").status_code == 404
        signup = client.post("/api/auth/register", json=credentials)
        assert signup.status_code == 201
        cookie = signup.headers["set-cookie"]
        assert cookie.startswith("__Host-skillmatch=")
        assert all(
            part in cookie
            for part in ("Secure", "HttpOnly", "Path=/", "Max-Age=7200", "SameSite=lax")
        )
        assert "Domain=" not in cookie
        assert client.post("/api/auth/logout", json={}).status_code == 204
        assert client.post("/api/auth/login", json=credentials).status_code == 200
        data = {
            "resume": "Projects: Built a reporting service in Python with SQL and Django.",
            "job": {"role": "Python Engineer", "description": "Required: Python, SQL and Django."},
        }
        analysis = client.post("/api/analyses", json=data)
        assert analysis.status_code == 201
        assert analysis.json()["components"]["required"]["score"] == 100
        assert client.get("/api/analyses?q=python").json()["total"] == 1
        assert client.get("/api/dashboard").json()["average"] == analysis.json()["score"]
        path = "/api/analyses/" + analysis.json()["id"]
        assert client.get(path + "/report").content.startswith(b"%PDF-")
        assert client.patch(path + "/favorite", json={"favorite": True}).is_success
        assert client.get("/api/analyses?favorites_only=true").json()["total"] == 1
        assert (
            client.patch("/api/preferences", json={"appearance": "light"}).json()["appearance"]
            == "light"
        )
        assert client.delete(path).status_code == 204
        body = {
            **data,
            "job": {
                "role": "Data Engineer",
                "description": "Python and Kafka are required skills.",
            },
        }
        transient = client.post("/api/guest/analyses", json=body).json()
        payload = {**transient, "account_id": signup.json()["id"], "confirm": True}
        saved = client.post("/api/guest/save", json=payload)
        assert saved.status_code == 201
        report = "/api/analyses/" + saved.json()["id"]
        assert (
            client.patch(
                report + "/roadmap", json={"skill": "Kafka", "completed": True}
            ).status_code
            == 204
        )
        assert client.get("/api/roadmap").json()[0]["completed"]
        assert client.delete(report).status_code == 204
        assert client.get("/api/roadmap").json() == []
        assert client.get("/api/analyses").json()["total"] == 0
        assert client.post("/api/auth/logout", json={}).status_code == 204
        assert client.get("/api/profile").status_code == 401
