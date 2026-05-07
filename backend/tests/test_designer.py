from __future__ import annotations

import os
from uuid import uuid4

os.environ.setdefault("DATABASE_URL", "sqlite:///./data/designer.test.sqlite")
os.environ.setdefault("DESIGNER_DATA_ROOT", "./data/test-storage")

from fastapi.testclient import TestClient

from app.database_ext import init_app_db
from app.main import app
from app.mcp_server import (
    add_project_note,
    archive_slide,
    create_content,
    create_project,
    create_slide,
    get_content,
    get_project,
    list_slides,
    list_project_assets,
    list_project_conversations,
    update_slide_parameters,
    update_content_parameters,
)

init_app_db()
client = TestClient(app)


def test_project_note_content_parameter_roundtrip() -> None:
    project_response = client.post(
        "/api/projects",
        json={"name": "Launch visuals", "description": "Social and deck concepts"},
    )
    assert project_response.status_code == 200
    project = project_response.json()

    note_response = client.post(
        f"/api/projects/{project['id']}/notes",
        json={"text": "Use a crisp editorial direction.", "source": "agent"},
    )
    assert note_response.status_code == 200

    content_response = client.post(
        f"/api/projects/{project['id']}/contents",
        json={
            "type": "image",
            "title": "Poster",
            "html": "<main><h1>{{parameter:title}}</h1></main>",
            "css": "main { width: 1200px; height: 800px; }",
            "settings": {"width": 1200, "height": 800},
            "parameters": [{"name": "title", "type": "text", "value": "Designer"}],
        },
    )
    assert content_response.status_code == 200
    content = content_response.json()
    assert content["parameters"][0]["value"] == "Designer"

    patch_response = client.patch(
        f"/api/contents/{content['id']}",
        json={
            "parameters": [
                {"name": "title", "type": "text", "value": "Updated"},
                {"name": "accent", "type": "color", "value": "#0f766e"},
            ]
        },
    )
    assert patch_response.status_code == 200
    patched = patch_response.json()
    assert [parameter["name"] for parameter in patched["parameters"]] == ["title", "accent"]

    detail_response = client.get(f"/api/projects/{project['id']}")
    assert detail_response.status_code == 200
    detail = detail_response.json()
    assert len(detail["notes"]) == 1
    assert len(detail["contents"]) == 1


def test_multiple_project_conversations() -> None:
    project = client.post("/api/projects", json={"name": "Conversation project"}).json()
    first_id = f"conv-{uuid4()}"
    second_id = f"conv-{uuid4()}"
    first = client.post(
        f"/api/projects/{project['id']}/conversations",
        json={
            "conversation_id": first_id,
            "agent_id": "designer-project-agent",
            "title": "Brief",
            "is_primary": True,
        },
    )
    second = client.post(
        f"/api/projects/{project['id']}/conversations",
        json={
            "conversation_id": second_id,
            "agent_id": "designer-project-agent",
            "title": "Export",
            "is_primary": False,
        },
    )
    assert first.status_code == 200
    assert second.status_code == 200
    detail = client.get(f"/api/projects/{project['id']}").json()
    assert {conversation["conversation_id"] for conversation in detail["conversations"]} == {first_id, second_id}


def test_asset_upload_and_path_safety() -> None:
    project = client.post("/api/projects", json={"name": "Asset project"}).json()
    response = client.post(
        f"/api/projects/{project['id']}/assets",
        files={"file": ("sample.png", b"not really a png", "image/png")},
    )
    assert response.status_code == 200
    asset = response.json()
    assert asset["kind"] == "image"
    assert asset["url"] == f"/api/assets/{asset['id']}/file"

    file_response = client.get(asset["url"])
    assert file_response.status_code == 200
    assert file_response.content == b"not really a png"


