"""Use the real Google verifier with ephemeral signatures and a local certificate response."""

import json
import time
from types import SimpleNamespace

import pytest
from app.api import google
from app.models import GoogleChallenge, LoginSession, ProviderIdentity, User
from conftest import HEADERS, PERSON
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient
from google.auth import crypt, exceptions, jwt
from sqlalchemy import func, select, update

CLIENT = "1000000-testonly.apps.googleusercontent.com"
BASE = "/api/auth/google/"


@pytest.fixture(scope="module")
def keys():
    return [rsa.generate_private_key(public_exponent=65537, key_size=2048) for _ in range(2)]


@pytest.fixture
def provider(client, keys, monkeypatch):
    settings = client.app.state.settings
    settings.google_client_id = CLIENT
    settings.google_auth_enabled = True
    public = (
        keys[0]
        .public_key()
        .public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo)
        .decode()
    )

    def certificates(url, method):
        assert url.startswith("https://www.googleapis.com/") and method == "GET"
        return SimpleNamespace(status=200, data=json.dumps({"temporary": public}).encode())

    monkeypatch.setattr(google, "certificates", certificates)

    def make(action="signin", wrong_key=False, **changes):
        response = client.post(BASE + "challenge", json={"action": action})
        assert response.status_code == 200
        assert "HttpOnly" in response.headers["set-cookie"]
        nonce = response.json()["nonce"]
        now = int(time.time())
        claims = {
            "iss": "https://accounts.google.com",
            "aud": CLIENT,
            "exp": now + 300,
            "iat": now - 60,
            "email": PERSON["email"],
            "name": PERSON["name"],
            "email_verified": True,
            "nonce": nonce,
            "sub": "provider-user-one",
            **changes,
        }
        token = jwt.encode(crypt.RSASigner(keys[int(wrong_key)], "temporary"), claims).decode()
        return {"nonce": nonce, "credential": token}

    return make


def test_signup_returning_isolation_and_expiry(client, provider):
    assert client.get(BASE + "config").json() == {"enabled": True, "client_id": CLIENT}
    payload = provider()
    first = client.post(BASE + "signin", json=payload)
    assert first.status_code == 200
    profile = first.json()
    assert profile["google_linked"] and not profile["email_login"]
    assert client.get("/api/auth/session").json() == profile
    assert payload["credential"] not in first.text and "provider-user-one" not in first.text
    with client.app.state.sessions() as db:
        assert db.get(User, profile["id"]).password_hash == ""
        assert db.get(ProviderIdentity, ("google", "provider-user-one")).user_id == profile["id"]
        assert not db.scalar(select(GoogleChallenge))
        assert db.scalar(select(LoginSession))
    pw = {"current_password": PERSON["password"]}
    assert client.post(BASE + "unlink", json=pw).status_code == 409
    assert (
        client.post(
            "/api/profile/password", json={**pw, "new_password": "a-long-different-choice"}
        ).status_code
        == 409
    )
    assert (
        client.patch("/api/profile", json={**profile, "email": "change@example.org"}).status_code
        == 409
    )
    data = {
        "resume": "Created accessible interfaces using React and TypeScript.",
        "job": {"description": "Required skills include React and JavaScript."},
    }
    saved = client.post("/api/analyses", json=data).json()
    assert client.post("/api/auth/logout", json={}).status_code == 204
    assert client.get("/api/profile").status_code == 401
    assert client.post(BASE + "signin", json=payload).status_code == 401
    assert client.post("/api/auth/login", json=PERSON).status_code == 401
    other = client.post(
        BASE + "signin", json=provider(sub="second", email="other@example.org")
    ).json()
    assert other["id"] != profile["id"]
    assert client.get("/api/analyses/" + saved["id"]).status_code == 404
    client.post("/api/auth/logout", json={})
    # Subject is stable even if the provider's email differs.
    assert (
        client.post(BASE + "signin", json=provider(email="changed@example.org")).json() == profile
    )
    assert client.get("/api/analyses").json()["total"] == 1
    with client.app.state.sessions() as db:
        assert db.scalar(select(func.count(User.id))) == 2
        db.execute(update(LoginSession).values(expires=0))
        db.commit()
    assert client.get("/api/profile").status_code == 401


