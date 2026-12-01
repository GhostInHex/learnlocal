"""Seed a bit of December 2026 into scheduled_classes so My Week looks alive.

Run from the learnlocal/ directory:
    .venv/bin/python scripts/seed_december_2026.py

Idempotent: skips dates that already have an event with the same title.
"""

import asyncio
import sys

sys.path.insert(0, ".")

from app.services import db

EVENTS = [
    (
        "Maths revision circle",
        "Mathematics",
        "Warm-up problems and times-table games before the winter test.",
        "2026-12-02T09:00:00",
        "2026-12-02T10:00:00",
    ),
    (
        "Science lab: water cycle",
        "Science",
        "Demo and drawings - how rain travels from sea to sky.",
        "2026-12-03T10:00:00",
        "2026-12-03T11:00:00",
    ),
    (
        "Reading buddies",
        "English",
        "Pair up and read one story aloud, then swap.",
        "2026-12-04T09:30:00",
        "2026-12-04T10:15:00",
    ),
    (
        "Live quiz Friday",
        "General",
        "Friendly class quiz - fastest fingers, no pressure.",
        "2026-12-05T11:00:00",
        "2026-12-05T11:45:00",
    ),
    (
        "Number games",
        "Mathematics",
        "Dice and card games that secretly teach addition.",
        "2026-12-09T09:00:00",
        "2026-12-09T10:00:00",
    ),
    (
        "Village walk: leaf collection",
        "Science",
        "Collect five different leaves and sort them by shape.",
        "2026-12-10T10:00:00",
        "2026-12-10T11:30:00",
    ),
    (
        "Story writing hour",
        "English",
        "Write a three-line story about winter in the village.",
        "2026-12-11T09:30:00",
        "2026-12-11T10:30:00",
    ),
    (
        "Practice test",
        "Mathematics",
        "Short practice set - show your working, stars for effort.",
        "2026-12-12T11:00:00",
        "2026-12-12T11:45:00",
    ),
    (
        "Art afternoon",
        "Art",
        "Draw the festival lights you saw this week.",
        "2026-12-16T14:00:00",
        "2026-12-16T15:00:00",
    ),
    (
        "Winter break begins",
        "General",
        "No classes for two weeks - rest, play, and read one book.",
        "2026-12-19T09:00:00",
        "2026-12-19T09:30:00",
    ),
]


async def main() -> None:
    existing = await db.get_all_scheduled_classes()
    seen = {(e["title"], e["start_datetime"]) for e in existing}
    added = 0
    for title, subject, desc, start, end in EVENTS:
        if (title, start) in seen:
            print(f"skip (already there): {start[:10]} {title}")
            continue
        await db.create_scheduled_class(
            title=title,
            subject=subject,
            description=desc,
            start_datetime=start,
            end_datetime=end,
            created_by="seed-script",
        )
        print(f"added: {start[:10]} {title}")
        added += 1
    print(f"done - {added} new, {len(existing)} were already there")


if __name__ == "__main__":
    asyncio.run(main())
