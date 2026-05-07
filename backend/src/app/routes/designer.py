from __future__ import annotations

import shutil
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select

from app.database import get_session
from app.models import (
    Content,
    ContentSlide,
    Parameter,
    Project,
    ProjectAsset,
    ProjectConversation,
    ProjectNote,
    utcnow,
)
from app.schemas import (
    ContentPatch,
    ContentRead,
    ContentSlidePatch,
    ContentSlideRead,
    ContentSlideWrite,
    ContentWrite,
    ParameterWrite,
    ParameterRead,
    ProjectAssetRead,
    ProjectConversationRead,
    ProjectConversationWrite,
    ProjectDetail,
    ProjectNoteRead,
    ProjectNoteWrite,
    ProjectRead,
    ProjectWrite,
    ReorderWrite,
    SlideReorderWrite,
    dump_json_value,
    parse_json_text,
)
from app.storage import relative_asset_path, safe_asset_path

router = APIRouter(prefix="/api", tags=["designer"])


def _asset_kind(mime_type: str, filename: str) -> str:
    lower = mime_type.lower()
    suffix = Path(filename).suffix.lower()
    if lower.startswith("image/"):
        return "image"
    if lower.startswith("video/"):
        return "video"
    if lower.startswith("audio/"):
        return "audio"
    if lower in {"font/woff", "font/woff2"} or suffix in {".woff", ".woff2", ".ttf", ".otf"}:
        return "font"
    return "file"


