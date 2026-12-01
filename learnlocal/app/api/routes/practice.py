"""
app/api/routes/practice.py — Personalized Daily Practice (P1) and Student Offline Sync (S1).

All database access goes through app.services.db.
Designed for potato-mode hardware: uses existing teacher quizzes, materials,
class notes, and generated_cache first so Daily Practice loads instantaneously
without blocking the local LLM.
"""
from __future__ import annotations

import asyncio
import json
from datetime import datetime
import difflib
import re
from typing import Any

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from loguru import logger
from pydantic import BaseModel, Field

from app.core.languages import language_prompt_label
from app.services import db
from app.tools.agent_tools import update_progress

router = APIRouter(tags=["practice", "sync"])


class PracticeAnswerItem(BaseModel):
    question_id: str
    topic: str = "General"
    answer: str
    correct_answer: str
    hints_used: int = 0


class DailyPracticeSubmitRequest(BaseModel):
    student_id: str
    date: str | None = None
    answers: list[PracticeAnswerItem]
    offline_id: str | None = None


class OfflineEventItem(BaseModel):
    id: str
    type: str  # daily practice, flashcard review, scanned page save/practice, etc.
    payload: dict[str, Any] = Field(default_factory=dict)
    created_at: str | None = None


class StudentSyncRequest(BaseModel):
    student_id: str
    queued_events: list[OfflineEventItem] = Field(default_factory=list)


def _fallback_practice_questions(
    topics: list[str],
    grade_level: str,
    language: str,
    count: int = 10,
) -> list[dict[str, Any]]:
    """Deterministic, zero-latency practice questions when quizzes/LLM are absent."""
    bank = [
        ("Mathematics", "What is 3/4 + 1/4?", ["1", "3/8", "4/8", "2"], "1",
         "Both fractions already share the same denominator (4). Add the numerators: 3 + 1 = 4, and 4/4 = 1."),
        ("Mathematics", "If a bag has 24 mangoes shared equally among 6 students, how many does each get?", ["4", "6", "3", "5"], "4",
         "Divide 24 by 6: 24 / 6 = 4 mangoes per student."),
        ("Mathematics", "What is the perimeter of a rectangle with length 8 cm and width 5 cm?", ["26 cm", "40 cm", "13 cm", "16 cm"], "26 cm",
         "Perimeter = 2 x (length + width) = 2 x (8 + 5) = 26 cm."),
        ("Science", "Which part of a plant absorbs water and minerals from the soil?", ["Roots", "Leaves", "Flower", "Stem"], "Roots",
         "Roots anchor the plant and absorb water and dissolved minerals from soil."),
        ("Science", "What gas do plants take in during photosynthesis?", ["Carbon dioxide", "Oxygen", "Nitrogen", "Hydrogen"], "Carbon dioxide",
         "Plants use sunlight, water, and carbon dioxide to make glucose and release oxygen."),
        ("Science", "Water changes from liquid to vapour during which process?", ["Evaporation", "Condensation", "Freezing", "Melting"], "Evaporation",
         "Heating liquid water turns it into water vapour — this is evaporation."),
        ("English", "Choose the correct plural form of 'child':", ["children", "childs", "childes", "childrens"], "children",
         "'Child' is an irregular noun whose plural is 'children'."),
        ("English", "Which word is a verb in: 'Rani reads a book every evening'?", ["reads", "Rani", "book", "evening"], "reads",
         "A verb shows action — 'reads' is the action Rani does."),
        ("Social Studies", "Which direction does the sun appear to rise from?", ["East", "West", "North", "South"], "East",
         "Because Earth rotates west to east, the sun appears to rise in the East."),
        ("Mathematics", "What is 15% of 200?", ["30", "15", "20", "45"], "30",
         "10% of 200 is 20, and 5% is 10, so 15% is 20 + 10 = 30."),
        ("Science", "Which organ pumps blood through the human body?", ["Heart", "Lungs", "Stomach", "Brain"], "Heart",
         "The heart is a muscular organ that pumps blood through blood vessels."),
        ("Mathematics", "Solve for x: x + 9 = 17", ["8", "26", "9", "7"], "8",
         "Subtract 9 from both sides: x = 17 - 9 = 8."),
    ]
    lang_label = language_prompt_label(language)
    preferred = {t.lower() for t in topics if t}
    ordered = [b for b in bank if b[0].lower() in preferred] + [b for b in bank if b[0].lower() not in preferred]
    questions: list[dict[str, Any]] = []
    for idx in range(count):
        topic, q_text, options, ans, explanation = ordered[idx % len(ordered)]
        questions.append({
            "id": f"dp-{idx + 1}",
            "topic": topic,
            "question": q_text,
            "options": options,
            "correct_answer": ans,
            "explanation": explanation,
            "hints": [
                f"Focus on the key idea in {topic}.",
                explanation.split(".")[0] + ".",
                f"Check the option closest to: {ans[:1]}...",
            ],
            "difficulty": "review" if idx % 3 == 2 else "practice",
            "language": lang_label,
            "grade_level": grade_level,
        })
    return questions


