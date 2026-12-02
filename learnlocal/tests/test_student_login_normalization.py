"""tests/test_student_login_normalization.py — phone-keyboard login robustness.

Phone keyboards autocapitalize and add trailing spaces. Signup stores a
normalized (stripped, lowercased) username, so login must normalize the same
way instead of 401ing. PINs are stripped of surrounding whitespace too.

Also pins down GET /api/students/{unknown} -> 404, which is the signal the
student layout uses to redirect stale profiles to sign-in instead of
rendering the nameless "Learner" shell.
"""

from __future__ import annotations

import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.core.config import settings
from app.main import app


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_login_norm.db"
    monkeypatch.setattr(settings, "DB_PATH", str(db_file))
    monkeypatch.setattr(settings, "MATERIALS_DIR", str(tmp_path / "materials"))
    monkeypatch.setattr(settings, "SYNC_FOLDER_PATH", str(tmp_path / "sync_hub"))
    monkeypatch.setattr(settings, "ELEVENLABS_CACHE_DIR", str(tmp_path / "el_cache"))
    monkeypatch.setattr(settings, "ELEVENLABS_API_KEY", "")
    # Hermetic: the local .env enables SEED_DEMO, whose lifespan seeding would
    # create the demo teacher and break /api/auth/setup below.
    monkeypatch.setattr(settings, "SEED_DEMO", False)
    monkeypatch.setenv("ENV_FILE", str(tmp_path / ".env.test"))
    with TestClient(app) as tc:
        r = tc.post(
            "/api/auth/setup",
            json={"username": "teacher1", "password": "password123", "display_name": "T"},
        )
        assert r.status_code in (200, 201), r.text
        yield tc


def _signup(client: TestClient, username: str = "ashatest") -> dict:
    res = client.post(
        "/api/auth/student/signup",
        json={
            "name": "Asha Test",
            "username": username,
            "pin": "1234",
            "grade_level": "7th",
            "language": "en",
        },
    )
    assert res.status_code == 200, res.text
    return res.json()


def test_login_accepts_capitalized_and_padded_username(client: TestClient):
    created = _signup(client)
    res = client.post(
        "/api/auth/student/login", json={"username": " AshaTest ", "pin": "1234"}
    )
    assert res.status_code == 200, res.text
    assert res.json()["student_id"] == created["student_id"]
    assert res.json()["name"] == "Asha Test"


def test_login_accepts_padded_pin(client: TestClient):
    _signup(client)
    res = client.post(
        "/api/auth/student/login", json={"username": "ashatest", "pin": " 1234 "}
    )
    assert res.status_code == 200, res.text


def test_login_still_rejects_wrong_pin_and_unknown_user(client: TestClient):
    _signup(client)
    bad_pin = client.post(
        "/api/auth/student/login", json={"username": "ashatest", "pin": "0000"}
    )
    assert bad_pin.status_code == 401
    unknown = client.post(
        "/api/auth/student/login", json={"username": "nosuchuser", "pin": "1234"}
    )
    assert unknown.status_code == 401


def test_teacher_login_accepts_padded_username(client: TestClient):
    res = client.post(
        "/api/auth/teacher/login",
        json={"username": " Teacher1 ", "password": "password123"},
    )
    assert res.status_code == 200, res.text


def test_change_pin_accepts_padded_current_pin(client: TestClient):
    created = _signup(client)
    res = client.post(
        "/api/auth/student/change-pin",
        json={
            "student_id": created["student_id"],
            "current_pin": " 1234 ",
            "new_pin": "5678",
            "confirm_pin": "5678",
        },
    )
    assert res.status_code == 200, res.text
    relogin = client.post(
        "/api/auth/student/login", json={"username": "ashatest", "pin": "5678"}
    )
    assert relogin.status_code == 200, relogin.text


def test_unknown_student_returns_404(client: TestClient):
    res = client.get("/api/students/does-not-exist")
    assert res.status_code == 404
