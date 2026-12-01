"""app/services/repositories/sessions.py — ChatSessionRepository over sessions, messages."""

from __future__ import annotations

import uuid

from datetime import datetime
from loguru import logger
from typing import Any

from app.services.repositories.base import _get_db, _row_to_dict


class ChatSessionRepository:
    @staticmethod
    async def create_session(student_id: str) -> dict[str, Any]:
        """Create a new learning session for a student and return it as a dict."""
        session_id = str(uuid.uuid4())
        now = datetime.utcnow().isoformat()
        async with _get_db() as db:
            await db.execute(
                """
                INSERT INTO sessions (id, student_id, started_at)
                VALUES (?, ?, ?)
                """,
                (session_id, student_id, now),
            )
            await db.commit()
            cursor = await db.execute("SELECT * FROM sessions WHERE id = ?", (session_id,))
            row = await cursor.fetchone()
        logger.info("Created session id={} student_id={}", session_id, student_id)
        return _row_to_dict(row)

    @staticmethod
    async def end_session(session_id: str) -> None:
        """Mark a session as ended by recording the current timestamp."""
        now = datetime.utcnow().isoformat()
        async with _get_db() as db:
            await db.execute(
                "UPDATE sessions SET ended_at = ? WHERE id = ?",
                (now, session_id),
            )
            await db.commit()

    @staticmethod
    async def increment_message_count(session_id: str) -> None:
        """Atomically increment the message_count field of a session."""
        async with _get_db() as db:
            await db.execute(
                "UPDATE sessions SET message_count = message_count + 1 WHERE id = ?",
                (session_id,),
            )
            await db.commit()

    @staticmethod
    async def add_message(
        session_id: str,
        role: str,
        content: str | None,
        tool_name: str | None = None,
    ) -> dict[str, Any]:
        """Persist one chat message for a tutoring session."""
        message_id = str(uuid.uuid4())
        now = datetime.utcnow().isoformat()
        async with _get_db() as db:
            await db.execute(
                """
                INSERT INTO messages (id, session_id, role, content, tool_name, timestamp)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (message_id, session_id, role, content or "", tool_name, now),
            )
            await db.commit()
        return {
            "id": message_id,
            "session_id": session_id,
            "role": role,
            "content": content or "",
            "tool_name": tool_name,
            "timestamp": now,
        }

    @staticmethod
    async def get_session_messages(session_id: str) -> list[dict[str, Any]]:
        """Return all saved messages for one tutoring session in display order."""
        async with _get_db() as db:
            cursor = await db.execute(
                """
                SELECT id, session_id, role, content, tool_name, timestamp
                FROM messages
                WHERE session_id = ?
                ORDER BY timestamp ASC, id ASC
                """,
                (session_id,),
            )
            rows = await cursor.fetchall()
        return [_row_to_dict(r) for r in rows]

    @staticmethod
    async def get_student_chat_sessions(student_id: str) -> list[dict[str, Any]]:
        """Return saved AI Tutor sessions for one student, newest first."""
        async with _get_db() as db:
            cursor = await db.execute(
                """
                SELECT
                    s.id,
                    s.student_id,
                    s.started_at,
                    s.ended_at,
                    s.message_count,
                    (
                        SELECT m.content
                        FROM messages m
                        WHERE m.session_id = s.id
                          AND m.role IN ('user', 'assistant')
                          AND trim(COALESCE(m.content, '')) != ''
                        ORDER BY m.timestamp DESC, m.id DESC
                        LIMIT 1
                    ) AS preview,
                    (
                        SELECT m.timestamp
                        FROM messages m
                        WHERE m.session_id = s.id
                        ORDER BY m.timestamp DESC, m.id DESC
                        LIMIT 1
                    ) AS last_message_at
                FROM sessions s
                WHERE s.student_id = ?
                  AND EXISTS (
                      SELECT 1
                      FROM messages m
                      WHERE m.session_id = s.id
                        AND m.role IN ('user', 'assistant')
                  )
                ORDER BY COALESCE(last_message_at, s.started_at) DESC
                LIMIT 30
                """,
                (student_id,),
            )
            rows = await cursor.fetchall()
        return [_row_to_dict(r) for r in rows]

    @staticmethod
    async def get_session_for_student(
        session_id: str, student_id: str
    ) -> dict[str, Any] | None:
        """Return a session only when it belongs to the given student."""
        async with _get_db() as db:
            cursor = await db.execute(
                "SELECT * FROM sessions WHERE id = ? AND student_id = ?",
                (session_id, student_id),
            )
            row = await cursor.fetchone()
        return _row_to_dict(row) if row else None