def _build_flashcards(materials: list[dict[str, Any]], class_notes: list[dict[str, Any]]) -> list[dict[str, Any]]:
    cards: list[dict[str, Any]] = []
    for m in materials[:8]:
        summary = (m.get("tutor_summary") or m.get("preview") or m.get("translated_text") or "").strip()
        if not summary:
            continue
        cards.append({
            "id": f"mat-{m['id']}",
            "front": f"{m.get('subject') or 'Study'}: {m.get('title') or 'Material'}",
            "back": summary[:420],
            "topic": m.get("subject") or "General",
            "source": "material",
        })
    for n in class_notes[:6]:
        text = (n.get("notes_text") or "").strip()
        if not text:
            continue
        cards.append({
            "id": f"note-{n['id']}",
            "front": f"Class Notes: {n.get('subject') or 'Live Lesson'}",
            "back": text[:420],
            "topic": n.get("subject") or "General",
            "source": "class_notes",
        })
    if not cards:
        cards.append({
            "id": "starter-1",
            "front": "How to tackle a hard question",
            "back": "1) Read what is asked. 2) Break it into smaller steps. 3) Use the Hint Ladder if you get stuck!",
            "topic": "Study Skills",
            "source": "starter",
        })
    return cards


async def build_daily_practice(student_id: str) -> dict[str, Any]:
    student = await db.get_student(student_id)
    if student is None:
        raise HTTPException(status_code=404, detail="Student not found.")

    today = datetime.utcnow().date().isoformat()
    lang = student.get("language") or "en"
    grade = student.get("grade_level") or "7th"

    teacher_settings, mastery_rows, streak_days, materials, class_notes, teacher_quizzes = await asyncio.gather(
        db.get_teacher_settings(),
        db.get_student_mastery(student_id),
        db.get_student_streak_days(student_id),
        # B6: teacher_only=True so other students' Translate-&-Learn sessions
        # (which carry a student_id) never leak into this student's bundle.
        db.get_all_materials(teacher_only=True),
        db.list_student_class_notes(student_id),
        db.get_teacher_quizzes_for_student(student_id),
    )
    # Teacher-pinned focus from the co-pilot (empty when unset). It is part of
    # the cache key so pinning/clearing a topic rebuilds today's bundle.
    practice_focus = (teacher_settings.get("practice_focus_topic") or "").strip()
    cache_key = f"daily_practice:{student_id}:{today}:{lang}:{practice_focus or '-'}"
    cached = await db.get_generated_cache(cache_key)
    flashcards = _build_flashcards(materials, class_notes)
    quiz_count = len(teacher_quizzes)

    if cached and cached.get("payload"):
        try:
            raw_payload = cached["payload"]
            payload = json.loads(raw_payload) if isinstance(raw_payload, str) else dict(raw_payload)
            # B7: cached questions go stale when a teacher adds/removes quizzes.
            # quiz_count is stored on the payload; a mismatch forces a rebuild.
            if payload.get("quiz_count") is not None and payload.get("quiz_count") != quiz_count:
                raise ValueError("quiz set changed; rebuild daily practice")
            payload["streak_days"] = streak_days
            payload["flashcards"] = flashcards
            return payload
        except ValueError:
            pass  # fall through to rebuild below
        except Exception:
            pass

    weak_topics = [r["topic"] for r in mastery_rows if float(r.get("mastery") or 0.0) < 0.6]
    strong_topics = [r["topic"] for r in mastery_rows if float(r.get("mastery") or 0.0) >= 0.6]
    if practice_focus and practice_focus not in weak_topics:
        weak_topics.insert(0, practice_focus)
    target_topics = weak_topics + [t for t in strong_topics if t != practice_focus]

    questions: list[dict[str, Any]] = []
    quizzes = teacher_quizzes
    for qz in quizzes:
        qz_subject = qz.get("subject") or "General"
        raw_qs = qz.get("questions") or []
        if isinstance(raw_qs, str):
            try:
                raw_qs = json.loads(raw_qs)
            except Exception:
                raw_qs = []
        for idx, item in enumerate(raw_qs):
            if len(questions) >= 10:
                break
            q_text = item.get("question") or item.get("prompt") or ""
            opts = item.get("options") or []
            ans = item.get("correct_answer") or item.get("answer") or (opts[0] if opts else "")
            if not q_text or not ans:
                continue
            questions.append({
                "id": f"tq-{qz['id']}-{idx}",
                "topic": item.get("topic") or qz_subject,
                "question": q_text,
                "options": opts,
                "correct_answer": str(ans),
                "explanation": item.get("explanation") or f"Review {qz_subject} notes for this concept.",
                "hints": [
                    f"Think about what you learned in {qz_subject}.",
                    item.get("explanation") or f"Eliminate options that do not fit {qz_subject}.",
                    f"The answer starts with '{str(ans)[:1]}'.",
                ],
                "difficulty": "review" if qz_subject in strong_topics else "practice",
                "language": language_prompt_label(lang),
                "grade_level": grade,
            })

    if len(questions) < 10:
        needed = 10 - len(questions)
        fallback = _fallback_practice_questions(target_topics, grade, lang, count=needed)
        for idx, fq in enumerate(fallback):
            fq["id"] = f"dp-{today}-{len(questions) + idx + 1}"
        questions.extend(fallback)

    payload = {
        "date": today,
        "student_id": student_id,
        "language": lang,
        "grade_level": grade,
        "practice_focus": practice_focus or None,
        "weak_topics": weak_topics[:4],
        "review_topics": strong_topics[:3],
        "streak_days": streak_days,
        "quiz_count": quiz_count,
        "questions": questions[:10],
        "flashcards": flashcards,
    }
    await db.set_generated_cache(
        cache_key=cache_key,
        feature="daily_practice",
        payload=json.dumps(payload, ensure_ascii=False),
        metadata={"student_id": student_id, "date": today},
    )
    return payload


