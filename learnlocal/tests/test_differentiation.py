"""LearnLocal differentiation tests: parent report cards, teacher co-pilot, branding.

Pure-function tests (report-card summary/SMS, reteach builder, branding scan)
run anywhere. Route tests need the app venv (fastapi, httpx, reportlab) and
follow the same TestClient + tmp-DB pattern as test_hackathon_features.py.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.core.report_card import build_report_card_sms, summarize_report_card
from app.core.reteach import build_reteach_plan, reteach_activity

# ── Report card: pure builders ────────────────────────────

STUDENT = {"name": "Asha", "grade_level": "5th", "language": "kn"}
MASTERY = [
    {"topic": "Fractions", "mastery": 0.9, "level": "advanced"},
    {"topic": "Decimals", "mastery": 0.7, "level": "proficient"},
    {"topic": "Photosynthesis", "mastery": 0.5, "level": "developing"},
    {"topic": "Algebra", "mastery": 0.2, "level": "beginner"},
]


def test_report_card_summary_picks_top_and_focus():
    data = summarize_report_card(STUDENT, MASTERY, [])
    assert data["name"] == "Asha"
    assert [t["topic"] for t in data["top_topics"]] == [
        "Fractions",
        "Decimals",
        "Photosynthesis",
    ]
    assert [t["topic"] for t in data["focus_topics"]] == ["Algebra", "Photosynthesis"]
    assert "Algebra" in data["practice_line"]
    assert data["has_data"] is True


def test_report_card_empty_state_never_500s():
    data = summarize_report_card(STUDENT, [], [])
    assert data["has_data"] is False
    assert data["top_topics"] == []
    assert "just getting started" in data["practice_line"]
    sms = build_report_card_sms(data)
    assert sms.count("\n") <= 4
    assert len(sms) <= 600


def test_report_card_sms_shape():
    data = summarize_report_card(STUDENT, MASTERY, [])
    sms = build_report_card_sms(data)
    lines = sms.splitlines()
    assert len(lines) <= 5
    assert len(sms) <= 600
    assert "Asha" in lines[0]
    assert "Fractions" in sms
    assert "At home:" in sms


# ── Reteach plan: pure builder ────────────────────────────


def _candidates():
    return [
        {
            "topic": "Fractions",
            "avg_mastery": 0.25,
            "attempts": 5,
            "affected_students": [
                {"id": "s1", "name": "Ravi", "mastery": 0.2},
                {"id": "s2", "name": "Meera", "mastery": 0.3},
            ],
            "class_size": 4,
        },
        {
            "topic": "Decimals",
            "avg_mastery": 0.8,
            "attempts": 9,
            "affected_students": [],
            "class_size": 4,
        },
    ]


def test_reteach_plan_cards_and_grouping():
    plan = build_reteach_plan(_candidates(), 4)
    assert plan["focus_count"] == 2
    assert plan["cards"][0]["topic"] == "Fractions"
    assert plan["cards"][0]["affected_count"] == 2
    assert plan["cards"][0]["suggested_grouping"] == "Whole-class mini-lesson"
    assert "paper folding" in plan["cards"][0]["suggested_activity"]
    assert plan["cards"][0]["estimated_minutes"] == 15


def test_reteach_plan_empty_state():
    plan = build_reteach_plan([], 4)
    assert plan["cards"] == []
    assert plan["focus_count"] == 0
    assert "No stuck topics" in plan["message"]


def test_reteach_activity_fallback_and_matching():
    assert "paper folding" in reteach_activity("Fractions basics")
    assert "draw-and-label" in reteach_activity("Photosynthesis").lower()
    generic = reteach_activity("Some Topic Nobody Listed")
    assert "Some Topic Nobody Listed" in generic


# ── Branding: no stale brand strings in the product ────────────
#
# The stale product name is spelled without a literal so this file
# itself stays clean; the fragments below reassemble it at runtime.

_STALE = "opti" + "learn"
_STALE_TITLE = "Opti" + "Learn"
_STALE_CAPS = _STALE.upper()
_STALE_CAMEL = "opti" + "Learn"

FRONTEND_SRC = Path(__file__).resolve().parent.parent / "frontend" / "src"
FRONTEND_PATTERNS = [
    r"E2B",
    r"26B",
    r"Gemma [0-9]",
    _STALE_CAMEL,
    _STALE_TITLE,
    _STALE_CAPS,
]
# Concrete leak patterns in backend user-facing strings (SSE errors, PDF text).
BACKEND_PATTERNS = [r"Gemma 4 E2B", rf"{_STALE}\.local", _STALE_TITLE]


def _scan(tree: Path, patterns: list[str], suffixes: tuple[str, ...]) -> list[str]:
    hits = []
    compiled = [re.compile(p) for p in patterns]
    for path in sorted(tree.rglob("*")):
        if not path.is_file() or path.suffix not in suffixes:
            continue
        try:
            text = path.read_text(encoding="utf-8", errors="ignore")
        except OSError:
            continue
        for rx in compiled:
            if rx.search(text):
                hits.append(f"{path.relative_to(tree)}: {rx.pattern}")
    return hits


def test_frontend_has_no_brand_leaks():
    hits = _scan(FRONTEND_SRC, FRONTEND_PATTERNS, (".js", ".jsx", ".css", ".html"))
    assert hits == [], f"brand leaks in frontend/src: {hits}"


def test_backend_user_strings_have_no_brand_leaks():
    routes = Path(__file__).resolve().parent.parent / "app" / "api" / "routes"
    hits = _scan(routes, BACKEND_PATTERNS, (".py",))
    assert hits == [], f"brand leaks in backend routes: {hits}"


# ── Route tests (need app venv) ───────────────────────────
#
# NOTE: heavy imports (app.main, app.core.config) are function-local on
# purpose. test_groq_routing.py swaps sys.modules["app.core.config"] at
# collection time and test_hackathon_features.py restores it; importing the
# app at this module's top would bind a stale settings object and break
# every DB-path override in the suite. Collection-time imports here must
# stay limited to stdlib + app.core.* (which never touch app.core.config).

try:
    from fastapi.testclient import TestClient  # noqa: F401

    _HAVE_APP = True
except Exception:  # pragma: no cover - venv-only
    _HAVE_APP = False


requires_app = pytest.mark.skipif(not _HAVE_APP, reason="needs app venv")


def _teacher_and_students(tc, names=("Ravi", "Meera", "Asha")):
    r = tc.post(
        "/api/auth/setup",
        json={
            "username": "teacher1",
            "password": "password123",
            "display_name": "Ms. Asha",
        },
    )
    assert r.status_code in (200, 201), r.text
    headers = {"Authorization": f"Bearer {r.json()['token']}"}
    ids = []
    for i, name in enumerate(names):
        sr = tc.post(
            "/api/students",
            json={
                "name": name,
                "age": 11,
                "language": "kn",
                "grade_level": "5th",
            },
        )
        assert sr.status_code in (200, 201), sr.text
        ids.append(sr.json()["id"])
    return headers, ids


@requires_app
def test_report_card_pdf_and_sms(tmp_path, monkeypatch):
    from app.core.config import settings
    from app.main import app as _fastapi_app
    from fastapi.testclient import TestClient

    monkeypatch.setattr(settings, "DB_PATH", str(tmp_path / "t.db"))
    with TestClient(_fastapi_app) as tc:
        headers, (sid, *_) = _teacher_and_students(tc)
        assert tc.get(f"/api/students/{sid}/report-card").status_code == 401
        pdf = tc.get(f"/api/students/{sid}/report-card", headers=headers)
        assert pdf.status_code == 200, pdf.text
        assert pdf.headers["content-type"] == "application/pdf"
        assert pdf.content.startswith(b"%PDF") and len(pdf.content) > 1000
        sms = tc.get(f"/api/students/{sid}/report-card?format=sms", headers=headers)
        assert sms.status_code == 200
        assert len(sms.json()["sms"].splitlines()) <= 5
        assert (
            tc.get(
                "/api/students/does-not-exist/report-card", headers=headers
            ).status_code
            == 404
        )
        assert (
            tc.get(
                f"/api/students/{sid}/report-card?format=xml", headers=headers
            ).status_code
            == 422
        )


@requires_app
def test_reteach_plan_and_practice_focus(tmp_path, monkeypatch):
    from app.core.config import settings
    from app.main import app as _fastapi_app
    from fastapi.testclient import TestClient

    monkeypatch.setattr(settings, "DB_PATH", str(tmp_path / "t.db"))
    with TestClient(_fastapi_app) as tc:
        headers, ids = _teacher_and_students(tc)
        assert tc.get("/api/teacher/reteach-plan").status_code == 401
        # Two stuck students (all-wrong x3 on Fractions), one fine.
        for sid in ids[:2]:
            for q in range(3):
                r = tc.post(
                    "/api/quiz/submit",
                    json={
                        "student_id": sid,
                        "topic": "Fractions",
                        "answers": [
                            {
                                "question_id": f"q{q}",
                                "answer": "wrong",
                                "correct_answer": "right",
                            }
                        ],
                    },
                )
                assert r.status_code == 200, r.text
        good = tc.post(
            "/api/quiz/submit",
            json={
                "student_id": ids[2],
                "topic": "Fractions",
                "answers": [
                    {"question_id": "q0", "answer": "right", "correct_answer": "right"}
                ],
            },
        )
        assert good.status_code == 200, good.text

        plan = tc.get("/api/teacher/reteach-plan", headers=headers)
        assert plan.status_code == 200, plan.text
        cards = plan.json()["cards"]
        assert any(c["topic"] == "Fractions" for c in cards)
        frac = next(c for c in cards if c["topic"] == "Fractions")
        assert frac["affected_count"] == 2
        assert frac["suggested_activity"]

        focus = tc.post(
            "/api/teacher/practice-focus", headers=headers, json={"topic": "Fractions"}
        )
        assert focus.status_code == 200
        assert focus.json()["practice_focus_topic"] == "Fractions"
        daily = tc.get(f"/api/practice/daily/{ids[0]}")
        assert daily.status_code == 200, daily.text
        assert daily.json()["practice_focus"] == "Fractions"
        assert daily.json()["weak_topics"][0] == "Fractions"
        cleared = tc.post(
            "/api/teacher/practice-focus", headers=headers, json={"topic": ""}
        )
        assert cleared.json()["practice_focus_topic"] is None
