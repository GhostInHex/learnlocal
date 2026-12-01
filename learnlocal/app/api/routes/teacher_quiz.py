"""
app/api/routes/teacher_quiz.py — teacher quiz builder CRUD.

POST /api/teacher/quiz         — create a quiz
GET  /api/teacher/quiz         — list all teacher quizzes
GET  /api/teacher/quiz/{id}    — single quiz with full questions
POST /api/teacher/quiz/generate — generate a quiz draft from text/material/topic (no save)
"""

from __future__ import annotations

import json
import re
import time
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from loguru import logger
from pydantic import BaseModel, Field

from app.api.routes.auth import get_current_teacher
from app.core.config import settings
from app.services import db
from app.services.model_client import MODEL_SWITCH_TOKEN, _strip_thinking, route_generate_with_fallback

router = APIRouter(prefix="/api/teacher/quiz", tags=["teacher-quiz"])
student_router = APIRouter(prefix="/api/student/quiz", tags=["student-quiz"])


class QuizQuestion(BaseModel):
    question: str
    options: list[str] = Field(..., min_length=2)
    correct_answer: str
    explanation: str = ""


class CreateTeacherQuizRequest(BaseModel):
    title: str = Field(..., min_length=1)
    subject: str | None = None
    questions: list[QuizQuestion] = Field(..., min_length=1)
    assigned_to: str = "all"


class GenerateTeacherQuizRequest(BaseModel):
    text: str | None = Field(default=None, max_length=12000)
    material_id: str | None = Field(default=None, max_length=64)
    topic: str | None = Field(default=None, max_length=500)
    title: str | None = Field(default=None, max_length=500)
    subject: str | None = Field(default=None, max_length=500)
    difficulty: Literal["easy", "medium", "hard"] = "medium"
    num_questions: int = Field(default=5, ge=1, le=20)
    options_count: Literal[3, 4] = 4


_QUIZ_SYSTEM_PROMPT = "You are a quiz generator for teachers. Output strict JSON only."
_TEXT_CAP = 8000
_MODEL_DOWN_MSG = (
    "The local AI model is not running. "
    "Please start Ollama (run 'ollama serve' in a terminal) and try again."
)
_TIMEOUT_MSG = "The AI timed out generating your quiz. Please try again in a moment."
_TIMEOUT_HINTS = ("timeout", "timed out", "taking longer than expected", "timedout", "deadline")


def _resolve_material_text(file_path: str) -> str:
    """Read text from a material record file using the same logic as materials.py."""
    from app.api.routes.materials import _extract_pdf, _extract_txt

    path = Path(file_path)
    ext = path.suffix.lower()
    source_label = path.name
    if ext == ".pdf":
        chunks = _extract_pdf(file_path, source_label)
    elif ext == ".txt":
        chunks = _extract_txt(file_path, source_label)
    else:
        return ""
    return "\n".join(c["text"] for c in chunks).strip()


def _truncate_source_text(source_text: str) -> str:
    """Truncate to _TEXT_CAP on a word/sentence boundary, never mid-word."""
    if len(source_text) <= _TEXT_CAP:
        return source_text
    cut = source_text[:_TEXT_CAP]
    boundary = max(cut.rfind(mark) for mark in (".", "!", "?", "\n", " "))
    if boundary > 0:
        cut = cut[: boundary + 1].rstrip()
    return cut


