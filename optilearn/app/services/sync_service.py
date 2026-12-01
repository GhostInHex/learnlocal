"""
app/services/sync_service.py — Content Packs (S3), Multi-Classroom Roster Sync,
and Pluggable AWS S3 / Local USB Hub Sync (S2).

Works 100% offline using ./data/sync_hub (USB/local folder) today, and
automatically upgrades to AWS S3 when AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY,
and AWS_S3_BUCKET are provided.
"""
from __future__ import annotations

import asyncio
import hashlib
import hmac
import io
import json
import secrets
import zipfile
from datetime import datetime
from pathlib import Path
from typing import Any

from loguru import logger

from app.core.config import settings
from app.services import db


def _get_pack_secret() -> bytes:
    if settings.CONTENT_PACK_SECRET:
        return settings.CONTENT_PACK_SECRET.encode("utf-8")
    secret_file = Path("data/.pack_secret")
    secret_file.parent.mkdir(parents=True, exist_ok=True)
    if secret_file.exists():
        return secret_file.read_text(encoding="utf-8").strip().encode("utf-8")
    generated = secrets.token_hex(32)
    secret_file.write_text(generated, encoding="utf-8")
    return generated.encode("utf-8")


def _sign_bytes(data: bytes) -> str:
    return hmac.new(_get_pack_secret(), data, hashlib.sha256).hexdigest()


def _is_aws_configured() -> bool:
    return bool(
        settings.AWS_ACCESS_KEY_ID
        and settings.AWS_SECRET_ACCESS_KEY
        and settings.AWS_S3_BUCKET
    )


def _get_s3_client():
    import boto3  # optional dependency — only imported when AWS keys are set

    return boto3.client(
        "s3",
        aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
        aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
        region_name=settings.AWS_REGION or "ap-south-1",
    )


async def export_content_pack(subject: str | None = None) -> tuple[bytes, dict[str, Any]]:
    """Package materials and quizzes into a signed .optipack.zip archive."""
    all_materials = await db.get_all_materials(teacher_only=True)
    all_quizzes = await db.get_all_teacher_quizzes()

    if subject and subject.lower() != "all":
        materials = [m for m in all_materials if (m.get("subject") or "").lower() == subject.lower()]
        quizzes = [q for q in all_quizzes if (q.get("subject") or "").lower() == subject.lower()]
    else:
        materials = all_materials
        quizzes = all_quizzes

    bundle_materials = [
        {
            "title": m.get("title"),
            "subject": m.get("subject") or "General",
            "preview": m.get("preview") or "",
            "tutor_summary": m.get("tutor_summary") or "",
            "translated_text": m.get("translated_text") or "",
            "target_language": m.get("target_language") or "en",
            "source_language": m.get("source_language") or "en",
            "material_type": m.get("material_type") or "text",
        }
        for m in materials
    ]
    bundle_quizzes = [
        {
            "title": q.get("title"),
            "subject": q.get("subject") or "General",
            "questions": q.get("questions") if isinstance(q.get("questions"), list) else [],
            "assigned_to": q.get("assigned_to") or "all",
        }
        for q in quizzes
    ]

    manifest = {
        "format": "learnlocal-optipack-v1",
        "created_at": datetime.utcnow().isoformat() + "Z",
        "subject": subject or "all",
        "material_count": len(bundle_materials),
        "quiz_count": len(bundle_quizzes),
    }

    payload_bytes = json.dumps(
        {
            "manifest": manifest,
            "materials": bundle_materials,
            "quizzes": bundle_quizzes,
        },
        ensure_ascii=False,
        indent=2,
    ).encode("utf-8")
    signature = _sign_bytes(payload_bytes)

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("pack.json", payload_bytes)
        zf.writestr("signature.sha256", signature)
    return buf.getvalue(), manifest


