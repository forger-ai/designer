from __future__ import annotations

from typing import Any

from sqlmodel import Session, select

from app.database import engine
from app.database_ext import init_app_db
from app.mcp_runtime import ToolError, ToolRegistry, main
from app.models import Content, ContentSlide, Project, ProjectAsset, ProjectConversation, ProjectNote, Template, TemplateDetail, utcnow
from app.routes.designer import (
    _asset_read,
    _content_read,
    _conversation_read,
    _create_slide,
    _note_read,
    _project_read,
    _replace_parameters,
    _slide_read,
    _template_detail_read,
    _template_read,
)
from app.schemas import (
    ContentPatch,
    ContentSlidePatch,
    ContentSlideWrite,
    ContentWrite,
    ProjectNoteWrite,
    ProjectWrite,
    TemplateDetailPatch,
    TemplateDetailWrite,
    TemplatePatch,
    TemplateWrite,
    dump_json_value,
)

registry = ToolRegistry()


def _dump(value: Any) -> Any:
    if hasattr(value, "model_dump"):
        return value.model_dump(mode="json")
    return value


def _require_string(args: dict[str, Any], name: str) -> str:
    value = args.get(name)
    if not isinstance(value, str) or not value.strip():
        raise ToolError(f"{name} is required", code="invalid_input")
    return value.strip()


def _project_or_error(session: Session, project_id: str) -> Project:
    project = session.get(Project, project_id)
    if not project:
        raise ToolError("Project not found", code="not_found")
    return project


def _content_or_error(session: Session, content_id: str) -> Content:
    content = session.get(Content, content_id)
    if not content:
        raise ToolError("Content not found", code="not_found")
    return content


def _slide_or_error(session: Session, slide_id: str) -> ContentSlide:
    slide = session.get(ContentSlide, slide_id)
    if not slide:
        raise ToolError("Slide not found", code="not_found")
    return slide


def _default_size(content_type: str) -> tuple[int, int]:
    if content_type == "presentation":
        return 1920, 1080
    if content_type == "doc":
        return 794, 1123
    return 1200, 800


@registry.tool(
    "list_projects",
    "List Designer projects.",
    {
        "type": "object",
        "properties": {
            "q": {"type": "string"},
            "limit": {"type": "number", "minimum": 1, "maximum": 200},
        },
        "additionalProperties": False,
    },
)
def list_projects(args: dict[str, Any]) -> dict[str, Any]:
    init_app_db()
    q = args.get("q").strip().lower() if isinstance(args.get("q"), str) else ""
    limit = int(args.get("limit")) if isinstance(args.get("limit"), int | float) else 100
    limit = max(1, min(limit, 200))
    with Session(engine) as session:
        rows = session.exec(select(Project).order_by(Project.updated_at.desc())).all()
        projects = []
        for project in rows:
            haystack = f"{project.name} {project.description or ''}".lower()
            if q and q not in haystack:
                continue
            projects.append(_dump(_project_read(project)))
            if len(projects) >= limit:
                break
        return {"success": True, "projects": projects}


@registry.tool(
    "create_project",
    "Create one Designer project.",
    {
        "type": "object",
        "properties": {
            "name": {"type": "string"},
            "description": {"type": ["string", "null"]},
        },
        "required": ["name"],
        "additionalProperties": False,
    },
)
def create_project(args: dict[str, Any]) -> dict[str, Any]:
    init_app_db()
    payload = ProjectWrite(**args)
    with Session(engine) as session:
        project = Project(name=payload.name.strip(), description=payload.description)
        session.add(project)
        session.commit()
        session.refresh(project)
        return {"success": True, "project": _dump(_project_read(project))}


