"""
app/core/report_card.py — pure parent-report-card builders (no DB, no PDF lib).

Kept free of heavy imports so unit tests can run without the app venv.
The PDF renderer in app/api/routes/students.py consumes summarize_report_card().
"""

from __future__ import annotations

from datetime import datetime, timedelta

from app.core.text_formatting import sanitize_display_name


def summarize_report_card(
    student: dict,
    mastery_by_topic: list[dict] | None,
    sessions: list[dict] | None,
) -> dict:
    """Top-3 mastered topics, bottom-2 focus topics, one home-practice line.

    Works with zero quiz data — then the card says what is being worked on
    instead of failing.
    """
    name = sanitize_display_name((student or {}).get("name"))
    mastery = sorted(
        mastery_by_topic or [],
        key=lambda m: float(m.get("mastery") or 0.0),
        reverse=True,
    )
    top = [
        {
            "topic": m.get("topic", "—"),
            "mastery": round(float(m.get("mastery") or 0.0), 2),
        }
        for m in mastery[:3]
    ]
    focus = [
        {
            "topic": m.get("topic", "—"),
            "mastery": round(float(m.get("mastery") or 0.0), 2),
        }
        for m in sorted(
            mastery_by_topic or [],
            key=lambda m: float(m.get("mastery") or 0.0),
        )[:2]
    ]
    if focus:
        weak = focus[0]["topic"]
        practice_line = (
            f"Ask {name} to explain {weak} in their own words, "
            "then try 2 small examples together."
        )
    else:
        practice_line = (
            f"{name} is just getting started — "
            f"{len(sessions or [])} learning session(s) so far. "
            "Ask them what they enjoyed most this week."
        )
    today = datetime.utcnow().date()
    return {
        "name": name,
        "grade_level": str((student or {}).get("grade_level") or "—"),
        "language": (student or {}).get("language") or "en",
        "week_range": f"{(today - timedelta(days=6)).isoformat()} to {today.isoformat()}",
        "top_topics": top,
        "focus_topics": focus,
        "practice_line": practice_line,
        "has_data": bool(mastery),
    }


def build_report_card_sms(data: dict) -> str:
    """<=5-line plain-text summary a teacher can copy into any messaging app."""
    top = (
        ", ".join(
            f"{t['topic']} ({round(t['mastery'] * 100)}%)" for t in data["top_topics"]
        )
        or "not enough data yet"
    )
    focus = (
        ", ".join(
            f"{t['topic']} ({round(t['mastery'] * 100)}%)" for t in data["focus_topics"]
        )
        or "—"
    )
    lines = [
        f"LearnLocal update for {data['name']} (Grade {data['grade_level']}, {data['week_range']}):",
        f"Strong in: {top}",
        f"Focus next: {focus}",
        f"At home: {data['practice_line']}",
    ]
    sms = "\n".join(lines)
    return sms if len(sms) <= 600 else sms[:597] + "..."