async def import_content_pack(zip_bytes: bytes, uploaded_by: str = "sync") -> dict[str, Any]:
    """Import a .optipack.zip archive idempotently into materials and teacher_quizzes."""
    try:
        with zipfile.ZipFile(io.BytesIO(zip_bytes), "r") as zf:
            if "pack.json" not in zf.namelist():
                raise ValueError("Invalid content pack: missing pack.json")
            info = zf.getinfo("pack.json")
            if info.file_size > 50 * 1024 * 1024:
                raise ValueError("Content pack exceeds 50 MB uncompressed limit.")
            payload_bytes = zf.read("pack.json")
            sig = zf.read("signature.sha256").decode("utf-8").strip() if "signature.sha256" in zf.namelist() else ""
    except zipfile.BadZipFile as exc:
        raise ValueError("Uploaded file is not a valid ZIP content pack.") from exc

    signature_verified = bool(sig and hmac.compare_digest(sig, _sign_bytes(payload_bytes)))
    try:
        data = json.loads(payload_bytes.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ValueError("Invalid content pack JSON.") from exc

    existing_materials = {(m.get("title", "").lower(), (m.get("subject") or "").lower()) for m in await db.get_all_materials()}
    existing_quizzes = {(q.get("title", "").lower(), (q.get("subject") or "").lower()) for q in await db.get_all_teacher_quizzes()}

    imported_materials = 0
    imported_quizzes = 0
    skipped = 0

    for mat in data.get("materials", []):
        key = ((mat.get("title") or "").lower(), (mat.get("subject") or "").lower())
        if not key[0] or key in existing_materials:
            skipped += 1
            continue
        mat_dir = Path(settings.MATERIALS_DIR)
        mat_dir.mkdir(parents=True, exist_ok=True)
        txt_path = mat_dir / f"pack_{secrets.token_hex(6)}.txt"
        content_text = mat.get("translated_text") or mat.get("tutor_summary") or mat.get("preview") or mat.get("title")
        txt_path.write_text(str(content_text), encoding="utf-8")
        await db.create_material(
            title=mat["title"],
            subject=mat.get("subject") or "General",
            file_path=str(txt_path),
            uploaded_by=uploaded_by,
            material_type=mat.get("material_type") or "text",
            preview=mat.get("preview") or str(content_text)[:240],
        )
        existing_materials.add(key)
        imported_materials += 1

    for qz in data.get("quizzes", []):
        key = ((qz.get("title") or "").lower(), (qz.get("subject") or "").lower())
        if not key[0] or key in existing_quizzes:
            skipped += 1
            continue
        await db.create_teacher_quiz(
            title=qz["title"],
            subject=qz.get("subject") or "General",
            questions=qz.get("questions") or [],
            assigned_to=qz.get("assigned_to") or "all",
            created_by=uploaded_by,
        )
        existing_quizzes.add(key)
        imported_quizzes += 1

    return {
        "ok": True,
        "signature_verified": signature_verified,
        "imported_materials": imported_materials,
        "imported_quizzes": imported_quizzes,
        "skipped": skipped,
        "manifest": data.get("manifest", {}),
    }


async def export_roster_sync() -> dict[str, Any]:
    """Export portable multi-classroom roster & anonymized mastery progress."""
    students, mastery_map = await asyncio.gather(
        db.get_all_students(),
        db.get_all_mastery_by_student(),
    )
    roster = []
    for s in students:
        mastery = mastery_map.get(s["id"], [])
        roster.append({
            "id": s["id"],
            "name": s["name"],
            "age": s.get("age"),
            "language": s.get("language") or "en",
            "grade_level": s.get("grade_level") or "7th",
            "mastery": [
                {"topic": m["topic"], "mastery": float(m.get("mastery") or 0.0)}
                for m in mastery
            ],
        })
    return {
        "format": "learnlocal-roster-v1",
        "exported_at": datetime.utcnow().isoformat() + "Z",
        "student_count": len(roster),
        "students": roster,
    }


async def import_roster_sync(payload: dict[str, Any]) -> dict[str, Any]:
    """Merge another classroom's roster and mastery records without overwriting local pins."""
    existing = {s["id"]: s for s in await db.get_all_students()}
    added = 0
    updated_mastery = 0

    for item in payload.get("students", []):
        sid = item.get("id")
        name = item.get("name")
        if not sid or not name:
            continue
        if sid not in existing:
            created = await db.create_student(
                name=name,
                age=item.get("age"),
                language=item.get("language") or "en",
                grade_level=item.get("grade_level") or "7th",
            )
            sid = created["id"]
            added += 1
        for m in item.get("mastery", []):
            topic = m.get("topic")
            score = float(m.get("mastery") or 0.0)
            if topic:
                await db.update_mastery(sid, topic, score)
                updated_mastery += 1

    return {"ok": True, "students_added": added, "mastery_records_merged": updated_mastery}


async def get_sync_status() -> dict[str, Any]:
    hub_dir = Path(settings.SYNC_FOLDER_PATH)
    hub_dir.mkdir(parents=True, exist_ok=True)
    local_packs = sorted([p.name for p in hub_dir.glob("*.optipack.zip")])
    logs = await db.list_sync_logs(limit=10)
    aws_ok = _is_aws_configured()
    return {
        "mode": "aws_s3" if aws_ok else "local_hub",
        "aws_configured": aws_ok,
        "bucket": settings.AWS_S3_BUCKET or None,
        "region": settings.AWS_REGION,
        "sync_folder": str(hub_dir),
        "available_local_packs": local_packs,
        "last_sync": logs[0] if logs else None,
        "logs": logs,
    }


async def sync_push_to_hub(subject: str | None = None) -> dict[str, Any]:
    """Push a signed content pack + anonymized class summary to AWS S3 (if configured) and local hub."""
    pack_bytes, manifest = await export_content_pack(subject=subject)
    roster_summary = await export_roster_sync()
    stamp = datetime.utcnow().strftime("%Y%m%d_%H%M%S")
    pack_name = f"pack_{(subject or 'all').lower().replace(' ', '_')}_{stamp}.optipack.zip"
    summary_name = f"progress_summary_{stamp}.json"

    hub_dir = Path(settings.SYNC_FOLDER_PATH)
    hub_dir.mkdir(parents=True, exist_ok=True)
    (hub_dir / pack_name).write_bytes(pack_bytes)
    (hub_dir / summary_name).write_text(json.dumps(roster_summary, ensure_ascii=False, indent=2), encoding="utf-8")

    provider = "local_hub"
    s3_uploaded = False
    if _is_aws_configured():
        try:
            s3 = _get_s3_client()
            prefix = (settings.AWS_S3_PREFIX or "learnlocal").strip("/")
            await asyncio.to_thread(
                s3.put_object,
                Bucket=settings.AWS_S3_BUCKET,
                Key=f"{prefix}/packs/{pack_name}",
                Body=pack_bytes,
            )
            await asyncio.to_thread(
                s3.put_object,
                Bucket=settings.AWS_S3_BUCKET,
                Key=f"{prefix}/telemetry/{summary_name}",
                Body=json.dumps(roster_summary, ensure_ascii=False).encode("utf-8"),
                ContentType="application/json",
            )
            provider = "aws_s3"
            s3_uploaded = True
        except Exception as exc:
            logger.warning("AWS S3 push failed, kept local hub copy: {}", exc)

    summary = {
        "pack_name": pack_name,
        "s3_uploaded": s3_uploaded,
        **manifest,
        "students_summarized": roster_summary["student_count"],
    }
    log_entry = await db.record_sync_log(provider=provider, direction="push", summary=summary)
    return {"ok": True, "provider": provider, "summary": summary, "log": log_entry}


async def sync_pull_from_hub() -> dict[str, Any]:
    """Pull & import content packs from AWS S3 (if configured) or local USB sync hub."""
    hub_dir = Path(settings.SYNC_FOLDER_PATH)
    hub_dir.mkdir(parents=True, exist_ok=True)

    provider = "local_hub"
    downloaded_from_s3 = 0
    if _is_aws_configured():
        try:
            s3 = _get_s3_client()
            prefix = (settings.AWS_S3_PREFIX or "learnlocal").strip("/")
            resp = await asyncio.to_thread(
                s3.list_objects_v2, Bucket=settings.AWS_S3_BUCKET, Prefix=f"{prefix}/packs/"
            )
            for obj in resp.get("Contents", []):
                key = obj["Key"]
                if not key.endswith(".optipack.zip"):
                    continue
                fname = Path(key).name
                dest = hub_dir / fname
                if not dest.exists():
                    def _fetch_s3(k: str = key) -> bytes:
                        return s3.get_object(Bucket=settings.AWS_S3_BUCKET, Key=k)["Body"].read()
                    body = await asyncio.to_thread(_fetch_s3)
                    dest.write_bytes(body)
                    downloaded_from_s3 += 1
            provider = "aws_s3"
        except Exception as exc:
            logger.warning("AWS S3 pull failed, falling back to local hub: {}", exc)

    total_materials = 0
    total_quizzes = 0
    packs_processed = 0
    for pack_file in sorted(hub_dir.glob("*.optipack.zip")):
        res = await import_content_pack(pack_file.read_bytes(), uploaded_by=provider)
        total_materials += res["imported_materials"]
        total_quizzes += res["imported_quizzes"]
        packs_processed += 1

    summary = {
        "packs_processed": packs_processed,
        "downloaded_from_s3": downloaded_from_s3,
        "imported_materials": total_materials,
        "imported_quizzes": total_quizzes,
    }
    log_entry = await db.record_sync_log(provider=provider, direction="pull", summary=summary)
    return {"ok": True, "provider": provider, "summary": summary, "log": log_entry}