def _build_generate_prompt(
    source: str,
    source_text: str,
    topic: str | None,
    title: str | None,
    subject: str | None,
    difficulty: str,
    num_questions: int,
    options_count: int,
) -> str:
    parts: list[str] = []
    if title:
        parts.append(f"Quiz title: {title}")
    if subject:
        parts.append(f"Subject: {subject}")
    parts.append(f"Difficulty: {difficulty} (easy = recall, medium = application, hard = analysis)")
    parts.append(f"Generate exactly {num_questions} questions.")
    parts.append(f"Each question must have exactly {options_count} options.")
    if source == "text" and source_text:
        parts.append("Base the questions strictly on the text below. Do not add facts that are not supported by it.")
    elif source == "material" and source_text:
        parts.append("Base the questions strictly on the material text below. Do not add facts that are not supported by it.")
    elif source == "topic" and topic:
        parts.append(f"Generate the questions about the topic: {topic}")
    elif topic:
        parts.append(f"Topic: {topic}")
    truncated = False
    if source_text:
        truncated = len(source_text) > _TEXT_CAP
        preview = _truncate_source_text(source_text)
        parts.append(f"Source text:\n{preview}")
    if truncated:
        parts.append(
            "Note: The source text above may be truncated for length; "
            "use only what is shown."
        )
    parts.append(
        "Return ONLY valid JSON with no markdown, no explanation, no code fences.\n\n"
        "Required JSON shape:\n"
        '{"title": "...", "questions": [{"question": "...", "options": ["...", "..."], "correct_answer": "...", "explanation": "..."}]}\n\n'
        "Rules:\n"
        "- correct_answer must be exactly one of the options strings (not a letter label).\n"
        "- explanation must be short (one sentence) and optional.\n"
        "- options must be unique strings.\n"
        "- Do not include any text outside the JSON object."
    )
    prompt = "\n\n".join(parts)
    if subject:
        prompt += f"\nLanguage hint: Write everything in the language suggested by the subject ({subject}); otherwise use English."
    return prompt


def _strip_code_fences(raw: str) -> str:
    cleaned = _strip_thinking(raw).strip()
    cleaned = re.sub(r"```(?:json)?\s*", "", cleaned)
    cleaned = cleaned.strip()
    if cleaned.endswith("`"):
        cleaned = cleaned[:-1].strip()
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start >= 0 and end > start:
        candidate = cleaned[start : end + 1].strip()
        if candidate.startswith("{"):
            cleaned = candidate
    return cleaned


def _validate_questions(raw_questions: list) -> tuple[list[dict], list[str]]:
    valid: list[dict] = []
    errors: list[str] = []
    for i, q in enumerate(raw_questions):
        if not isinstance(q, dict):
            errors.append(f"q{i}:not dict")
            continue
        question = str(q.get("question", "")).strip()
        if not question:
            errors.append(f"q{i}:empty question")
            continue
        options_raw = q.get("options", [])
        if not isinstance(options_raw, list) or len(options_raw) < 2:
            errors.append(f"q{i}:options")
            continue
        options = [str(o).strip() for o in options_raw if str(o).strip()]
        if len(options) < 2:
            errors.append(f"q{i}:options")
            continue
        seen: list[str] = []
        for o in options:
            if o not in seen:
                seen.append(o)
        options = seen
        correct_raw = str(q.get("correct_answer", "") or q.get("answer", "")).strip()
        if not correct_raw:
            errors.append(f"q{i}:no correct_answer")
            continue
        match = next((o for o in options if o.lower() == correct_raw.lower()), None)
        if match is None:
            errors.append(f"q{i}:correct_answer not in options")
            continue
        explanation = str(q.get("explanation", "") or "").strip()
        valid.append({"question": question, "options": options, "correct_answer": match, "explanation": explanation})
    return valid, errors


def _model_hint() -> str:
    try:
        from app.services.model_client import get_model_profiles

        profiles = get_model_profiles()
        local = profiles.get("admin_balanced", {}).get("local_model")
        if local:
            return str(local)
    except Exception:
        pass
    return str(getattr(settings, "OLLAMA_MODEL_FAST", "gemma4:e2b"))


async def _collect_generation(prompt: str) -> str:
    tokens: list[str] = []
    async for token in route_generate_with_fallback(
        prompt,
        "ADMIN",
        system_prompt=_QUIZ_SYSTEM_PROMPT,
        enable_thinking=False,
        lane="admin",
        feature="teacher.quiz.generate",
        profile="admin_balanced",
        ollama_options={"num_ctx": 8192, "num_predict": 2048},
    ):
        if token == MODEL_SWITCH_TOKEN:
            tokens = []
            continue
        tokens.append(token)
    return "".join(tokens)


