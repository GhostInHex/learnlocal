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
    if not tech:
        for _ext, _label in [
            (".py", "Python"),
            (".ts", "TypeScript"),
            (".tsx", "React"),
            (".jsx", "React"),
            (".js", "JavaScript"),
            (".ipynb", "Jupyter"),
            (".go", "Go"),
            (".rs", "Rust"),
        ]:
            if _ext in blob.lower() and _label not in tech:
                tech.append(_label)
    return tech or ["Undeclared (see repo tree)"]


def read_brief(root: Path) -> str:
    for name in ("PROBLEM_STATEMENT.md", "HACKATHON_BRIEF.md", "BRIEF.md"):
        p = root / name
        if p.exists():
            return p.read_text(encoding="utf-8", errors="replace")[:3000]
    return os.environ.get("HACKATHON_BRIEF", "")


def _sentences(brief: str) -> list[str]:
    # Split a brief into cleaned sentences for reuse in sections.
    text = re.sub(r"\s+", " ", brief.replace("#", " ")).strip()
    parts = re.split(r"(?<=[.!?])\s+", text)
    return [p.strip() for p in parts if len(p.strip()) > 25][:12]


def _pick(sentences: list[str], *patterns: str, fallback: str = "") -> str:
    for s in sentences:
        if any(re.search(p, s, re.IGNORECASE) for p in patterns):
            return s[:220]
    return fallback


def _nice_name(path: str) -> str:
    base = path.split("/")[-1]
    base = re.sub(r"\.(py|ts|tsx|js|jsx|go|rs|java|md|json|yaml|yml|toml)$", "", base)
    return base.replace("_", " ").replace("-", " ").strip() or path


def _top_dirs(tree: list[str]) -> list[str]:
    dirs: list[str] = []
    for item in tree:
        if "/" in item:
            d = item.split("/")[0]
            if d not in dirs:
                dirs.append(d)
    return dirs[:8]