def test_mcp_project_content_and_asset_tools() -> None:
    project_result = create_project({"name": "MCP project", "description": None})
    project_id = project_result["project"]["id"]
    note_result = add_project_note(
        {"project_id": project_id, "text": "Remember this direction.", "source": "test"}
    )
    assert note_result["success"] is True

    content_result = create_content(
        {
            "project_id": project_id,
            "type": "presentation",
            "title": "Deck",
            "html": "<h1>{{parameter:headline}}</h1>",
            "css": ".designer-stage { aspect-ratio: 16 / 9; }",
            "settings": {"format": "16:9"},
            "parameters": [{"name": "headline", "type": "text", "value": "Hello"}],
        }
    )
    content_id = content_result["content"]["id"]
    assert content_result["content"]["width"] == 1920
    assert content_result["content"]["height"] == 1080
    assert len(content_result["content"]["slides"]) == 1
    updated = update_content_parameters(
        {
            "content_id": content_id,
            "parameters": [{"name": "headline", "type": "text", "value": "Updated"}],
        }
    )
    assert updated["content"]["parameters"][0]["value"] == "Updated"

    project_detail = get_project({"project_id": project_id})
    assert len(project_detail["notes"]) == 1
    assert len(project_detail["contents"]) == 1
    assert list_project_conversations({"project_id": project_id})["conversations"] == []
    assert list_project_assets({"project_id": project_id})["assets"] == []
    assert get_content({"content_id": content_id})["tokenSyntax"]["asset"] == "{{asset:asset_id}}"


def test_presentation_slides_parameters_and_archive() -> None:
    project = client.post("/api/projects", json={"name": "Deck project"}).json()
    content_response = client.post(
        f"/api/projects/{project['id']}/contents",
        json={
            "type": "presentation",
            "title": "Launch deck",
            "html": "<h1>{{parameter:title}}</h1>",
            "css": ".designer-stage { background: white; }",
            "parameters": [{"name": "title", "type": "text", "value": "Global"}],
        },
    )
    assert content_response.status_code == 200
    content = content_response.json()
    assert content["width"] == 1920
    assert content["height"] == 1080
    assert len(content["slides"]) == 1

    slide_response = client.post(
        f"/api/contents/{content['id']}/slides",
        json={
            "title": "Second",
            "html": "<h2>{{parameter:title}}</h2>",
            "parameters": [{"name": "title", "type": "text", "value": "Slide override"}],
        },
    )
    assert slide_response.status_code == 200
    slide = slide_response.json()
    assert slide["parameters"][0]["scope"] == "slide"

    patch_response = client.patch(
        f"/api/slides/{slide['id']}/parameters",
        json=[{"name": "title", "type": "text", "value": "Updated slide"}],
    )
    assert patch_response.status_code == 200
    assert patch_response.json()["parameters"][0]["value"] == "Updated slide"

    archive_response = client.post(f"/api/slides/{slide['id']}/archive")
    assert archive_response.status_code == 200
    visible = client.get(f"/api/contents/{content['id']}/slides").json()
    assert {item["id"] for item in visible} == {content["slides"][0]["id"]}
    all_slides = client.get(f"/api/contents/{content['id']}/slides?include_archived=true").json()
    assert len(all_slides) == 2

    delete_response = client.delete(f"/api/contents/{content['id']}")
    assert delete_response.status_code == 200
    assert client.get(f"/api/contents/{content['id']}").status_code == 404


def test_mcp_slide_tools() -> None:
    project_result = create_project({"name": "MCP deck", "description": None})
    project_id = project_result["project"]["id"]
    content_result = create_content(
        {
            "project_id": project_id,
            "type": "presentation",
            "title": "MCP deck",
            "html": "<h1>{{parameter:title}}</h1>",
            "css": "",
            "parameters": [{"name": "title", "type": "text", "value": "Global"}],
        }
    )
    content_id = content_result["content"]["id"]
    slide_result = create_slide(
        {
            "content_id": content_id,
            "title": "MCP slide",
            "html": "<h2>{{parameter:title}}</h2>",
            "parameters": [{"name": "title", "type": "text", "value": "Slide"}],
        }
    )
    slide_id = slide_result["slide"]["id"]
    updated = update_slide_parameters(
        {
            "slide_id": slide_id,
            "parameters": [{"name": "title", "type": "text", "value": "Updated"}],
        }
    )
    assert updated["slide"]["parameters"][0]["value"] == "Updated"
    assert len(list_slides({"content_id": content_id})["slides"]) == 2
    archive_slide({"slide_id": slide_id})
    assert len(list_slides({"content_id": content_id})["slides"]) == 1
    assert len(list_slides({"content_id": content_id, "include_archived": True})["slides"]) == 2
