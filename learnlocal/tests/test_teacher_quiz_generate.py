"""
tests/test_teacher_quiz_generate.py — POST /api/teacher/quiz/generate

Covers:
  (a) text input returns parsed quiz
  (b) invalid JSON retries then 502
  (c) empty input 422
  (d) material_id path uses extraction

All tests run without Ollama/cloud by mocking route_generate_with_fallback
where it is used in teacher_quiz.
"""

from __future__ import annotations

import json
import sys
import types
from pathlib import Path
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

if isinstance(
    getattr(sys.modules.get("app.core.config"), "settings", None), types.SimpleNamespace
):
    sys.modules.pop("app.core.config", None)

from app.core.config import settings
from app.main import app


def _async_gen_tokens(chunks: list[str]):
    async def _gen(*args, **kwargs):
        for c in chunks:
            yield c

    return _gen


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
        r = tc.post(
            "/api/auth/setup",
            json={"username": "teacher1", "password": "password123", "display_name": "Ms. Asha"},
        )
        assert r.status_code in (200, 201), r.text
        token = r.json()["token"]
        tc.headers.update({"Authorization": f"Bearer {token}"})
        yield tc


_VALID_QUIZ = {
    "title": "Water Cycle",
    "questions": [
        {
            "question": "What is the process where water turns into vapour?",
            "options": ["Evaporation", "Condensation", "Freezing", "Melting"],
            "correct_answer": "Evaporation",
            "explanation": "Water turns into vapour through evaporation.",
        },
        {
            "question": "What do clouds form from?",
            "options": ["Water vapour", "Smoke", "Dust", "Salt"],
            "correct_answer": "Water vapour",
            "explanation": "Clouds form when water vapour condenses.",
        },
    ],
}


def test_generate_from_text_returns_parsed_quiz(client: TestClient):
    raw = json.dumps(_VALID_QUIZ)
    with patch(
        "app.api.routes.teacher_quiz.route_generate_with_fallback",
        side_effect=_async_gen_tokens([raw]),
    ):
        res = client.post(
            "/api/teacher/quiz/generate",
            json={
                "text": "The water cycle: water evaporates, condenses into clouds, and falls as rain.",
                "subject": "Science",
                "difficulty": "medium",
                "num_questions": 2,
                "options_count": 4,
            },
        )
    assert res.status_code == 200, res.text
    data = res.json()
    assert data["title"] == "Water Cycle"
    assert data["source"] == "text"
    assert data["char_count"] > 0
    assert data["subject"] == "Science"
    assert len(data["questions"]) == 2
    q0 = data["questions"][0]
    assert q0["question"]
    assert len(q0["options"]) == 4
    assert q0["correct_answer"] in q0["options"]
    assert "latency_ms" in data
    assert "model_hint" in data


def test_generate_invalid_json_retries_then_502(client: TestClient):
    calls = {"n": 0}

    def _bad_factory(*args, **kwargs):
        calls["n"] += 1

        async def _gen():
            yield "not json at all"

        return _gen()

    with patch(
        "app.api.routes.teacher_quiz.route_generate_with_fallback",
        side_effect=_bad_factory,
    ):
        res = client.post("/api/teacher/quiz/generate", json={"text": "Some text about fractions."})
    assert res.status_code == 502, res.text
    assert res.json()["detail"] == "AI returned unreadable quiz, try again"
    assert calls["n"] == 2


def test_generate_empty_input_returns_422(client: TestClient):
    res = client.post("/api/teacher/quiz/generate", json={})
    assert res.status_code == 422, res.text
    res2 = client.post("/api/teacher/quiz/generate", json={"text": "   ", "material_id": "", "topic": ""})
    assert res2.status_code == 422, res2.text


def test_generate_from_material_id_uses_extraction(client: TestClient):
    import io

    up = client.post(
        "/api/materials/upload",
        files={
            "file": (
                "lesson.txt",
                io.BytesIO(b"Photosynthesis is how plants make food using sunlight and water."),
                "text/plain",
            )
        },
        data={"title": "Photosynthesis Lesson", "subject": "Biology"},
    )
    assert up.status_code in (200, 201), up.text
    material_id = up.json()["id"]
    raw = json.dumps(
        {
            "title": "Photosynthesis Quiz",
            "questions": [
                {
                    "question": "What do plants use for photosynthesis?",
                    "options": ["Sunlight", "Moonlight", "Wind", "Rain"],
                    "correct_answer": "Sunlight",
                    "explanation": "Plants use sunlight for photosynthesis.",
                }
            ],
        }
    )
    captured: dict = {}

    def _factory(*args, **kwargs):
        captured["args"] = args
        captured["kwargs"] = kwargs

        async def _gen():
            yield raw

        return _gen()

    with patch(
        "app.api.routes.teacher_quiz.route_generate_with_fallback",
        side_effect=_factory,
    ):
        res = client.post("/api/teacher/quiz/generate", json={"material_id": material_id, "num_questions": 1})
    assert res.status_code == 200, res.text
    data = res.json()
    assert data["source"] == "material"
    assert data["title"] == "Photosynthesis Quiz"
    assert len(data["questions"]) == 1
    prompt_sent = str(captured.get("args") or []) + str(captured.get("kwargs") or "")
    assert "Photosynthesis" in prompt_sent
