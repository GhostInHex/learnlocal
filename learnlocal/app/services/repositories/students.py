"""app/services/repositories/students.py — StudentRepository over students, topic_mastery, sessions (read), quiz_results (read)."""

from __future__ import annotations

import uuid

from app.core.grades import age_for_grade, normalize_grade_level
from app.core.text_formatting import sanitize_display_name
from datetime import datetime, timedelta
from loguru import logger
from typing import Any

from app.services.repositories.base import _get_db, _mastery_level, _parse_db_datetime_utc, _row_to_dict, _student_username_exists


class StudentRepository:
    @staticmethod
    async def create_student(
        name: str,
        age: int | None,
        language: str = "en",
        grade_level: str | int = "7th",
    ) -> dict[str, Any]:
        """Create a new student record and return it as a dict."""
        student_id = str(uuid.uuid4())
        now = datetime.utcnow().isoformat()
        grade = normalize_grade_level(grade_level)
        inferred_age = age_for_grade(grade)
        # Backstop: every write path funnels through here, so sanitize even if
        # a caller forgot.
        name = sanitize_display_name(name)
        async with _get_db() as db:
            await db.execute(
                """
                INSERT INTO students (id, name, age, language, grade_level, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (student_id, name, inferred_age, language, grade, now),
            )
            await db.commit()
            cursor = await db.execute("SELECT * FROM students WHERE id = ?", (student_id,))
            row = await cursor.fetchone()
        logger.info("Created student id={} name={}", student_id, name)
        return _row_to_dict(row)

    @staticmethod
    async def get_student(student_id: str) -> dict[str, Any] | None:
        """Retrieve a single student by ID. Returns None if not found."""
        async with _get_db() as db:
            cursor = await db.execute("SELECT * FROM students WHERE id = ?", (student_id,))
            row = await cursor.fetchone()
        return _row_to_dict(row) if row else None

    @staticmethod
    async def update_last_active(student_id: str) -> None:
        """Update the last_active timestamp of a student to now (UTC, with Z suffix)."""
        now = datetime.utcnow().isoformat() + "Z"
        async with _get_db() as db:
            await db.execute(
                "UPDATE students SET last_active = ? WHERE id = ?",
                (now, student_id),
            )
            await db.commit()

    @staticmethod
    async def get_student_by_username(username: str) -> dict[str, Any] | None:
        async with _get_db() as db:
            cursor = await db.execute(
                "SELECT * FROM students WHERE lower(username) = lower(?) LIMIT 1",
                (username.strip(),),
            )
            row = await cursor.fetchone()
        return _row_to_dict(row) if row else None

    @staticmethod
    async def student_username_available(username: str) -> bool:
        clean = username.strip().lower()
        if not clean:
            return False
        async with _get_db() as db:
            return not await _student_username_exists(db, clean)

    @staticmethod
    async def create_registered_student(
        name: str,
        username: str,
        pin_hash: str,
        pin_visible: str,
        language: str,
        grade_level: str | int,
    ) -> dict[str, Any]:
        student_id = str(uuid.uuid4())
        now = datetime.utcnow().isoformat()
        grade = normalize_grade_level(grade_level)
        age = age_for_grade(grade)
        # Backstop: sanitize even if the caller forgot.
        name = sanitize_display_name(name)
        async with _get_db() as db:
            await db.execute(
                """
                INSERT INTO students (
                    id, name, age, language, grade_level, username,
                    password_hash, pin_visible, is_registered, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
                """,
                (
                    student_id,
                    name.strip(),
                    age,
                    language,
                    grade,
                    username.strip().lower(),
                    pin_hash,
                    pin_visible,
                    now,
                ),
            )
            await db.commit()
            cursor = await db.execute("SELECT * FROM students WHERE id = ?", (student_id,))
            row = await cursor.fetchone()
        return _row_to_dict(row)

    @staticmethod
    async def list_students_for_admin(include_pin: bool = True) -> list[dict[str, Any]]:
        async with _get_db() as db:
            columns = "id, name, username, pin_visible, age, language, grade_level, created_at, last_active"
            if not include_pin:
                columns = "id, name, username, age, language, grade_level, created_at, last_active"
            cursor = await db.execute(f"SELECT {columns} FROM students ORDER BY name ASC")
            rows = await cursor.fetchall()
        return [_row_to_dict(r) for r in rows]

    @staticmethod
    async def reset_student_pin(
        student_id: str, pin_hash: str, pin_visible: str
    ) -> dict[str, Any] | None:
        async with _get_db() as db:
            await db.execute(
                "UPDATE students SET password_hash = ?, pin_visible = ?, is_registered = 1 WHERE id = ?",
                (pin_hash, pin_visible, student_id),
            )
            await db.commit()
            cursor = await db.execute(
                "SELECT id, name, username, pin_visible, age, language, grade_level, created_at, last_active FROM students WHERE id = ?",
                (student_id,),
            )
            row = await cursor.fetchone()
        return _row_to_dict(row) if row else None

    @staticmethod
    async def get_all_students() -> list[dict[str, Any]]:
        """Return all students with their latest mastery summary."""
        from collections import defaultdict

        async with _get_db() as db:
            cursor = await db.execute("SELECT * FROM students ORDER BY created_at DESC")
            rows = await cursor.fetchall()
            students = [_row_to_dict(r) for r in rows]
            if not students:
                return students
            ph = ",".join("?" * len(students))
            m_cursor = await db.execute(
                f"SELECT student_id, topic, mastery, level FROM topic_mastery WHERE student_id IN ({ph}) ORDER BY mastery DESC",
                [s["id"] for s in students],
            )
            mastery_by_student: dict[str, list[dict]] = defaultdict(list)
            for r in await m_cursor.fetchall():
                mastery_by_student[r["student_id"]].append(_row_to_dict(r))
            for student in students:
                student["mastery_summary"] = mastery_by_student.get(student["id"], [])
        return students

    @staticmethod
    async def get_student_mastery(student_id: str) -> list[dict[str, Any]]:
        """Return all topic mastery records for a given student."""
        async with _get_db() as db:
            cursor = await db.execute(
                """
                SELECT * FROM topic_mastery
                WHERE student_id = ?
                ORDER BY mastery DESC
                """,
                (student_id,),
            )
            rows = await cursor.fetchall()
        return [_row_to_dict(r) for r in rows]

    @staticmethod
    async def get_dashboard_data() -> dict[str, Any]:
        """
        Aggregate dashboard data for the teacher view.

        Returns:
            {
                "students": [...],
                "total_sessions": int,
                "topics_by_struggle": [...]
            }
        """
        from collections import defaultdict

        async with _get_db() as db:
            cursor = await db.execute("SELECT * FROM students ORDER BY created_at DESC")
            student_rows = await cursor.fetchall()
            students = [_row_to_dict(r) for r in student_rows]

            if students:
                ph = ",".join("?" * len(students))
                m_cursor = await db.execute(
                    f"SELECT student_id, topic, mastery, level FROM topic_mastery WHERE student_id IN ({ph}) ORDER BY mastery DESC",
                    [s["id"] for s in students],
                )
                mastery_by_student: dict[str, list[dict]] = defaultdict(list)
                for r in await m_cursor.fetchall():
                    mastery_by_student[r["student_id"]].append(_row_to_dict(r))
                for student in students:
                    student["mastery_summary"] = mastery_by_student.get(student["id"], [])

            count_cursor = await db.execute("SELECT COUNT(*) AS cnt FROM sessions")
            count_row = await count_cursor.fetchone()
            total_sessions: int = count_row["cnt"]

            struggle_cursor = await db.execute(
                """
                SELECT topic, AVG(mastery) AS avg_mastery, COUNT(*) AS student_count
                FROM topic_mastery
                GROUP BY topic
                ORDER BY avg_mastery ASC
                LIMIT 10
                """
            )
            struggle_rows = await struggle_cursor.fetchall()
            topics_by_struggle = [_row_to_dict(r) for r in struggle_rows]

        return {
            "students": students,
            "total_sessions": total_sessions,
            "topics_by_struggle": topics_by_struggle,
        }

    @staticmethod
    async def get_teacher_students() -> list[dict[str, Any]]:
        """Return all students with mastery avg, last_active, and alert flags."""
        from collections import defaultdict

        async with _get_db() as db:
            cursor = await db.execute("SELECT * FROM students ORDER BY name ASC")
            rows = await cursor.fetchall()
            students = [_row_to_dict(r) for r in rows]

            if not students:
                return students

            now = datetime.utcnow()
            student_ids = [s["id"] for s in students]
            ph = ",".join("?" * len(student_ids))

            # Batch-fetch all mastery in one query instead of N queries
            m_cursor = await db.execute(
                f"SELECT student_id, topic, mastery, level FROM topic_mastery WHERE student_id IN ({ph})",
                student_ids,
            )
            all_mastery = await m_cursor.fetchall()
            mastery_by_student: dict[str, list[dict]] = defaultdict(list)
            for r in all_mastery:
                mastery_by_student[r["student_id"]].append(_row_to_dict(r))

            # Batch stuck_on_topic: students with low-mastery topics that have >= 3 attempts
            stuck_cursor = await db.execute(
                f"""
                SELECT qr.student_id
                FROM quiz_results qr
                JOIN topic_mastery tm ON tm.student_id = qr.student_id AND tm.topic = qr.topic
                WHERE qr.student_id IN ({ph}) AND tm.mastery < 0.40
                GROUP BY qr.student_id, qr.topic
                HAVING COUNT(*) >= 3
                """,
                student_ids,
            )
            stuck_set = {r["student_id"] for r in await stuck_cursor.fetchall()}

            # Batch level_dropped: fetch recent quiz scores ordered by time
            lv_cursor = await db.execute(
                f"""
                SELECT student_id, topic, score
                FROM quiz_results
                WHERE student_id IN ({ph})
                ORDER BY student_id, topic, timestamp DESC
                """,
                student_ids,
            )
            lv_rows = await lv_cursor.fetchall()
            scores_by_key: dict[tuple[str, str], list[float]] = defaultdict(list)
            for r in lv_rows:
                key = (r["student_id"], r["topic"])
                if len(scores_by_key[key]) < 4:
                    scores_by_key[key].append(float(r["score"]))

            level_dropped_set: set[str] = set()
            for (sid, _topic), scores in scores_by_key.items():
                if len(scores) >= 4:
                    recent_avg = sum(scores[:2]) / 2
                    older_avg = sum(scores[2:4]) / 2
                    if _mastery_level(recent_avg * 0.3) < _mastery_level(older_avg * 0.3):
                        level_dropped_set.add(sid)

            for student in students:
                sid = student["id"]
                mastery_list = mastery_by_student.get(sid, [])
                student["mastery_summary"] = mastery_list
                student["mastery_avg"] = (
                    round(sum(m["mastery"] for m in mastery_list) / len(mastery_list), 4)
                    if mastery_list
                    else 0.0
                )

                alerts: list[str] = []

                last_active = _parse_db_datetime_utc(student.get("last_active"))
                if last_active is None or (now - last_active) > timedelta(days=3):
                    alerts.append("inactive_3_days")

                if sid in stuck_set:
                    alerts.append("stuck_on_topic")

                if sid in level_dropped_set:
                    alerts.append("level_dropped")

                student["alerts"] = list(set(alerts))

            students.sort(key=lambda s: (0 if s["alerts"] else 1, s["name"]))

        return students

    @staticmethod
    async def get_heatmap_data() -> dict[str, Any]:
        """Return heatmap grid: students × topics with mastery float and color."""

        def _color(val: float | None) -> str:
            if val is None:
                return "grey"
            if val < 0.40:
                return "red"
            if val < 0.75:
                return "amber"
            return "green"

        async with _get_db() as db:
            s_cursor = await db.execute("SELECT id, name FROM students ORDER BY name")
            student_rows = await s_cursor.fetchall()

            t_cursor = await db.execute(
                "SELECT DISTINCT topic FROM topic_mastery ORDER BY topic"
            )
            topic_rows = await t_cursor.fetchall()
            topics = [r["topic"] for r in topic_rows]

            # Batch-fetch all mastery in one query instead of N×M queries
            all_mastery_cursor = await db.execute(
                "SELECT student_id, topic, mastery FROM topic_mastery"
            )
            mastery_lookup: dict[tuple[str, str], float] = {}
            for r in await all_mastery_cursor.fetchall():
                mastery_lookup[(r["student_id"], r["topic"])] = r["mastery"]

            grid: list[list[dict | None]] = []
            for sr in student_rows:
                row_cells: list[dict | None] = []
                for topic in topics:
                    val = mastery_lookup.get((sr["id"], topic))
                    row_cells.append({"value": val, "color": _color(val)})
                grid.append(row_cells)

        return {
            "topics": topics,
            "students": [{"id": r["id"], "name": r["name"]} for r in student_rows],
            "grid": grid,
        }

    @staticmethod
    async def get_student_progress(student_id: str) -> dict[str, Any] | None:
        """Return per-student progress: mastery by topic, recent quizzes, sessions, level."""
        student = await StudentRepository.get_student(student_id)
        if student is None:
            return None

        async with _get_db() as db:
            m_cursor = await db.execute(
                "SELECT * FROM topic_mastery WHERE student_id = ? ORDER BY mastery DESC",
                (student_id,),
            )
            mastery_rows = await m_cursor.fetchall()
            mastery_by_topic = [_row_to_dict(r) for r in mastery_rows]

            q_cursor = await db.execute(
                """SELECT * FROM quiz_results WHERE student_id = ?
                   ORDER BY timestamp DESC LIMIT 10""",
                (student_id,),
            )
            quiz_rows = await q_cursor.fetchall()
            recent_quizzes = [_row_to_dict(r) for r in quiz_rows]

            sess_cursor = await db.execute(
                """SELECT id, started_at, ended_at, message_count, topics_covered
                   FROM sessions WHERE student_id = ? ORDER BY started_at DESC LIMIT 10""",
                (student_id,),
            )
            sess_rows = await sess_cursor.fetchall()
            sessions = [_row_to_dict(r) for r in sess_rows]

        overall_mastery = (
            sum(m["mastery"] for m in mastery_by_topic) / len(mastery_by_topic)
            if mastery_by_topic
            else 0.0
        )
        level = _mastery_level(overall_mastery)

        return {
            "student": student,
            "mastery_by_topic": mastery_by_topic,
            "recent_quizzes": recent_quizzes,
            "sessions": sessions,
            "level": level,
            "last_active": student.get("last_active"),
        }

    @staticmethod
    async def get_student_with_profile(student_id: str) -> dict[str, Any] | None:
        """Return student record combined with topic_mastery list."""
        student = await StudentRepository.get_student(student_id)
        if student is None:
            return None
        student["topic_mastery"] = await StudentRepository.get_student_mastery(student_id)
        return student

    @staticmethod
    async def get_reteach_candidates(
        min_attempts: int = 3,
        mastery_cutoff: float = 0.40,
    ) -> list[dict[str, Any]]:
        """Find topics where the class is stuck: low average mastery with real attempts.

        A topic qualifies when its average mastery across the class is below
        ``mastery_cutoff`` and students have made at least ``min_attempts``
        quiz attempts on it (so single-try noise doesn't trigger a reteach card).
        Returns one entry per qualifying topic, worst first, each with the
        affected students (mastery below cutoff, worst first).
        """
        async with _get_db() as db:
            s_cursor = await db.execute("SELECT id, name FROM students ORDER BY name")
            students = {r["id"]: r["name"] for r in await s_cursor.fetchall()}
            if not students:
                return []

            m_cursor = await db.execute(
                "SELECT student_id, topic, mastery FROM topic_mastery"
            )
            mastery_rows = await m_cursor.fetchall()

            a_cursor = await db.execute(
                "SELECT topic, COUNT(*) AS attempts FROM quiz_results GROUP BY topic"
            )
            attempts = {r["topic"]: r["attempts"] for r in await a_cursor.fetchall()}

        by_topic: dict[str, list[tuple[str, float]]] = {}
        for r in mastery_rows:
            by_topic.setdefault(r["topic"], []).append(
                (r["student_id"], float(r["mastery"] or 0.0))
            )

        candidates = []
        for topic, entries in by_topic.items():
            avg = sum(m for _, m in entries) / len(entries)
            topic_attempts = attempts.get(topic, 0)
            if avg >= mastery_cutoff or topic_attempts < min_attempts:
                continue
            affected = [
                {
                    "id": sid,
                    "name": students.get(sid, "Student"),
                    "mastery": round(m, 2),
                }
                for sid, m in sorted(entries, key=lambda e: e[1])
                if m < mastery_cutoff and sid in students
            ]
            if not affected:
                continue
            candidates.append(
                {
                    "topic": topic,
                    "avg_mastery": round(avg, 2),
                    "attempts": topic_attempts,
                    "affected_students": affected,
                    "class_size": len(students),
                }
            )
        candidates.sort(key=lambda c: c["avg_mastery"])
        return candidates

    @staticmethod
    async def count_recent_active_students(minutes: int = 10) -> int:
        """Count students who look connected based on recent activity or live sessions."""
        cutoff = (datetime.utcnow() - timedelta(minutes=minutes)).isoformat()
        async with _get_db() as db:
            cursor = await db.execute(
                """
                SELECT COUNT(DISTINCT s.id) AS cnt
                FROM students s
                LEFT JOIN sessions sess ON sess.student_id = s.id
                WHERE s.last_active >= ?
                   OR (sess.ended_at IS NULL AND sess.started_at >= ?)
                """,
                (cutoff, cutoff),
            )
            row = await cursor.fetchone()
        return int(row["cnt"] if row else 0)

    @staticmethod
    async def get_student_streak_days(student_id: str) -> int:
        """Count consecutive days (ending today or yesterday) with quiz or session activity."""
        async with _get_db() as db:
            cursor = await db.execute(
                """
                SELECT DISTINCT substr(timestamp, 1, 10) AS day FROM quiz_results WHERE student_id = ?
                UNION
                SELECT DISTINCT substr(started_at, 1, 10) AS day FROM sessions WHERE student_id = ?
                ORDER BY day DESC
                """,
                (student_id, student_id),
            )
            rows = await cursor.fetchall()
        days = {r["day"] for r in rows if r["day"]}
        if not days:
            return 0
        today = datetime.utcnow().date()
        cursor_day = today if today.isoformat() in days else (today - timedelta(days=1))
        streak = 0
        while cursor_day.isoformat() in days:
            streak += 1
            cursor_day -= timedelta(days=1)
        return streak

    @staticmethod
    async def get_all_mastery_by_student() -> dict[str, list[dict[str, Any]]]:
        """Fetch all topic_mastery rows grouped by student_id in a single query."""
        async with _get_db() as db:
            cursor = await db.execute(
                "SELECT student_id, topic, mastery, level, last_updated FROM topic_mastery"
            )
            rows = await cursor.fetchall()
        grouped: dict[str, list[dict[str, Any]]] = {}
        for r in rows:
            item = _row_to_dict(r)
            grouped.setdefault(item["student_id"], []).append(item)
        return grouped