@registry.tool(
    "get_project",
    "Get one Designer project with notes, conversations, assets, content, and parameters.",
    {
        "type": "object",
        "properties": {"project_id": {"type": "string"}},
        "required": ["project_id"],
        "additionalProperties": False,
    },
)
def get_project(args: dict[str, Any]) -> dict[str, Any]:
    init_app_db()
    project_id = _require_string(args, "project_id")
    with Session(engine) as session:
        project = _project_or_error(session, project_id)
        notes = session.exec(
            select(ProjectNote).where(ProjectNote.project_id == project_id).order_by(ProjectNote.created_at.desc())
        ).all()
        conversations = session.exec(
            select(ProjectConversation)
            .where(ProjectConversation.project_id == project_id)
            .order_by(ProjectConversation.created_at.desc())
        ).all()
        assets = session.exec(
            select(ProjectAsset).where(ProjectAsset.project_id == project_id).order_by(ProjectAsset.created_at.desc())
        ).all()
        contents = session.exec(
            select(Content).where(Content.project_id == project_id).order_by(Content.updated_at.desc())
        ).all()
        templates = session.exec(
            select(Template).where(Template.project_id == project_id).order_by(Template.position, Template.updated_at.desc())
        ).all()
        return {
            "success": True,
            "project": _dump(_project_read(project)),
            "notes": [_dump(_note_read(note)) for note in notes],
            "conversations": [_dump(_conversation_read(conversation)) for conversation in conversations],
            "assets": [_dump(_asset_read(asset)) for asset in assets],
            "contents": [_dump(_content_read(session, content)) for content in contents],
            "templates": [_dump(_template_read(session, template)) for template in templates],
        }


@registry.tool(
    "list_project_notes",
    "List notes stored as Designer project memory.",
    {
        "type": "object",
        "properties": {"project_id": {"type": "string"}},
        "required": ["project_id"],
        "additionalProperties": False,
    },
)
def list_project_notes(args: dict[str, Any]) -> dict[str, Any]:
    init_app_db()
    project_id = _require_string(args, "project_id")
    with Session(engine) as session:
        _project_or_error(session, project_id)
        notes = session.exec(
            select(ProjectNote).where(ProjectNote.project_id == project_id).order_by(ProjectNote.created_at.desc())
        ).all()
        return {"success": True, "notes": [_dump(_note_read(note)) for note in notes]}


@registry.tool(
    "add_project_note",
    "Add one note to Designer project memory.",
    {
        "type": "object",
        "properties": {
            "project_id": {"type": "string"},
            "text": {"type": "string"},
            "source": {"type": ["string", "null"]},
        },
        "required": ["project_id", "text"],
        "additionalProperties": False,
    },
)
def add_project_note(args: dict[str, Any]) -> dict[str, Any]:
    init_app_db()
    project_id = _require_string(args, "project_id")
    payload = ProjectNoteWrite(text=_require_string(args, "text"), source=args.get("source"))
    with Session(engine) as session:
        _project_or_error(session, project_id)
        note = ProjectNote(project_id=project_id, text=payload.text, source=payload.source)
        session.add(note)
        session.commit()
        session.refresh(note)
        return {"success": True, "note": _dump(_note_read(note))}


@registry.tool(
    "list_project_conversations",
    "List Desktop conversation links for a Designer project.",
    {
        "type": "object",
        "properties": {
            "project_id": {"type": "string"},
            "content_id": {"type": ["string", "null"]},
        },
        "required": ["project_id"],
        "additionalProperties": False,
    },
)
def list_project_conversations(args: dict[str, Any]) -> dict[str, Any]:
    init_app_db()
    project_id = _require_string(args, "project_id")
    content_id = args.get("content_id") if isinstance(args.get("content_id"), str) else None
    with Session(engine) as session:
        _project_or_error(session, project_id)
        statement = select(ProjectConversation).where(ProjectConversation.project_id == project_id)
        if content_id:
            statement = statement.where(ProjectConversation.content_id == content_id)
        else:
            statement = statement.where(ProjectConversation.content_id == None)  # noqa: E711
        rows = session.exec(statement).all()
        return {"success": True, "conversations": [_dump(_conversation_read(row)) for row in rows]}


@registry.tool(
    "list_project_assets",
    "List assets available to Designer HTML for a project.",
    {
        "type": "object",
        "properties": {"project_id": {"type": "string"}},
        "required": ["project_id"],
        "additionalProperties": False,
    },
)
def list_project_assets(args: dict[str, Any]) -> dict[str, Any]:
    init_app_db()
    project_id = _require_string(args, "project_id")
    with Session(engine) as session:
        _project_or_error(session, project_id)
        assets = session.exec(
            select(ProjectAsset).where(ProjectAsset.project_id == project_id).order_by(ProjectAsset.created_at.desc())
        ).all()
        return {"success": True, "assets": [_dump(_asset_read(asset)) for asset in assets]}