async def _check_already_synced(event_id: str | None) -> bool:
    """Fast-path duplicate check: True if this offline event was already applied."""
    if not event_id:
        return False
    return await db.has_offline_sync_event(event_id)


async def _already_synced_response(student_id: str, offline_id: str) -> dict[str, Any]:
    """B4: full success-like shape so frontend setResult never breaks on duplicates."""
    streak_days = await db.get_student_streak_days(student_id)
    return {
        "already_synced": True,
        "offline_id": offline_id,
        "score": None,
        "correct_count": 0,
        "total": 0,
        "streak_days": streak_days,
        "mastery_updates": [],
        "results": [],
    }


async def _run_daily_practice_scoring(body: DailyPracticeSubmitRequest) -> dict[str, Any]:
    student = await db.get_student(body.student_id)
    if student is None:
        raise HTTPException(status_code=404, detail="Student not found.")

    by_topic: dict[str, list[float]] = {}
    results: list[dict[str, Any]] = []
    correct_count = 0

    for item in body.answers:
        is_correct = item.answer.strip().lower() == item.correct_answer.strip().lower()
        # Hint Ladder credit weighting: 0 hints = 1.0, 1 hint = 0.85, 2+ hints = 0.7
        hint_factor = 1.0 if item.hints_used <= 0 else (0.85 if item.hints_used == 1 else 0.70)
        q_score = (1.0 * hint_factor) if is_correct else 0.0
        if is_correct:
            correct_count += 1
        topic = item.topic or "General"
        by_topic.setdefault(topic, []).append(q_score)

        await db.record_quiz_result(
            student_id=body.student_id,
            topic=topic,
            question_text=item.question_id,
            student_answer=item.answer,
            correct=is_correct,
            score=q_score,
        )
        results.append({
            "question_id": item.question_id,
            "topic": topic,
            "correct": is_correct,
            "score": round(q_score, 2),
        })

    mastery_updates: list[dict[str, Any]] = []
    for topic, scores in by_topic.items():
        avg_score = sum(scores) / len(scores)
        progress = await update_progress(
            student_id=body.student_id,
            topic=topic,
            score=avg_score,
            question_ids=[item.question_id for item in body.answers if (item.topic or "General") == topic],
        )
        await db.record_quiz_result(
            student_id=body.student_id,
            topic=topic,
            question_text=f"daily:{body.date or datetime.utcnow().date().isoformat()}:summary",
            student_answer=str(len([s for s in scores if s > 0])),
            correct=avg_score >= 0.7,
            score=avg_score,
        )
        mastery_updates.append({"topic": topic, **progress})

    await db.update_last_active(body.student_id)

    total = len(body.answers)
    overall = round(correct_count / total, 4) if total else 0.0
    streak_days = await db.get_student_streak_days(body.student_id)
    return {
        "score": overall,
        "correct_count": correct_count,
        "total": total,
        "streak_days": streak_days,
        "mastery_updates": mastery_updates,
        "results": results,
    }


