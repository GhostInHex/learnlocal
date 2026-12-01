"""app/services/repositories/live.py — LiveClassRepository over live_classes + chunks/translations/notes/participants, class_notes, confusion_pulses."""

from __future__ import annotations

import uuid

from datetime import datetime, timedelta
from typing import Any

from app.services.repositories.base import _get_db, _row_to_dict


class LiveClassRepository:
    @staticmethod
    async def close_stale_live_classes() -> int:
        """Mark any live_classes still 'active' or 'paused' as 'ended'.

        Called once at server startup — if the process was killed mid-session the DB
        rows are left open, which makes students see phantom active sessions.
        Returns the number of rows closed.
        """
        now = datetime.utcnow().isoformat() + "Z"
        async with _get_db() as db:
            cursor = await db.execute(
                "UPDATE live_classes SET status='ended', ended_at=? "
                "WHERE status IN ('active','paused')",
                (now,),
            )
            await db.commit()
            return cursor.rowcount

    @staticmethod
    async def list_student_class_notes(
        student_id: str, limit: int = 20
    ) -> list[dict[str, Any]]:
        async with _get_db() as db:
            cursor = await db.execute(
                """
                SELECT id, student_id, session_id, notes_text, notes_language, subject
                FROM class_notes
                WHERE student_id = ? OR student_id IS NULL
                ORDER BY rowid DESC
                LIMIT ?
                """,
                (student_id, limit),
            )
            rows = await cursor.fetchall()
        return [_row_to_dict(r) for r in rows]

    @staticmethod
    async def is_live_class_participant(session_id: str, student_id: str) -> bool:
        async with _get_db() as db:
            cursor = await db.execute(
                "SELECT 1 FROM live_class_participants WHERE session_id = ? AND student_id = ? AND left_at IS NULL",
                (session_id, student_id),
            )
            row = await cursor.fetchone()
        return row is not None

    @staticmethod
    async def record_confusion_pulse(
        session_id: str,
        student_id: str,
        cooldown_seconds: int = 30,
    ) -> dict[str, Any]:
        now_dt = datetime.utcnow()
        now = now_dt.isoformat()
        cutoff = (now_dt - timedelta(seconds=cooldown_seconds)).isoformat()
        async with _get_db() as db:
            cur = await db.execute(
                "SELECT id, created_at FROM confusion_pulses WHERE session_id = ? AND student_id = ? AND created_at >= ? ORDER BY created_at DESC LIMIT 1",
                (session_id, student_id, cutoff),
            )
            recent = await cur.fetchone()
            if recent:
                return {
                    "id": recent["id"],
                    "session_id": session_id,
                    "student_id": student_id,
                    "created_at": recent["created_at"],
                    "rate_limited": True,
                }
            pulse_id = str(uuid.uuid4())
            await db.execute(
                "INSERT INTO confusion_pulses (id, session_id, student_id, created_at) VALUES (?, ?, ?, ?)",
                (pulse_id, session_id, student_id, now),
            )
            await db.commit()
        return {
            "id": pulse_id,
            "session_id": session_id,
            "student_id": student_id,
            "created_at": now,
            "rate_limited": False,
        }

    @staticmethod
    async def get_recent_live_class_chunks(
        session_id: str, limit: int = 3
    ) -> list[dict[str, Any]]:
        async with _get_db() as db:
            cursor = await db.execute(
                "SELECT chunk_index, source_text FROM live_class_chunks WHERE session_id = ? ORDER BY chunk_index DESC LIMIT ?",
                (session_id, limit),
            )
            rows = await cursor.fetchall()
        return [_row_to_dict(r) for r in rows]

    @staticmethod
    async def upsert_live_class_chunk(
        session_id: str,
        chunk_index: int,
        source_text: str,
        detected_language: str,
        created_at: str,
    ) -> list[str]:
        async with _get_db() as db:
            await db.execute(
                "INSERT OR REPLACE INTO live_class_chunks (session_id, chunk_index, source_text, detected_language, created_at) "
                "VALUES (?, ?, ?, ?, ?)",
                (session_id, chunk_index, source_text, detected_language, created_at),
            )
            cur_langs = await db.execute(
                "SELECT DISTINCT target_language FROM live_class_participants WHERE session_id = ? AND left_at IS NULL",
                (session_id,),
            )
            langs = [r["target_language"] for r in await cur_langs.fetchall()]
            await db.commit()
        return langs

    @staticmethod
    async def get_confusion_stats(
        session_id: str, window_seconds: int = 120
    ) -> dict[str, Any]:
        cutoff = (datetime.utcnow() - timedelta(seconds=window_seconds)).isoformat()
        async with _get_db() as db:
            cursor = await db.execute(
                """
                SELECT COUNT(DISTINCT student_id) AS confused_students,
                       COUNT(*) AS pulse_count
                FROM confusion_pulses
                WHERE session_id = ? AND created_at >= ?
                """,
                (session_id, cutoff),
            )
            row = await cursor.fetchone()
            p_cur = await db.execute(
                "SELECT COUNT(*) AS total FROM live_class_participants WHERE session_id = ? AND left_at IS NULL",
                (session_id,),
            )
            p_row = await p_cur.fetchone()
        confused = int(row["confused_students"] if row else 0)
        pulses = int(row["pulse_count"] if row else 0)
        participants = max(1, int(p_row["total"] if p_row else 0))
        ratio = round(min(1.0, confused / participants), 2)
        return {
            "session_id": session_id,
            "confused_students": confused,
            "pulse_count": pulses,
            "active_participants": int(p_row["total"] if p_row else 0),
            "confusion_ratio": ratio,
            "window_seconds": window_seconds,
        }
