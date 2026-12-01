"""
app/services/db.py — SQLite schema bootstrap and repository facade.

The schema (same tables, same migrations) and init_db() live here.
All table access lives in app/services/repositories/ (one repository per
aggregate); this module re-exports every repository function so existing
``from app.services import db`` call sites keep working unchanged.
"""


from __future__ import annotations

import json
from datetime import datetime
from typing import Any

import aiosqlite
from loguru import logger

from app.core.config import settings
from app.core.grades import age_for_grade, normalize_grade_level
from app.services.repositories.base import (
    _backup_path,
    _get_db,
    _hash_secret,
    _mastery_level,
    _row_to_dict,
    _unique_student_username,
)


# ──────────────────────────────────────────────────────────────
# Schema DDL
# ──────────────────────────────────────────────────────────────
_SCHEMA_SQL = """
PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;

CREATE TABLE IF NOT EXISTS students (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    age         INTEGER,
    language    TEXT DEFAULT 'en',
    grade_level TEXT DEFAULT '7th',
    username    TEXT,
    password_hash TEXT,
    pin_visible TEXT,
    is_registered INTEGER DEFAULT 0,
    created_at  TEXT DEFAULT (datetime('now')),
    last_active TEXT
);

CREATE TABLE IF NOT EXISTS import_history (
    fingerprint TEXT PRIMARY KEY,
    student_id  TEXT NOT NULL REFERENCES students(id),
    imported_at TEXT DEFAULT (datetime('now')),
    imported_by TEXT
);

CREATE TABLE IF NOT EXISTS teachers (
    id          TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
    username    TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    display_name TEXT,
    email       TEXT,
    is_admin   INTEGER DEFAULT 0,
    original_password_hash TEXT,
    initial_password TEXT,
    created_by TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    last_login TEXT,
    is_active INTEGER DEFAULT 1
);

CREATE TABLE IF NOT EXISTS teacher_sessions (
    token      TEXT PRIMARY KEY,
    teacher_id TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now')),
    expires_at TEXT NOT NULL,
    FOREIGN KEY (teacher_id) REFERENCES teachers(id)
);

CREATE TABLE IF NOT EXISTS sessions (
    id             TEXT PRIMARY KEY,
    student_id     TEXT REFERENCES students(id),
    started_at     TEXT DEFAULT (datetime('now')),
    ended_at       TEXT,
    message_count  INTEGER DEFAULT 0,
    topics_covered TEXT DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS quiz_results (
    id             TEXT PRIMARY KEY,
    student_id     TEXT REFERENCES students(id),
    quiz_id        TEXT REFERENCES teacher_quizzes(id),
    session_id     TEXT REFERENCES sessions(id),
    topic          TEXT NOT NULL,
    question_text  TEXT,
    student_answer TEXT,
    correct        INTEGER,
    score          REAL,
    timestamp      TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS topic_mastery (
    student_id   TEXT REFERENCES students(id),
    topic        TEXT NOT NULL,
    mastery      REAL DEFAULT 0.0,
    level        TEXT DEFAULT 'beginner',
    last_updated TEXT DEFAULT (datetime('now')),
    PRIMARY KEY (student_id, topic)
);

CREATE INDEX IF NOT EXISTS idx_quiz_student    ON quiz_results(student_id);
CREATE INDEX IF NOT EXISTS idx_quiz_topic      ON quiz_results(topic);
CREATE INDEX IF NOT EXISTS idx_mastery_student ON topic_mastery(student_id);
CREATE INDEX IF NOT EXISTS idx_sessions_student ON sessions(student_id);

CREATE TABLE IF NOT EXISTS messages (
    id          TEXT PRIMARY KEY,
    session_id  TEXT REFERENCES sessions(id),
    role        TEXT NOT NULL,
    content     TEXT,
    tool_name   TEXT,
    timestamp   TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS class_notes (
    id                  TEXT PRIMARY KEY,
    student_id          TEXT REFERENCES students(id),
    session_id          TEXT REFERENCES sessions(id),
    raw_transcript      TEXT,
    translated_chunks   TEXT DEFAULT '[]',
    notes_text          TEXT,
    notes_language      TEXT,
    subject             TEXT,
    faiss_indexed       INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS materials (
    id            TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
    title         TEXT NOT NULL,
    subject       TEXT,
    file_path     TEXT NOT NULL,
    uploaded_by   TEXT,
    student_id    TEXT,
    translated_text TEXT,
    target_language TEXT,
    source_language TEXT,
    detected_confidence REAL DEFAULT 0,
    material_type TEXT,
    page_count INTEGER DEFAULT 1,
    preview TEXT,
    tutor_summary TEXT,
    tutor_history TEXT DEFAULT '[]',
    faiss_indexed INTEGER DEFAULT 0,
    created_at    TEXT DEFAULT (datetime('now')),
    updated_at    TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS teacher_quizzes (
    id          TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
    title       TEXT NOT NULL,
    subject     TEXT,
    questions   TEXT NOT NULL,
    assigned_to TEXT DEFAULT 'all',
    created_by  TEXT,
    created_at  TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_messages_session   ON messages(session_id);
CREATE INDEX IF NOT EXISTS idx_materials_subject  ON materials(subject);
CREATE INDEX IF NOT EXISTS idx_materials_student  ON materials(student_id);
CREATE INDEX IF NOT EXISTS idx_tquiz_assigned     ON teacher_quizzes(assigned_to);
CREATE INDEX IF NOT EXISTS idx_teacher_sessions_teacher ON teacher_sessions(teacher_id);
CREATE INDEX IF NOT EXISTS idx_teacher_sessions_expiry  ON teacher_sessions(expires_at);

CREATE TABLE IF NOT EXISTS scheduled_classes (
    id          TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
    title       TEXT NOT NULL,
    subject     TEXT,
    description TEXT,
    start_datetime TEXT NOT NULL,
    end_datetime   TEXT NOT NULL,
    created_by  TEXT,
    created_at  TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS teacher_settings (
    key         TEXT PRIMARY KEY,
    value       TEXT NOT NULL,
    updated_at  TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS live_games (
    id                      TEXT PRIMARY KEY,
    quiz_id                 TEXT NOT NULL,
    teacher_id              TEXT NOT NULL,
    phase                   TEXT DEFAULT 'lobby',
    current_question_index  INTEGER DEFAULT 0,
    is_answer_revealed      INTEGER DEFAULT 0,
    quiz_title              TEXT DEFAULT '',
    subject                 TEXT DEFAULT '',
    questions_json          TEXT DEFAULT '[]',
    join_code               TEXT DEFAULT '',
    created_at              TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS live_participants (
    id          TEXT PRIMARY KEY,
    game_id     TEXT NOT NULL REFERENCES live_games(id),
    nickname    TEXT NOT NULL,
    student_id  TEXT REFERENCES students(id),
    mastery_recorded INTEGER DEFAULT 0,
    mastery_recorded_score REAL,
    created_at  TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS live_answers (
    id               TEXT PRIMARY KEY,
    game_id          TEXT NOT NULL REFERENCES live_games(id),
    question_index   INTEGER NOT NULL,
    participant_id   TEXT NOT NULL REFERENCES live_participants(id),
    choice_index     INTEGER,
    is_correct       INTEGER DEFAULT 0,
    score            INTEGER DEFAULT 0,
    created_at       TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_live_participants_game ON live_participants(game_id);
CREATE INDEX IF NOT EXISTS idx_live_answers_game      ON live_answers(game_id);
CREATE INDEX IF NOT EXISTS idx_live_answers_participant ON live_answers(participant_id);

CREATE TABLE IF NOT EXISTS generated_cache (
    cache_key   TEXT PRIMARY KEY,
    feature     TEXT NOT NULL,
    input_hash  TEXT,
    payload     TEXT NOT NULL,
    metadata    TEXT DEFAULT '{}',
    created_at  TEXT DEFAULT (datetime('now')),
    updated_at  TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_generated_cache_feature ON generated_cache(feature);

-- ── Shared Teacher-Led Live Class ─────────────────────────────
CREATE TABLE IF NOT EXISTS live_classes (
    id              TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
    teacher_id      TEXT REFERENCES teachers(id),
    title           TEXT NOT NULL,
    subject         TEXT,
    source_language TEXT NOT NULL DEFAULT 'en',
    audience_type   TEXT NOT NULL DEFAULT 'all',
    audience_ids    TEXT DEFAULT '[]',
    join_code       TEXT UNIQUE NOT NULL,
    status          TEXT NOT NULL DEFAULT 'active',
    created_at      TEXT DEFAULT (datetime('now')),
    started_at      TEXT DEFAULT (datetime('now')),
    ended_at        TEXT
);

CREATE TABLE IF NOT EXISTS live_class_chunks (
    id              TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
    session_id      TEXT NOT NULL REFERENCES live_classes(id),
    chunk_index     INTEGER NOT NULL,
    source_text     TEXT NOT NULL,
    detected_language TEXT,
    created_at      TEXT DEFAULT (datetime('now')),
    UNIQUE(session_id, chunk_index)
);

CREATE TABLE IF NOT EXISTS live_class_translations (
    id              TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
    session_id      TEXT NOT NULL REFERENCES live_classes(id),
    chunk_index     INTEGER NOT NULL,
    target_language TEXT NOT NULL,
    translated_text TEXT DEFAULT '',
    status          TEXT NOT NULL DEFAULT 'pending',
    created_at      TEXT DEFAULT (datetime('now')),
    UNIQUE(session_id, chunk_index, target_language)
);

CREATE TABLE IF NOT EXISTS live_class_notes (
    id              TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
    session_id      TEXT NOT NULL REFERENCES live_classes(id),
    target_language TEXT NOT NULL,
    notes_text      TEXT,
    status          TEXT NOT NULL DEFAULT 'pending',
    created_at      TEXT DEFAULT (datetime('now')),
    UNIQUE(session_id, target_language)
);

CREATE TABLE IF NOT EXISTS live_class_participants (
    id              TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
    session_id      TEXT NOT NULL REFERENCES live_classes(id),
    student_id      TEXT,
    target_language TEXT NOT NULL,
    joined_at       TEXT DEFAULT (datetime('now')),
    last_seen_at    TEXT DEFAULT (datetime('now')),
    left_at         TEXT,
    UNIQUE(session_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_live_class_chunks_session ON live_class_chunks(session_id, chunk_index);
CREATE INDEX IF NOT EXISTS idx_live_class_translations_session ON live_class_translations(session_id, target_language, chunk_index);
CREATE INDEX IF NOT EXISTS idx_live_class_participants_session ON live_class_participants(session_id);

CREATE INDEX IF NOT EXISTS idx_students_last_active ON students(last_active);

CREATE TABLE IF NOT EXISTS offline_sync_events (
    event_id    TEXT PRIMARY KEY,
    student_id  TEXT NOT NULL,
    event_type  TEXT NOT NULL,
    synced_at   TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS confusion_pulses (
    id          TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
    session_id  TEXT NOT NULL,
    student_id  TEXT NOT NULL,
    created_at  TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_confusion_session ON confusion_pulses(session_id, created_at);

CREATE TABLE IF NOT EXISTS sync_logs (
    id          TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
    provider    TEXT NOT NULL,
    direction   TEXT NOT NULL,
    summary     TEXT DEFAULT '{}',
    status      TEXT NOT NULL DEFAULT 'ok',
    created_at  TEXT DEFAULT (datetime('now'))
);
"""


