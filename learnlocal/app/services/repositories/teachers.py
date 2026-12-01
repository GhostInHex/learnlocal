"""app/services/repositories/teachers.py — TeacherRepository over teachers, teacher_sessions, teacher_settings."""

from __future__ import annotations

import uuid

from datetime import datetime
from typing import Any

from app.services.repositories.base import _get_db, _row_to_dict


class TeacherRepository:
    @staticmethod
    async def count_teachers() -> int:
        async with _get_db() as db:
            cursor = await db.execute(
                "SELECT COUNT(*) AS n FROM teachers WHERE is_active = 1"
            )
            row = await cursor.fetchone()
        return int(row["n"] if row else 0)

    @staticmethod
    async def create_teacher(
        username: str,
        password_hash: str,
        display_name: str,
        is_admin: bool = False,
        initial_password: str | None = None,
        created_by: str | None = None,
        email: str | None = None,
    ) -> dict[str, Any]:
        teacher_id = str(uuid.uuid4())
        now = datetime.utcnow().isoformat()
        async with _get_db() as db:
            await db.execute(
                """
                INSERT INTO teachers (
                    id, username, password_hash, display_name, email, is_admin,
                    original_password_hash, initial_password, created_by, created_at, is_active
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
                """,
                (
                    teacher_id,
                    username.strip().lower(),
                    password_hash,
                    display_name.strip() or username.strip(),
                    (email or "").strip().lower() or None,
                    1 if is_admin else 0,
                    password_hash,
                    initial_password,
                    created_by,
                    now,
                ),
            )
            await db.commit()
            cursor = await db.execute("SELECT * FROM teachers WHERE id = ?", (teacher_id,))
            row = await cursor.fetchone()
        return _row_to_dict(row)

    @staticmethod
    async def get_teacher_by_username(username: str) -> dict[str, Any] | None:
        async with _get_db() as db:
            cursor = await db.execute(
                "SELECT * FROM teachers WHERE lower(username) = lower(?) AND is_active = 1",
                (username.strip(),),
            )
            row = await cursor.fetchone()
        return _row_to_dict(row) if row else None

    @staticmethod
    async def get_teacher_by_id(teacher_id: str) -> dict[str, Any] | None:
        async with _get_db() as db:
            cursor = await db.execute(
                "SELECT * FROM teachers WHERE id = ? AND is_active = 1",
                (teacher_id,),
            )
            row = await cursor.fetchone()
        return _row_to_dict(row) if row else None

    @staticmethod
    async def list_teachers(include_inactive: bool = True) -> list[dict[str, Any]]:
        async with _get_db() as db:
            if include_inactive:
                cursor = await db.execute(
                    "SELECT * FROM teachers ORDER BY is_active DESC, created_at ASC"
                )
            else:
                cursor = await db.execute(
                    "SELECT * FROM teachers WHERE is_active = 1 ORDER BY created_at ASC"
                )
            rows = await cursor.fetchall()
        return [_row_to_dict(r) for r in rows]

    @staticmethod
    async def update_teacher_profile(
        teacher_id: str,
        display_name: str | None = None,
        is_admin: bool | None = None,
    ) -> dict[str, Any] | None:
        updates: dict[str, Any] = {}
        if display_name is not None:
            updates["display_name"] = display_name.strip()
        if is_admin is not None:
            updates["is_admin"] = 1 if is_admin else 0
        if not updates:
            return await TeacherRepository.get_teacher_by_id(teacher_id)

        set_clause = ", ".join(f"{key} = ?" for key in updates)
        values = list(updates.values()) + [teacher_id]
        async with _get_db() as db:
            await db.execute(f"UPDATE teachers SET {set_clause} WHERE id = ?", values)
            await db.commit()
            cursor = await db.execute("SELECT * FROM teachers WHERE id = ?", (teacher_id,))
            row = await cursor.fetchone()
        return _row_to_dict(row) if row else None

    @staticmethod
    async def update_teacher_password(
        teacher_id: str,
        password_hash: str,
        initial_password: str | None = None,
    ) -> None:
        async with _get_db() as db:
            if initial_password is None:
                await db.execute(
                    "UPDATE teachers SET password_hash = ? WHERE id = ?",
                    (password_hash, teacher_id),
                )
            else:
                await db.execute(
                    "UPDATE teachers SET password_hash = ?, initial_password = ?, original_password_hash = ? WHERE id = ?",
                    (password_hash, initial_password, password_hash, teacher_id),
                )
            await db.commit()

    @staticmethod
    async def set_teacher_last_login(teacher_id: str) -> None:
        async with _get_db() as db:
            await db.execute(
                "UPDATE teachers SET last_login = ? WHERE id = ?",
                (datetime.utcnow().isoformat() + "Z", teacher_id),
            )
            await db.commit()

    @staticmethod
    async def count_active_admins() -> int:
        async with _get_db() as db:
            cursor = await db.execute(
                "SELECT COUNT(*) AS n FROM teachers WHERE is_active = 1 AND is_admin = 1"
            )
            row = await cursor.fetchone()
        return int(row["n"] if row else 0)

    @staticmethod
    async def soft_delete_teacher(teacher_id: str) -> None:
        async with _get_db() as db:
            await db.execute(
                "UPDATE teachers SET is_active = 0 WHERE id = ?", (teacher_id,)
            )
            await db.execute(
                "DELETE FROM teacher_sessions WHERE teacher_id = ?", (teacher_id,)
            )
            await db.commit()

    @staticmethod
    async def purge_expired_sessions() -> int:
        """Delete all expired teacher sessions. Returns the number of rows deleted."""
        now = datetime.utcnow().isoformat() + "Z"
        async with _get_db() as db:
            cursor = await db.execute(
                "DELETE FROM teacher_sessions WHERE expires_at <= ?", (now,)
            )
            await db.commit()
            return cursor.rowcount

    @staticmethod
    async def create_teacher_session(
        token: str, teacher_id: str, expires_at: datetime
    ) -> None:
        async with _get_db() as db:
            await db.execute(
                """
                INSERT INTO teacher_sessions (token, teacher_id, created_at, expires_at)
                VALUES (?, ?, ?, ?)
                """,
                (
                    token,
                    teacher_id,
                    datetime.utcnow().isoformat() + "Z",
                    expires_at.isoformat() + "Z",
                ),
            )
            await db.commit()

    @staticmethod
    async def delete_teacher_session(token: str) -> None:
        async with _get_db() as db:
            await db.execute("DELETE FROM teacher_sessions WHERE token = ?", (token,))
            await db.commit()

    @staticmethod
    async def invalidate_teacher_sessions(
        teacher_id: str, keep_token: str | None = None
    ) -> None:
        async with _get_db() as db:
            if keep_token:
                await db.execute(
                    "DELETE FROM teacher_sessions WHERE teacher_id = ? AND token != ?",
                    (teacher_id, keep_token),
                )
            else:
                await db.execute(
                    "DELETE FROM teacher_sessions WHERE teacher_id = ?", (teacher_id,)
                )
            await db.commit()

    @staticmethod
    async def get_teacher_by_session(token: str) -> dict[str, Any] | None:
        now = datetime.utcnow().isoformat() + "Z"
        async with _get_db() as db:
            cursor = await db.execute(
                """
                SELECT t.*
                FROM teacher_sessions s
                JOIN teachers t ON t.id = s.teacher_id
                WHERE s.token = ? AND s.expires_at > ? AND t.is_active = 1
                """,
                (token, now),
            )
            row = await cursor.fetchone()
        return _row_to_dict(row) if row else None

    @staticmethod
    async def get_teacher_settings() -> dict[str, str]:
        async with _get_db() as db:
            cursor = await db.execute("SELECT key, value FROM teacher_settings")
            rows = await cursor.fetchall()
        return {r["key"]: r["value"] for r in rows}

    @staticmethod
    async def update_teacher_setting(key: str, value: str) -> None:
        now = datetime.utcnow().isoformat()
        async with _get_db() as db:
            await db.execute(
                "INSERT OR REPLACE INTO teacher_settings (key, value, updated_at) VALUES (?, ?, ?)",
                (key, value, now),
            )
            await db.commit()
