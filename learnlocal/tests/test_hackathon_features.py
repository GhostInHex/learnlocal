"""
tests/test_hackathon_features.py — End-to-end tests for security fixes,
offline sync, daily practice, multi-grade planner, content packs,
sponsor integrations (AWS S3 hub + ElevenLabs cache), photo grading,
fluency coach, confusion meter, and hint ladder.
"""

from __future__ import annotations

import io
import sys
import types
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

# Restore real app.core.config if an earlier unit test stubbed it in sys.modules
if isinstance(
    getattr(sys.modules.get("app.core.config"), "settings", None), types.SimpleNamespace
):
    sys.modules.pop("app.core.config", None)

from app.core.config import settings
from app.main import app


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_learnlocal.db"
    monkeypatch.setattr(settings, "DB_PATH", str(db_file))
    monkeypatch.setattr(settings, "MATERIALS_DIR", str(tmp_path / "materials"))
    monkeypatch.setattr(settings, "SYNC_FOLDER_PATH", str(tmp_path / "sync_hub"))
    monkeypatch.setattr(settings, "ELEVENLABS_CACHE_DIR", str(tmp_path / "el_cache"))
    monkeypatch.setattr(settings, "ELEVENLABS_API_KEY", "")
    monkeypatch.setattr(settings, "AWS_ACCESS_KEY_ID", "")
    monkeypatch.setattr(settings, "AWS_SECRET_ACCESS_KEY", "")
    monkeypatch.setattr(settings, "AWS_S3_BUCKET", "")
    monkeypatch.setenv("ENV_FILE", str(tmp_path / ".env.test"))

    with TestClient(app) as tc:
        yield tc


def _setup_teacher_and_student(tc: TestClient) -> tuple[dict[str, str], str]:
    r = tc.post(
        "/api/auth/setup",
        json={
            "username": "teacher1",
            "password": "password123",
            "display_name": "Ms. Asha",
        },
    )
    assert r.status_code in (200, 201), r.text
    token = r.json()["token"]
    headers = {"Authorization": f"Bearer {token}"}

    sr = tc.post(
        "/api/students",
        json={
            "name": "Ravi",
            "age": 11,
            "language": "kn",
            "grade_level": "5th",
        },
    )
    assert sr.status_code in (200, 201), sr.text
    student_id = sr.json()["id"]
    return headers, student_id


def test_settings_endpoints_require_teacher_auth(client: TestClient):
    assert client.get("/api/settings/api-keys").status_code == 401
    assert (
        client.post("/api/settings/api-keys", json={"groq_api_key": "evil"}).status_code
        == 401
    )
    assert (
        client.post("/api/settings/network-mode", json={"mode": "auto"}).status_code
        == 401
    )
    # GET network-mode stays readable for status pill
    assert client.get("/api/settings/network-mode").status_code == 200

    headers, _ = _setup_teacher_and_student(client)
    res = client.get("/api/settings/api-keys", headers=headers)
    assert res.status_code == 200
    assert "elevenlabs_api_key_set" in res.json()
    assert "aws_configured" in res.json()


def test_daily_practice_and_offline_sync(client: TestClient):
    _, student_id = _setup_teacher_and_student(client)

    dp = client.get(f"/api/practice/daily/{student_id}")
    assert dp.status_code == 200
    questions = dp.json()["questions"]
    assert len(questions) == 10

    # Sync offline queued event (idempotent replay)
    event_payload = {
        "date": dp.json()["date"],
        "answers": [
            {
                "question_id": q["id"],
                "topic": q["topic"],
                "answer": q["correct_answer"],
                "correct_answer": q["correct_answer"],
                "hints_used": 0,
            }
            for q in questions[:3]
        ],
    }
    sync1 = client.post(
        "/api/sync/student",
        json={
            "student_id": student_id,
            "queued_events": [
                {"id": "ev-1", "type": "daily_practice", "payload": event_payload}
            ],
        },
    )
    assert sync1.status_code == 200
    assert sync1.json()["synced_count"] == 1
    assert "bundle" in sync1.json()

    # Re-sending same event id is skipped idempotently
    sync2 = client.post(
        "/api/sync/student",
        json={
            "student_id": student_id,
            "queued_events": [
                {"id": "ev-1", "type": "daily_practice", "payload": event_payload}
            ],
        },
    )
    assert sync2.status_code == 200
    assert sync2.json()["skipped_count"] == 1


def test_multigrade_planner_and_pdf(client: TestClient):
    headers, _ = _setup_teacher_and_student(client)
    plan = client.post("/api/teacher/multigrade-plan", headers=headers)
    assert plan.status_code == 200
    data = plan.json()
    assert data["duration_minutes"] == 40
    assert len(data["groups"]) == 3

    pdf = client.get("/api/teacher/multigrade-plan/pdf", headers=headers)
    assert pdf.status_code == 200
    assert pdf.headers["content-type"] == "application/pdf"
    assert pdf.content.startswith(b"%PDF")


