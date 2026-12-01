#!/usr/bin/env python3
"""commit-msg hook: validate `<prefix>: <description>` format. Exit 1 with hint on failure."""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
try:
    from classifier import COMMIT_RE, PREFIXES
except ModuleNotFoundError:  # installed hook: fall back to the embedded copy
    import re

    PREFIXES = [
        "whack",
        "unbreak",
        "polish",
        "brainwave",
        "experiment",
        "blueprint",
        "scribble",
        "tune",
        "checkpoint",
    ]
    COMMIT_RE = re.compile(
        r"^(whack|unbreak|polish|brainwave|experiment|blueprint|scribble|tune|checkpoint): [a-z].{4,71}$"
    )


def main() -> int:
    if len(sys.argv) < 2:
        print("usage: validate_commit_msg.py <commit-msg-file>", file=sys.stderr)
        return 1
    first = ""
    for line in (
        Path(sys.argv[1]).read_text(encoding="utf-8-sig", errors="replace").splitlines()
    ):
        s = line.strip()
        if s and not s.startswith("#"):
            first = s
            break
    if COMMIT_RE.match(first or ""):
        return 0
    print(f"invalid commit message: {first!r}", file=sys.stderr)
    print(
        "expected: <prefix>: <description> (5-72 chars, lowercase imperative)",
        file=sys.stderr,
    )
    print(f"prefix one of: {', '.join(PREFIXES)}", file=sys.stderr)
    print(
        "examples:\n  whack: add google login\n  unbreak: resolve api timeout issue",
        file=sys.stderr,
    )
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
