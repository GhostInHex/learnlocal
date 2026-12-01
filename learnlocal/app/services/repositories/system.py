"""app/services/repositories/system.py — SystemRepository over generated_cache, offline_sync_events, sync_logs."""

from __future__ import annotations

import json
import uuid

from datetime import datetime
from typing import Any

from app.services.repositories.base import _get_db, _row_to_dict


class SystemRepository:
    @staticmethod
    async def get_generated_cache(cache_key: str) -> dict[str, Any] | None:
        """Return a generated artifact cache entry by stable cache key."""
        async with _get_db() as db:
            cursor = await db.execute(
                "SELECT * FROM generated_cache WHERE cache_key = ?",
                (cache_key,),
            )
            row = await cursor.fetchone()
        return _row_to_dict(row) if row else None

    @staticmethod
    async def set_generated_cache(
        *,
        cache_key: str,
        feature: str,
        payload: str,
        input_hash: str = "",
        metadata: dict[str, Any] | None = None,
    ) -> None:
        """Persist generated artifact output across server restarts."""
        now = datetime.utcnow().isoformat()
        async with _get_db() as db:
            await db.execute(
                """
                INSERT INTO generated_cache (
                    cache_key, feature, input_hash, payload, metadata, created_at, updated_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(cache_key) DO UPDATE SET
                    feature = excluded.feature,
                    input_hash = excluded.input_hash,
                    payload = excluded.payload,
                    metadata = excluded.metadata,
                    updated_at = excluded.updated_at
                """,
                (
                    cache_key,
                    feature,
                    input_hash,
                    payload,
                    json.dumps(metadata or {}, ensure_ascii=False),
                    now,
                    now,
                ),
            )
            await db.commit()

    @staticmethod
    async def has_offline_sync_event(event_id: str) -> bool:
        async with _get_db() as db:
            cursor = await db.execute(
                "SELECT 1 FROM offline_sync_events WHERE event_id = ?", (event_id,)
            )
            row = await cursor.fetchone()
        return row is not None

    @staticmethod
    async def record_offline_sync_event(
        event_id: str, student_id: str, event_type: str
    ) -> bool:
        """Atomically record an offline sync event. Returns True if newly inserted, False if already synced."""
        async with _get_db() as db:
            cur = await db.execute(
                "INSERT OR IGNORE INTO offline_sync_events (event_id, student_id, event_type) VALUES (?, ?, ?)",
                (event_id, student_id, event_type),
            )
            await db.commit()
            return cur.rowcount > 0

    @staticmethod
    async def record_sync_log(
        provider: str, direction: str, summary: dict[str, Any], status: str = "ok"
    ) -> dict[str, Any]:
        log_id = str(uuid.uuid4())
        now = datetime.utcnow().isoformat()
        async with _get_db() as db:
            await db.execute(
                "INSERT INTO sync_logs (id, provider, direction, summary, status, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                (log_id, provider, direction, json.dumps(summary), status, now),
            )
            await db.commit()
        return {
            "id": log_id,
            "provider": provider,
            "direction": direction,
            "summary": summary,
            "status": status,
            "created_at": now,
        }

    @staticmethod
    async def list_sync_logs(limit: int = 15) -> list[dict[str, Any]]:
        async with _get_db() as db:
            cursor = await db.execute(
                "SELECT id, provider, direction, summary, status, created_at FROM sync_logs ORDER BY created_at DESC LIMIT ?",
                (limit,),
            )
            rows = await cursor.fetchall()
        out = []
        for r in rows:
            item = _row_to_dict(r)
            try:
                item["summary"] = json.loads(item.get("summary") or "{}")
            except Exception:
                item["summary"] = {}
            out.append(item)
        return out
