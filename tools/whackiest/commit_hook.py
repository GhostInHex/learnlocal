#!/usr/bin/env python3
"""prepare-commit-msg hook: suggest a wHACKiest commit message.

Install: symlink/copy to .git/hooks/prepare-commit-msg (or call from .husky/).
Never blocks on input() when stdin is not a TTY (IDEs, `git commit -m`).
"""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
try:
    from classifier import has_secret, suggest_message
except ModuleNotFoundError:  # installed as a copied hook in .git/hooks/
    for _candidate in (
        Path(__file__).resolve().parent / "classifier.py",
        Path(__file__).resolve().parents[2] / "tools" / "whackiest" / "classifier.py",
    ):
        if _candidate.exists():
            sys.path.insert(0, str(_candidate.parent))
            break
    try:
        from classifier import has_secret, suggest_message
    except ModuleNotFoundError:
        print("whackiest: classifier not found - skipping suggestion.", file=sys.stderr)
        sys.exit(0)

DIFF_CAP_LINES = 300


def run(cmd: list[str]) -> str:
    try:
        return subprocess.run(
            cmd, capture_output=True, text=True, check=False, timeout=15
        ).stdout
    except Exception:
        return ""


def main() -> int:
    commit_msg_file = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    source = sys.argv[2] if len(sys.argv) > 2 else ""

    status = run(["git", "diff", "--cached", "--name-only"])
    changed_files = [l.strip() for l in status.splitlines() if l.strip()]
    if not changed_files:
        return 0  # nothing staged — leave editor alone

    diff = run(["git", "diff", "--cached", "--no-color", "-U1"])
    diff = "\n".join(diff.splitlines()[: DIFF_CAP_LINES * 4])

    if has_secret(diff):
        print(
            "whackiest: BLOCKED — possible secret in staged diff. Remove it first.",
            file=sys.stderr,
        )
        return 1

    suggestion, ranked = suggest_message(changed_files, diff)

    ambiguous = (
        len(ranked) >= 2
        and ranked[0].score > 0
        and ranked[0].score - ranked[1].score < 1.5
    )

    existing = ""
    if (
        commit_msg_file
        and commit_msg_file.exists()
        and source not in ("merge", "squash")
    ):
        try:
            existing = commit_msg_file.read_text(encoding="utf-8", errors="replace")
        except OSError:
            existing = ""

    # Respect `git commit -m "..."`: only prepend suggestion as a comment hint.
    if source == "message":
        if commit_msg_file:
            with commit_msg_file.open("a", encoding="utf-8") as fh:
                fh.write(f"\n# whackiest suggestion: {suggestion}\n")
        else:
            print(f"whackiest suggestion: {suggestion}")
        return 0

    body_lines = [
        suggestion,
        "",
        f"# whackiest: {ranked[0].prefix} {ranked[0].score:.0f} pts — {'; '.join(ranked[0].reasons[:2]) or 'heuristic'}",
    ]
    if ambiguous:
        body_lines.append(
            f"# ambiguous: {ranked[0].prefix} vs {ranked[1].prefix} — pick one, or split the commit."
        )

    if sys.stdin.isatty():
        print(f"\nwhackiest suggestion: {suggestion}")
        if ambiguous:
            print(f"  also considered: {ranked[1].prefix} ({ranked[1].score:.0f} pts)")
        try:
            ans = (
                input(
                    "  [Enter] accept · [e]dit · [o]verride type · [k]eep my message: "
                )
                .strip()
                .lower()
            )
        except (EOFError, KeyboardInterrupt):
            ans = ""
        if ans in ("k", "keep"):
            return 0
        if ans in ("o", "override"):
            print(
                "  1 whack  2 unbreak  3 polish  4 brainwave  5 experiment  6 blueprint  7 scribble  8 tune  9 checkpoint"
            )
            try:
                pick = input("  number: ").strip()
            except (EOFError, KeyboardInterrupt):
                pick = ""
            names = [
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
            if pick.isdigit() and 1 <= int(pick) <= 9:
                desc = (
                    suggestion.split(": ", 1)[1]
                    if ": " in suggestion
                    else "staged changes"
                )
                suggestion = f"{names[int(pick) - 1]}: {desc}"
                body_lines[0] = suggestion
            else:
                print("  invalid pick — keeping suggestion.")
        elif ans in ("e", "edit"):
            try:
                suggestion = input(f"  message [{suggestion}]: ").strip() or suggestion
            except (EOFError, KeyboardInterrupt):
                pass
            body_lines[0] = suggestion

    new_content = "\n".join(body_lines) + "\n"
    if existing and not existing.startswith("#"):
        # keep dev's draft below the suggestion as reference
        new_content += f"\n# your draft was:\n# {existing.strip()}\n"

    if commit_msg_file:
        commit_msg_file.write_text(new_content, encoding="utf-8")
    else:
        print(new_content)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
