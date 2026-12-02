"""app/api/routes/metrics.py — live HTTP observability for teachers.

GET /api/metrics/summary serves aggregate request traffic, error rate,
latency (avg + P95) and active-device counts for the teacher Observability
tab. Teacher auth required; aggregates only, no client IPs or user agents
leave the server.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends

from app.api.routes.auth import get_current_teacher
from app.services import http_metrics

router = APIRouter(prefix="/api/metrics", tags=["metrics"])


@router.get("/summary")
async def metrics_summary(_teacher: dict = Depends(get_current_teacher)) -> dict:
    """Aggregate observability snapshot (polled every 2s by the dashboard)."""
    return http_metrics.get_summary()
