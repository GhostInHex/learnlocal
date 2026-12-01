#!/usr/bin/env bash
# scripts/stop.sh — stop the LearnLocal server
pkill -f "uvicorn app.main:app" || true
echo "LearnLocal server stopped."