@router.post("/generate")
async def generate_teacher_quiz(
    body: GenerateTeacherQuizRequest,
    _: dict = Depends(get_current_teacher),
) -> dict:
    """Generate a quiz draft from pasted text, a stored material, or a topic.

    No database write. Returns {title, subject, questions, source, char_count,
    model_hint, latency_ms}.
    """
    start = time.monotonic()
    source: str
    source_text = ""
    topic: str | None = (body.topic or "").strip() or None
    text_input = (body.text or "").strip()
    material_id = (body.material_id or "").strip()
    if text_input:
        source = "text"
        source_text = text_input
    elif material_id:
        record = await db.get_material_by_id(material_id)
        if record is None:
            raise HTTPException(status_code=404, detail="Material not found.")
        file_path = record.get("file_path") or ""
        if not file_path or not Path(file_path).exists():
            raise HTTPException(status_code=404, detail="Material file not found on disk.")
        try:
            extracted = _resolve_material_text(file_path)
        except Exception as exc:
            logger.warning("Quiz material extraction failed: {}", exc)
            extracted = ""
        if not extracted:
            raise HTTPException(status_code=422, detail="Could not extract readable text from this material. Try another file, or paste text instead.")
        source = "material"
        source_text = extracted
    elif topic:
        source = "topic"
        source_text = ""
    else:
        raise HTTPException(status_code=422, detail="Provide text, material_id, or topic to generate a quiz.")
    char_count = len(source_text) if source_text else len(topic or "")
    title_input = (body.title or "").strip() or None
    subject_input = (body.subject or "").strip() or None
    prompt = _build_generate_prompt(source=source, source_text=source_text, topic=topic, title=title_input, subject=subject_input, difficulty=body.difficulty, num_questions=body.num_questions, options_count=body.options_count)
    def _is_timeout(exc: Exception) -> bool:
        msg = str(exc).lower()
        return any(h in msg for h in _TIMEOUT_HINTS)

    try:
        raw_first = await _collect_generation(prompt)
    except RuntimeError as exc:
        if _is_timeout(exc):
            raise HTTPException(status_code=503, detail=_TIMEOUT_MSG) from exc
        raise HTTPException(status_code=503, detail=_MODEL_DOWN_MSG) from exc
    except Exception as exc:
        logger.warning("Quiz generation model call failed: {}", exc)
        if _is_timeout(exc):
            raise HTTPException(status_code=503, detail=_TIMEOUT_MSG) from exc
        raise HTTPException(status_code=503, detail=_MODEL_DOWN_MSG) from exc

    def _try_parse(raw: str):
        cleaned = _strip_code_fences(raw)
        try:
            data = json.loads(cleaned)
        except (json.JSONDecodeError, ValueError):
            return None
        if not isinstance(data, dict):
            return None
        return data

    def _extract_valid(data: dict | None) -> list[dict]:
        if not isinstance(data, dict):
            return []
        raw_qs = data.get("questions")
        if not isinstance(raw_qs, list) or not raw_qs:
            return []
        valid, _ = _validate_questions(raw_qs)
        return valid

    parsed = _try_parse(raw_first)
    valid_questions = _extract_valid(parsed)
    if not valid_questions:
        # Retry once: covers both unparseable JSON and schema-invalid output
        # (e.g. empty questions list) — give the model a chance to fix shape.
        # Include the source the first prompt used so the model can regenerate.
        if source_text:
            repair_context = f"Source text:\n{_truncate_source_text(source_text)}"
        else:
            repair_context = f"Topic: {topic}"
        repair_prompt = (
            "Your previous response was not a valid quiz. Fix JSON only. "
            "Regenerate the quiz from the source below. "
            "Return ONLY valid JSON with this shape: "
            '{"title": "...", "questions": [{"question": "...", "options": ["...", "..."], "correct_answer": "...", "explanation": "..."}]}. '
            f"Generate exactly {body.num_questions} questions. "
            f"Each question must have exactly {body.options_count} options. "
            "No markdown, no explanation, no code fences, no text outside the JSON object.\n\n"
            f"{repair_context}\n\n"
            f"Previous output to fix:\n{raw_first[:3000]}"
        )
        try:
            raw_second = await _collect_generation(repair_prompt)
        except RuntimeError as exc:
            if _is_timeout(exc):
                raise HTTPException(status_code=503, detail=_TIMEOUT_MSG) from exc
            raise HTTPException(status_code=503, detail=_MODEL_DOWN_MSG) from exc
        except Exception as exc:
            logger.warning("Quiz repair model call failed: {}", exc)
            if _is_timeout(exc):
                raise HTTPException(status_code=503, detail=_TIMEOUT_MSG) from exc
            raise HTTPException(status_code=503, detail=_MODEL_DOWN_MSG) from exc
        parsed = _try_parse(raw_second)
        valid_questions = _extract_valid(parsed)
        if not valid_questions:
            raise HTTPException(status_code=502, detail="AI returned unreadable quiz, try again")
    parsed_title = str(parsed.get("title", "") or "").strip()
    final_title = parsed_title or title_input or (topic if source == "topic" else None) or "Generated Quiz"
    latency_ms = int((time.monotonic() - start) * 1000)
    logger.info("Quiz generate source={} questions={} latency_ms={} char_count={}", source, len(valid_questions), latency_ms, char_count)
    return {"title": final_title, "subject": subject_input, "questions": valid_questions, "source": source, "char_count": char_count, "model_hint": _model_hint(), "latency_ms": latency_ms}