async def _apply_daily_practice_submission(body: DailyPracticeSubmitRequest) -> dict[str, Any]:
    """Apply a daily-practice submission, claiming the offline id AFTER success.

    B1/B2: the offline_sync_events row is inserted only after the scoring
    work succeeds, so a mid-apply exception leaves no claim row behind and
    a retry can still succeed. A fast-path duplicate check avoids double
    work, and the post-apply INSERT OR IGNORE covers the race where two
    requests pass the fast path concurrently (either way we return success
    because the work was just applied by this request).
    """
    if body.offline_id and await _check_already_synced(body.offline_id):
        return await _already_synced_response(body.student_id, body.offline_id)

    result = await _run_daily_practice_scoring(body)

    if body.offline_id:
        # Claim-after-apply: INSERT OR IGNORE so a concurrent duplicate still
        # yields success (the scoring work above already applied).
        await db.record_offline_sync_event(body.offline_id, body.student_id, "daily_practice")
        result["offline_id"] = body.offline_id
    return result


@router.get("/api/practice/daily/{student_id}")
async def get_daily_practice(student_id: str) -> dict[str, Any]:
    return await build_daily_practice(student_id)


@router.post("/api/practice/daily/submit")
async def submit_daily_practice(body: DailyPracticeSubmitRequest) -> dict[str, Any]:
    return await _apply_daily_practice_submission(body)


@router.get("/api/sync/student/{student_id}/bundle")
async def get_student_offline_bundle(student_id: str) -> dict[str, Any]:
    """Return a compact offline study bundle for IndexedDB caching on the student phone."""
    daily, quizzes, materials, class_notes, mastery, scanned_pages = await asyncio.gather(
        build_daily_practice(student_id),
        db.get_teacher_quizzes_for_student(student_id),
        # B6: exclude other students' Translate-&-Learn sessions from the bundle.
        db.get_all_materials(teacher_only=True),
        db.list_student_class_notes(student_id),
        db.get_student_mastery(student_id),
        db.get_student_scanned_pages(student_id, limit=10),
    )

    compact_materials = [
        {
            "id": m["id"],
            "title": m.get("title"),
            "subject": m.get("subject"),
            "preview": (m.get("tutor_summary") or m.get("preview") or "")[:500],
            "translated_text": (m.get("translated_text") or "")[:1200],
            "target_language": m.get("target_language"),
        }
        for m in materials[:20]
    ]
    compact_scans = []
    scanned_flashcards = []
    for page in scanned_pages:
        compact = {
            **page,
            # Keep just enough source context for a quick offline refresher;
            # the full OCR text remains in SQLite for local follow-up questions.
            "extracted_text": str(page.get("extracted_text") or "")[:3000],
        }
        compact_scans.append(compact)
        scanned_flashcards.extend(page.get("flashcards") or [])
    return {
        "student_id": student_id,
        "synced_at": datetime.utcnow().isoformat() + "Z",
        "daily_practice": daily,
        "flashcards": (daily.get("flashcards", []) + scanned_flashcards)[:80],
        "quizzes": quizzes[:15],
        "materials": compact_materials,
        "class_notes": class_notes[:15],
        "mastery_by_topic": mastery,
        "scanned_pages": compact_scans,
        "streak_days": daily.get("streak_days", 0),
    }


