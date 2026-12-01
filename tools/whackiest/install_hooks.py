#!/usr/bin/env python3
"""Cross-platform installer for wHACKiest git hooks (Windows, macOS, Linux).

Copies commit_hook.py -> .git/hooks/prepare-commit-msg and
validate_commit_msg.py -> .git/hooks/commit-msg, then marks them
executable where the OS supports it. Run from anywhere inside the repo:

    python tools/whackiest/install_hooks.py
"""

from __future__ import annotations

import os
import shutil
import stat
import subprocess
import sys
from pathlib import Path


def git_dir() -> Path:
    try:
        out = subprocess.run(
            ["git", "rev-parse", "--absolute-git-dir"],
            capture_output=True,
            text=True,
            check=True,
            timeout=15,
        ).stdout.strip()
    except (subprocess.CalledProcessError, FileNotFoundError):
        sys.exit("not a git repo (or git not installed)")
    return Path(out)


def main() -> int:
    src_dir = Path(__file__).resolve().parent
    hooks = {
        "commit_hook.py": "prepare-commit-msg",
        "validate_commit_msg.py": "commit-msg",
        "classifier.py": "classifier.py",
    }
    for src in hooks:
        if not (src_dir / src).exists():
            sys.exit(f"missing hook source: {src}")
    hook_dir = git_dir() / "hooks"
    hook_dir.mkdir(parents=True, exist_ok=True)
    for src, dest in hooks.items():
        dst = hook_dir / dest
        shutil.copy2(src_dir / src, dst)
        if os.name == "posix":
            dst.chmod(dst.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
        print(f"installed: {dst}")
    print(
        "tip: also run `pre-commit install --hook-type commit-msg && pre-commit install`"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
