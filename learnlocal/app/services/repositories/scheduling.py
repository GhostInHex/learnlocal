"""app/services/repositories/scheduling.py — SchedulingRepository over scheduled_classes."""

from __future__ import annotations

import uuid

from datetime import datetime
from typing import Any

from app.services.repositories.base import _get_db, _row_to_dict


class SchedulingRepository:
    @staticmethod
    async def create_scheduled_class(
        title: str,
        subject: str | None,
        description: str | None,
        start_datetime: str,
        end_datetime: str,
        created_by: str | None = None,
    ) -> dict[str, Any]:
        class_id = str(uuid.uuid4())[:16].replace("-", "")
        now = datetime.utcnow().isoformat()
        async with _get_db() as db:
            await db.execute(
                """INSERT INTO scheduled_classes
                   (id, title, subject, description, start_datetime, end_datetime, created_by, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    class_id,
                    title,
                    subject,
                    description,
                    start_datetime,
                    end_datetime,
                    created_by,
                    now,
                ),
            )
            await db.commit()
            cursor = await db.execute(
                "SELECT * FROM scheduled_classes WHERE id = ?", (class_id,)
            )
            row = await cursor.fetchone()
        return _row_to_dict(row)

    @staticmethod
    async def get_all_scheduled_classes() -> list[dict[str, Any]]:
        async with _get_db() as db:
            cursor = await db.execute(
                "SELECT * FROM scheduled_classes ORDER BY start_datetime ASC"
            )
            rows = await cursor.fetchall()
        return [_row_to_dict(r) for r in rows]

    @staticmethod
    async def get_scheduled_class(class_id: str) -> dict[str, Any] | None:
        async with _get_db() as db:
            cursor = await db.execute(
                "SELECT * FROM scheduled_classes WHERE id = ?", (class_id,)
            )
            row = await cursor.fetchone()
        return _row_to_dict(row) if row else None

    @staticmethod
    async def update_scheduled_class(class_id: str, **kwargs: Any) -> dict[str, Any] | None:
        allowed = {"title", "subject", "description", "start_datetime", "end_datetime"}
        updates = {k: v for k, v in kwargs.items() if k in allowed}
        if not updates:
            return await SchedulingRepository.get_scheduled_class(class_id)
        set_clause = ", ".join(f"{k} = ?" for k in updates)
        values = list(updates.values()) + [class_id]
        async with _get_db() as db:
            await db.execute(
                f"UPDATE scheduled_classes SET {set_clause} WHERE id = ?", values
            )
            await db.commit()
            cursor = await db.execute(
                "SELECT * FROM scheduled_classes WHERE id = ?", (class_id,)
            )
            row = await cursor.fetchone()
        return _row_to_dict(row) if row else None

    @staticmethod
    async def delete_scheduled_class(class_id: str) -> None:
        async with _get_db() as db:
            await db.execute("DELETE FROM scheduled_classes WHERE id = ?", (class_id,))
            await db.commit()
