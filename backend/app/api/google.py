"""Google Identity Services. Only verified sub identifies a returning account."""

import hashlib
import hmac
import re
import secrets
import time
from threading import BoundedSemaphore
from typing import Literal

from app.api.accounts import Email, Identity
from app.core.auth import (
    Account,
    check_password,
    cookie_name,
    issue_session,
    optional_user,
    session_digest,
    throttle,
)
from app.core.database import Db
from app.models import GoogleChallenge, LoginSession, ProviderIdentity, User
from fastapi import APIRouter, HTTPException, Request, Response
from google.auth import exceptions
from google.auth.transport.requests import Request as GoogleRequest
from google.oauth2 import id_token
from pydantic import BaseModel, Field, SecretStr, TypeAdapter
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError

router = APIRouter(prefix="/api/auth/google", tags=["Google"])
slots = BoundedSemaphore(4)
email_type = TypeAdapter(Email)
INVALID = "Could not verify Google sign-in. Please start again."
EXISTS = (
    "An account already uses this email. Sign in with your password, then link Google in Settings."
)


class Intent(BaseModel):
    action: Literal["signin", "link"] = "signin"


class Proof(BaseModel):
    credential: SecretStr = Field(min_length=1, max_length=16384)
    nonce: str = Field(pattern=r"^[a-zA-Z0-9_-]{43}$")


class LinkProof(Proof):
    current_password: SecretStr = Field(min_length=1, max_length=128)


class Confirmation(BaseModel):
    current_password: SecretStr = Field(min_length=1, max_length=128)


def digest(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


@router.get("/config")
def config(request: Request):
    client = request.app.state.settings.google_client
    return {"enabled": bool(client), "client_id": client}


def configured(request: Request) -> str:
    client = request.app.state.settings.google_client
    if not client:
        raise HTTPException(503, "Google sign-in is not configured on this site.")
    return client


@router.post("/challenge")
def challenge(body: Intent, request: Request, response: Response, db: Db):
    configured(request)
    throttle(request, db, "google-challenge", 90)
    user = optional_user(request, db)
    if body.action == "link" and not user:
        raise HTTPException(401, "Sign in with your password first.")
    if body.action == "signin" and user:
        raise HTTPException(409, "You are already signed in. Refresh this page.")
    if user and (not user.email_login or user.google_linked):
        raise HTTPException(409, "Google is already connected.")
    now = int(time.time())
    key = cookie_name(request) + "-gis"
    binding = request.cookies.get(key) or secrets.token_urlsafe(32)
    nonce = secrets.token_urlsafe(32)
    db.execute(delete(GoogleChallenge).where(GoogleChallenge.expires <= now))
    db.add(
        GoogleChallenge(
            digest=digest(binding + ":" + nonce),
            link_session=session_digest(request) if user else None,
            expires=now + 600,
        )
    )
    db.commit()
    response.set_cookie(
        key,
        binding,
        max_age=600,
        secure=request.app.state.settings.production,
        httponly=True,
        samesite="strict",
    )
    return {"nonce": nonce, "expires": now + 600}


def certificates(url, method="GET"):
    return GoogleRequest()(url, method=method, timeout=5)


def verify(body: Proof, request: Request, db: Db, *, link=False):
    client = configured(request)
    throttle(request, db, "google-verify", 25)
    binding = request.cookies.get(cookie_name(request) + "-gis", "")
    expected_session = session_digest(request) if link else None
    # Consuming a single SQL row prevents races and replay across API workers.
    consumed = db.scalar(
        delete(GoogleChallenge)
        .where(
            GoogleChallenge.digest == digest(binding + ":" + body.nonce),
            GoogleChallenge.expires > int(time.time()),
            GoogleChallenge.link_session == expected_session,
        )
        .returning(GoogleChallenge.digest)
    )
    db.commit()
    if not binding or not consumed or (link and not expected_session):
        raise HTTPException(401, "Google request expired. Start again in this tab.")
    if not slots.acquire(blocking=False):
        raise HTTPException(429, "Sign-in is busy. Please try again in a moment.")
    try:
        claims = id_token.verify_oauth2_token(
            body.credential.get_secret_value(), certificates, audience=client
        )
        if (
            claims.get("iss") not in ("accounts.google.com", "https://accounts.google.com")
            or claims.get("aud") != client
            or claims.get("azp", client) != client
            or claims.get("email_verified") is not True
            or type(claims.get("exp")) is not int
            or claims["exp"] <= time.time()
            or not isinstance(claims.get("sub"), str)
            or not 1 <= len(claims["sub"].strip()) <= 255
            or not hmac.compare_digest(claims.get("nonce", ""), body.nonce)
        ):
            raise ValueError
        email = email_type.validate_python(claims.get("email")).lower()
        name = re.sub(r"[\x00-\x1f\x7f]", "", str(claims.get("name") or "")).strip()[:80]
        return claims["sub"], email, name if len(name) >= 2 else "Google user"
    except (exceptions.TransportError, exceptions.TimeoutError) as exc:
        raise HTTPException(503, "Google is unavailable. Try again shortly or use email.") from exc
    except (
        exceptions.GoogleAuthError,
        ValueError,
        TypeError,
        KeyError,
        AttributeError,
        OverflowError,
    ) as exc:
        raise HTTPException(401, INVALID) from exc
    finally:
        slots.release()


def finish(user: User, db: Db, request: Request, response: Response) -> Identity:
    try:
        db.flush()
        issue_session(user, request, response, db)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            409, "This sign-in method is already connected. Try signing in again."
        ) from exc
    return Identity.model_validate(user)


