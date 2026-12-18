"""Account settings, favorites and learning steps scoped via owned reports."""

from typing import Literal

from app.api.analyses import owned
from app.core.auth import Account
from app.core.database import Db
from app.models import Analysis, Favorite, Preferences, RoadmapStep
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import selectinload

router = APIRouter(prefix="/api", tags=["Workspace"])


class Choices(BaseModel):
    model_config = ConfigDict(from_attributes=True, extra="forbid")
    appearance: Literal["light", "dark", "system"] | None = None
    onboarding_dismissed: bool = False


class Bookmark(BaseModel):
    favorite: bool


class StepChange(BaseModel):
    skill: str | None = Field(default=None, max_length=120)
    selected: bool = True
    completed: bool | None = None


class Step(BaseModel):
    analysis_id: str
    role: str
    company: str
    skill: str
    completed: bool
    project: str
    priority: Literal["high", "medium", "optional"]


def insert(db: Db, table):
    return (sqlite_insert if db.get_bind().dialect.name == "sqlite" else pg_insert)(table)


@router.get("/preferences")
def preferences(user: Account, db: Db) -> Choices:
    row = db.get(Preferences, user.id)
    return Choices.model_validate(row) if row else Choices()


@router.patch("/preferences")
def change_preferences(body: Choices, user: Account, db: Db) -> Choices:
    values = body.model_dump(exclude_unset=True)
    if values:
        statement = insert(db, Preferences).values(user_id=user.id, **values)
        db.execute(statement.on_conflict_do_update(index_elements=["user_id"], set_=values))
        db.commit()
    return preferences(user, db)


@router.patch("/analyses/{analysis_id}/favorite")
def favorite(analysis_id: str, body: Bookmark, user: Account, db: Db) -> Bookmark:
    row = owned(db, user, analysis_id)
    if body.favorite:
        db.execute(insert(db, Favorite).values(analysis_id=row.id).on_conflict_do_nothing())
    else:
        db.execute(delete(Favorite).where(Favorite.analysis_id == row.id))
    db.commit()
    return body


def gaps(row: Analysis):
    required = 0
    for skill in row.result["skills"]:
        if skill["matched"]:
            continue
        priority = "optional"
        if skill["importance"] == "required":
            required += 1
            priority = "high" if required <= 2 else "medium"
        yield skill, priority


@router.get("/roadmap")
def roadmap(user: Account, db: Db) -> list[Step]:
    rows = db.scalars(
        select(Analysis)
        .options(selectinload(Analysis.steps))
        .where(Analysis.user_id == user.id, Analysis.steps.any())
        .order_by(Analysis.created_at.desc(), Analysis.id)
    )
    result = []
    for row in rows:
        completed = {step.skill: step.completed for step in row.steps}
        for skill, priority in gaps(row):
            if skill["name"] in completed:
                result.append(
                    Step(
                        analysis_id=row.id,
                        role=row.role,
                        company=row.company,
                        skill=skill["name"],
                        project=skill["project"],
                        completed=completed[skill["name"]],
                        priority=priority,
                    )
                )
    return result


@router.patch("/analyses/{analysis_id}/roadmap", status_code=204)
def change_roadmap(analysis_id: str, body: StepChange, user: Account, db: Db):
    row = owned(db, user, analysis_id)
    names = [s["name"] for s, _ in gaps(row) if body.skill is None or body.skill == s["name"]]
    if not names:
        raise HTTPException(422, "Choose a missing skill from this report.")
    if body.completed is not None and (not body.selected or not body.skill):
        raise HTTPException(422, "Mark one selected step at a time.")
    if not body.selected:
        db.execute(
            delete(RoadmapStep).where(
                RoadmapStep.analysis_id == row.id, RoadmapStep.skill.in_(names)
            )
        )
    else:
        statement = insert(db, RoadmapStep).values(
            [
                {"analysis_id": row.id, "skill": name, "completed": bool(body.completed)}
                for name in names
            ]
        )
        if body.completed is None:
            statement = statement.on_conflict_do_nothing()
        else:
            statement = statement.on_conflict_do_update(
                index_elements=["analysis_id", "skill"], set_={"completed": body.completed}
            )
        db.execute(statement)
    db.commit()
