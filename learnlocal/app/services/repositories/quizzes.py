"""app/services/repositories/quizzes.py — QuizRepository over quiz_results, topic_mastery."""

from __future__ import annotations

import uuid

from datetime import datetime
from loguru import logger
from typing import Any

from app.services.repositories.base import _get_db, _mastery_level, _row_to_dict


class QuizRepository:
    @staticmethod
    async def record_quiz_result(
        student_id: str,
        quiz_id: str | None = None,
        session_id: str | None = None,
        topic: str = "",
        question_text: str = "",
        student_answer: str = "",
        correct: bool = False,
        score: float = 0.0,
    ) -> dict[str, Any]:
        """Persist a single quiz answer and return the stored record as a dict."""
        result_id = str(uuid.uuid4())
        now = datetime.utcnow().isoformat()
        async with _get_db() as db:
            await db.execute(
                """
                INSERT INTO quiz_results
                    (id, student_id, quiz_id, session_id, topic, question_text, student_answer, correct, score, timestamp)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    result_id,
                    student_id,
                    quiz_id,
                    session_id,
                    topic,
                    question_text,
                    student_answer,
                    1 if correct else 0,
                    score,
                    now,
                ),
            )
            await db.commit()
            cursor = await db.execute(
                "SELECT * FROM quiz_results WHERE id = ?", (result_id,)
            )
            row = await cursor.fetchone()
        return _row_to_dict(row)

    @staticmethod
    async def update_mastery(
        student_id: str,
        topic: str,
        new_score: float,
    ) -> dict[str, Any]:
        """
        Update topic mastery using average score across completed topic quiz summaries.

        The incoming new_score is for the current completed quiz attempt and is
        combined with prior summary attempts for this topic.

        Returns: {"mastery": float, "level": str, "previous_level": str}
        """
        now = datetime.utcnow().isoformat()
        async with _get_db() as db:
            cursor = await db.execute(
                "SELECT mastery, level FROM topic_mastery WHERE student_id = ? AND topic = ?",
                (student_id, topic),
            )
            existing = await cursor.fetchone()

            if existing:
                old_mastery: float = existing["mastery"]
                previous_level: str = existing["level"]
            else:
                old_mastery = 0.0
                previous_level = "beginner"

            summary_cursor = await db.execute(
                """
                SELECT COUNT(*) AS cnt, COALESCE(SUM(score), 0.0) AS total
                FROM quiz_results
                WHERE student_id = ?
                  AND topic = ?
                  AND question_text LIKE '%:summary'
                """,
                (student_id, topic),
            )
            summary_row = await summary_cursor.fetchone()
            prior_count = int(summary_row["cnt"] or 0) if summary_row else 0
            prior_total = float(summary_row["total"] or 0.0) if summary_row else 0.0

            new_mastery = (prior_total + float(new_score)) / max(1, prior_count + 1)
            new_level = _mastery_level(new_mastery)

            if existing:
                await db.execute(
                    """
                    UPDATE topic_mastery
                    SET mastery = ?, level = ?, last_updated = ?
                    WHERE student_id = ? AND topic = ?
                    """,
                    (new_mastery, new_level, now, student_id, topic),
                )
            else:
                await db.execute(
                    """
                    INSERT INTO topic_mastery (student_id, topic, mastery, level, last_updated)
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    (student_id, topic, new_mastery, new_level, now),
                )

            await db.commit()

        logger.info(
            "Mastery update student={} topic={} {:.2f} → {:.2f} ({} → {})",
            student_id,
            topic,
            old_mastery,
            new_mastery,
            previous_level,
            new_level,
        )
        return {
            "mastery": round(new_mastery, 4),
            "level": new_level,
            "previous_level": previous_level,
        }

    @staticmethod
    async def get_topic_mastery(student_id: str, topic: str) -> float:
        """Return current mastery for a student's topic, or 0.0 if no record exists."""
        async with _get_db() as db:
            cursor = await db.execute(
                "SELECT mastery FROM topic_mastery WHERE student_id = ? AND topic = ?",
                (student_id, topic),
            )
            row = await cursor.fetchone()
        return float(row["mastery"]) if row else 0.0

    @staticmethod
    async def get_seen_question_ids(
        student_id: str,
        topic: str,
        question_ids: list[str],
    ) -> set[str]:
        """
        Return the subset of question_ids already attempted by this student for this topic.

        Used to reduce mastery inflation when the same activity is repeated.
        """
        unique_ids = [q.strip() for q in question_ids if q and q.strip()]
        if not unique_ids:
            return set()

        placeholders = ",".join("?" for _ in unique_ids)
        params: list[Any] = [student_id, topic, *unique_ids]
        sql = f"""
            SELECT DISTINCT question_text
            FROM quiz_results
            WHERE student_id = ?
              AND topic = ?
              AND question_text IN ({placeholders})
        """

        async with _get_db() as db:
            cursor = await db.execute(sql, params)
            rows = await cursor.fetchall()

        return {str(r["question_text"]) for r in rows}
