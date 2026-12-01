#!/usr/bin/env bash
# Install wHACKiest hooks into the current repo.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HOOK_SRC="$ROOT/commit_hook.py"
VALIDATE_SRC="$ROOT/validate_commit_msg.py"

git rev-parse --git-dir >/dev/null 2>&1 || { echo "not a git repo"; exit 1; }
HOOK_DIR="$(git rev-parse --absolute-git-dir)/hooks"

cp "$HOOK_SRC" "$HOOK_DIR/prepare-commit-msg"
cp "$VALIDATE_SRC" "$HOOK_DIR/commit-msg"
chmod +x "$HOOK_DIR/prepare-commit-msg" "$HOOK_DIR/commit-msg"
echo "installed: $HOOK_DIR/prepare-commit-msg + commit-msg"