@registry.tool(
    "describe_project_asset",
    "Describe one Designer project asset and return the safe URL for HTML.",
    {
        "type": "object",
        "properties": {"asset_id": {"type": "string"}},
        "required": ["asset_id"],
        "additionalProperties": False,
    },
)
def describe_project_asset(args: dict[str, Any]) -> dict[str, Any]:
    init_app_db()
    asset_id = _require_string(args, "asset_id")
    with Session(engine) as session:
        asset = session.get(ProjectAsset, asset_id)
        if not asset:
            raise ToolError("Asset not found", code="not_found")
        return {"success": True, "asset": _dump(_asset_read(asset))}


@registry.tool(
    "list_content",
    "List Designer content for a project.",
    {
        "type": "object",
        "properties": {
            "project_id": {"type": "string"},
            "type": {"type": "string", "enum": ["image", "presentation", "animation", "doc"]},
        },
        "required": ["project_id"],
        "additionalProperties": False,
    },
)
def list_content(args: dict[str, Any]) -> dict[str, Any]:
    init_app_db()
    project_id = _require_string(args, "project_id")
    content_type = args.get("type") if isinstance(args.get("type"), str) else None
    with Session(engine) as session:
        _project_or_error(session, project_id)
        rows = session.exec(
            select(Content).where(Content.project_id == project_id).order_by(Content.updated_at.desc())
        ).all()
        contents = [row for row in rows if content_type is None or row.type == content_type]
        return {"success": True, "contents": [_dump(_content_read(session, row)) for row in contents]}


@registry.tool(
    "create_content",
    "Create Designer HTML content with editable parameters.",
    {
        "type": "object",
        "properties": {
            "project_id": {"type": "string"},
            "type": {"type": "string", "enum": ["image", "presentation", "animation", "doc"]},
            "title": {"type": "string"},
            "html": {"type": "string"},
            "css": {"type": "string"},
            "js": {"type": ["string", "null"]},
            "width": {"type": "number"},
            "height": {"type": "number"},
            "settings": {"type": "object"},
            "parameters": {"type": "array"},
            "slides": {"type": "array"},
        },
        "required": ["project_id", "type", "title"],
        "additionalProperties": False,
    },
)
def create_content(args: dict[str, Any]) -> dict[str, Any]:
    init_app_db()
    project_id = _require_string(args, "project_id")
    payload = ContentWrite(**{key: value for key, value in args.items() if key != "project_id"})
    with Session(engine) as session:
        _project_or_error(session, project_id)
        content = Content(
            project_id=project_id,
            type=payload.type,
            title=payload.title.strip(),
            width=payload.width or _default_size(payload.type)[0],
            height=payload.height or _default_size(payload.type)[1],
            html=payload.html,
            css=payload.css,
            js=payload.js,
            settings_json=dump_json_value(payload.settings),
        )
        session.add(content)
        session.commit()
        session.refresh(content)
        _replace_parameters(session, content.id, payload.parameters)
        if payload.type == "presentation":
            slides = payload.slides or [
                ContentSlideWrite(
                    title="Slide 1",
                    html=payload.html,
                    css=None,
                    js=None,
                    settings={},
                    parameters=[],
                    position=0,
                )
            ]
            for position, slide_payload in enumerate(slides):
                slide_payload.position = position
                _create_slide(session, content, slide_payload)
        session.commit()
        return {"success": True, "content": _dump(_content_read(session, content))}


@registry.tool(
    "update_content_html",
    "Update Designer content HTML, CSS, JS, title, or settings.",
    {
        "type": "object",
        "properties": {
            "content_id": {"type": "string"},
            "title": {"type": "string"},
            "html": {"type": "string"},
            "css": {"type": "string"},
            "js": {"type": ["string", "null"]},
            "width": {"type": "number"},
            "height": {"type": "number"},
            "settings": {"type": "object"},
        },
        "required": ["content_id"],
        "additionalProperties": False,
    },
)
def update_content_html(args: dict[str, Any]) -> dict[str, Any]:
    init_app_db()
    content_id = _require_string(args, "content_id")
    payload = ContentPatch(**{key: value for key, value in args.items() if key != "content_id"})
    with Session(engine) as session:
        content = _content_or_error(session, content_id)
        if payload.title is not None:
            content.title = payload.title.strip()
        if payload.width is not None:
            content.width = payload.width
        if payload.height is not None:
            content.height = payload.height
        if payload.html is not None:
            content.html = payload.html
        if payload.css is not None:
            content.css = payload.css
        if "js" in args:
            content.js = payload.js
        if payload.settings is not None:
            content.settings_json = dump_json_value(payload.settings)
        content.updated_at = utcnow()
        session.add(content)
        session.commit()
        session.refresh(content)
        return {"success": True, "content": _dump(_content_read(session, content))}


