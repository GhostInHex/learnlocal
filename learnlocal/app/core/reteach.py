"""
app/core/reteach.py — pure Monday-morning co-pilot builders (no DB, no LLM).

Kept free of heavy imports so unit tests can run without the app venv.
The route in app/api/routes/teacher.py supplies candidates from
db.get_reteach_candidates() and returns build_reteach_plan().
"""

from __future__ import annotations

from datetime import datetime

# Keyword → concrete classroom activity. Topics are free-form teacher text,
# so match loosely and fall back to a generic activity when nothing hits.
RETEACH_ACTIVITIES: list[tuple[str, str]] = [
    (
        "fraction",
        "Concrete manipulatives: paper folding and sharing snacks — show, don't tell, then pair practice.",
    ),
    (
        "decimal",
        "Place-value chart race on the board, then partner worksheets with money examples.",
    ),
    (
        "algebra",
        "Balance-scale demo with real objects, then solve two guided equations in pairs.",
    ),
    (
        "geometry",
        "Draw-and-label relay: teams sketch shapes from word clues, then measure together.",
    ),
    (
        "photosynthesis",
        "Draw-and-label relay of the leaf cycle, then act out sun–water–air roles.",
    ),
    (
        "evaporation",
        "Bowl-of-water observation demo, then pairs sequence the water-cycle steps on cards.",
    ),
    (
        "grammar",
        "Sentence-building cards: pairs assemble and fix one sentence at a time.",
    ),
    ("reading", "Echo reading in pairs, then one retell-back question per student."),
    (
        "multiplication",
        "Array building with bottle caps, then chant-and-write fact pairs.",
    ),
    (
        "division",
        "Share-out circles with counters, then two guided problems on slates.",
    ),
]


def reteach_activity(topic: str) -> str:
    """Pick a concrete activity for a topic, with a generic fallback."""
    lowered = (topic or "").lower()
    for keyword, activity in RETEACH_ACTIVITIES:
        if keyword in lowered:
            return activity
    return (
        f"Concrete-first reteach of {topic}: demo with everyday objects, "
        "then guided pair practice with one exit-check question."
    )


def build_reteach_plan(candidates: list[dict], total_students: int) -> dict:
    """Turn stuck-topic candidates into Monday-morning reteach cards (no LLM)."""
    cards = []
    for c in candidates:
        affected = c.get("affected_students") or []
        fraction = len(affected) / max(total_students, 1)
        if fraction >= 0.5:
            grouping = "Whole-class mini-lesson"
        elif fraction >= 0.25:
            grouping = "Small groups of 3–4"
        else:
            grouping = "Pairs"
        cards.append(
            {
                "topic": c.get("topic", "—"),
                "avg_mastery": c.get("avg_mastery", 0.0),
                "attempts": c.get("attempts", 0),
                "affected_students": affected,
                "affected_count": len(affected),
                "suggested_activity": reteach_activity(c.get("topic", "")),
                "suggested_grouping": grouping,
                "estimated_minutes": 30
                if len(affected) > 8
                else (20 if len(affected) > 3 else 15),
            }
        )
    return {
        "generated_at": datetime.utcnow().isoformat() + "Z",
        "focus_count": len(cards),
        "cards": cards,
        "message": (
            "No stuck topics right now — every attempted topic is above 40% average mastery."
            if not cards
            else f"{len(cards)} topic(s) need a reteach this week."
        ),
    }
