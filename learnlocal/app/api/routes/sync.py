"""
app/api/routes/sync.py — Content Packs (S3), AWS S3 / USB Hub Sync (S2),
and Multi-Classroom Roster Sync endpoints.
"""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel

from app.api.routes.auth import get_current_teacher
from app.services import sync_service

router = APIRouter(prefix="/api/sync", tags=["sync"])


class RosterImportRequest(BaseModel):
    students: list[dict[str, Any]]


@router.get("/status")
async def sync_status(_teacher: dict = Depends(get_current_teacher)) -> dict[str, Any]:
    return await sync_service.get_sync_status()


@router.post("/push")
async def push_to_hub(
    subject: str | None = Query(default=None),
    _teacher: dict = Depends(get_current_teacher),
) -> dict[str, Any]:
    return await sync_service.sync_push_to_hub(subject=subject)


@router.post("/pull")
async def pull_from_hub(
    _teacher: dict = Depends(get_current_teacher),
) -> dict[str, Any]:
    return await sync_service.sync_pull_from_hub()


@router.get("/packs/export")
async def export_pack(
    subject: str | None = Query(default=None),
    _teacher: dict = Depends(get_current_teacher),
) -> Response:
    pack_bytes, _ = await sync_service.export_content_pack(subject=subject)
    slug = (subject or "all").lower().replace(" ", "_")
    return Response(
        content=pack_bytes,
        media_type="application/zip",
        headers={
            "Content-Disposition": f'attachment; filename="learnlocal_{slug}.learnpack.zip"'
        },
    )


@router.post("/packs/import")
async def import_pack(
    file: UploadFile = File(...),
    teacher: dict = Depends(get_current_teacher),
) -> dict[str, Any]:
    raw = await file.read()
    if len(raw) > 20 * 1024 * 1024:
        raise HTTPException(
            status_code=400, detail="Content pack exceeds 20 MB upload limit."
        )
    try:
        return await sync_service.import_content_pack(
            raw, uploaded_by=teacher.get("username") or "teacher"
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/roster/export")
async def export_roster(
    _teacher: dict = Depends(get_current_teacher),
) -> dict[str, Any]:
    return await sync_service.export_roster_sync()


@router.post("/roster/import")
async def import_roster(
    body: RosterImportRequest,
    _teacher: dict = Depends(get_current_teacher),
) -> dict[str, Any]:
    return await sync_service.import_roster_sync(body.model_dump())
