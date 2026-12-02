"""tests/test_http_metrics.py — observability middleware + summary endpoint.

Unit tests run with no network; the route test uses TestClient against a tmp
database, following the pattern in test_teacher_quiz_generate.py.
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
from app.services import http_metrics


@pytest.fixture()
def clean_metrics():
    http_metrics.reset()
    yield
    http_metrics.reset()


def test_normalize_path_collapses_ids():
    assert http_metrics.normalize_path("/api/students/42/progress") == (
        "/api/students/{id}/progress"
    )
    assert http_metrics.normalize_path("/api/sessions/abcdef1234567890/messages") == (
        "/api/sessions/{id}/messages"
    )
    assert (
        http_metrics.normalize_path("/api/teacher/heatmap") == "/api/teacher/heatmap"
    )


def test_summary_counts_errors_and_latency(clean_metrics):
    http_metrics.record_event("GET", "/api/a", 200, 10.0)
    http_metrics.record_event("GET", "/api/a", 200, 20.0)
    http_metrics.record_event("POST", "/api/b", 500, 40.0)
    summary = http_metrics.get_summary()
    assert summary["total_requests"] == 3
    assert summary["error_count"] == 1
    assert summary["error_rate"] == pytest.approx(0.3333)
    assert summary["avg_latency_ms"] == pytest.approx(23.33)
    assert summary["p95_latency_ms"] == pytest.approx(40.0)
    by_route = {r["route"]: r for r in summary["routes"]}
    assert by_route["GET /api/a"]["hits"] == 2
    assert by_route["POST /api/b"]["errors"] == 1


def test_summary_tracks_active_devices(clean_metrics):
    http_metrics.record_event("GET", "/api/a", 200, 5.0, client_key="1.2.3.4|ua")
    http_metrics.record_event("GET", "/api/a", 200, 5.0, client_key="1.2.3.4|ua")
    http_metrics.record_event("GET", "/api/a", 200, 5.0, client_key="5.6.7.8|other")
    assert http_metrics.get_summary()["active_devices"] == 2


def test_stale_devices_expire(clean_metrics):
    import time

    http_metrics._devices["old|ua"] = time.time() - 10_000
    http_metrics.record_event("GET", "/api/a", 200, 5.0, client_key="new|ua")
    assert http_metrics.get_summary()["active_devices"] == 1


def test_recent_activity_lists_newest_first(clean_metrics):
    http_metrics.record_event("GET", "/api/first", 200, 1.0)
    http_metrics.record_event("POST", "/api/second", 201, 2.0)
    recent = http_metrics.get_summary()["recent"]
    assert [e["path"] for e in recent] == ["/api/second", "/api/first"]
    assert recent[0]["status"] == 201


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_observability.db"
    monkeypatch.setattr(settings, "DB_PATH", str(db_file))
    monkeypatch.setattr(settings, "MATERIALS_DIR", str(tmp_path / "materials"))
    monkeypatch.setattr(settings, "SYNC_FOLDER_PATH", str(tmp_path / "sync_hub"))
    monkeypatch.setattr(settings, "ELEVENLABS_CACHE_DIR", str(tmp_path / "el_cache"))
    monkeypatch.setattr(settings, "ELEVENLABS_API_KEY", "")
    monkeypatch.setenv("ENV_FILE", str(tmp_path / ".env.test"))
    http_metrics.reset()
    with TestClient(app) as tc:
        r = tc.post(
            "/api/auth/setup",
            json={"username": "teacher1", "password": "password123", "display_name": "T"},
        )
        assert r.status_code in (200, 201), r.text
        tc.headers.update({"Authorization": f"Bearer {r.json()['token']}"})
        yield tc
    http_metrics.reset()


def test_metrics_summary_requires_teacher(client: TestClient):
    anon = TestClient(app)
    res = anon.get("/api/metrics/summary")
    assert res.status_code in (401, 403), res.text


def test_metrics_summary_reflects_live_traffic(client: TestClient):
    before = client.get("/api/metrics/summary").json()["total_requests"]
    health = client.get("/api/health")
    assert health.status_code == 200
    summary = client.get("/api/metrics/summary").json()
    assert summary["total_requests"] > before
    assert summary["active_devices"] >= 1
    assert summary["requests_per_minute"] >= 1
    assert summary["avg_latency_ms"] is not None
    routes = {r["route"] for r in summary["routes"]}
    assert "GET /api/health" in routes
    assert any(e["path"] == "/api/health" for e in summary["recent"])
    # The metrics endpoint itself must not pollute the numbers.
    assert not any(r["route"].startswith("GET /api/metrics") for r in summary["routes"])
