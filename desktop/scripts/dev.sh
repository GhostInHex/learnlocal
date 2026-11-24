#!/usr/bin/env bash
# desktop/scripts/dev.sh — run the desktop app in dev mode (uses learnlocal/.venv directly)
#
# Usage (from desktop/ directory):
#   ./scripts/dev.sh
#
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DESKTOP_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
LEARNLOCAL_DIR="$(cd "$DESKTOP_DIR/../learnlocal" && pwd)"

cd "$DESKTOP_DIR"

if [ ! -d node_modules ]; then
    echo "Installing Electron dependencies..."
    npm install
fi

echo "Starting LearnLocal desktop (dev mode)..."
echo "  learnlocal dir: $LEARNLOCAL_DIR"
echo "  Uses .venv from learnlocal/ directly"
echo ""

npx electron .
