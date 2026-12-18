import time

from app.models import LoginSession, User
from conftest import HEADERS, PERSON
from fastapi.testclient import TestClient
from sqlalchemy import select, update


def test_account_roundtrip(client):
    assert client.get("/api/profile").status_code == 401
    assert client.get("/api/auth/session").json() is None
    response = client.post("/api/auth/register", json=PERSON)
    assert response.status_code == 201
    assert (
        "HttpOnly" in response.headers["set-cookie"]
        and "SameSite=lax" in response.headers["set-cookie"]
    )
    assert "password" not in response.text
    assert (
        client.post(
            "/api/auth/register", json={**PERSON, "email": PERSON["email"].upper()}
        ).status_code
        == 409
    )
    with client.app.state.sessions() as db:
        hashed = db.scalar(select(User.password_hash))
        assert hashed.startswith("$argon2id$") and PERSON["password"] not in hashed
    profile = {**response.json(), "name": "Maya L.", "save_evidence": False}
    assert client.patch("/api/profile", json=profile).json() == profile
    assert client.get("/api/profile").json() == profile
    cookie = client.cookies.get("skillmatch")
    assert client.post("/api/auth/logout").status_code == 204
    assert client.get("/api/profile").status_code == 401
    with client.app.state.sessions() as db:
        assert db.scalar(select(LoginSession)) is None
    assert cookie
    assert (
        client.post("/api/auth/login", json={**PERSON, "password": "incorrect"}).status_code == 401
    )
    assert client.post("/api/auth/login", json=PERSON).json() == profile


def test_password_change_revokes_other_devices(signed):
    other = TestClient(signed.app, headers=HEADERS)
    assert other.post("/api/auth/login", json=PERSON).status_code == 200
    data = {"current_password": "wrong", "new_password": "correct horse battery"}
    assert signed.post("/api/profile/password", json=data).status_code == 400
    data["current_password"] = PERSON["password"]
    assert signed.post("/api/profile/password", json=data).status_code == 204
    assert signed.get("/api/profile").status_code == 200
    assert other.get("/api/profile").status_code == 401
    assert other.post("/api/auth/login", json=PERSON).status_code == 401
    assert (
        other.post("/api/auth/login", json={**PERSON, "password": data["new_password"]}).status_code
        == 200
    )
    other.close()


def test_expired_session(signed):
    with signed.app.state.sessions() as db:
        db.execute(update(LoginSession).values(expires=int(time.time()) - 1))
        db.commit()
    assert signed.get("/api/profile").status_code == 401


def test_input_errors_do_not_echo_password(client):
    response = client.post("/api/auth/register", json={**PERSON, "password": "secret"})
    assert response.status_code == 422 and "secret" not in response.text
    assert client.post("/api/auth/register", json={**PERSON, "email": "oops"}).status_code == 422


def test_limits_are_durable_across_requests(client, monkeypatch):
    monkeypatch.setattr("app.api.accounts.check_password", lambda *_: False)
    for _ in range(10):
        assert client.post("/api/auth/login", json=PERSON).status_code == 401
    response = client.post("/api/auth/login", json=PERSON)
    assert response.status_code == 429 and int(response.headers["retry-after"]) > 0
