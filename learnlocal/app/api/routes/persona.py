"""
app/api/routes/persona.py — Beyond Presence persona voice chat (online only).

Agents are pre-created on the BEY platform and their IDs are hardcoded here.
Each persona uses BEY's default LLM backend.

Flow:
  GET  /api/persona/list   — list the 6 available personas
  GET  /api/persona/start  — return mode and optional ElevenLabs voice id
  POST /api/persona/call   — return the hosted agent URL (no login required)
"""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from loguru import logger
from pydantic import BaseModel, Field

from app.api.routes.auth import get_current_teacher
from app.core.config import settings
from app.services import tts_client

router = APIRouter(prefix="/api/persona", tags=["persona"])

PersonaMode = Literal["bey", "elevenlabs", "both"]
PERSONA_MODES: tuple[str, ...] = ("bey", "elevenlabs", "both")


# ── Pre-created BEY agent IDs (created once, reused forever) ──────────────────
# Agents were created via POST /v1/agents with Gemini 2.0 Flash as the LLM backend.
# Avatar IDs chosen from GET /v1/avatars for the best fit per persona.
PERSONAS: list[dict[str, str]] = [
    {
        "id": "amina",
        "name": "Amina",
        "gender": "female",
        "style": "Warm and patient. Uses stories and real-world examples. Never rushes.",
        "avatar_id": "8c37d173-929f-4a71-9a5f-45840bb2422b",
        "agent_id": "7e475367-6f9c-48b7-8320-0aa489233ed9",
        "color": "#E8A87C",
        "icon": "flower",
    },
    {
        "id": "sara",
        "name": "Sara",
        "gender": "female",
        "style": "Structured and encouraging. Breaks everything into clear steps.",
        "avatar_id": "2bc759ab-a7e5-4b91-941d-9e42450d6546",
        "agent_id": "0f30f5b9-ac9a-4a7a-bb0e-91f73a64ad55",
        "color": "#85C1E9",
        "icon": "star",
    },
    {
        "id": "yuruo",
        "name": "Yuruo",
        "gender": "female",
        "style": "Gentle and curious. Asks questions back to help students think.",
        "avatar_id": "70b1b917-ed16-4531-bb6c-b0bdb79449b4",
        "agent_id": "b4cc94cc-a780-4a1a-aae5-2a45b58aa363",
        "color": "#A9DFBF",
        "icon": "leaf",
    },
    {
        "id": "zaid",
        "name": "Zaid",
        "gender": "male",
        "style": "Calm and clear. Explains step by step, never skips foundations.",
        "avatar_id": "1c7a7291-ee28-4800-8f34-acfbfc2d07c0",
        "agent_id": "bffbdf9d-a6e1-47a2-8290-1a31dc4ee127",
        "color": "#D2B4DE",
        "icon": "book",
    },
    {
        "id": "awais",
        "name": "Awais",
        "gender": "male",
        "style": "Energetic and motivating. Celebrates every small win.",
        "avatar_id": "2ed7477f-3961-4ce1-b331-5e4530c55a57",
        "agent_id": "6a605223-d780-4602-947f-f1bc51b29596",
        "color": "#F9E79F",
        "icon": "fire",
    },
    {
        "id": "jerome",
        "name": "Jerome",
        "gender": "male",
        "style": "Direct and precise. Gets straight to the point, no filler.",
        "avatar_id": "c57374fa-ba3d-4c2f-8fed-9f2678bdce14_v2",
        "agent_id": "ef885353-b5d2-40ed-a830-76b0f3a914f1",
        "color": "#AED6F1",
        "icon": "target",
    },
]

_PERSONA_BY_ID = {p["id"]: p for p in PERSONAS}

_PERSONA_GREETINGS: dict[str, str] = {
    "amina": "Salaam, I am Amina. I will walk through this with you, one step at a time and never rushed.",
    "sara": "Hello, I am Sara. Let us break this into clear steps together, one at a time.",
    "yuruo": "Hello, I am Yuruo. I am curious what you are thinking, and I will help you explore it.",
    "zaid": "Hello, I am Zaid. We will go step by step and keep the foundations clear.",
    "awais": "Hello, I am Awais. Every small win counts, and we will celebrate each one together.",
    "jerome": "Hello, I am Jerome. Let us get straight to the point and work through this clearly.",
}