@registry.tool(
    "update_content_parameters",
    "Replace Designer content parameters.",
    {
        "type": "object",
        "properties": {
            "content_id": {"type": "string"},
            "parameters": {"type": "array"},
        },
        "required": ["content_id", "parameters"],
        "additionalProperties": False,
    },
)
def update_content_parameters(args: dict[str, Any]) -> dict[str, Any]:
    init_app_db()
    content_id = _require_string(args, "content_id")
    payload = ContentPatch(parameters=args.get("parameters"))
    with Session(engine) as session:
        content = _content_or_error(session, content_id)
        _replace_parameters(session, content.id, payload.parameters or [])
        content.updated_at = utcnow()
        session.add(content)
        session.commit()
        session.refresh(content)
        return {"success": True, "content": _dump(_content_read(session, content))}


@registry.tool(
    "list_slides",
    "List slides for one Designer presentation content item.",
    {
        "type": "object",
        "properties": {
            "content_id": {"type": "string"},
            "include_archived": {"type": "boolean"},
        },
        "required": ["content_id"],
        "additionalProperties": False,
    },
)
def list_slides(args: dict[str, Any]) -> dict[str, Any]:
    init_app_db()
    content_id = _require_string(args, "content_id")
    include_archived = args.get("include_archived") is True
    with Session(engine) as session:
        _content_or_error(session, content_id)
        statement = (
            select(ContentSlide)
            .where(ContentSlide.content_id == content_id)
            .order_by(ContentSlide.position, ContentSlide.created_at)
        )
        if not include_archived:
            statement = statement.where(ContentSlide.archived_at == None)  # noqa: E711
        slides = session.exec(statement).all()
        return {"success": True, "slides": [_dump(_slide_read(session, slide)) for slide in slides]}


@registry.tool(
    "create_slide",
    "Create one slide in a Designer presentation.",
    {
        "type": "object",
        "properties": {
            "content_id": {"type": "string"},
            "title": {"type": "string"},
            "html": {"type": "string"},
            "css": {"type": ["string", "null"]},
            "js": {"type": ["string", "null"]},
            "settings": {"type": "object"},
            "parameters": {"type": "array"},
            "position": {"type": "number"},
        },
        "required": ["content_id", "title"],
        "additionalProperties": False,
    },
)
def create_slide(args: dict[str, Any]) -> dict[str, Any]:
    init_app_db()
    content_id = _require_string(args, "content_id")
    payload = ContentSlideWrite(**{key: value for key, value in args.items() if key != "content_id"})
    with Session(engine) as session:
        content = _content_or_error(session, content_id)
        if content.type != "presentation":
            raise ToolError("Slides are only available for presentations", code="invalid_input")
        slide = _create_slide(session, content, payload)
        return {"success": True, "slide": _dump(_slide_read(session, slide))}


@registry.tool(
    "update_slide_html",
    "Update one Designer presentation slide HTML, CSS, JS, title, or settings.",
    {
        "type": "object",
        "properties": {
            "slide_id": {"type": "string"},
            "title": {"type": "string"},
            "html": {"type": "string"},
            "css": {"type": ["string", "null"]},
            "js": {"type": ["string", "null"]},
            "settings": {"type": "object"},
        },
        "required": ["slide_id"],
        "additionalProperties": False,
    },
)
def update_slide_html(args: dict[str, Any]) -> dict[str, Any]:
    init_app_db()
    slide_id = _require_string(args, "slide_id")
    payload = ContentSlidePatch(**{key: value for key, value in args.items() if key != "slide_id"})
    with Session(engine) as session:
        slide = _slide_or_error(session, slide_id)
        if payload.title is not None:
            slide.title = payload.title.strip() or slide.title
        if payload.html is not None:
            slide.html = payload.html
        if "css" in args:
            slide.css = payload.css
        if "js" in args:
            slide.js = payload.js
        if payload.settings is not None:
            slide.settings_json = dump_json_value(payload.settings)
        slide.updated_at = utcnow()
        session.add(slide)
        session.commit()
        session.refresh(slide)
        return {"success": True, "slide": _dump(_slide_read(session, slide))}


