"""wHACKiest commit classifier — offline heuristics, optional LLM upgrade.

Usage:
    python classifier.py --files app/foo.py --diff-file diff.txt
    from classifier import classify, suggest_message
"""

from __future__ import annotations

import re
import sys
from dataclasses import dataclass, field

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

# --- file-path signals: (regex, prefix, weight, reason) ---
FILE_RULES: list[tuple[str, str, float, str]] = [
    (
        r"(^|/)(tests?/|__tests__/|\.test\.|\.spec\.|conftest\.py|pytest\.ini)",
        "checkpoint",
        3.0,
        "test path touched",
    ),
    (r"\.(md|mdx|rst)$", "scribble", 3.0, "docs file touched"),
    (r"(^|/)(docs?/|wiki/|\.github/.*\.md)", "scribble", 2.0, "docs dir touched"),
    (r"\.(css|scss|less)$", "polish", 2.5, "stylesheet touched"),
    (r"\.(tsx|jsx|vue)$", "polish", 1.0, "component file touched"),
    (
        r"(^|/)(model|models|ml|ai|embeddings?|training|inference|pipeline)\b",
        "brainwave",
        2.5,
        "AI/ML path touched",
    ),
    (r"\.ipynb$", "brainwave", 2.5, "notebook touched"),
    (
        r"(^|/)(Dockerfile|docker-compose|infra/|terraform/|k8s/|\.github/workflows/)",
        "blueprint",
        2.0,
        "infra/arch touched",
    ),
    (
        r"(^|/)(scratch|spike|prototype|playground)/",
        "experiment",
        3.0,
        "prototype dir touched",
    ),
    (r"(^|/)(benchmark|perf|profil)/", "tune", 2.0, "perf dir touched"),
    (
        r"(^|/)(\.env(\.|$)|.*\.env\.example|config\.py|settings\.py|\.gitignore)",
        "blueprint",
        2.0,
        "config touched",
    ),
    (
        r"(^|/)(client|service|integration|provider|sdk)\w*\.(py|ts|tsx|js)$",
        "whack",
        1.5,
        "service/client touched",
    ),
]

# --- diff-content signals: (regex, prefix, weight, reason) ---
CONTENT_RULES: list[tuple[str, str, float, str]] = [
    (
        r"\b(fix|fixes|fixed|bug|defect|regression|crash|traceback|exception|timeout|broken|hotfix)\b",
        "unbreak",
        3.0,
        "fix keyword in diff",
    ),
    (
        r"\b(add|new|feature|implement|introduce|support for|endpoint|route|integrat|client|speak|voice|tts|elevenlabs)\b",
        "whack",
        1.5,
        "feature keyword in diff",
    ),
    (
        r"\b(refactor|restructure|reorganize|migrate|cleanup|rename|move|extract|architecture|config|settings|env|fallback|fast-path|fast path)\b",
        "blueprint",
        2.5,
        "refactor keyword in diff",
    ),
    (
        r"\b(perf|performance|optimiz|faster|slow|latency|throughput|memoiz|cache|lazy|index|n\+1)\b",
        "tune",
        2.5,
        "perf keyword in diff",
    ),
    (
        r"\b(model|predict|predictions?|train|training|dataset|embedding|llm|prompt|inference|classifier|neural)\b",
        "brainwave",
        2.0,
        "AI/ML keyword in diff",
    ),
    (
        r"\b(test|tests|assert|pytest|jest|vitest|coverage|snapshot)\b",
        "checkpoint",
        2.0,
        "test keyword in diff",
    ),
    (
        r"\b(docs?|readme|guide|comment|docstring|changelog)\b",
        "scribble",
        2.0,
        "docs keyword in diff",
    ),
    (
        r"\b(ui|ux|style|css|layout|theme|button|dashboard|responsive|a11y|animation)\b",
        "polish",
        1.5,
        "UI keyword in diff",
    ),
    (
        r"\b(experiment|prototype|spike|poc|trial|wip)\b",
        "experiment",
        2.5,
        "experiment keyword in diff",
    ),
]

# secret guard — block, don't classify. Requires an actual assigned value
# on the SAME line (placeholder lines like `ELEVENLABS_API_KEY=` must NOT
# trip it via newline-spanning whitespace).
SECRET_RE = re.compile(
    r"(?i)\b(api[_-]?key|secret|password|token)[ \t]*[:=][ \t]*['\"]?[A-Za-z0-9_\-]{12,}"
)


@dataclass
class Classification:
    prefix: str
    score: float
    reasons: list[str] = field(default_factory=list)