def _project_or_404(session: Session, project_id: str) -> Project:
    project = session.get(Project, project_id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    return project


def _content_or_404(session: Session, content_id: str) -> Content:
    content = session.get(Content, content_id)
    if not content:
        raise HTTPException(status_code=404, detail="Content not found")
    return content


def _slide_or_404(session: Session, slide_id: str) -> ContentSlide:
    slide = session.get(ContentSlide, slide_id)
    if not slide:
        raise HTTPException(status_code=404, detail="Slide not found")
    return slide


def _parameter_read(parameter: Parameter) -> ParameterRead:
    return ParameterRead(
        id=parameter.id,
        content_id=parameter.content_id,
        slide_id=parameter.slide_id,
        scope=parameter.scope,  # type: ignore[arg-type]
        name=parameter.name,
        type=parameter.type,  # type: ignore[arg-type]
        value=parse_json_text(parameter.value_json, None),
        config=parse_json_text(parameter.config_json, None),
        position=parameter.position,
    )


def _parameter_rows(session: Session, content_id: str, slide_id: str | None) -> list[Parameter]:
    statement = (
        select(Parameter)
        .where(Parameter.content_id == content_id)
        .order_by(Parameter.position, Parameter.name)
    )
    if slide_id is None:
        statement = statement.where(Parameter.slide_id == None)  # noqa: E711
    else:
        statement = statement.where(Parameter.slide_id == slide_id)
    return session.exec(statement).all()


def _slide_read(session: Session, slide: ContentSlide) -> ContentSlideRead:
    return ContentSlideRead(
        id=slide.id,
        content_id=slide.content_id,
        title=slide.title,
        position=slide.position,
        html=slide.html,
        css=slide.css,
        js=slide.js,
        settings=parse_json_text(slide.settings_json, {}),
        parameters=[_parameter_read(parameter) for parameter in _parameter_rows(session, slide.content_id, slide.id)],
        archived_at=slide.archived_at,
        created_at=slide.created_at,
        updated_at=slide.updated_at,
    )


def _content_read(session: Session, content: Content, *, include_archived_slides: bool = False) -> ContentRead:
    slides_statement = (
        select(ContentSlide)
        .where(ContentSlide.content_id == content.id)
        .order_by(ContentSlide.position, ContentSlide.created_at)
    )
    if not include_archived_slides:
        slides_statement = slides_statement.where(ContentSlide.archived_at == None)  # noqa: E711
    slides = session.exec(slides_statement).all()
    return ContentRead(
        id=content.id,
        project_id=content.project_id,
        type=content.type,  # type: ignore[arg-type]
        title=content.title,
        position=content.position,
        width=content.width,
        height=content.height,
        html=content.html,
        css=content.css,
        js=content.js,
        settings=parse_json_text(content.settings_json, {}),
        parameters=[_parameter_read(parameter) for parameter in _parameter_rows(session, content.id, None)],
        slides=[_slide_read(session, slide) for slide in slides],
        archived_at=content.archived_at,
        created_at=content.created_at,
        updated_at=content.updated_at,
    )


def _note_read(note: ProjectNote) -> ProjectNoteRead:
    return ProjectNoteRead(
        id=note.id,
        project_id=note.project_id,
        text=note.text,
        source=note.source,
        created_at=note.created_at,
        updated_at=note.updated_at,
    )


def _conversation_read(conversation: ProjectConversation) -> ProjectConversationRead:
    return ProjectConversationRead(
        id=conversation.id,
        project_id=conversation.project_id,
        conversation_id=conversation.conversation_id,
        agent_id=conversation.agent_id,
        title=conversation.title,
        is_primary=conversation.is_primary,
        created_at=conversation.created_at,
    )


def _asset_read(asset: ProjectAsset) -> ProjectAssetRead:
    return ProjectAssetRead(
        id=asset.id,
        project_id=asset.project_id,
        name=asset.name,
        kind=asset.kind,  # type: ignore[arg-type]
        mime_type=asset.mime_type,
        size_bytes=asset.size_bytes,
        url=f"/api/assets/{asset.id}/file",
        notes=asset.notes,
        alt_text=asset.alt_text,
        created_at=asset.created_at,
    )


def _project_read(project: Project) -> ProjectRead:
    return ProjectRead(
        id=project.id,
        name=project.name,
        description=project.description,
        position=project.position,
        created_at=project.created_at,
        updated_at=project.updated_at,
    )


def _replace_parameters(
    session: Session,
    content_id: str,
    parameters: list,
    *,
    slide_id: str | None = None,
) -> None:
    statement = select(Parameter).where(Parameter.content_id == content_id)
    if slide_id is None:
        statement = statement.where(Parameter.slide_id == None)  # noqa: E711
    else:
        statement = statement.where(Parameter.slide_id == slide_id)
    existing = session.exec(statement).all()
    for parameter in existing:
        session.delete(parameter)
    for position, payload in enumerate(parameters):
        session.add(
            Parameter(
                content_id=content_id,
                slide_id=slide_id,
                scope="slide" if slide_id else "global",
                name=payload.name.strip(),
                type=payload.type,
                value_json=dump_json_value(payload.value),
                config_json=dump_json_value(payload.config) if payload.config is not None else None,
                position=position,
            )
        )


def _default_size(content_type: str) -> tuple[int, int]:
    if content_type == "presentation":
        return 1920, 1080
    return 1200, 800


def _create_slide(session: Session, content: Content, payload: ContentSlideWrite) -> ContentSlide:
    slide = ContentSlide(
        content_id=content.id,
        title=payload.title.strip() or "Slide",
        position=payload.position,
        html=payload.html,
        css=payload.css,
        js=payload.js,
        settings_json=dump_json_value(payload.settings),
    )
    session.add(slide)
    session.commit()
    session.refresh(slide)
    _replace_parameters(session, content.id, payload.parameters, slide_id=slide.id)
    session.commit()
    session.refresh(slide)
    return slide


@router.get("/projects", response_model=list[ProjectRead])
def list_projects(session: Session = Depends(get_session)) -> list[ProjectRead]:
    rows = session.exec(select(Project).order_by(Project.position, Project.updated_at.desc())).all()
    return [_project_read(project) for project in rows]


@router.post("/projects", response_model=ProjectRead)
def create_project(payload: ProjectWrite, session: Session = Depends(get_session)) -> ProjectRead:
    existing_count = len(session.exec(select(Project)).all())
    project = Project(name=payload.name.strip(), description=payload.description, position=existing_count)
    session.add(project)
    session.commit()
    session.refresh(project)
    return _project_read(project)


@router.patch("/projects/reorder", response_model=list[ProjectRead])
def reorder_projects(payload: ReorderWrite, session: Session = Depends(get_session)) -> list[ProjectRead]:
    projects = session.exec(select(Project)).all()
    by_id = {project.id: project for project in projects}
    if set(payload.ids) != set(by_id):
        raise HTTPException(status_code=400, detail="Project ids must match existing projects")
    for position, project_id in enumerate(payload.ids):
        project = by_id[project_id]
        project.position = position
        project.updated_at = utcnow()
        session.add(project)
    session.commit()
    ordered = session.exec(select(Project).order_by(Project.position, Project.updated_at.desc())).all()
    return [_project_read(project) for project in ordered]


@router.get("/projects/{project_id}", response_model=ProjectDetail)
def get_project(project_id: str, session: Session = Depends(get_session)) -> ProjectDetail:
    project = _project_or_404(session, project_id)
    notes = session.exec(
        select(ProjectNote).where(ProjectNote.project_id == project_id).order_by(ProjectNote.created_at.desc())
    ).all()
    conversations = session.exec(
        select(ProjectConversation)
        .where(ProjectConversation.project_id == project_id)
        .order_by(ProjectConversation.is_primary.desc(), ProjectConversation.created_at.desc())
    ).all()
    assets = session.exec(
        select(ProjectAsset).where(ProjectAsset.project_id == project_id).order_by(ProjectAsset.created_at.desc())
    ).all()
    contents = session.exec(select(Content).where(Content.project_id == project_id).order_by(Content.position, Content.updated_at.desc())).all()
    return ProjectDetail(
        **_project_read(project).model_dump(),
        notes=[_note_read(note) for note in notes],
        conversations=[_conversation_read(conversation) for conversation in conversations],
        assets=[_asset_read(asset) for asset in assets],
        contents=[_content_read(session, content) for content in contents],
    )


@router.patch("/projects/{project_id}", response_model=ProjectRead)
def update_project(project_id: str, payload: ProjectWrite, session: Session = Depends(get_session)) -> ProjectRead:
    project = _project_or_404(session, project_id)
    project.name = payload.name.strip()
    project.description = payload.description
    project.updated_at = utcnow()
    session.add(project)
    session.commit()
    session.refresh(project)
    return _project_read(project)


@router.delete("/projects/{project_id}")
def delete_project(project_id: str, session: Session = Depends(get_session)) -> dict[str, bool]:
    project = _project_or_404(session, project_id)
    contents = session.exec(select(Content).where(Content.project_id == project_id)).all()
    content_ids = [content.id for content in contents]
    if content_ids:
        parameters = session.exec(select(Parameter).where(Parameter.content_id.in_(content_ids))).all()
        slides = session.exec(select(ContentSlide).where(ContentSlide.content_id.in_(content_ids))).all()
        for parameter in parameters:
            session.delete(parameter)
        session.flush()
        for slide in slides:
            session.delete(slide)
        session.flush()
        for content in contents:
            session.delete(content)
    notes = session.exec(select(ProjectNote).where(ProjectNote.project_id == project_id)).all()
    conversations = session.exec(select(ProjectConversation).where(ProjectConversation.project_id == project_id)).all()
    assets = session.exec(select(ProjectAsset).where(ProjectAsset.project_id == project_id)).all()
    for note in notes:
        session.delete(note)
    for conversation in conversations:
        session.delete(conversation)
    for asset in assets:
        path = safe_asset_path(asset.storage_path)
        if path.exists():
            path.unlink()
        session.delete(asset)
    session.delete(project)
    session.commit()
    return {"success": True}


@router.post("/projects/{project_id}/notes", response_model=ProjectNoteRead)
def add_note(project_id: str, payload: ProjectNoteWrite, session: Session = Depends(get_session)) -> ProjectNoteRead:
    _project_or_404(session, project_id)
    note = ProjectNote(project_id=project_id, text=payload.text.strip(), source=payload.source)
    session.add(note)
    session.commit()
    session.refresh(note)
    return _note_read(note)


@router.post("/projects/{project_id}/conversations", response_model=ProjectConversationRead)
def add_conversation(
    project_id: str,
    payload: ProjectConversationWrite,
    session: Session = Depends(get_session),
) -> ProjectConversationRead:
    _project_or_404(session, project_id)
    if payload.is_primary:
        existing_primary = session.exec(
            select(ProjectConversation).where(ProjectConversation.project_id == project_id)
        ).all()
        for conversation in existing_primary:
            conversation.is_primary = False
            session.add(conversation)
    conversation = ProjectConversation(
        project_id=project_id,
        conversation_id=payload.conversation_id.strip(),
        agent_id=payload.agent_id.strip(),
        title=payload.title.strip(),
        is_primary=payload.is_primary,
    )
    session.add(conversation)
    try:
        session.commit()
    except IntegrityError as exc:
        session.rollback()
        raise HTTPException(status_code=409, detail="Conversation already linked") from exc
    session.refresh(conversation)
    return _conversation_read(conversation)


@router.post("/projects/{project_id}/assets", response_model=ProjectAssetRead)
def upload_asset(
    project_id: str,
    file: UploadFile = File(...),
    session: Session = Depends(get_session),
) -> ProjectAssetRead:
    _project_or_404(session, project_id)
    asset = ProjectAsset(
        project_id=project_id,
        name=file.filename or "asset",
        kind=_asset_kind(file.content_type or "application/octet-stream", file.filename or ""),
        mime_type=file.content_type or "application/octet-stream",
        size_bytes=0,
        storage_path=f"{project_id}/pending",
    )
    session.add(asset)
    session.commit()
    session.refresh(asset)

    relative_path = relative_asset_path(project_id, asset.id, asset.name)
    target = safe_asset_path(relative_path)
    target.parent.mkdir(parents=True, exist_ok=True)
    with target.open("wb") as output:
        shutil.copyfileobj(file.file, output)
    asset.storage_path = relative_path
    asset.size_bytes = target.stat().st_size
    session.add(asset)
    session.commit()
    session.refresh(asset)
    return _asset_read(asset)


@router.get("/assets/{asset_id}/file")
def get_asset_file(asset_id: str, session: Session = Depends(get_session)) -> FileResponse:
    asset = session.get(ProjectAsset, asset_id)
    if not asset:
        raise HTTPException(status_code=404, detail="Asset not found")
    path = safe_asset_path(asset.storage_path)
    if not path.exists():
        raise HTTPException(status_code=404, detail="Asset file not found")
    return FileResponse(path, media_type=asset.mime_type, filename=asset.name)


@router.post("/projects/{project_id}/contents", response_model=ContentRead)
def create_content(project_id: str, payload: ContentWrite, session: Session = Depends(get_session)) -> ContentRead:
    _project_or_404(session, project_id)
    default_width, default_height = _default_size(payload.type)
    content = Content(
        project_id=project_id,
        type=payload.type,
        title=payload.title.strip(),
        position=len(session.exec(select(Content).where(Content.project_id == project_id)).all()),
        width=payload.width or default_width,
        height=payload.height or default_height,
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
    return _content_read(session, content)


@router.patch("/projects/{project_id}/contents/reorder", response_model=list[ContentRead])
def reorder_contents(
    project_id: str,
    payload: ReorderWrite,
    session: Session = Depends(get_session),
) -> list[ContentRead]:
    _project_or_404(session, project_id)
    contents = session.exec(select(Content).where(Content.project_id == project_id)).all()
    by_id = {content.id: content for content in contents}
    if not set(payload.ids).issubset(set(by_id)):
        raise HTTPException(status_code=400, detail="Content ids must belong to the project")
    for position, content_id in enumerate(payload.ids):
        content = by_id[content_id]
        content.position = position
        content.updated_at = utcnow()
        session.add(content)
    session.commit()
    ordered = session.exec(
        select(Content).where(Content.project_id == project_id).order_by(Content.position, Content.updated_at.desc())
    ).all()
    return [_content_read(session, content) for content in ordered]


@router.get("/contents/{content_id}", response_model=ContentRead)
def get_content(content_id: str, session: Session = Depends(get_session)) -> ContentRead:
    return _content_read(session, _content_or_404(session, content_id))


@router.patch("/contents/{content_id}", response_model=ContentRead)
def update_content(content_id: str, payload: ContentPatch, session: Session = Depends(get_session)) -> ContentRead:
    content = _content_or_404(session, content_id)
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
    if payload.js is not None:
        content.js = payload.js
    if payload.settings is not None:
        content.settings_json = dump_json_value(payload.settings)
    content.updated_at = utcnow()
    session.add(content)
    if payload.parameters is not None:
        _replace_parameters(session, content.id, payload.parameters)
    session.commit()
    session.refresh(content)
    return _content_read(session, content)


@router.post("/contents/{content_id}/archive", response_model=ContentRead)
def archive_content(content_id: str, session: Session = Depends(get_session)) -> ContentRead:
    content = _content_or_404(session, content_id)
    content.archived_at = utcnow()
    content.updated_at = utcnow()
    session.add(content)
    session.commit()
    session.refresh(content)
    return _content_read(session, content)


@router.post("/contents/{content_id}/unarchive", response_model=ContentRead)
def unarchive_content(content_id: str, session: Session = Depends(get_session)) -> ContentRead:
    content = _content_or_404(session, content_id)
    content.archived_at = None
    content.updated_at = utcnow()
    session.add(content)
    session.commit()
    session.refresh(content)
    return _content_read(session, content)


@router.delete("/contents/{content_id}")
def delete_content(content_id: str, session: Session = Depends(get_session)) -> dict[str, bool]:
    content = _content_or_404(session, content_id)
    slides = session.exec(select(ContentSlide).where(ContentSlide.content_id == content.id)).all()
    parameters = session.exec(select(Parameter).where(Parameter.content_id == content.id)).all()
    for parameter in parameters:
        session.delete(parameter)
    session.flush()
    for slide in slides:
        session.delete(slide)
    session.flush()
    session.delete(content)
    session.commit()
    return {"success": True}


@router.get("/contents/{content_id}/slides", response_model=list[ContentSlideRead])
def list_slides(
    content_id: str,
    include_archived: bool = False,
    session: Session = Depends(get_session),
) -> list[ContentSlideRead]:
    _content_or_404(session, content_id)
    statement = (
        select(ContentSlide)
        .where(ContentSlide.content_id == content_id)
        .order_by(ContentSlide.position, ContentSlide.created_at)
    )
    if not include_archived:
        statement = statement.where(ContentSlide.archived_at == None)  # noqa: E711
    slides = session.exec(statement).all()
    return [_slide_read(session, slide) for slide in slides]


@router.post("/contents/{content_id}/slides", response_model=ContentSlideRead)
def create_slide(
    content_id: str,
    payload: ContentSlideWrite,
    session: Session = Depends(get_session),
) -> ContentSlideRead:
    content = _content_or_404(session, content_id)
    if content.type != "presentation":
        raise HTTPException(status_code=400, detail="Slides are only available for presentations")
    if payload.position == 0:
        existing_count = len(session.exec(select(ContentSlide).where(ContentSlide.content_id == content_id)).all())
        payload.position = existing_count
    slide = _create_slide(session, content, payload)
    return _slide_read(session, slide)


@router.patch("/slides/{slide_id}", response_model=ContentSlideRead)
def update_slide(
    slide_id: str,
    payload: ContentSlidePatch,
    session: Session = Depends(get_session),
) -> ContentSlideRead:
    slide = _slide_or_404(session, slide_id)
    if payload.title is not None:
        slide.title = payload.title.strip() or slide.title
    if payload.html is not None:
        slide.html = payload.html
    if "css" in payload.model_fields_set:
        slide.css = payload.css
    if "js" in payload.model_fields_set:
        slide.js = payload.js
    if payload.settings is not None:
        slide.settings_json = dump_json_value(payload.settings)
    if payload.position is not None:
        slide.position = payload.position
    slide.updated_at = utcnow()
    session.add(slide)
    if payload.parameters is not None:
        _replace_parameters(session, slide.content_id, payload.parameters, slide_id=slide.id)
    session.commit()
    session.refresh(slide)
    return _slide_read(session, slide)


@router.patch("/slides/{slide_id}/parameters", response_model=ContentSlideRead)
def update_slide_parameters(
    slide_id: str,
    payload: list[ParameterWrite],
    session: Session = Depends(get_session),
) -> ContentSlideRead:
    slide = _slide_or_404(session, slide_id)
    _replace_parameters(session, slide.content_id, payload, slide_id=slide.id)
    slide.updated_at = utcnow()
    session.add(slide)
    session.commit()
    session.refresh(slide)
    return _slide_read(session, slide)


@router.patch("/contents/{content_id}/slides/reorder", response_model=list[ContentSlideRead])
def reorder_slides(
    content_id: str,
    payload: SlideReorderWrite,
    session: Session = Depends(get_session),
) -> list[ContentSlideRead]:
    _content_or_404(session, content_id)
    slides = session.exec(select(ContentSlide).where(ContentSlide.content_id == content_id)).all()
    by_id = {slide.id: slide for slide in slides}
    if set(payload.slide_ids) != set(by_id):
        raise HTTPException(status_code=400, detail="Slide ids must match the presentation slides")
    for position, slide_id in enumerate(payload.slide_ids):
        slide = by_id[slide_id]
        slide.position = position
        slide.updated_at = utcnow()
        session.add(slide)
    session.commit()
    ordered = session.exec(
        select(ContentSlide).where(ContentSlide.content_id == content_id).order_by(ContentSlide.position)
    ).all()
    return [_slide_read(session, slide) for slide in ordered]


@router.post("/slides/{slide_id}/archive", response_model=ContentSlideRead)
def archive_slide(slide_id: str, session: Session = Depends(get_session)) -> ContentSlideRead:
    slide = _slide_or_404(session, slide_id)
    slide.archived_at = utcnow()
    slide.updated_at = utcnow()
    session.add(slide)
    session.commit()
    session.refresh(slide)
    return _slide_read(session, slide)


@router.post("/slides/{slide_id}/unarchive", response_model=ContentSlideRead)
def unarchive_slide(slide_id: str, session: Session = Depends(get_session)) -> ContentSlideRead:
    slide = _slide_or_404(session, slide_id)
    slide.archived_at = None
    slide.updated_at = utcnow()
    session.add(slide)
    session.commit()
    session.refresh(slide)
    return _slide_read(session, slide)


@router.delete("/slides/{slide_id}")
def delete_slide(slide_id: str, session: Session = Depends(get_session)) -> dict[str, bool]:
    slide = _slide_or_404(session, slide_id)
    parameters = session.exec(select(Parameter).where(Parameter.slide_id == slide.id)).all()
    for parameter in parameters:
        session.delete(parameter)
    session.flush()
    session.delete(slide)
    session.commit()
    return {"success": True}