@router.post("/api/sync/student")
async def sync_student_offline_queue(body: StudentSyncRequest) -> dict[str, Any]:
    """Replay queued offline events from a student's phone and return a fresh bundle."""
    student = await db.get_student(body.student_id)
    if student is None:
        raise HTTPException(status_code=404, detail="Student not found.")

    synced_count = 0
    skipped_count = 0
    processed_ids: list[str] = []
    failed_ids: list[dict[str, str]] = []

    for event in body.queued_events:
        try:
            if event.type == "daily_practice":
                # B1/B2: claim-after-apply lives inside
                # _apply_daily_practice_submission, so a failure here leaves
                # no claim row and the client can safely retry.
                sub = DailyPracticeSubmitRequest(
                    student_id=body.student_id,
                    date=event.payload.get("date"),
                    answers=[PracticeAnswerItem(**a) for a in event.payload.get("answers", [])],
                    offline_id=event.id,
                )
                res = await _apply_daily_practice_submission(sub)
                if res.get("already_synced"):
                    skipped_count += 1
                else:
                    synced_count += 1
                processed_ids.append(event.id)
            elif event.type == "flashcard_review":
                # B1/B2: fast-path duplicate check first, then apply, then
                # claim — so a failed update_progress never blocks retry.
                if await _check_already_synced(event.id):
                    skipped_count += 1
                    processed_ids.append(event.id)
                    continue
                topic = str(event.payload.get("topic") or "General")
                known = bool(event.payload.get("known", True))
                await update_progress(
                    student_id=body.student_id,
                    topic=topic,
                    score=0.9 if known else 0.4,
                    question_ids=[event.id],
                )
                await db.record_offline_sync_event(event.id, body.student_id, "flashcard_review")
                synced_count += 1
                processed_ids.append(event.id)
            elif event.type == "scanned_page_save":
                page = event.payload.get("page") or {}
                if await _check_already_synced(event.id):
                    skipped_count += 1
                else:
                    await db.save_scanned_page(body.student_id, page)
                    await db.record_offline_sync_event(event.id, body.student_id, "scanned_page_save")
                    synced_count += 1
                processed_ids.append(event.id)
            elif event.type == "scanned_page_practice":
                from app.api.routes.feature1 import ScannedPracticeAnswer, _apply_scanned_page_practice

                payload = event.payload
                submission_id = event.id
                answers = [ScannedPracticeAnswer(**answer) for answer in payload.get("answers", [])]
                result = await _apply_scanned_page_practice(
                    body.student_id,
                    str(payload.get("page_id") or ""),
                    submission_id,
                    answers,
                    page_fallback=payload.get("page"),
                )
                if result.get("already_synced"):
                    skipped_count += 1
                else:
                    synced_count += 1
                processed_ids.append(event.id)
            else:
                inserted = await db.record_offline_sync_event(event.id, body.student_id, event.type)
                if inserted:
                    synced_count += 1
                else:
                    skipped_count += 1
                processed_ids.append(event.id)
        except Exception as exc:
            # B3: poison events stay queued on the client (they are NOT in
            # processed_ids) and are reported with their error so the UI can
            # surface them instead of silently dropping them.
            logger.warning("Failed replaying offline event {}: {}", event.id, exc)
            failed_ids.append({"id": event.id, "error": str(exc)})

    bundle = await get_student_offline_bundle(body.student_id)
    return {
        "ok": True,
        "synced_count": synced_count,
        "skipped_count": skipped_count,
        "processed_ids": processed_ids,
        "failed_ids": failed_ids,
        "bundle": bundle,
    }


# ── Reading Fluency Coach (W2) ─────────────────────────────────