async def _migrate_students_for_auth(conn: aiosqlite.Connection) -> dict[str, Any]:
    """Back up and add auth fields for existing students without deleting data."""
    cursor = await conn.execute("SELECT * FROM students ORDER BY created_at ASC")
    rows = await cursor.fetchall()
    students = [_row_to_dict(r) for r in rows]

    migrated = [s for s in students if not (s.get("username") or "").strip()]
    backup = None
    if migrated:
        backup = _backup_path()
        backup.write_text(
            json.dumps(students, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        msg = f"Student auth migration backup: {backup}"
        print(msg)
        logger.info(msg)

    migrated_count = 0
    for student in students:
        sid = student["id"]
        grade = normalize_grade_level(student.get("grade_level"))
        age = age_for_grade(grade)
        await conn.execute(
            "UPDATE students SET grade_level = ?, age = ? WHERE id = ?",
            (grade, age, sid),
        )

        if (student.get("username") or "").strip():
            continue

        username = await _unique_student_username(
            conn, student.get("name") or "student", sid
        )
        pin = "1234"
        await conn.execute(
            """
            UPDATE students
            SET username = ?, password_hash = ?, pin_visible = ?, is_registered = 1
            WHERE id = ?
            """,
            (username, _hash_secret(pin), pin, sid),
        )
        migrated_count += 1

    await conn.commit()
    if migrated_count:
        msg = (
            f"Migrated {migrated_count} existing students. Default PIN: 1234. "
            "Teachers should ask students to update their PIN on first login."
        )
        print(msg)
        logger.info(msg)

    return {"migrated": migrated_count, "backup_file": str(backup) if backup else None}


async def _sync_mastery_from_quiz_summaries(conn: aiosqlite.Connection) -> None:
    """Rebuild topic mastery from completed quiz summary scores."""
    cursor = await conn.execute(
        """
        SELECT student_id,
               topic,
               AVG(score) AS avg_score,
               MAX(timestamp) AS last_timestamp
        FROM quiz_results
        WHERE question_text LIKE '%:summary'
        GROUP BY student_id, topic
        """
    )
    rows = await cursor.fetchall()

    for row in rows:
        mastery = float(row["avg_score"] or 0.0)
        level = _mastery_level(mastery)
        last_updated = row["last_timestamp"] or datetime.utcnow().isoformat()
        await conn.execute(
            """
            INSERT INTO topic_mastery (student_id, topic, mastery, level, last_updated)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(student_id, topic) DO UPDATE SET
                mastery = excluded.mastery,
                level = excluded.level,
                last_updated = excluded.last_updated
            """,
            (row["student_id"], row["topic"], mastery, level, last_updated),
        )

    if rows:
        await conn.commit()
        logger.info("Synced {} topic mastery rows from quiz summaries", len(rows))


async def init_db() -> None:
    """Initialise the SQLite schema. Safe to call multiple times (IF NOT EXISTS)."""
    logger.info("Initialising database at {}", settings.DB_PATH)
    async with aiosqlite.connect(settings.DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        await db.executescript(_SCHEMA_SQL)
        await db.commit()
        # Additive migrations — safe to run on existing DBs (ignores duplicate column errors)
        for migration in [
            "ALTER TABLE students ADD COLUMN username TEXT",
            "ALTER TABLE students ADD COLUMN password_hash TEXT",
            "ALTER TABLE students ADD COLUMN pin_visible TEXT",
            "ALTER TABLE students ADD COLUMN is_registered INTEGER DEFAULT 0",
            "ALTER TABLE teachers ADD COLUMN initial_password TEXT",
            "ALTER TABLE teachers ADD COLUMN email TEXT",
            "ALTER TABLE teacher_quizzes ADD COLUMN created_by TEXT",
            "ALTER TABLE quiz_results ADD COLUMN quiz_id TEXT",
            "ALTER TABLE materials ADD COLUMN student_id TEXT",
            "ALTER TABLE materials ADD COLUMN translated_text TEXT",
            "ALTER TABLE materials ADD COLUMN target_language TEXT",
            "ALTER TABLE materials ADD COLUMN source_language TEXT",
            "ALTER TABLE materials ADD COLUMN detected_confidence REAL DEFAULT 0",
            "ALTER TABLE materials ADD COLUMN material_type TEXT",
            "ALTER TABLE materials ADD COLUMN page_count INTEGER DEFAULT 1",
            "ALTER TABLE materials ADD COLUMN preview TEXT",
            "ALTER TABLE materials ADD COLUMN tutor_summary TEXT",
            "ALTER TABLE materials ADD COLUMN tutor_history TEXT DEFAULT '[]'",
            "ALTER TABLE materials ADD COLUMN updated_at TEXT",
            "CREATE INDEX IF NOT EXISTS idx_materials_student_date ON materials(student_id, COALESCE(updated_at, created_at) DESC)",
            "ALTER TABLE class_notes ADD COLUMN created_at TEXT DEFAULT (datetime('now'))",
            "INSERT OR IGNORE INTO teacher_settings (key, value) VALUES ('master_language', 'en')",
            "INSERT OR IGNORE INTO teacher_settings (key, value) VALUES ('master_language_name', 'English')",
            "ALTER TABLE live_games ADD COLUMN join_code TEXT DEFAULT ''",
            "ALTER TABLE live_participants ADD COLUMN student_id TEXT",
            "ALTER TABLE live_participants ADD COLUMN mastery_recorded INTEGER DEFAULT 0",
            "ALTER TABLE live_participants ADD COLUMN mastery_recorded_score REAL",
        ]:
            try:
                await db.execute(migration)
                await db.commit()
            except Exception:
                pass
        await db.execute(
            "CREATE UNIQUE INDEX IF NOT EXISTS idx_students_username ON students(username)"
        )
        await db.execute(
            "CREATE INDEX IF NOT EXISTS idx_teacher_sessions_teacher ON teacher_sessions(teacher_id)"
        )
        await db.execute(
            "CREATE INDEX IF NOT EXISTS idx_teacher_sessions_expiry ON teacher_sessions(expires_at)"
        )
        await db.execute(
            "CREATE INDEX IF NOT EXISTS idx_sessions_student ON sessions(student_id)"
        )
        await db.commit()
        await _migrate_students_for_auth(db)
        await _sync_mastery_from_quiz_summaries(db)
    logger.info("Database schema ready.")


from app.services.repositories.students import StudentRepository
create_student = StudentRepository.create_student
get_student = StudentRepository.get_student
update_last_active = StudentRepository.update_last_active
get_student_by_username = StudentRepository.get_student_by_username
student_username_available = StudentRepository.student_username_available
create_registered_student = StudentRepository.create_registered_student
list_students_for_admin = StudentRepository.list_students_for_admin
reset_student_pin = StudentRepository.reset_student_pin
get_all_students = StudentRepository.get_all_students
get_student_mastery = StudentRepository.get_student_mastery
get_dashboard_data = StudentRepository.get_dashboard_data
get_teacher_students = StudentRepository.get_teacher_students
get_heatmap_data = StudentRepository.get_heatmap_data
get_student_progress = StudentRepository.get_student_progress
get_student_with_profile = StudentRepository.get_student_with_profile
get_reteach_candidates = StudentRepository.get_reteach_candidates
count_recent_active_students = StudentRepository.count_recent_active_students
get_student_streak_days = StudentRepository.get_student_streak_days
get_all_mastery_by_student = StudentRepository.get_all_mastery_by_student
from app.services.repositories.teachers import TeacherRepository
count_teachers = TeacherRepository.count_teachers
create_teacher = TeacherRepository.create_teacher
get_teacher_by_username = TeacherRepository.get_teacher_by_username
get_teacher_by_id = TeacherRepository.get_teacher_by_id
list_teachers = TeacherRepository.list_teachers
update_teacher_profile = TeacherRepository.update_teacher_profile
update_teacher_password = TeacherRepository.update_teacher_password
set_teacher_last_login = TeacherRepository.set_teacher_last_login
count_active_admins = TeacherRepository.count_active_admins
soft_delete_teacher = TeacherRepository.soft_delete_teacher
purge_expired_sessions = TeacherRepository.purge_expired_sessions
create_teacher_session = TeacherRepository.create_teacher_session
delete_teacher_session = TeacherRepository.delete_teacher_session
invalidate_teacher_sessions = TeacherRepository.invalidate_teacher_sessions
get_teacher_by_session = TeacherRepository.get_teacher_by_session
get_teacher_settings = TeacherRepository.get_teacher_settings
update_teacher_setting = TeacherRepository.update_teacher_setting
from app.services.repositories.sessions import ChatSessionRepository
create_session = ChatSessionRepository.create_session
end_session = ChatSessionRepository.end_session
increment_message_count = ChatSessionRepository.increment_message_count
add_message = ChatSessionRepository.add_message
get_session_messages = ChatSessionRepository.get_session_messages
get_student_chat_sessions = ChatSessionRepository.get_student_chat_sessions
get_session_for_student = ChatSessionRepository.get_session_for_student
from app.services.repositories.quizzes import QuizRepository
record_quiz_result = QuizRepository.record_quiz_result
update_mastery = QuizRepository.update_mastery
get_topic_mastery = QuizRepository.get_topic_mastery
get_seen_question_ids = QuizRepository.get_seen_question_ids
from app.services.repositories.materials import MaterialsRepository
create_material = MaterialsRepository.create_material
get_material = MaterialsRepository.get_material
update_material_translation = MaterialsRepository.update_material_translation
update_material_tutor_summary = MaterialsRepository.update_material_tutor_summary
append_material_tutor_history = MaterialsRepository.append_material_tutor_history
get_all_materials = MaterialsRepository.get_all_materials
create_teacher_quiz = MaterialsRepository.create_teacher_quiz
get_all_teacher_quizzes = MaterialsRepository.get_all_teacher_quizzes
get_teacher_quiz = MaterialsRepository.get_teacher_quiz
get_teacher_quizzes_for_student = MaterialsRepository.get_teacher_quizzes_for_student
get_subjects = MaterialsRepository.get_subjects
get_material_by_id = MaterialsRepository.get_material_by_id
get_feature1_sessions = MaterialsRepository.get_feature1_sessions
get_feature1_session = MaterialsRepository.get_feature1_session
get_materials_by_subject = MaterialsRepository.get_materials_by_subject
get_teacher_quizzes_by_subject = MaterialsRepository.get_teacher_quizzes_by_subject
from app.services.repositories.scheduling import SchedulingRepository
create_scheduled_class = SchedulingRepository.create_scheduled_class
get_all_scheduled_classes = SchedulingRepository.get_all_scheduled_classes
get_scheduled_class = SchedulingRepository.get_scheduled_class
update_scheduled_class = SchedulingRepository.update_scheduled_class
delete_scheduled_class = SchedulingRepository.delete_scheduled_class
from app.services.repositories.live import LiveClassRepository
close_stale_live_classes = LiveClassRepository.close_stale_live_classes
list_student_class_notes = LiveClassRepository.list_student_class_notes
is_live_class_participant = LiveClassRepository.is_live_class_participant
record_confusion_pulse = LiveClassRepository.record_confusion_pulse
get_recent_live_class_chunks = LiveClassRepository.get_recent_live_class_chunks
upsert_live_class_chunk = LiveClassRepository.upsert_live_class_chunk
get_confusion_stats = LiveClassRepository.get_confusion_stats
from app.services.repositories.system import SystemRepository
get_generated_cache = SystemRepository.get_generated_cache
set_generated_cache = SystemRepository.set_generated_cache
has_offline_sync_event = SystemRepository.has_offline_sync_event
record_offline_sync_event = SystemRepository.record_offline_sync_event
record_sync_log = SystemRepository.record_sync_log
list_sync_logs = SystemRepository.list_sync_logs



__all__ = [
    "_get_db",
    "_hash_secret",
    "add_message",
    "append_material_tutor_history",
    "close_stale_live_classes",
    "count_active_admins",
    "count_recent_active_students",
    "count_teachers",
    "create_material",
    "create_registered_student",
    "create_scheduled_class",
    "create_session",
    "create_student",
    "create_teacher",
    "create_teacher_quiz",
    "create_teacher_session",
    "delete_scheduled_class",
    "delete_teacher_session",
    "end_session",
    "get_all_mastery_by_student",
    "get_all_materials",
    "get_all_scheduled_classes",
    "get_all_students",
    "get_all_teacher_quizzes",
    "get_confusion_stats",
    "get_dashboard_data",
    "get_feature1_session",
    "get_feature1_sessions",
    "get_generated_cache",
    "get_heatmap_data",
    "get_material",
    "get_material_by_id",
    "get_materials_by_subject",
    "get_recent_live_class_chunks",
    "get_reteach_candidates",
    "get_scheduled_class",
    "get_seen_question_ids",
    "get_session_for_student",
    "get_session_messages",
    "get_student",
    "get_student_by_username",
    "get_student_chat_sessions",
    "get_student_mastery",
    "get_student_progress",
    "get_student_streak_days",
    "get_student_with_profile",
    "get_subjects",
    "get_teacher_by_id",
    "get_teacher_by_session",
    "get_teacher_by_username",
    "get_teacher_quiz",
    "get_teacher_quizzes_by_subject",
    "get_teacher_quizzes_for_student",
    "get_teacher_settings",
    "get_teacher_students",
    "get_topic_mastery",
    "has_offline_sync_event",
    "increment_message_count",
    "init_db",
    "invalidate_teacher_sessions",
    "is_live_class_participant",
    "list_student_class_notes",
    "list_students_for_admin",
    "list_sync_logs",
    "list_teachers",
    "purge_expired_sessions",
    "record_confusion_pulse",
    "record_offline_sync_event",
    "record_quiz_result",
    "record_sync_log",
    "reset_student_pin",
    "set_generated_cache",
    "set_teacher_last_login",
    "soft_delete_teacher",
    "student_username_available",
    "update_last_active",
    "update_mastery",
    "update_material_translation",
    "update_material_tutor_summary",
    "update_scheduled_class",
    "update_teacher_password",
    "update_teacher_profile",
    "update_teacher_setting",
    "upsert_live_class_chunk",
]


if __name__ == "__main__":
    import asyncio

    asyncio.run(init_db())
    print("Database initialised.")