@router.post("/signin")
def signin(body: Proof, request: Request, response: Response, db: Db) -> Identity:
    if optional_user(request, db):
        raise HTTPException(409, "Sign out before switching accounts.")
    subject, email, name = verify(body, request, db)
    identity = db.get(ProviderIdentity, ("google", subject))
    if identity:
        user = db.get(User, identity.user_id)
    else:
        if db.scalar(select(User.id).where(User.email == email)):
            raise HTTPException(409, EXISTS)
        user = User(
            name=name,
            email=email,
            password_hash="",
            identities=[ProviderIdentity(provider="google", subject=subject)],
        )
        db.add(user)
    return finish(user, db, request, response)


def confirm(user: User, password: SecretStr, request: Request, db: Db):
    throttle(request, db, "google-method", 10, user.id)
    db.refresh(user)
    if not user.email_login:
        raise HTTPException(409, "Keep Google connected. It is your only sign-in method.")
    if not check_password(password.get_secret_value(), user.password_hash):
        raise HTTPException(400, "Current password is incorrect.")


@router.post("/link")
def connect(
    body: LinkProof, user: Account, request: Request, response: Response, db: Db
) -> Identity:
    subject, email, _ = verify(body, request, db, link=True)
    confirm(user, body.current_password, request, db)
    if not optional_user(request, db):
        raise HTTPException(401, "Please sign in again.")
    if email != user.email:
        raise HTTPException(409, "Choose the Google account with your SkillMatch email.")
    if user.google_linked or db.get(ProviderIdentity, ("google", subject)):
        raise HTTPException(409, "This sign-in method is already connected.")
    user.identities.append(ProviderIdentity(provider="google", subject=subject))
    return finish(user, db, request, response)


@router.post("/unlink")
def disconnect(
    body: Confirmation, user: Account, request: Request, response: Response, db: Db
) -> Identity:
    confirm(user, body.current_password, request, db)
    if not user.google_linked:
        raise HTTPException(409, "No Google account is connected.")
    db.execute(
        delete(ProviderIdentity).where(
            ProviderIdentity.user_id == user.id, ProviderIdentity.provider == "google"
        )
    )
    db.execute(delete(LoginSession).where(LoginSession.user_id == user.id))
    db.expire(user, ["identities"])
    return finish(user, db, request, response)
