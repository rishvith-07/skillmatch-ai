"""Repeat this smoke test on CI's disposable pg_virtualenv cluster."""

import os
import secrets
from uuid import uuid4

from app.core.config import Settings
from app.main import create_app
from fastapi.testclient import TestClient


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
        assert client.delete(path).status_code == 204
        assert client.get("/api/analyses").json()["total"] == 0
        assert client.post("/api/auth/logout", json={}).status_code == 204
        assert client.get("/api/profile").status_code == 401
