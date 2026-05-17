from __future__ import annotations

import json
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator

ContentType = Literal["image", "presentation", "animation", "doc"]
ParameterType = Literal["text", "number", "boolean", "color", "image_url", "select", "json"]
AssetKind = Literal["image", "video", "audio", "font", "file"]


def parse_json_text(value: str | None, fallback: Any) -> Any:
    if value is None:
        return fallback
    try:
        return json.loads(value)
    except json.JSONDecodeError:
        return fallback


def dump_json_value(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False)


class ProjectWrite(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=2000)


class ProjectRead(ProjectWrite):
    id: str
    position: int
    created_at: datetime
    updated_at: datetime


class ProjectNoteWrite(BaseModel):
    text: str = Field(min_length=1, max_length=8000)
    source: str | None = Field(default=None, max_length=120)


class ProjectNoteRead(ProjectNoteWrite):
    id: str
    project_id: str
    created_at: datetime
    updated_at: datetime


class ProjectConversationWrite(BaseModel):
    conversation_id: str = Field(min_length=1, max_length=160)
    agent_id: str = Field(default="designer-project-agent", max_length=120)
    title: str = Field(default="Project chat", max_length=160)
    is_primary: bool = False
    content_id: str | None = None


class ProjectConversationRead(ProjectConversationWrite):
    id: str
    project_id: str
    created_at: datetime


class ProjectAssetRead(BaseModel):
    id: str
    project_id: str
    name: str
    kind: AssetKind
    mime_type: str
    size_bytes: int
    url: str
    notes: str | None = None
    alt_text: str | None = None
    created_at: datetime


class ParameterWrite(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    type: ParameterType = "text"
    value: Any = None
    config: Any = None
    position: int = Field(default=0, ge=0)
    scope: Literal["global", "slide"] = "global"


class ParameterRead(ParameterWrite):
    id: str
    content_id: str
    slide_id: str | None = None


class ContentSlideWrite(BaseModel):
    title: str = Field(default="Slide", max_length=160)
    html: str = Field(default="", max_length=300000)
    css: str | None = Field(default=None, max_length=300000)
    js: str | None = Field(default=None, max_length=300000)
    settings: dict[str, Any] = Field(default_factory=dict)
    parameters: list[ParameterWrite] = Field(default_factory=list)
    position: int = Field(default=0, ge=0)

    @field_validator("html", "css", "js")
    @classmethod
    def no_external_app_bridge(cls, value: str | None) -> str | None:
        if value and "forgerApp" in value:
            raise ValueError("Slide HTML cannot access Forger privileged APIs")
        return value


class ContentSlidePatch(BaseModel):
    title: str | None = Field(default=None, max_length=160)
    html: str | None = Field(default=None, max_length=300000)
    css: str | None = Field(default=None, max_length=300000)
    js: str | None = Field(default=None, max_length=300000)
    settings: dict[str, Any] | None = None
    parameters: list[ParameterWrite] | None = None
    position: int | None = Field(default=None, ge=0)


class ContentSlideRead(BaseModel):
    id: str
    content_id: str
    title: str
    position: int
    html: str
    css: str | None
    js: str | None
    settings: dict[str, Any]
    parameters: list[ParameterRead]
    archived_at: datetime | None
    created_at: datetime
    updated_at: datetime


class SlideReorderWrite(BaseModel):
    slide_ids: list[str] = Field(min_length=1)


class ReorderWrite(BaseModel):
    ids: list[str] = Field(min_length=1)


class ContentWrite(BaseModel):
    type: ContentType
    title: str = Field(min_length=1, max_length=160)
    width: int | None = Field(default=None, ge=1)
    height: int | None = Field(default=None, ge=1)
    html: str = Field(default="", max_length=300000)
    css: str = Field(default="", max_length=300000)
    js: str | None = Field(default=None, max_length=300000)
    settings: dict[str, Any] = Field(default_factory=dict)
    parameters: list[ParameterWrite] = Field(default_factory=list)
    slides: list[ContentSlideWrite] = Field(default_factory=list)

    @field_validator("html", "css", "js")
    @classmethod
    def no_external_app_bridge(cls, value: str | None) -> str | None:
        if value and "forgerApp" in value:
            raise ValueError("Content HTML cannot access Forger privileged APIs")
        return value


class ContentPatch(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=160)
    width: int | None = Field(default=None, ge=1)
    height: int | None = Field(default=None, ge=1)
    html: str | None = Field(default=None, max_length=300000)
    css: str | None = Field(default=None, max_length=300000)
    js: str | None = Field(default=None, max_length=300000)
    settings: dict[str, Any] | None = None
    parameters: list[ParameterWrite] | None = None


class ContentRead(BaseModel):
    id: str
    project_id: str
    type: ContentType
    title: str
    position: int
    width: int
    height: int
    html: str
    css: str
    js: str | None
    settings: dict[str, Any]
    parameters: list[ParameterRead]
    slides: list[ContentSlideRead]
    archived_at: datetime | None
    created_at: datetime
    updated_at: datetime


class TemplateDetailWrite(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=2000)
    width: int = Field(default=1200, ge=1)
    height: int = Field(default=800, ge=1)
    html: str = Field(default="", max_length=300000)
    css: str = Field(default="", max_length=300000)
    js: str | None = Field(default=None, max_length=300000)
    settings: dict[str, Any] = Field(default_factory=dict)
    parameters: list[ParameterWrite] = Field(default_factory=list)
    position: int = Field(default=0, ge=0)

    @field_validator("html", "css", "js")
    @classmethod
    def no_external_app_bridge(cls, value: str | None) -> str | None:
        if value and "forgerApp" in value:
            raise ValueError("Template HTML cannot access Forger privileged APIs")
        return value


class TemplateDetailPatch(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=2000)
    width: int | None = Field(default=None, ge=1)
    height: int | None = Field(default=None, ge=1)
    html: str | None = Field(default=None, max_length=300000)
    css: str | None = Field(default=None, max_length=300000)
    js: str | None = Field(default=None, max_length=300000)
    settings: dict[str, Any] | None = None
    parameters: list[ParameterWrite] | None = None
    position: int | None = Field(default=None, ge=0)

    @field_validator("html", "css", "js")
    @classmethod
    def no_external_app_bridge(cls, value: str | None) -> str | None:
        if value and "forgerApp" in value:
            raise ValueError("Template HTML cannot access Forger privileged APIs")
        return value


class TemplateDetailRead(BaseModel):
    id: str
    template_id: str
    name: str
    description: str | None
    width: int
    height: int
    html: str
    css: str
    js: str | None
    settings: dict[str, Any]
    parameters: list[ParameterWrite]
    position: int
    created_at: datetime
    updated_at: datetime


class TemplateWrite(BaseModel):
    type: ContentType
    name: str = Field(min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=2000)
    position: int = Field(default=0, ge=0)
    details: list[TemplateDetailWrite] = Field(default_factory=list)


class TemplatePatch(BaseModel):
    type: ContentType | None = None
    name: str | None = Field(default=None, min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=2000)
    position: int | None = Field(default=None, ge=0)


class TemplateRead(BaseModel):
    id: str
    project_id: str
    type: ContentType
    name: str
    description: str | None
    position: int
    details: list[TemplateDetailRead]
    created_at: datetime
    updated_at: datetime


class ProjectDetail(ProjectRead):
    notes: list[ProjectNoteRead]
    conversations: list[ProjectConversationRead]
    assets: list[ProjectAssetRead]
    contents: list[ContentRead]
    templates: list[TemplateRead]