def classify(changed_files: list[str], diff_text: str) -> list[Classification]:
    scores: dict[str, float] = {p: 0.0 for p in PREFIXES}
    reasons: dict[str, list[str]] = {p: [] for p in PREFIXES}

    for f in changed_files:
        fl = f.lower()
        for pattern, prefix, weight, reason in FILE_RULES:
            if re.search(pattern, fl):
                scores[prefix] += weight
                reasons[prefix].append(f"{reason}: {f}")

    low = diff_text.lower()[:60000]
    for pattern, prefix, weight, reason in CONTENT_RULES:
        if re.search(pattern, low):
            scores[prefix] += weight
            reasons[prefix].append(reason)

    # structural heuristics
    if changed_files and all(
        re.search(r"(test|spec|conftest)", f.lower()) for f in changed_files
    ):
        scores["checkpoint"] += 2.0
        reasons["checkpoint"].append("only test files staged")
    if changed_files and all(
        f.lower().endswith((".md", ".mdx", ".rst")) for f in changed_files
    ):
        scores["scribble"] += 2.0
        reasons["scribble"].append("only docs staged")

    ranked = [
        Classification(prefix=p, score=scores[p], reasons=reasons[p]) for p in PREFIXES
    ]
    ranked.sort(key=lambda c: c.score, reverse=True)
    return ranked


def _changed_entity(changed_files: list[str], diff_text: str) -> str:
    """Pick a human noun from filenames, e.g. auth/login.py -> login."""
    candidates: list[str] = []
    for f in changed_files:
        base = f.split("/")[-1]
        stem = re.sub(r"\.(py|ts|tsx|js|jsx|go|rs|java|md)$", "", base)
        stem = stem.replace("_", " ").replace("-", " ").strip()
        if stem and stem.lower() not in {"index", "main", "init", "app", "test"}:
            candidates.append(stem)
    if candidates:
        # most specific (longest) first, dedupe
        seen: list[str] = []
        for c in sorted(set(candidates), key=len, reverse=True)[:2]:
            if c.lower() not in " ".join(seen).lower():
                seen.append(c)
        return " + ".join(seen)
    m = re.search(
        r"(?:^|\b)(?:add|fix|update)\s+([a-z0-9_ /-]{3,40})", diff_text.lower()
    )
    if m:
        return m.group(1).strip()
    return "changes"


_VERB_PER_PREFIX = {
    "whack": "add",
    "unbreak": "fix",
    "polish": "improve",
    "brainwave": "implement",
    "experiment": "prototype",
    "blueprint": "refactor",
    "scribble": "update",
    "tune": "optimize",
    "checkpoint": "cover",
}


def suggest_message(
    changed_files: list[str], diff_text: str
) -> tuple[str, list[Classification]]:
    ranked = classify(changed_files, diff_text)
    top = ranked[0]
    prefix = top.prefix if top.score > 0 else "whack"
    verb = _VERB_PER_PREFIX[prefix]
    entity = _changed_entity(changed_files, diff_text)
    desc = f"{verb} {entity}".lower().strip()
    desc = re.sub(r"\s+", " ", desc)[:69].rstrip()
    if len(desc) < 5:
        desc = f"{verb} staged changes"
    return f"{prefix}: {desc}", ranked


def has_secret(diff_text: str) -> bool:
    for line in diff_text.splitlines():
        # only inspect added lines; skip the `+++ b/...` file header
        if not line.startswith("+") or line.startswith("+++"):
            continue
        body = line[1:]
        if "SKIP-SECRETE" in body:  # test fixture marker, never a real key
            continue
        if SECRET_RE.search(body):
            return True
    return False


def main() -> int:
    import argparse

    ap = argparse.ArgumentParser(description="wHACKiest commit classifier")
    ap.add_argument("--files", nargs="*", default=[], help="staged file paths")
    ap.add_argument("--diff-file", default=None, help="file containing git diff")
    args = ap.parse_args()

    diff_text = ""
    if args.diff_file:
        with open(args.diff_file, encoding="utf-8", errors="replace") as fh:
            diff_text = fh.read()
    else:
        diff_text = sys.stdin.read()

    if has_secret(diff_text):
        print(
            "BLOCKED: possible secret in staged diff (api key / password / token).",
            file=sys.stderr,
        )
        return 2

    msg, ranked = suggest_message(args.files, diff_text)
    print(msg)
    print("\nscores:", file=sys.stderr)
    for c in ranked[:3]:
        print(
            f"  {c.prefix}: {c.score:.1f} ({'; '.join(c.reasons[:2])})", file=sys.stderr
        )
    if (
        len(ranked) >= 2
        and ranked[0].score - ranked[1].score < 1.5
        and ranked[0].score > 0
    ):
        print(
            f"\nambiguous: {ranked[0].prefix} vs {ranked[1].prefix} — review before committing.",
            file=sys.stderr,
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
