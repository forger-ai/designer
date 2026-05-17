from __future__ import annotations

from sqlalchemy import inspect, text

from app import models as _models  # noqa: F401 - register SQLModel metadata
from app.database import engine, init_db


def _ensure_column(table: str, column: str, definition: str) -> None:
    inspector = inspect(engine)
    existing = {item["name"] for item in inspector.get_columns(table)}
    if column in existing:
        return
    with engine.begin() as connection:
        connection.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {definition}"))


def init_app_db() -> None:
    init_db()
    inspector = inspect(engine)
    tables = set(inspector.get_table_names())
    if "content" in tables:
        _ensure_column("content", "position", "INTEGER NOT NULL DEFAULT 0")
        _ensure_column("content", "width", "INTEGER NOT NULL DEFAULT 1200")
        _ensure_column("content", "height", "INTEGER NOT NULL DEFAULT 800")
        _ensure_column("content", "archived_at", "DATETIME")
    if "project" in tables:
        _ensure_column("project", "position", "INTEGER NOT NULL DEFAULT 0")
    if "parameter" in tables:
        _ensure_column("parameter", "slide_id", "VARCHAR")
        _ensure_column("parameter", "scope", "VARCHAR(32) NOT NULL DEFAULT 'global'")
    if "projectconversation" in tables:
        _ensure_column("projectconversation", "content_id", "VARCHAR")
