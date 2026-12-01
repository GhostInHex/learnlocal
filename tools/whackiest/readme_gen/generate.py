#!/usr/bin/env python3
"""Personalized README generator. Offline-first; LLM upgrade via OPENAI_API_KEY.

Reads: PROBLEM_STATEMENT.md (or HACKATHON_BRIEF env), repo file tree, package
manifests. Writes README.md, preserving manual sections outside the
<!-- whackiest:start --> ... <!-- whackiest:end --> block.
"""

from __future__ import annotations

import json
import os
import re
import sys
from pathlib import Path

START = "<!-- whackiest:start -->"
END = "<!-- whackiest:end -->"

IGNORE_DIRS = {
    ".git",
    "node_modules",
    ".venv",
    "venv",
    "__pycache__",
    "dist",
    ".next",
    ".husky",
}

TEMPLATES: dict[str, list[str]] = {
    "ai-ml": ["Overview", "Model", "Dataset", "Metrics", "Run Inference"],
    "fintech": ["Use Case", "Transaction Flow", "Security", "Compliance Notes"],
    "web-app": ["Features", "Architecture", "Install", "Usage"],
    "dev-tool": ["Install", "Commands", "Integrations", "Config"],
}

CATEGORY_SIGNALS: list[tuple[str, str, float]] = [
    (
        r"(model|training|dataset|embedding|inference|pipeline|\.ipynb|requirements.*torch|transformers)",
        "ai-ml",
        2.0,
    ),
    (r"(payment|ledger|stripe|upi|transaction|kyc|bank|fintech)", "fintech", 2.0),
    (
        r"(package\.json|vite|next\.config|app/|routes/|pages/|components/|electron|pwa|frontend)",
        "web-app",
        1.5,
    ),
    (r"(cli\.py|bin/|commands|argparse|click|commander)", "dev-tool", 1.5),
]

# explicit track/problem declarations in the brief override tree heuristics
BRIEF_CATEGORY_HINTS: list[tuple[str, str]] = [
    (
        r"offline-first|adaptive learning|rural schools|low-bandwidth|classroom",
        "web-app",
    ),
    (r"micro-credential|skill verification|vocational", "web-app"),
    (r"job matching|job board|informal.*workers", "web-app"),
    (r"fintech|transaction|payment ledger", "fintech"),
    (r"developer tool|cli|sdk|integration", "dev-tool"),
]


def repo_tree(root: Path, limit: int = 200) -> list[str]:
    out: list[str] = []
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [
            d for d in dirnames if d not in IGNORE_DIRS and not d.startswith(".")
        ]
        rel = os.path.relpath(dirpath, root)
        depth = 0 if rel == "." else rel.count(os.sep) + 1
        if depth > 3:
            dirnames[:] = []
            continue
        for f in sorted(filenames)[:40]:
            p = f"{rel}/{f}" if rel != "." else f
            out.append(p)
            if len(out) >= limit:
                return out
    return out


def detect_category(tree: list[str], brief: str) -> str:
    bl = brief.lower()
    for pattern, cat in BRIEF_CATEGORY_HINTS:
        if re.search(pattern, bl):
            return cat  # explicit problem statement wins over tree guesses
    scores = {"ai-ml": 0.0, "fintech": 0.0, "web-app": 0.0, "dev-tool": 0.0}
    blob = "\n".join(tree) + "\n" + bl
    for pattern, cat, weight in CATEGORY_SIGNALS:
        if re.search(pattern, blob, re.IGNORECASE):
            scores[cat] += weight
    best = max(scores, key=lambda k: scores[k])
    return best if scores[best] > 0 else "web-app"


def detect_tech(root: Path, tree: list[str]) -> list[str]:
    tech: list[str] = []
    blob = "\n".join(tree)
    for name, label in [
        ("package.json", None),
        ("requirements.txt", "Python"),
        ("pyproject.toml", "Python"),
        ("Dockerfile", "Docker"),
        ("electron", "Electron"),
        ("next.config", "Next.js"),
        ("vite.config", "Vite"),
        ("tailwind", "Tailwind"),
        ("prisma", "Prisma"),
        (".tsx", "React"),
        (".ipynb", "Jupyter"),
    ]:
        if name.lower() in blob.lower() and label and label not in tech:
            tech.append(label)
    pkg = root / "package.json"
    alt = root / "learnlocal" / "frontend" / "package.json"
    for p in (pkg, alt):
        if p.exists():
            try:
                deps = {**json.loads(p.read_text()).get("dependencies", {})}
                for dep, label in [
                    ("next", "Next.js"),
                    ("react", "React"),
                    ("electron", "Electron"),
                    ("vite", "Vite"),
                ]:
                    if dep in deps and label not in tech:
                        tech.append(label)
            except Exception:
                pass
    return tech or ["See repo tree"]


