"""Only structured results belong here. Never persist source documents or passwords."""

import time
from uuid import uuid4

from sqlalchemy import JSON, BigInteger, ForeignKey, Index, String, UniqueConstraint
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


def new_id() -> str:
    return uuid4().hex


class User(Base):
    __tablename__ = "users"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    email: Mapped[str] = mapped_column(String(254), unique=True)
    name: Mapped[str] = mapped_column(String(80))
    # V1 requires a non-null value. Empty means no local credential and is never
    # passed to Argon2. No synthetic password or table rewrite is needed.
    password_hash: Mapped[str] = mapped_column(String(255))
    save_evidence: Mapped[bool] = mapped_column(default=True)
    created_at: Mapped[int] = mapped_column(BigInteger, default=lambda: int(time.time()))

    identities: Mapped[list["ProviderIdentity"]] = relationship(
        lazy="selectin", passive_deletes=True
    )

    @property
    def email_login(self) -> bool:
        return bool(self.password_hash)

    @property
    def google_linked(self) -> bool:
        return any(identity.provider == "google" for identity in self.identities)


class ProviderIdentity(Base):
    __tablename__ = "provider_identities"
    __table_args__ = (UniqueConstraint("user_id", "provider"),)
    provider: Mapped[str] = mapped_column(String(30), primary_key=True)
    subject: Mapped[str] = mapped_column(String(255), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))


class GoogleChallenge(Base):
    __tablename__ = "google_challenges"
    digest: Mapped[str] = mapped_column(String(64), primary_key=True)
    # A non-null value binds an explicit link to this exact signed-in session.
    link_session: Mapped[str | None] = mapped_column(String(64))
    expires: Mapped[int] = mapped_column(BigInteger, index=True)


class LoginSession(Base):
    __tablename__ = "login_sessions"
    digest: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    expires: Mapped[int] = mapped_column(BigInteger, index=True)


class RateBucket(Base):
    __tablename__ = "rate_buckets"
    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    hits: Mapped[int]
    expires: Mapped[int] = mapped_column(BigInteger, index=True)


class Analysis(Base):
    __tablename__ = "analyses"
    __table_args__ = (Index("ix_history", "user_id", "created_at"),)
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    role: Mapped[str] = mapped_column(String(100))
    company: Mapped[str] = mapped_column(String(100))
    created_at: Mapped[int] = mapped_column(BigInteger, default=lambda: time.time_ns() // 1_000_000)
    score: Mapped[float]
    result: Mapped[dict] = mapped_column(JSON)
    bookmark: Mapped["Favorite | None"] = relationship(lazy="selectin", passive_deletes="all")
    steps: Mapped[list["RoadmapStep"]] = relationship(passive_deletes="all")


class Preferences(Base):
    __tablename__ = "preferences"
    user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    appearance: Mapped[str | None] = mapped_column(String(10))
    onboarding_dismissed: Mapped[bool] = mapped_column(default=False)


class Favorite(Base):
    __tablename__ = "favorites"
    analysis_id: Mapped[str] = mapped_column(
        ForeignKey("analyses.id", ondelete="CASCADE"), primary_key=True
    )


class RoadmapStep(Base):
    __tablename__ = "roadmap_steps"
    analysis_id: Mapped[str] = mapped_column(
        ForeignKey("analyses.id", ondelete="CASCADE"), primary_key=True
    )
    skill: Mapped[str] = mapped_column(String(120), primary_key=True)
    completed: Mapped[bool] = mapped_column(default=False)
