"""HTTP observability for LearnLocal (Brownie Challenge 3).

In-memory request tracking with zero new dependencies, in keeping with the
offline-first single-process design. A middleware records every /api request
(method, normalized path, status, latency); GET /api/metrics/summary serves
aggregates to the teacher Observability tab, which polls every 2 seconds.

Deliberately NOT Prometheus/Grafana: no extra processes, no ports, no disk.
State resets on restart, which is fine for a live classroom dashboard.
"""

from __future__ import annotations

import re
import time
from collections import deque
from dataclasses import dataclass

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request

# Requests kept for the activity feed + latency percentiles.
_RECENT_LIMIT = 1000
# Per-minute buckets retained for the traffic chart.
_MINUTE_BUCKETS = 30
# A device counts as active if seen within this window.
_ACTIVE_WINDOW_S = 300

# Endpoints excluded so dashboard polling/docs don't inflate the numbers.
_EXCLUDED_PREFIXES = ("/api/metrics", "/docs", "/openapi.json", "/redoc")


@dataclass
class HttpEvent:
    ts: float
    method: str
    path: str
    status: int
    latency_ms: float


_events: deque[HttpEvent] = deque(maxlen=_RECENT_LIMIT)
_minute_buckets: dict[int, dict[str, int]] = {}
_devices: dict[str, float] = {}
_started_at: float = time.time()

_ID_SEGMENT = re.compile(r"^(?:\d+|[0-9a-fA-F-]{8,}|[0-9a-fA-F]{16,})$")


def normalize_path(path: str) -> str:
    """Collapse ID-like segments so /students/42 and /students/43 aggregate."""
    parts = []
    for segment in path.split("/"):
        if _ID_SEGMENT.match(segment):
            parts.append("{id}")
        else:
            parts.append(segment)
    return "/".join(parts)


def _client_key(request: Request) -> str:
    ip = request.client.host if request.client else "unknown"
    ua = (request.headers.get("user-agent") or "")[:80]
    return f"{ip}|{ua}"


def record_event(
    method: str,
    path: str,
    status: int,
    latency_ms: float,
    client_key: str = "",
) -> None:
    now = time.time()
    _events.append(
        HttpEvent(ts=now, method=method, path=path, status=status, latency_ms=latency_ms)
    )
    minute = int(now // 60)
    bucket = _minute_buckets.setdefault(minute, {"total": 0, "errors": 0})
    bucket["total"] += 1
    if status >= 400:
        bucket["errors"] += 1
    if client_key:
        _devices[client_key] = now
    _prune(minute)


def _prune(current_minute: int) -> None:
    cutoff = current_minute - _MINUTE_BUCKETS
    for minute in [m for m in _minute_buckets if m < cutoff]:
        del _minute_buckets[minute]
    device_cutoff = time.time() - _ACTIVE_WINDOW_S
    for key in [k for k, ts in _devices.items() if ts < device_cutoff]:
        del _devices[key]


def _percentile(values: list[float], percentile: int) -> float | None:
    if not values:
        return None
    ordered = sorted(values)
    index = min(
        len(ordered) - 1, max(0, round((percentile / 100) * (len(ordered) - 1)))
    )
    return round(ordered[index], 2)


def get_summary() -> dict:
    now = time.time()
    events = list(_events)
    total = len(events)
    errors = sum(1 for e in events if e.status >= 400)
    latencies = [e.latency_ms for e in events]

    current_minute = int(now // 60)
    _prune(current_minute)
    per_minute = [
        {
            "minute": m,
            "total": _minute_buckets.get(m, {"total": 0})["total"],
            "errors": _minute_buckets.get(m, {"total": 0, "errors": 0})["errors"],
        }
        for m in range(current_minute - _MINUTE_BUCKETS + 1, current_minute + 1)
    ]

    by_route: dict[str, dict] = {}
    for e in events:
        entry = by_route.setdefault(
            f"{e.method} {e.path}",
            {"route": f"{e.method} {e.path}", "hits": 0, "errors": 0, "_lat": []},
        )
        entry["hits"] += 1
        if e.status >= 400:
            entry["errors"] += 1
        entry["_lat"].append(e.latency_ms)
    routes = []
    for entry in by_route.values():
        lat = entry.pop("_lat")
        routes.append(
            {
                **entry,
                "avg_latency_ms": round(sum(lat) / len(lat), 2),
                "p95_latency_ms": _percentile(lat, 95),
            }
        )
    routes.sort(key=lambda r: r["hits"], reverse=True)

    recent = [
        {
            "method": e.method,
            "path": e.path,
            "status": e.status,
            "latency_ms": round(e.latency_ms, 2),
            "seconds_ago": int(now - e.ts),
        }
        for e in events[-25:][::-1]
    ]

    return {
        "uptime_seconds": int(now - _started_at),
        "total_requests": total,
        "error_count": errors,
        "error_rate": round(errors / total, 4) if total else 0.0,
        "avg_latency_ms": round(sum(latencies) / len(latencies), 2) if latencies else None,
        "p95_latency_ms": _percentile(latencies, 95),
        "requests_per_minute": _minute_buckets.get(current_minute, {"total": 0})["total"],
        "per_minute": per_minute,
        "active_devices": len(_devices),
        "routes": routes[:20],
        "recent": recent,
    }


def reset() -> None:
    """Clear all state (tests only)."""
    _events.clear()
    _minute_buckets.clear()
    _devices.clear()


class HttpMetricsMiddleware(BaseHTTPMiddleware):
    """Record every /api request. Fail-open: never breaks a response."""

    async def dispatch(self, request: Request, call_next):
        path = request.url.path
        if not path.startswith("/api") or path.startswith(_EXCLUDED_PREFIXES):
            return await call_next(request)
        start = time.monotonic()
        status = 500
        try:
            response = await call_next(request)
            status = response.status_code
            return response
        finally:
            try:
                record_event(
                    method=request.method,
                    path=normalize_path(path),
                    status=status,
                    latency_ms=(time.monotonic() - start) * 1000,
                    client_key=_client_key(request),
                )
            except Exception:
                pass
