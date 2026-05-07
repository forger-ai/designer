from __future__ import annotations

import os
from pathlib import Path
from urllib.parse import unquote

from app.database import DATABASE_URL


def _database_file_path() -> Path:
    if not DATABASE_URL.startswith("sqlite:///"):
        return Path.cwd() / "data" / "designer.sqlite"
    raw = DATABASE_URL.removeprefix("sqlite:///")
    return Path(unquote(raw)).expanduser().resolve()


def app_data_root() -> Path:
    raw = os.getenv("DESIGNER_DATA_ROOT", "").strip()
    if raw:
        return Path(raw).expanduser().resolve()
    return _database_file_path().parent.resolve()


def assets_root() -> Path:
    root = app_data_root() / "assets"
    root.mkdir(parents=True, exist_ok=True)
    return root


def safe_asset_path(relative_path: str) -> Path:
    root = assets_root()
    target = (root / relative_path).resolve()
    if root != target and root not in target.parents:
        raise ValueError("Asset path escapes Designer private storage")
    return target


def relative_asset_path(project_id: str, asset_id: str, filename: str) -> str:
    suffix = Path(filename).suffix.lower()
    name = f"{asset_id}{suffix}" if suffix else asset_id
    return str(Path(project_id) / name)
