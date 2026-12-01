"""app/services/repositories/materials.py — MaterialsRepository over materials, teacher_quizzes."""

from __future__ import annotations

import uuid

from datetime import datetime
from typing import Any

from app.services.repositories.base import _get_db, _row_to_dict


class MaterialsRepository:
    @staticmethod
    async def create_material(
        title: str,
        subject: str | None,
        file_path: str,
        uploaded_by: str | None = None,
        student_id: str | None = None,
        target_language: str | None = None,
        source_language: str | None = None,
        detected_confidence: float | None = None,
        material_type: str | None = None,
        page_count: int | None = None,
        preview: str | None = None,
        translated_text: str | None = None,
        tutor_summary: str | None = None,
        faiss_indexed: bool = False,
    ) -> dict[str, Any]:
        """Insert a materials row and return it."""
        mat_id = str(uuid.uuid4())[:16].replace("-", "")
        now = datetime.utcnow().isoformat()
        async with _get_db() as db:
            await db.execute(
                """
                INSERT INTO materials (
                    id, title, subject, file_path, uploaded_by, student_id,
                    target_language, source_language, detected_confidence,
                    material_type, page_count, preview, translated_text,
                    tutor_summary, faiss_indexed, updated_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    mat_id,
                    title,
                    subject,
                    file_path,
                    uploaded_by,
                    student_id,
                    target_language,
                    source_language,
                    detected_confidence or 0,
                    material_type,
                    page_count or 1,
                    preview,
                    translated_text,
                    tutor_summary,
                    1 if faiss_indexed else 0,
                    now,
                ),
            )
            await db.commit()
            cursor = await db.execute("SELECT * FROM materials WHERE id = ?", (mat_id,))
            row = await cursor.fetchone()
        return _row_to_dict(row)

    @staticmethod
    async def get_material(material_id: str) -> dict[str, Any] | None:
        """Return a single material record by id (alias for get_material_by_id)."""
        return await MaterialsRepository.get_material_by_id(material_id)

    @staticmethod
    async def update_material_translation(
        material_id: str,
        translated_text: str,
        faiss_indexed: bool = True,
        target_language: str | None = None,
    ) -> None:
        """Persist the completed translation text and record whether vector indexing ran."""
        now = datetime.utcnow().isoformat()
        async with _get_db() as db:
            await db.execute(
                """
                UPDATE materials
                SET translated_text = ?,
                    faiss_indexed = ?,
                    target_language = COALESCE(?, target_language),
                    updated_at = ?
                WHERE id = ?
                """,
                (
                    translated_text,
                    1 if faiss_indexed else 0,
                    target_language,
                    now,
                    material_id,
                ),
            )
            await db.commit()

    @staticmethod
    async def update_material_tutor_summary(
        material_id: str,
        tutor_summary: str,
    ) -> None:
        """Persist the AI tutor overview generated for a Feature 1 material."""
        now = datetime.utcnow().isoformat()
        async with _get_db() as db:
            await db.execute(
                """
                UPDATE materials
                SET tutor_summary = ?, updated_at = ?
                WHERE id = ?
                """,
                (tutor_summary, now, material_id),
            )
            await db.commit()

    @staticmethod
    async def append_material_tutor_history(
        material_id: str,
        question: str,
        answer: str,
    ) -> None:
        """Append one persisted tutor Q&A pair for a Feature 1 material."""
        import json as _json

        now = datetime.utcnow().isoformat()
        async with _get_db() as db:
            cursor = await db.execute(
                "SELECT tutor_history FROM materials WHERE id = ?",
                (material_id,),
            )
            row = await cursor.fetchone()
            if row is None:
                return
            try:
                history = _json.loads(row["tutor_history"] or "[]")
                if not isinstance(history, list):
                    history = []
            except (_json.JSONDecodeError, TypeError):
                history = []
            history.extend(
                [
                    {"type": "question", "content": question},
                    {"type": "answer", "content": answer},
                ]
            )
            await db.execute(
                """
                UPDATE materials
                SET tutor_history = ?, updated_at = ?
                WHERE id = ?
                """,
                (_json.dumps(history, ensure_ascii=False), now, material_id),
            )
            await db.commit()

    @staticmethod
    async def get_all_materials(teacher_only: bool = False) -> list[dict[str, Any]]:
        """Return materials ordered by created_at desc. teacher_only=True filters to student_id IS NULL."""
        async with _get_db() as db:
            base_select = """
                SELECT m.*,
                       COALESCE(t.username, m.uploaded_by) AS uploaded_by_username,
                       t.display_name AS uploaded_by_display_name
                FROM materials m
                LEFT JOIN teachers t ON t.id = m.uploaded_by
            """
            if teacher_only:
                cursor = await db.execute(
                    base_select + " WHERE m.student_id IS NULL ORDER BY m.created_at DESC"
                )
            else:
                cursor = await db.execute(base_select + " ORDER BY m.created_at DESC")
            rows = await cursor.fetchall()
        return [_row_to_dict(r) for r in rows]

    @staticmethod
    async def create_teacher_quiz(
        title: str,
        subject: str | None,
        questions: list[dict],
        assigned_to: str = "all",
        created_by: str | None = None,
    ) -> dict[str, Any]:
        """Insert a teacher_quizzes row and return it."""
        import json as _json

        quiz_id = str(uuid.uuid4())[:16].replace("-", "")
        async with _get_db() as db:
            await db.execute(
                """INSERT INTO teacher_quizzes (id, title, subject, questions, assigned_to, created_by)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (quiz_id, title, subject, _json.dumps(questions), assigned_to, created_by),
            )
            await db.commit()
            cursor = await db.execute(
                """
                SELECT q.*,
                       COALESCE(t.username, q.created_by) AS created_by_username,
                       t.display_name AS created_by_display_name
                FROM teacher_quizzes q
                LEFT JOIN teachers t ON t.id = q.created_by
                WHERE q.id = ?
                """,
                (quiz_id,),
            )
            row = await cursor.fetchone()
        result = _row_to_dict(row)
        result["questions"] = _json.loads(result["questions"])
        return result

    @staticmethod
    async def get_all_teacher_quizzes() -> list[dict[str, Any]]:
        """Return all teacher quizzes, questions parsed from JSON."""
        import json as _json

        async with _get_db() as db:
            cursor = await db.execute(
                """
                SELECT q.*,
                       COALESCE(t.username, q.created_by) AS created_by_username,
                       t.display_name AS created_by_display_name
                FROM teacher_quizzes q
                LEFT JOIN teachers t ON t.id = q.created_by
                ORDER BY q.created_at DESC
                """
            )
            rows = await cursor.fetchall()
        result = []
        for r in rows:
            d = _row_to_dict(r)
            d["questions"] = _json.loads(d["questions"])
            result.append(d)
        return result

    @staticmethod
    async def get_teacher_quiz(quiz_id: str) -> dict[str, Any] | None:
        """Return a single teacher quiz by id, questions parsed."""
        import json as _json

        async with _get_db() as db:
            cursor = await db.execute(
                """
                SELECT q.*,
                       COALESCE(t.username, q.created_by) AS created_by_username,
                       t.display_name AS created_by_display_name
                FROM teacher_quizzes q
                LEFT JOIN teachers t ON t.id = q.created_by
                WHERE q.id = ?
                """,
                (quiz_id,),
            )
            row = await cursor.fetchone()
        if row is None:
            return None
        d = _row_to_dict(row)
        d["questions"] = _json.loads(d["questions"])
        return d

    @staticmethod
    async def get_teacher_quizzes_for_student(student_id: str) -> list[dict[str, Any]]:
        """Return teacher quizzes assigned to this student or 'all'."""
        import json as _json

        async with _get_db() as db:
            cursor = await db.execute(
                """SELECT q.*,
                          COALESCE(t.username, q.created_by) AS created_by_username,
                          t.display_name AS created_by_display_name
                   FROM teacher_quizzes q
                   LEFT JOIN teachers t ON t.id = q.created_by
                   WHERE q.assigned_to = 'all'
                      OR (',' || q.assigned_to || ',') LIKE ?
                   ORDER BY q.created_at DESC""",
                (f"%,{student_id},%",),
            )
            rows = await cursor.fetchall()
        result = []
        for r in rows:
            d = _row_to_dict(r)
            d["questions"] = _json.loads(d["questions"])
            # verify exact student_id match when not 'all'
            if d["assigned_to"] != "all":
                ids = [x.strip() for x in d["assigned_to"].split(",")]
                if student_id not in ids:
                    continue
            result.append(d)
        return result

    @staticmethod
    async def get_subjects() -> list[str]:
        """Return all distinct non-null subjects from teacher materials and teacher_quizzes."""
        async with _get_db() as db:
            cursor = await db.execute("""
                SELECT DISTINCT subject FROM (
                    SELECT subject FROM materials
                      WHERE subject IS NOT NULL AND subject != '' AND student_id IS NULL
                    UNION
                    SELECT subject FROM teacher_quizzes
                      WHERE subject IS NOT NULL AND subject != ''
                ) ORDER BY subject
            """)
            rows = await cursor.fetchall()
        return [r["subject"] for r in rows]

    @staticmethod
    async def get_material_by_id(material_id: str) -> dict[str, Any] | None:
        """Return a single material record by id."""
        async with _get_db() as db:
            cursor = await db.execute(
                "SELECT * FROM materials WHERE id = ?", (material_id,)
            )
            row = await cursor.fetchone()
        return _row_to_dict(row) if row else None

    @staticmethod
    async def get_feature1_sessions(student_id: str) -> list[dict[str, Any]]:
        """Return saved Translate & Learn sessions for one student, newest first."""
        async with _get_db() as db:
            cursor = await db.execute(
                """
                SELECT
                    id,
                    title,
                    subject,
                    student_id,
                    target_language,
                    source_language,
                    detected_confidence,
                    material_type,
                    page_count,
                    preview,
                    substr(translated_text, 1, 320) AS translated_preview,
                    substr(tutor_summary, 1, 320) AS tutor_preview,
                    faiss_indexed,
                    created_at,
                    updated_at
                FROM materials
                WHERE student_id = ?
                  AND translated_text IS NOT NULL
                  AND trim(translated_text) != ''
                ORDER BY COALESCE(updated_at, created_at) DESC
                """,
                (student_id,),
            )
            rows = await cursor.fetchall()
        return [_row_to_dict(r) for r in rows]

    @staticmethod
    async def get_feature1_session(
        student_id: str, material_id: str
    ) -> dict[str, Any] | None:
        """Return one saved Translate & Learn session for one student."""
        async with _get_db() as db:
            cursor = await db.execute(
                """
                SELECT *
                FROM materials
                WHERE id = ?
                  AND student_id = ?
                """,
                (material_id, student_id),
            )
            row = await cursor.fetchone()
        return _row_to_dict(row) if row else None

    @staticmethod
    async def get_materials_by_subject(subject: str) -> list[dict[str, Any]]:
        """Return materials for a given subject, newest first."""
        async with _get_db() as db:
            cursor = await db.execute(
                """
                SELECT m.*,
                       COALESCE(t.username, m.uploaded_by) AS uploaded_by_username,
                       t.display_name AS uploaded_by_display_name
                FROM materials m
                LEFT JOIN teachers t ON t.id = m.uploaded_by
                WHERE m.subject = ?
                ORDER BY m.created_at DESC
                """,
                (subject,),
            )
            rows = await cursor.fetchall()
        return [_row_to_dict(r) for r in rows]

    @staticmethod
    async def get_teacher_quizzes_by_subject(
        subject: str, student_id: str
    ) -> list[dict[str, Any]]:
        """Return teacher quizzes for a subject that are assigned to this student or 'all'."""
        import json as _json

        async with _get_db() as db:
            cursor = await db.execute(
                """SELECT q.*,
                          COALESCE(t.username, q.created_by) AS created_by_username,
                          t.display_name AS created_by_display_name
                   FROM teacher_quizzes q
                   LEFT JOIN teachers t ON t.id = q.created_by
                   WHERE q.subject = ?
                     AND (q.assigned_to = 'all' OR q.assigned_to LIKE ?)
                   ORDER BY q.created_at DESC""",
                (subject, f"%{student_id}%"),
            )
            rows = await cursor.fetchall()
        result = []
        for r in rows:
            d = _row_to_dict(r)
            d["questions"] = _json.loads(d["questions"])
            if d["assigned_to"] != "all":
                ids = [x.strip() for x in d["assigned_to"].split(",")]
                if student_id not in ids:
                    continue
            result.append(d)
        return result