def build_offline_readme(
    title: str, category: str, tech: list[str], brief: str, tree: list[str]
) -> str:
    sections = TEMPLATES[category]
    slug = (title or "project").strip().replace("_", " ").replace("-", " ")
    heading = slug.title() or "Project"
    codedir = slug.lower().replace(" ", "-")
    sentences = _sentences(brief)
    quote = next(iter(sentences), "Auto-generated project README.")[:160]
    lines = [f"# {heading}", "", f"> {quote}", ""]
    lines += [f"- **Category:** {category}", f"- **Tech:** {', '.join(tech)}", ""]
    interesting = [x for x in tree if not x.startswith(("package-lock", ".git"))][:25]
    has_py = any(x.endswith(".py") for x in tree)
    has_node = any(x.endswith("package.json") for x in tree)
    has_docker = any(x.lower().endswith("dockerfile") for x in tree)
    test_files = [x for x in tree if re.search(r"(test|spec)", x, re.IGNORECASE)][:5]
    model_files = [
        x
        for x in tree
        if re.search(r"(model|train|inference|pipeline|\.ipynb)", x, re.IGNORECASE)
    ][:5]
    money_files = [
        x
        for x in tree
        if re.search(
            r"(payment|transaction|ledger|stripe|checkout|order|cart|upi|kyc)",
            x,
            re.IGNORECASE,
        )
    ][:6]
    data_files = [
        x
        for x in tree
        if re.search(r"(data|dataset|\.csv|\.jsonl|\.parquet)", x, re.IGNORECASE)
    ][:5]
    config_files = [
        x
        for x in tree
        if re.search(r"(\.env|config|settings|pyproject\.toml|package\.json)", x)
    ][:6]
    integ_files = [
        x
        for x in tree
        if re.search(
            r"(client|service|integration|provider|sdk|stripe|openai|elevenlabs|prisma|supabase|postgres)",
            x,
            re.IGNORECASE,
        )
    ][:6]
    entry = next(
        (
            x
            for x in tree
            if x.split("/")[-1].lower()
            in ("app.py", "main.py", "server.py", "index.js", "index.ts")
        ),
        "app.py",
    )
    for s in sections:
        lines += [f"## {s}", ""]
        if s == "Overview":
            lines += [quote, ""]
            dirs = _top_dirs(tree)
            if dirs:
                lines += [
                    "Top-level layout: " + ", ".join(f"`{d}/`" for d in dirs) + ".",
                    "",
                ]
        elif s == "Features":
            lines += ["- " + _nice_name(x) + f" (`{x}`)" for x in interesting[:8]] + [
                ""
            ]
        elif s == "Architecture":
            dirs = _top_dirs(tree)
            if dirs:
                for d in dirs:
                    kids = [x for x in interesting if x.startswith(d + "/")][:2]
                    lines += [
                        f"- `{d}/`"
                        + (": " + ", ".join(f"`{k}`" for k in kids) if kids else "")
                    ]
                lines += [""]
            else:
                lines += [
                    "Single-directory project: "
                    + ", ".join(f"`{x}`" for x in interesting[:6])
                    + ".",
                    "",
                ]
        elif s == "Install":
            lines += ["```bash", "git clone <repo-url>", f"cd {codedir}", ""]
            if has_node:
                lines += ["npm install", "npm start"]
            elif has_py:
                req = (
                    "requirements.txt"
                    if any(x.endswith("requirements.txt") for x in tree)
                    else None
                )
                lines += [
                    f"pip install -r {req}" if req else "pip install -e .",
                    f"python {entry}",
                ]
            if has_docker:
                lines += ["# or: docker build -t " + codedir + " ."]
            lines += ["```", ""]
        elif s == "Usage":
            if has_node:
                lines += ["```bash", "npm start", "```", ""]
            else:
                lines += ["```bash", f"python {entry}", "```", ""]
            how = _pick(
                sentences, r"how to|usage|connect|join|pick|run|start", fallback=""
            )
            if how and how != quote:
                lines += [how, ""]
        elif s == "Model":
            if model_files:
                lines += ["- `" + x + "`" for x in model_files] + [""]
            mo = _pick(
                sentences, r"model|training|predict|llm|ollama|checkpoint", fallback=""
            )
            lines += [
                (
                    mo
                    if mo
                    else "Model files are listed above; document architecture and training command next to them."
                ),
                "",
            ]
        elif s == "Dataset":
            if data_files:
                lines += ["- `" + x + "`" for x in data_files] + [""]
            da = _pick(
                sentences, r"data|dataset|corpus|curriculum|content", fallback=""
            )
            if da:
                lines += [da, ""]
        elif s == "Metrics":
            me = _pick(
                sentences, r"metric|accuracy|eval|succeed|improv|score", fallback=""
            )
            if test_files:
                lines += [
                    "Validate with:",
                    "",
                    "```bash",
                    "pytest " + " ".join(test_files[:3]),
                    "```",
                    "",
                ]
            lines += [
                (
                    me
                    if me
                    else "No metrics declared yet — record accuracy and latency here once measured."
                ),
                "",
            ]
        elif s == "Run Inference":
            target = model_files[0] if model_files else entry
            lines += ["```bash", f"python {target}", "```", ""]
        elif s == "Use Case":
            u = _pick(
                sentences,
                r"problem|solves?|helps?|enables?|provides?|need|student|teacher|worker|user",
                fallback="",
            )
            lines += [(u if u else quote), ""]
        elif s == "Transaction Flow":
            if money_files:
                for i, x in enumerate(money_files, 1):
                    lines += [f"{i}. `{x}` — {_nice_name(x)}"]
                lines += [""]
            else:
                fl = _pick(
                    sentences,
                    r"pay|transact|ledger|settl|validat|money|order",
                    fallback="",
                )
                lines += [(fl if fl else quote), ""]
        elif s == "Security":
            lines += [
                "- Secrets via env vars; never commit keys.",
                "- Validate all money inputs server-side.",
                "",
            ]
            if any(".env" in x for x in tree):
                lines += [
                    "- `.env` files detected in the tree — keep them out of git.",
                    "",
                ]
        elif s == "Compliance Notes":
            c = _pick(
                sentences,
                r"complian|kyc|audit|regulat|privacy|licen[cs]e|consent|retention",
                fallback="",
            )
            if c:
                lines += [c, ""]
            elif any(x.lower().startswith("license") for x in tree):
                lines += ["See `LICENSE` for the project's licence terms.", ""]
            else:
                lines += [
                    "No regulated-data handling is declared in the repo — document it here if that changes.",
                    "",
                ]
        elif s == "Commands":
            lines += ["```bash", f"{codedir} --help", "```", ""]
            cli = [
                x for x in tree if re.search(r"(cli|command|bin/)", x, re.IGNORECASE)
            ][:4]
            if cli:
                lines += ["Entry points: " + ", ".join(f"`{x}`" for x in cli) + ".", ""]
        elif s == "Integrations":
            if integ_files:
                lines += ["- `" + x + "`" for x in integ_files] + [""]
            else:
                g = _pick(
                    sentences,
                    r"integrat|api|sdk|partner|third-party|service",
                    fallback="",
                )
                lines += [
                    (g if g else "No third-party integrations detected in the tree."),
                    "",
                ]
        elif s == "Config":
            if config_files:
                lines += ["- `" + x + "`" for x in config_files] + [""]
            else:
                lines += ["No config files detected — defaults live in code.", ""]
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


def normalize_text(text: str) -> str:
    """Strip trailing whitespace on every line and end the file with one newline.

    The repo's pre-commit gate (`trailing-whitespace`, run with --all-files)
    fails the build on any stray trailing space — including inside
    LLM-generated README content, which we don't control. Normalising here
    keeps the generator's output gate-clean by construction.
    """
    return "\n".join(line.rstrip() for line in text.splitlines()) + "\n"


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
    readme.write_text(normalize_text(merge_readme(existing, auto)), encoding="utf-8")
    print(f"whackiest: README.md updated (category {category}).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
