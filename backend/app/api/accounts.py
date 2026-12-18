"""Account, privacy and session endpoints."""

from typing import Annotated

from app.core.auth import (
    Account,
    check_password,
    cookie_name,
    dummy_hash,
    hash_password,
    hasher,
    invalidate,
    issue_session,
    optional_user,
    throttle,
)
from app.core.database import Db
from app.models import LoginSession, User
from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, EmailStr, Field, SecretStr, StringConstraints
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError

router = APIRouter(prefix="/api", tags=["Accounts"])
Name = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True, min_length=2, max_length=80, pattern=r"^[^\x00-\x1F\x7F]+$"
    ),
]
Password = Annotated[SecretStr, Field(min_length=10, max_length=128)]
Email = Annotated[EmailStr, Field(max_length=254)]


class Credentials(BaseModel):
    email: Email
    password: SecretStr = Field(min_length=1, max_length=128)


class Registration(Credentials):
    name: Name
    password: Password


class Profile(BaseModel):
    name: Name
    email: Email
    save_evidence: bool


class Identity(Profile):
    model_config = ConfigDict(from_attributes=True)
    id: str
    created_at: int
    google_linked: bool
    email_login: bool


class PasswordChange(BaseModel):
    current_password: SecretStr = Field(min_length=1, max_length=128)
    new_password: Password


def unique_email(db: Db):
    try:
        db.flush()
    except IntegrityError as e:
        db.rollback()
        raise HTTPException(409, "This email is already registered.") from e


@router.post("/auth/register", status_code=201)
def register(body: Registration, request: Request, response: Response, db: Db) -> Identity:
    throttle(request, db, "register", 15)
    user = User(
        email=body.email.lower(),
        name=body.name,
        password_hash=hash_password(body.password.get_secret_value()),
    )
    db.add(user)
    unique_email(db)
    issue_session(user, request, response, db)
    return Identity.model_validate(user)


@router.post("/auth/login")
def login(body: Credentials, request: Request, response: Response, db: Db) -> Identity:
    email = body.email.lower()
    throttle(request, db, "login", 60)
    throttle(request, db, "email", 10, email)
    user = db.scalar(select(User).where(User.email == email))
    password = body.password.get_secret_value()
    allowed = user is not None and user.email_login
    if not check_password(password, user.password_hash if allowed else dummy_hash) or not allowed:
        raise HTTPException(401, "Email or password is incorrect.")
    if hasher.check_needs_rehash(user.password_hash):
        user.password_hash = hash_password(password)
    issue_session(user, request, response, db)
    return Identity.model_validate(user)


@router.post("/auth/logout", status_code=204)
def logout(request: Request, response: Response, db: Db):
    invalidate(request, db)
    db.commit()
    for suffix in ("-guest", "-gis"):
        response.delete_cookie(
            cookie_name(request) + suffix,
            secure=request.app.state.settings.production,
            httponly=True,
            samesite="strict",
        )
    response.delete_cookie(
        cookie_name(request),
        secure=request.app.state.settings.production,
        httponly=True,
        samesite="lax",
    )


@router.get("/auth/session")
def session(request: Request, db: Db) -> Identity | None:
    user = optional_user(request, db)
    return Identity.model_validate(user) if user else None


@router.get("/profile")
def profile(user: Account) -> Identity:
    return Identity.model_validate(user)


@router.patch("/profile")
def edit_profile(body: Profile, user: Account, db: Db) -> Identity:
    if user.google_linked and user.email != body.email.lower():
        raise HTTPException(409, "Unlink Google before changing your account email.")
    user.name = body.name
    user.email = body.email.lower()
    user.save_evidence = body.save_evidence
    unique_email(db)
    db.commit()
    return Identity.model_validate(user)


@router.post("/profile/password", status_code=204)
def change_password(
    body: PasswordChange, user: Account, request: Request, response: Response, db: Db
):
    throttle(request, db, "password", 10, user.id)
    db.refresh(user)
    if not user.email_login:
        raise HTTPException(409, "This account uses Google. Manage your sign-in through Google.")
    if not check_password(body.current_password.get_secret_value(), user.password_hash):
        raise HTTPException(400, "Current password is incorrect.")
    if body.current_password == body.new_password:
        raise HTTPException(422, "Choose a different new password.")
    user.password_hash = hash_password(body.new_password.get_secret_value())
    db.execute(delete(LoginSession).where(LoginSession.user_id == user.id))
    issue_session(user, request, response, db)