@registry.tool(
    "update_slide_parameters",
    "Replace parameters for one Designer presentation slide.",
    {
        "type": "object",
        "properties": {
            "slide_id": {"type": "string"},
            "parameters": {"type": "array"},
        },
        "required": ["slide_id", "parameters"],
        "additionalProperties": False,
    },
)
def update_slide_parameters(args: dict[str, Any]) -> dict[str, Any]:
    init_app_db()
    slide_id = _require_string(args, "slide_id")
    payload = ContentSlidePatch(parameters=args.get("parameters"))
    with Session(engine) as session:
        slide = _slide_or_error(session, slide_id)
        _replace_parameters(session, slide.content_id, payload.parameters or [], slide_id=slide.id)
        slide.updated_at = utcnow()
        session.add(slide)
        session.commit()
        session.refresh(slide)
        return {"success": True, "slide": _dump(_slide_read(session, slide))}


@registry.tool(
    "reorder_slides",
    "Set the slide order for a Designer presentation.",
    {
        "type": "object",
        "properties": {
            "content_id": {"type": "string"},
            "slide_ids": {"type": "array", "items": {"type": "string"}},
        },
        "required": ["content_id", "slide_ids"],
        "additionalProperties": False,
    },
)
def reorder_slides(args: dict[str, Any]) -> dict[str, Any]:
    init_app_db()
    content_id = _require_string(args, "content_id")
    slide_ids = args.get("slide_ids")
    if not isinstance(slide_ids, list) or not all(isinstance(item, str) for item in slide_ids):
        raise ToolError("slide_ids must be a list of strings", code="invalid_input")
    with Session(engine) as session:
        _content_or_error(session, content_id)
        slides = session.exec(select(ContentSlide).where(ContentSlide.content_id == content_id)).all()
        by_id = {slide.id: slide for slide in slides}
        if set(slide_ids) != set(by_id):
            raise ToolError("slide_ids must match the presentation slides", code="invalid_input")
        for position, slide_id in enumerate(slide_ids):
            slide = by_id[slide_id]
            slide.position = position
            slide.updated_at = utcnow()
            session.add(slide)
        session.commit()
        ordered = session.exec(
            select(ContentSlide).where(ContentSlide.content_id == content_id).order_by(ContentSlide.position)
        ).all()
        return {"success": True, "slides": [_dump(_slide_read(session, slide)) for slide in ordered]}


@registry.tool(
    "archive_slide",
    "Archive one Designer presentation slide so it is hidden from normal preview and export.",
    {
        "type": "object",
        "properties": {"slide_id": {"type": "string"}},
        "required": ["slide_id"],
        "additionalProperties": False,
    },
)
def archive_slide(args: dict[str, Any]) -> dict[str, Any]:
    init_app_db()
    slide_id = _require_string(args, "slide_id")
    with Session(engine) as session:
        slide = _slide_or_error(session, slide_id)
        slide.archived_at = utcnow()
        slide.updated_at = utcnow()
        session.add(slide)
        session.commit()
        session.refresh(slide)
        return {"success": True, "slide": _dump(_slide_read(session, slide))}


@registry.tool(
    "list_templates",
    "List reusable Designer templates for a project.",
    {
        "type": "object",
        "properties": {
            "project_id": {"type": "string"},
            "type": {"type": "string", "enum": ["image", "presentation", "animation", "doc"]},
        },
        "required": ["project_id"],
        "additionalProperties": False,
    },
)
def list_templates(args: dict[str, Any]) -> dict[str, Any]:
    init_app_db()
    project_id = _require_string(args, "project_id")
    template_type = args.get("type") if isinstance(args.get("type"), str) else None
    with Session(engine) as session:
        _project_or_error(session, project_id)
        rows = session.exec(
            select(Template).where(Template.project_id == project_id).order_by(Template.position, Template.updated_at.desc())
        ).all()
        templates = [row for row in rows if template_type is None or row.type == template_type]
        return {"success": True, "templates": [_dump(_template_read(session, row)) for row in templates]}


@registry.tool(
    "get_template",
    "Get one reusable Designer template with all details.",
    {
        "type": "object",
        "properties": {"template_id": {"type": "string"}},
        "required": ["template_id"],
        "additionalProperties": False,
    },
)
def get_template(args: dict[str, Any]) -> dict[str, Any]:
    init_app_db()
    template_id = _require_string(args, "template_id")
    with Session(engine) as session:
        template = session.get(Template, template_id)
        if not template:
            raise ToolError("Template not found", code="not_found")
        return {"success": True, "template": _dump(_template_read(session, template))}


