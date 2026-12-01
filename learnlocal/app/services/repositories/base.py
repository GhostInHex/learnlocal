"""app/services/repositories/base.py — shared DB connection and helpers."""

from __future__ import annotations

import aiosqlite
import bcrypt
import re

from app.core.config import settings
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

def _row_to_dict(row: aiosqlite.Row) -> dict[str, Any]:
    """Convert an aiosqlite Row to a plain dict."""
    return dict(row)


def _mastery_level(mastery: float) -> str:
    """Return mastery level label from a 0–1 mastery score."""
    if mastery >= 0.75:
        return "advanced"
    if mastery >= 0.40:
        return "intermediate"
    return "beginner"


@asynccontextmanager
async def _get_db() -> AsyncGenerator[aiosqlite.Connection, None]:
    """Async context manager that opens, configures, and closes a DB connection."""
    async with aiosqlite.connect(settings.DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        await db.execute("PRAGMA journal_mode=WAL;")
        await db.execute("PRAGMA foreign_keys=ON;")
        await db.execute("PRAGMA synchronous=NORMAL;")
        await db.execute("PRAGMA cache_size=-32000;")
        await db.execute("PRAGMA temp_store=MEMORY;")
        await db.execute("PRAGMA mmap_size=134217728;")
        yield db


def _hash_secret(secret: str) -> str:
    """Hash a teacher password or student PIN with bcrypt."""
    return bcrypt.hashpw(secret.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def _parse_db_datetime_utc(value: str | None) -> datetime | None:
    """Parse SQLite ISO timestamps as naive UTC datetimes for safe comparisons."""
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(str(value))
    except (TypeError, ValueError):
        return None
    if parsed.tzinfo is not None:
        return parsed.astimezone(UTC).replace(tzinfo=None)
    return parsed


def _username_from_name(name: str, student_id: str) -> str:
    stem = re.sub(r"[^a-z0-9]+", "_", (name or "student").lower()).strip("_")
    stem = stem or "student"
    return f"{stem}_{student_id[:4].lower()}"


async def _student_username_exists(
    conn: aiosqlite.Connection, username: str, exclude_id: str | None = None
) -> bool:
    if exclude_id:
        cursor = await conn.execute(
            "SELECT 1 FROM students WHERE lower(username) = lower(?) AND id != ? LIMIT 1",
            (username, exclude_id),
        )
    else:
        cursor = await conn.execute(
            "SELECT 1 FROM students WHERE lower(username) = lower(?) LIMIT 1",
            (username,),
        )
    return await cursor.fetchone() is not None


async def _unique_student_username(
    conn: aiosqlite.Connection, name: str, student_id: str
) -> str:
    base = _username_from_name(name, student_id)
    candidate = base
    suffix = 2
    while await _student_username_exists(conn, candidate, exclude_id=student_id):
        candidate = f"{base}_{suffix}"
        suffix += 1
    return candidate


def _backup_path() -> Path:
    db_path = Path(settings.DB_PATH)
    backup_dir = db_path.parent if db_path.parent != Path("") else Path("data")
    backup_dir.mkdir(parents=True, exist_ok=True)
    return (
        backup_dir
        / f"student_backup_{datetime.utcnow().strftime('%Y%m%d_%H%M%S')}.json"
    )