def read_brief(root: Path) -> str:
    for name in ("PROBLEM_STATEMENT.md", "HACKATHON_BRIEF.md", "BRIEF.md"):
        p = root / name
        if p.exists():
            return p.read_text(encoding="utf-8", errors="replace")[:3000]
    return os.environ.get("HACKATHON_BRIEF", "")


def build_offline_readme(
    title: str, category: str, tech: list[str], brief: str, tree: list[str]
) -> str:
    sections = TEMPLATES[category]
    title = (title or "project").strip().replace("_", " ").replace(
        "-", " "
    ).title() or "Project"
    brief_lines = (
        [l.strip("# ").strip() for l in brief.strip().splitlines() if l.strip()]
        if brief.strip()
        else []
    )
    # skip markdown headings, use first real sentence
    quote = next(
        (l for l in brief_lines if len(l) > 20), "Auto-generated project README."
    )[:160]
    lines = [f"# {title}", "", f"> {quote}", ""]
    lines += [f"- **Category:** {category}", f"- **Tech:** {', '.join(tech)}", ""]
    interesting = [t for t in tree if not t.startswith(("package-lock", ".git"))][:25]
    for s in sections:
        lines += [f"## {s}", ""]
        if s == "Features":
            lines += ["- " + t for t in interesting[:8]] + [""]
        elif s == "Install":
            lines += [
                "```bash",
                "git clone <repo-url>",
                "cd <repo-dir>",
                "# follow per-package install steps",
                "```",
                "",
            ]
        elif s == "Model":
            lines += [
                "Document model architecture, checkpoints, and training command here.",
                "",
            ]
        elif s == "Dataset":
            lines += ["Document data sources, license, and preprocessing here.", ""]
        elif s == "Metrics":
            lines += [
                "| Metric | Score |",
                "| --- | --- |",
                "| _fill in_ | _fill in_ |",
                "",
            ]
        elif s == "Transaction Flow":
            lines += [
                "1. Initiate → 2. Validate → 3. Settle (fill in project specifics).",
                "",
            ]
        elif s == "Security":
            lines += [
                "- Secrets via env vars; never commit keys.",
                "- Validate all money inputs server-side.",
                "",
            ]
        elif s == "Commands":
            lines += ["```bash", "<binary> --help", "```", ""]
        else:
            lines += ["_Auto-detected section — expand with project specifics._", ""]
    return "\n".join(lines).rstrip() + "\n"


def try_llm(
    title: str, category: str, tech: list[str], brief: str, tree: list[str]
) -> str | None:
    key = os.environ.get("OPENAI_API_KEY", "")
    if not key:
        return None
    import json as _json
    import urllib.request

    prompt = (
        f"Write a concise project README in markdown for '{title}'.\n"
        f"Category: {category}. Tech: {', '.join(tech)}.\n"
        f"Hackathon brief:\n{brief[:2000]}\n\nRepo tree (truncated):\n"
        + "\n".join(tree[:120])
        + f"\n\nUse exactly these sections: {', '.join(TEMPLATES[category])}. "
        "Be concrete, no lorem ipsum, no generic filler. Max 120 lines."
    )
    body = _json.dumps(
        {
            "model": os.environ.get("OPENAI_MODEL", "gpt-4o-mini"),
            "messages": [{"role": "user", "content": prompt}],
        }
    ).encode()
    try:
        req = urllib.request.Request(
            "https://api.openai.com/v1/chat/completions",
            data=body,
            headers={
                "Authorization": f"Bearer {key}",
                "Content-Type": "application/json",
            },
        )
        with urllib.request.urlopen(req, timeout=60) as resp:
            data = _json.loads(resp.read().decode())
        return data["choices"][0]["message"]["content"].strip()
    except Exception as e:
        print(f"whackiest: LLM failed ({e}), using offline template.", file=sys.stderr)
        return None


def merge_readme(existing: str, auto: str) -> str:
    block = f"{START}\n{auto.rstrip()}\n{END}\n"
    if START in existing and END in existing:
        return re.sub(
            f"{re.escape(START)}.*?{re.escape(END)}",
            block.strip(),
            existing,
            flags=re.DOTALL,
        )
    preserved = existing.strip()
    if preserved and preserved != "#":
        return preserved + "\n\n" + block
    return block


def main() -> int:
    root = Path(sys.argv[1]) if len(sys.argv) > 1 else Path.cwd()
    title = os.environ.get("PROJECT_TITLE", "") or root.name
    tree = repo_tree(root)
    brief = read_brief(root)
    category = detect_category(tree, brief)
    tech = detect_tech(root, tree)
    print(f"whackiest: category={category} tech={tech}", file=sys.stderr)
    auto = try_llm(title, category, tech, brief, tree) or build_offline_readme(
        title, category, tech, brief, tree
    )
    readme = root / "README.md"
    existing = (
        readme.read_text(encoding="utf-8", errors="replace") if readme.exists() else ""
    )
    readme.write_text(merge_readme(existing, auto), encoding="utf-8")
    print(f"whackiest: README.md updated (category {category}).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