def test_explicit_link_and_removal(client, provider):
    password_user = client.post("/api/auth/register", json=PERSON).json()
    client.post("/api/auth/logout", json={})
    conflict = client.post(BASE + "signin", json=provider())
    assert conflict.status_code == 409 and "password" in conflict.text
    assert client.get("/api/auth/session").json() is None
    assert client.post(BASE + "challenge", json={"action": "link"}).status_code == 401
    assert client.post("/api/auth/login", json=PERSON).json() == password_user
    password = {"current_password": PERSON["password"]}
    assert (
        client.post(BASE + "link", json={**provider("link"), "current_password": "bad"}).status_code
        == 400
    )
    assert (
        client.post(
            BASE + "link", json={**provider("link", email="other@example.org"), **password}
        ).status_code
        == 409
    )
    assert not client.get("/api/profile").json()["google_linked"]
    first = provider("link")
    client.post("/api/auth/login", json=PERSON)
    assert client.post(BASE + "link", json={**first, **password}).status_code == 401
    linked = client.post(BASE + "link", json={**provider("link"), **password}).json()
    assert linked == {**password_user, "google_linked": True}
    client.post("/api/auth/logout", json={})
    assert client.post(BASE + "signin", json=provider()).json() == linked
    assert client.post(BASE + "unlink", json=password).json() == password_user
    client.post("/api/auth/logout", json={})
    assert client.post(BASE + "signin", json=provider()).status_code == 409
    assert client.post("/api/auth/login", json=PERSON).json() == password_user


@pytest.mark.parametrize(
    "changes",
    [
        {"wrong_key": True},
        {"exp": 10},
        {"aud": "different-client"},
        {"iss": "https://example.org"},
        {"email_verified": False},
        {"nonce": "wrong"},
        {"sub": ""},
        {"azp": "different-client"},
        {"email": "malformed"},
        {"iat": 4102444800},
    ],
)
def test_invalid_claims(client, provider, changes, caplog):
    token = provider(**changes)
    response = client.post(BASE + "signin", json=token)
    assert response.status_code == 401
    assert token["credential"] not in response.text + caplog.text
    assert client.get("/api/auth/session").json() is None


def test_request_binding_expired_challenge_and_provider_failure(client, provider, monkeypatch):
    token = provider()
    other = TestClient(client.app, headers=HEADERS)
    assert other.post(BASE + "signin", json=token).status_code == 401
    assert (
        client.post(
            BASE + "signin", json=token, headers={"Origin": "https://example.org"}
        ).status_code
        == 403
    )
    with client.app.state.sessions() as db:
        db.execute(update(GoogleChallenge).values(expires=0))
        db.commit()
    assert client.post(BASE + "signin", json=token).status_code == 401
    assert (
        client.post(BASE + "signin", json={**provider(), "credential": "invalid"}).status_code
        == 401
    )

    def unavailable(*args, **kwargs):
        raise exceptions.TransportError("network unavailable")

    monkeypatch.setattr(google, "certificates", unavailable)
    assert client.post(BASE + "signin", json=provider()).status_code == 503
    assert client.get("/api/auth/session").json() is None


def test_unconfigured_google(client):
    settings = client.app.state.settings
    for flag, value in [(False, CLIENT), (True, ""), (True, "invalid")]:
        settings.google_auth_enabled, settings.google_client_id = flag, value
        assert client.get(BASE + "config").json() == {"enabled": False, "client_id": None}
        assert client.post(BASE + "challenge", json={}).status_code == 503
    assert client.post("/api/auth/register", json=PERSON).status_code == 201