def test_content_packs_sync_hub_and_roster(client: TestClient):
    headers, student_id = _setup_teacher_and_student(client)

    # Create a teacher quiz so pack has content
    qz = client.post(
        "/api/teacher/quiz",
        headers=headers,
        json={
            "title": "Fractions Starter",
            "subject": "Mathematics",
            "questions": [
                {
                    "question": "1/2 + 1/2 = ?",
                    "options": ["1", "2"],
                    "correct_answer": "1",
                }
            ],
        },
    )
    assert qz.status_code in (200, 201), qz.text

    push = client.post("/api/sync/push", headers=headers)
    assert push.status_code == 200
    assert push.json()["provider"] == "local_hub"

    pack_res = client.get("/api/sync/packs/export", headers=headers)
    assert pack_res.status_code == 200
    assert len(pack_res.content) > 50

    imp_res = client.post(
        "/api/sync/packs/import",
        headers=headers,
        files={
            "file": (
                "test.learnpack.zip",
                io.BytesIO(pack_res.content),
                "application/zip",
            )
        },
    )
    assert imp_res.status_code == 200
    assert imp_res.json()["signature_verified"] is True

    roster = client.get("/api/sync/roster/export", headers=headers)
    assert roster.status_code == 200
    assert roster.json()["student_count"] >= 1

    roster_imp = client.post(
        "/api/sync/roster/import",
        headers=headers,
        json={
            "students": [
                {
                    "id": student_id,
                    "name": "Ravi",
                    "mastery": [{"topic": "Mathematics", "mastery": 0.85}],
                }
            ]
        },
    )
    assert roster_imp.status_code == 200
    assert roster_imp.json()["mastery_records_merged"] == 1


def test_fluency_hint_ladder_photo_grading_and_tts(client: TestClient):
    headers, student_id = _setup_teacher_and_student(client)

    fluency = client.post(
        "/api/practice/fluency",
        data={
            "student_id": student_id,
            "passage": "The sun rises in the east",
            "duration_seconds": "10",
            "language": "en",
            "transcript": "The sun rises in the east",
        },
    )
    assert fluency.status_code == 200
    assert fluency.json()["accuracy"] == 1.0
    assert fluency.json()["wpm"] == 36

    hint = client.post(
        "/api/practice/hint-ladder",
        json={
            "student_id": student_id,
            "question": "What is 3/4 + 1/4?",
            "topic": "Mathematics",
            "step": 1,
        },
    )
    assert hint.status_code == 200
    assert hint.json()["step"] == 1

    photo = client.post(
        "/api/teacher/grade-photo",
        headers=headers,
        data={
            "student_id": student_id,
            "topic": "Mathematics",
            "answer_key": "fractions",
        },
        files={
            "file": ("sheet.png", io.BytesIO(b"\x89PNG\r\n\x1a\nfake"), "image/png")
        },
    )
    assert photo.status_code == 200
    assert "score" in photo.json()

    tts_st = client.get("/api/tts/status")
    assert tts_st.status_code == 200
    assert "elevenlabs_configured" in tts_st.json()


def test_live_class_confusion_meter_auth_and_cooldown(client: TestClient):
    headers, student_id = _setup_teacher_and_student(client)

    lc = client.post(
        "/api/live-class/start",
        headers=headers,
        json={
            "title": "Fractions Live",
            "subject": "Mathematics",
            "source_language": "en",
        },
    )
    assert lc.status_code in (200, 201), lc.text
    session_id = lc.json()["session_id"]

    # Teacher-only confusion-stats rejects unauthenticated requests
    assert (
        client.get(f"/api/live-class/{session_id}/confusion-stats").status_code == 401
    )

    # Non-participant student cannot flood confusion pulses
    assert (
        client.post(
            f"/api/live-class/{session_id}/confused", json={"student_id": student_id}
        ).status_code
        == 403
    )

    # Join live class first
    join = client.post(
        f"/api/live-class/{session_id}/join",
        json={
            "student_id": student_id,
            "target_language": "kn",
        },
    )
    assert join.status_code == 200

    # First pulse succeeds; second immediate pulse is rate-limited
    p1 = client.post(
        f"/api/live-class/{session_id}/confused", json={"student_id": student_id}
    )
    assert p1.status_code == 200
    assert p1.json()["rate_limited"] is False

    p2 = client.post(
        f"/api/live-class/{session_id}/confused", json={"student_id": student_id}
    )
    assert p2.status_code == 200
    assert p2.json()["rate_limited"] is True

    # Teacher can read confusion-stats
    stats = client.get(f"/api/live-class/{session_id}/confusion-stats", headers=headers)
    assert stats.status_code == 200
    assert stats.json()["confused_students"] == 1
