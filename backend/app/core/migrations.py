"""Additive V1 → V2 migration, also used for an empty installation."""

from app.models import Base
from sqlalchemy import Engine


def upgrade(engine: Engine) -> None:
    # Serialize catalog checks across workers. V2 adds dependent tables only.
    # Existing password hashes, IDs, analysis JSON and session digests stay untouched.
    with engine.begin() as connection:
        if engine.dialect.name == "postgresql":
            connection.exec_driver_sql("SELECT pg_advisory_xact_lock(717564110)")
        else:
            connection.exec_driver_sql("BEGIN IMMEDIATE")
        Base.metadata.create_all(connection, checkfirst=True)