@router.post("/api/practice/fluency")
async def reading_fluency_coach(
    student_id: str = Form(...),
    passage: str = Form(...),
    duration_seconds: float = Form(default=15.0),
    language: str = Form(default="en"),
    transcript: str = Form(default=""),
    audio: UploadFile | None = File(default=None),
) -> dict[str, Any]:
    """Score reading fluency (WPM, accuracy, missed words) and give gentle coaching."""
    student = await db.get_student(student_id)
    if student is None:
        raise HTTPException(status_code=404, detail="Student not found.")

    spoken = transcript.strip()
    if audio is not None:
        audio_bytes = await audio.read()
        if audio_bytes:
            try:
                from app.services.whisper_client import transcribe_chunk
                asr_text = await transcribe_chunk(audio_bytes, hint_language=language or student.get("language") or "en")
                if asr_text and asr_text.strip():
                    spoken = asr_text.strip()
            except Exception as exc:
                logger.warning("Fluency ASR fallback: {}", exc)

    target_words = re.findall(r"\w+", passage.lower())
    spoken_words = re.findall(r"\w+", spoken.lower())

    if not target_words:
        raise HTTPException(status_code=400, detail="Passage must contain words.")

    matcher = difflib.SequenceMatcher(None, target_words, spoken_words)
    matched = sum(block.size for block in matcher.get_matching_blocks())
    accuracy = round(matched / len(target_words), 2) if spoken_words else 0.0

    spoken_set = set(spoken_words)
    missed_words = [w for w in target_words if w not in spoken_set][:12]

    mins = max(duration_seconds, 1.0) / 60.0
    wpm = round(len(spoken_words) / mins) if spoken_words else 0

    if not spoken:
        coaching = "We couldn't hear your voice clearly yet. Try reading closer to the microphone, one sentence at a time!"
    elif accuracy >= 0.85:
        coaching = f"Wonderful reading! You read at {wpm} words per minute with {int(accuracy * 100)}% accuracy."
    elif accuracy >= 0.6:
        coaching = f"Great effort! You got {int(accuracy * 100)}% of the words. Try slowing down slightly on: {', '.join(missed_words[:4])}."
    else:
        coaching = f"Good try! Let's practice these words together first: {', '.join(missed_words[:5])}."

    return {
        "ok": True,
        "student_id": student_id,
        "spoken_transcript": spoken,
        "wpm": wpm,
        "accuracy": accuracy,
        "missed_words": missed_words,
        "coaching": coaching,
    }


# ── Hint Ladder (W5) ───────────────────────────────────────────

class HintLadderRequest(BaseModel):
    student_id: str
    question: str
    topic: str = "General"
    step: int = 1  # 1 = gentle nudge, 2 = key step, 3 = worked walkthrough
    student_attempt: str = ""


@router.post("/api/practice/hint-ladder")
async def get_hint_ladder(body: HintLadderRequest) -> dict[str, Any]:
    """Return progressive 3-step Socratic hints without immediately giving away the answer."""
    step = max(1, min(3, body.step))
    student = await db.get_student(body.student_id)
    if student is None:
        raise HTTPException(status_code=404, detail="Student not found.")
    lang_label = language_prompt_label(student.get("language") or "en")

    if step == 1:
        hint = f"Hint 1 (Nudge): Look closely at the key numbers or terms in {body.topic}. What is the question asking you to find?"
    elif step == 2:
        hint = f"Hint 2 (Method): Break the {body.topic} problem into one small step first, and check your units or signs."
    else:
        hint = f"Hint 3 (Walkthrough): Write down what you know, apply the core {body.topic} rule step by step, and verify your final value."

    try:
        from app.services.model_client import MODEL_SWITCH_TOKEN, ROUTE_TUTOR, route_generate_with_fallback
        prompt = (
            f"You are a warm Socratic tutor speaking {lang_label}.\n"
            f"Give ONLY Hint Step {step} of 3 for this question.\n"
            f"Step 1 = gentle nudge (do NOT reveal answer). Step 2 = key concept/first step (do NOT reveal final answer). "
            f"Step 3 = clear worked explanation.\n"
            f"Topic: {body.topic}\nQuestion: {body.question}\n"
            f"Student attempt: {body.student_attempt or 'none yet'}\nKeep it under 2 sentences."
        )
        chunks: list[str] = []
        async for tok in route_generate_with_fallback(
            prompt=prompt,
            route_type=ROUTE_TUTOR,
            ollama_options={"num_predict": 120},
            profile="tutor_fast",
        ):
            if tok == MODEL_SWITCH_TOKEN:
                chunks.clear()
            else:
                chunks.append(tok)
        generated = "".join(chunks).strip()
        if generated:
            hint = generated
    except Exception:
        pass

    return {
        "step": step,
        "max_steps": 3,
        "hint": hint,
        "mastery_weight": 0.85 if step == 1 else 0.70,
    }
