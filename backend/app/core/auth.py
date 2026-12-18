"""Opaque signed cookies refer to revocable sessions. Store only digests in SQL."""

import hashlib
import hmac
import secrets
import time
from threading import BoundedSemaphore
from typing import Annotated

from app.core.database import Db
from app.models import LoginSession, RateBucket, User
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from fastapi import Depends, HTTPException, Request, Response
from itsdangerous import BadSignature, URLSafeTimedSerializer
from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert

hasher = PasswordHasher(time_cost=3, memory_cost=65536, parallelism=2)
# Bound simultaneous Argon2 allocations even during bursts of requests.
hash_slots = BoundedSemaphore(3)
dummy_hash = hasher.hash(secrets.token_urlsafe(32))


def hash_password(value: str) -> str:
    with hash_slots:
        return hasher.hash(value)


def check_password(value: str, expected: str) -> bool:
    with hash_slots:
        try:
            return hasher.verify(expected, value)
        except VerificationError:
            return False


def throttle(request: Request, db: Db, category: str, limit: int, identifier: str = ""):
    """A shared fixed-window budget for SQLite and PostgreSQL workers."""
    now = int(time.time())
    expires = (now // 600 + 1) * 600
    host = request.client.host if request.client else "unknown"
    secret = request.app.state.settings.secret_key.get_secret_value().encode()
    key = hmac.digest(secret, f"{category}|{identifier or host}|{expires}".encode(), "sha256").hex()
    insert = sqlite_insert if db.get_bind().dialect.name == "sqlite" else pg_insert
    db.execute(delete(RateBucket).where(RateBucket.expires <= now))
    upsert = insert(RateBucket).values(key=key, expires=expires, hits=1)
    hits = db.scalar(
        upsert.on_conflict_do_update(
            index_elements=["key"], set_={"hits": RateBucket.hits + 1}
        ).returning(RateBucket.hits)
    )
    db.commit()
    if hits > limit:
        raise HTTPException(
            429,
            "Too many attempts. Please try again in a few minutes.",
            headers={"Retry-After": str(expires - now)},
        )


def cookie_name(request: Request) -> str:
    return "__Host-skillmatch" if request.app.state.settings.production else "skillmatch"


def signer(request: Request) -> URLSafeTimedSerializer:
    return URLSafeTimedSerializer(
        request.app.state.settings.secret_key.get_secret_value(),
        salt="skillmatch-v1",
        signer_kwargs={"digest_method": hashlib.sha256},
    )


def session_digest(request: Request) -> str | None:
    signed = request.cookies.get(cookie_name(request))
    if signed:
        try:
            raw = signer(request).loads(
                signed, max_age=request.app.state.settings.session_hours * 3600
            )
            return hashlib.sha256(raw.encode()).hexdigest()
        except BadSignature:
            pass
    return None


def invalidate(request: Request, db: Db):
    digest = session_digest(request)
    if digest:
        db.execute(delete(LoginSession).where(LoginSession.digest == digest))


def issue_session(user: User, request: Request, response: Response, db: Db):
    now = int(time.time())
    settings = request.app.state.settings
    ttl = settings.session_hours * 3600
    raw = secrets.token_urlsafe(32)
    invalidate(request, db)
    db.execute(delete(LoginSession).where(LoginSession.expires <= now))
    db.add(
        LoginSession(
            user_id=user.id, digest=hashlib.sha256(raw.encode()).hexdigest(), expires=now + ttl
        )
    )
    db.commit()
    response.set_cookie(
        cookie_name(request),
        signer(request).dumps(raw),
        max_age=ttl,
        httponly=True,
        secure=settings.production,
        samesite="lax",
        path="/",
    )


def optional_user(request: Request, db: Db) -> User | None:
    digest = session_digest(request)
    if not digest:
        return None
    return db.scalar(
        select(User)
        .join(LoginSession)
        .where(LoginSession.digest == digest, LoginSession.expires > int(time.time()))
    )


def active_user(request: Request, db: Db) -> User:
    user = optional_user(request, db)
    if user is None:
        raise HTTPException(401, "Sign in to continue.")
    return user


Account = Annotated[User, Depends(active_user)]