@registry.tool(
    "create_template",
    "Create a reusable Designer template.",
    {
        "type": "object",
        "properties": {
            "project_id": {"type": "string"},
            "type": {"type": "string", "enum": ["image", "presentation", "animation", "doc"]},
            "name": {"type": "string"},
            "description": {"type": ["string", "null"]},
            "position": {"type": "number"},
            "details": {"type": "array"},
        },
        "required": ["project_id", "type", "name"],
        "additionalProperties": False,
    },
)
def create_template(args: dict[str, Any]) -> dict[str, Any]:
    init_app_db()
    project_id = _require_string(args, "project_id")
    payload = TemplateWrite(**{key: value for key, value in args.items() if key != "project_id"})
    with Session(engine) as session:
        _project_or_error(session, project_id)
        template = Template(
            project_id=project_id,
            type=payload.type,
            name=payload.name.strip(),
            description=payload.description,
            position=payload.position,
        )
        session.add(template)
        session.commit()
        session.refresh(template)
        for position, detail_payload in enumerate(payload.details):
            detail = TemplateDetail(
                template_id=template.id,
                name=detail_payload.name.strip(),
                description=detail_payload.description,
                width=detail_payload.width,
                height=detail_payload.height,
                html=detail_payload.html,
                css=detail_payload.css,
                js=detail_payload.js,
                settings_json=dump_json_value(detail_payload.settings),
                parameters_json=dump_json_value([parameter.model_dump() for parameter in detail_payload.parameters]),
                position=position,
            )
            session.add(detail)
        session.commit()
        session.refresh(template)
        return {"success": True, "template": _dump(_template_read(session, template))}


@registry.tool(
    "update_template",
    "Update reusable Designer template metadata.",
    {
        "type": "object",
        "properties": {
            "template_id": {"type": "string"},
            "type": {"type": "string", "enum": ["image", "presentation", "animation", "doc"]},
            "name": {"type": "string"},
            "description": {"type": ["string", "null"]},
            "position": {"type": "number"},
        },
        "required": ["template_id"],
        "additionalProperties": False,
    },
)
def update_template(args: dict[str, Any]) -> dict[str, Any]:
    init_app_db()
    template_id = _require_string(args, "template_id")
    payload = TemplatePatch(**{key: value for key, value in args.items() if key != "template_id"})
    with Session(engine) as session:
        template = session.get(Template, template_id)
        if not template:
            raise ToolError("Template not found", code="not_found")
        if payload.type is not None:
            template.type = payload.type
        if payload.name is not None:
            template.name = payload.name.strip()
        if "description" in args:
            template.description = payload.description
        if payload.position is not None:
            template.position = payload.position
        template.updated_at = utcnow()
        session.add(template)
        session.commit()
        session.refresh(template)
        return {"success": True, "template": _dump(_template_read(session, template))}


@registry.tool(
    "delete_template",
    "Delete one reusable Designer template.",
    {
        "type": "object",
        "properties": {"template_id": {"type": "string"}},
        "required": ["template_id"],
        "additionalProperties": False,
    },
)
def delete_template(args: dict[str, Any]) -> dict[str, Any]:
    init_app_db()
    template_id = _require_string(args, "template_id")
    with Session(engine) as session:
        template = session.get(Template, template_id)
        if not template:
            raise ToolError("Template not found", code="not_found")
        details = session.exec(select(TemplateDetail).where(TemplateDetail.template_id == template.id)).all()
        for detail in details:
            session.delete(detail)
        session.flush()
        session.delete(template)
        session.commit()
        return {"success": True}