@router.post("")
async def create_teacher_quiz(
    body: CreateTeacherQuizRequest,
    teacher: dict = Depends(get_current_teacher),
) -> dict:
    """
    Create a teacher-authored quiz.
    assigned_to: "all" or comma-separated student IDs e.g. "id1,id2"
    """
    questions_raw = [q.model_dump() for q in body.questions]
    quiz = await db.create_teacher_quiz(
        title=body.title,
        subject=body.subject,
        questions=questions_raw,
        assigned_to=body.assigned_to,
        created_by=teacher["id"],
    )
    return quiz


@router.get("")
async def list_teacher_quizzes(
    subject: str | None = None,
    student_id: str | None = None,
    _: dict = Depends(get_current_teacher),
) -> list[dict]:
    """Return teacher quizzes. Filter by ?subject= and/or ?student_id=."""
    if subject and student_id:
        quizzes = await db.get_teacher_quizzes_by_subject(subject, student_id)
    elif student_id:
        quizzes = await db.get_teacher_quizzes_for_student(student_id)
    else:
        quizzes = await db.get_all_teacher_quizzes()
    for q in quizzes:
        q["question_count"] = len(q.get("questions", []))
    return quizzes


@router.get("/{quiz_id}")
async def get_teacher_quiz(
    quiz_id: str,
    _: dict = Depends(get_current_teacher),
) -> dict:
    """Return a single teacher quiz with full questions."""
    quiz = await db.get_teacher_quiz(quiz_id)
    if quiz is None:
        raise HTTPException(status_code=404, detail=f"Quiz '{quiz_id}' not found.")
    return quiz


@student_router.get("")
async def list_student_quizzes(
    subject: str | None = None, student_id: str | None = None
) -> list[dict]:
    """Return quizzes assigned to a student without exposing teacher management APIs."""
    if not student_id:
        raise HTTPException(status_code=422, detail="student_id is required.")
    if subject:
        quizzes = await db.get_teacher_quizzes_by_subject(subject, student_id)
    else:
        quizzes = await db.get_teacher_quizzes_for_student(student_id)
    for q in quizzes:
        q["question_count"] = len(q.get("questions", []))
    return quizzes
