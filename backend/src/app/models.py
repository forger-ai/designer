from __future__ import annotations

from datetime import UTC, datetime
from uuid import uuid4

from sqlmodel import Field, SQLModel


def utcnow() -> datetime:
    return datetime.now(UTC)


class Project(SQLModel, table=True):
    id: str = Field(default_factory=lambda: str(uuid4()), primary_key=True)
    name: str = Field(index=True, min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=2000)
    position: int = Field(default=0, ge=0)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class ProjectNote(SQLModel, table=True):
    id: str = Field(default_factory=lambda: str(uuid4()), primary_key=True)
    project_id: str = Field(foreign_key="project.id", index=True)
    text: str = Field(min_length=1, max_length=8000)
    source: str | None = Field(default=None, max_length=120)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class ProjectConversation(SQLModel, table=True):
    id: str = Field(default_factory=lambda: str(uuid4()), primary_key=True)
    project_id: str = Field(foreign_key="project.id", index=True)
    content_id: str | None = Field(default=None, foreign_key="content.id", index=True)
    conversation_id: str = Field(index=True, unique=True, min_length=1, max_length=160)
    agent_id: str = Field(default="designer-project-agent", max_length=120)
    title: str = Field(default="Project chat", max_length=160)
    is_primary: bool = Field(default=False, index=True)
    created_at: datetime = Field(default_factory=utcnow)


class ProjectAsset(SQLModel, table=True):
    id: str = Field(default_factory=lambda: str(uuid4()), primary_key=True)
    project_id: str = Field(foreign_key="project.id", index=True)
    name: str = Field(min_length=1, max_length=240)
    kind: str = Field(default="file", index=True, max_length=32)
    mime_type: str = Field(default="application/octet-stream", max_length=160)
    size_bytes: int = Field(default=0, ge=0)
    storage_path: str = Field(min_length=1, max_length=1000)
    notes: str | None = Field(default=None, max_length=2000)
    alt_text: str | None = Field(default=None, max_length=500)
    created_at: datetime = Field(default_factory=utcnow)


class Content(SQLModel, table=True):
    id: str = Field(default_factory=lambda: str(uuid4()), primary_key=True)
    project_id: str = Field(foreign_key="project.id", index=True)
    type: str = Field(index=True, min_length=1, max_length=32)
    title: str = Field(min_length=1, max_length=160)
    position: int = Field(default=0, ge=0)
    width: int = Field(default=1200, ge=1)
    height: int = Field(default=800, ge=1)
    html: str = Field(default="", max_length=300000)
    css: str = Field(default="", max_length=300000)
    js: str | None = Field(default=None, max_length=300000)
    settings_json: str = Field(default="{}", max_length=100000)
    archived_at: datetime | None = Field(default=None, index=True)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class ContentSlide(SQLModel, table=True):
    id: str = Field(default_factory=lambda: str(uuid4()), primary_key=True)
    content_id: str = Field(foreign_key="content.id", index=True)
    title: str = Field(default="Slide", max_length=160)
    position: int = Field(default=0, ge=0)
    html: str = Field(default="", max_length=300000)
    css: str | None = Field(default=None, max_length=300000)
    js: str | None = Field(default=None, max_length=300000)
    settings_json: str = Field(default="{}", max_length=100000)
    archived_at: datetime | None = Field(default=None, index=True)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class Parameter(SQLModel, table=True):
    id: str = Field(default_factory=lambda: str(uuid4()), primary_key=True)
    content_id: str = Field(foreign_key="content.id", index=True)
    slide_id: str | None = Field(default=None, foreign_key="contentslide.id", index=True)
    scope: str = Field(default="global", max_length=32)
    name: str = Field(min_length=1, max_length=120)
    type: str = Field(default="text", max_length=32)
    value_json: str = Field(default="null", max_length=100000)
    config_json: str | None = Field(default=None, max_length=100000)
    position: int = Field(default=0, ge=0)


class Template(SQLModel, table=True):
    id: str = Field(default_factory=lambda: str(uuid4()), primary_key=True)
    project_id: str = Field(foreign_key="project.id", index=True)
    type: str = Field(index=True, min_length=1, max_length=32)
    name: str = Field(min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=2000)
    position: int = Field(default=0, ge=0)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class TemplateDetail(SQLModel, table=True):
    id: str = Field(default_factory=lambda: str(uuid4()), primary_key=True)
    template_id: str = Field(foreign_key="template.id", index=True)
    name: str = Field(min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=2000)
    width: int = Field(default=1200, ge=1)
    height: int = Field(default=800, ge=1)
    html: str = Field(default="", max_length=300000)
    css: str = Field(default="", max_length=300000)
    js: str | None = Field(default=None, max_length=300000)
    settings_json: str = Field(default="{}", max_length=100000)
    parameters_json: str = Field(default="[]", max_length=100000)
    position: int = Field(default=0, ge=0)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)