@registry.tool(
    "create_template_detail",
    "Create one reusable Designer template detail.",
    {
        "type": "object",
        "properties": {
            "template_id": {"type": "string"},
            "name": {"type": "string"},
            "description": {"type": ["string", "null"]},
            "width": {"type": "number"},
            "height": {"type": "number"},
            "html": {"type": "string"},
            "css": {"type": "string"},
            "js": {"type": ["string", "null"]},
            "settings": {"type": "object"},
            "parameters": {"type": "array"},
            "position": {"type": "number"},
        },
        "required": ["template_id", "name"],
        "additionalProperties": False,
    },
)
def create_template_detail(args: dict[str, Any]) -> dict[str, Any]:
    init_app_db()
    template_id = _require_string(args, "template_id")
    payload = TemplateDetailWrite(**{key: value for key, value in args.items() if key != "template_id"})
    with Session(engine) as session:
        template = session.get(Template, template_id)
        if not template:
            raise ToolError("Template not found", code="not_found")
        detail = TemplateDetail(
            template_id=template_id,
            name=payload.name.strip(),
            description=payload.description,
            width=payload.width,
            height=payload.height,
            html=payload.html,
            css=payload.css,
            js=payload.js,
            settings_json=dump_json_value(payload.settings),
            parameters_json=dump_json_value([parameter.model_dump() for parameter in payload.parameters]),
            position=payload.position,
        )
        session.add(detail)
        template.updated_at = utcnow()
        session.add(template)
        session.commit()
        session.refresh(detail)
        return {"success": True, "detail": _dump(_template_detail_read(detail))}


@registry.tool(
    "update_template_detail",
    "Update one reusable Designer template detail.",
    {
        "type": "object",
        "properties": {
            "detail_id": {"type": "string"},
            "name": {"type": "string"},
            "description": {"type": ["string", "null"]},
            "width": {"type": "number"},
            "height": {"type": "number"},
            "html": {"type": "string"},
            "css": {"type": "string"},
            "js": {"type": ["string", "null"]},
            "settings": {"type": "object"},
            "parameters": {"type": "array"},
            "position": {"type": "number"},
        },
        "required": ["detail_id"],
        "additionalProperties": False,
    },
)
def update_template_detail(args: dict[str, Any]) -> dict[str, Any]:
    init_app_db()
    detail_id = _require_string(args, "detail_id")
    payload = TemplateDetailPatch(**{key: value for key, value in args.items() if key != "detail_id"})
    with Session(engine) as session:
        detail = session.get(TemplateDetail, detail_id)
        if not detail:
            raise ToolError("Template detail not found", code="not_found")
        if payload.name is not None:
            detail.name = payload.name.strip()
        if "description" in args:
            detail.description = payload.description
        if payload.width is not None:
            detail.width = payload.width
        if payload.height is not None:
            detail.height = payload.height
        if payload.html is not None:
            detail.html = payload.html
        if payload.css is not None:
            detail.css = payload.css
        if "js" in args:
            detail.js = payload.js
        if payload.settings is not None:
            detail.settings_json = dump_json_value(payload.settings)
        if payload.parameters is not None:
            detail.parameters_json = dump_json_value([parameter.model_dump() for parameter in payload.parameters])
        if payload.position is not None:
            detail.position = payload.position
        detail.updated_at = utcnow()
        session.add(detail)
        session.commit()
        session.refresh(detail)
        return {"success": True, "detail": _dump(_template_detail_read(detail))}


@registry.tool(
    "delete_template_detail",
    "Delete one reusable Designer template detail.",
    {
        "type": "object",
        "properties": {"detail_id": {"type": "string"}},
        "required": ["detail_id"],
        "additionalProperties": False,
    },
)
def delete_template_detail(args: dict[str, Any]) -> dict[str, Any]:
    init_app_db()
    detail_id = _require_string(args, "detail_id")
    with Session(engine) as session:
        detail = session.get(TemplateDetail, detail_id)
        if not detail:
            raise ToolError("Template detail not found", code="not_found")
        session.delete(detail)
        session.commit()
        return {"success": True}


@registry.tool(
    "get_content",
    "Get one Designer content item with HTML, CSS, JS, parameters, and safe asset reference guidance.",
    {
        "type": "object",
        "properties": {"content_id": {"type": "string"}},
        "required": ["content_id"],
        "additionalProperties": False,
    },
)
def get_content(args: dict[str, Any]) -> dict[str, Any]:
    init_app_db()
    content_id = _require_string(args, "content_id")
    with Session(engine) as session:
        content = _content_or_error(session, content_id)
        assets = session.exec(
            select(ProjectAsset).where(ProjectAsset.project_id == content.project_id).order_by(ProjectAsset.created_at.desc())
        ).all()
        return {
            "success": True,
            "content": _dump(_content_read(session, content)),
            "assets": [_dump(_asset_read(asset)) for asset in assets],
            "tokenSyntax": {
                "parameter": "{{parameter:name}}",
                "asset": "{{asset:asset_id}}",
            },
        }


if __name__ == "__main__":
    main(registry, server_name="designer")