def persona_greeting(persona_id: str) -> str:
    """Return the in-page greeting for a persona, with a named fallback."""
    if persona_id in _PERSONA_GREETINGS:
        return _PERSONA_GREETINGS[persona_id]
    persona = _PERSONA_BY_ID.get(persona_id)
    name = persona["name"] if persona else "companion"
    style = persona["style"] if persona else "Here to help you learn."
    return f"Hello, I am {name}. {style}"


def normalize_persona_mode(mode: str | None) -> str:
    """Normalize the client mode value, defaulting to bey mode."""
    if mode in PERSONA_MODES:
        return str(mode)
    return "bey"


# ── Request/Response models ────────────────────────────────────────────────────


class StartCallRequest(BaseModel):
    persona_id: str
    student_name: str = "Student"


class StartCallResponse(BaseModel):
    agent_id: str
    call_url: str
    persona: dict


class PersonaStartResponse(BaseModel):
    persona_id: str
    mode: str
    greeting: str
    elevenlabs_voice_id: str | None = None


class PersonaVoiceModeRequest(BaseModel):
    mode: PersonaMode = Field(default="bey")


class PersonaVoiceModeResponse(BaseModel):
    mode: str


# ── Routes ────────────────────────────────────────────────────────────────────


@router.get("/list")
async def list_personas() -> dict:
    """Return the 6 persona definitions (no internal IDs)."""
    safe = [
        {k: v for k, v in p.items() if k not in ("avatar_id", "agent_id")}
        for p in PERSONAS
    ]
    return {"personas": safe}


@router.get("/start", response_model=PersonaStartResponse)
async def start_persona_session(
    persona_id: str = Query(...),
    mode: str = Query(default="bey"),
    language: str = Query(default="en"),
) -> PersonaStartResponse:
    """
    Return the session mode, greeting, and optional ElevenLabs voice id.

    ``mode`` is one of bey, elevenlabs, or both. The default is bey, which
    keeps the Beyond Presence new tab path unchanged.
    """
    persona = _PERSONA_BY_ID.get(persona_id)
    if not persona:
        raise HTTPException(
            status_code=404, detail=f"Persona '{persona_id}' not found."
        )
    resolved_mode = normalize_persona_mode(mode)
    elevenlabs_voice_id: str | None = None
    if resolved_mode in ("elevenlabs", "both"):
        try:
            elevenlabs_voice_id = tts_client.resolve_voice(language).elevenlabs_voice_id
        except Exception as exc:
            logger.warning("Could not resolve ElevenLabs voice: {}", exc)
            elevenlabs_voice_id = settings.ELEVENLABS_VOICE_ID or None
    logger.info(
        "Persona start: persona={} mode={} language={}",
        persona_id,
        resolved_mode,
        language,
    )
    return PersonaStartResponse(
        persona_id=persona_id,
        mode=resolved_mode,
        greeting=persona_greeting(persona_id),
        elevenlabs_voice_id=elevenlabs_voice_id,
    )


@router.get("/voice-mode", response_model=PersonaVoiceModeResponse)
async def get_persona_voice_mode() -> PersonaVoiceModeResponse:
    """Return the persisted persona voice mode for the classroom."""
    from app.services.persona_settings import get_persona_voice_mode as _get

    return PersonaVoiceModeResponse(mode=_get())


@router.post("/voice-mode", response_model=PersonaVoiceModeResponse)
async def set_persona_voice_mode(
    body: PersonaVoiceModeRequest,
    _teacher: dict = Depends(get_current_teacher),
) -> PersonaVoiceModeResponse:
    """Persist the persona voice mode for the classroom."""
    from app.services.persona_settings import set_persona_voice_mode as _set

    return PersonaVoiceModeResponse(mode=_set(body.mode))


@router.post("/call", response_model=StartCallResponse)
async def start_persona_call(body: StartCallRequest) -> StartCallResponse:
    """
    Return the hosted BEY agent URL for the chosen persona.
    bey.chat/{agent_id} is publicly accessible — no login required.
    """
    if not settings.BEY_API_KEY:
        raise HTTPException(
            status_code=503, detail="Persona chat is only available in online mode."
        )

    persona = _PERSONA_BY_ID.get(body.persona_id)
    if not persona:
        raise HTTPException(
            status_code=404, detail=f"Persona '{body.persona_id}' not found."
        )

    agent_id = persona["agent_id"]
    call_url = f"https://bey.chat/{agent_id}"
    logger.info("BEY call URL: persona={} agent_id={}", body.persona_id, agent_id)

    return StartCallResponse(
        agent_id=agent_id,
        call_url=call_url,
        persona={
            k: v for k, v in persona.items() if k not in ("avatar_id", "agent_id")
        },
    )
