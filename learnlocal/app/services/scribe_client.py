"""ElevenLabs Scribe speech-to-text for live class translation.

Whisper stays the default local path. Scribe is optional and runs only
when STT_USE_SCRIBE is true. Any failure here returns an empty string so
the caller can fall back to Whisper without surfacing an error.
"""

from __future__ import annotations

import asyncio

import httpx
from loguru import logger

from app.core.config import settings

_SCRIBE_URL = "https://api.elevenlabs.io/v1/speech-to-text"


async def transcribe(audio_bytes: bytes, language: str | None = None) -> str:
    """Post audio to the Scribe endpoint and return the transcript text."""
    api_key = settings.ELEVENLABS_API_KEY
    if not api_key or not audio_bytes:
        return ""

    from app.services.elevenlabs_client import get_elevenlabs_client

    client = get_elevenlabs_client()
    if client is not None:
        try:
            kwargs: dict = {
                "model_id": "scribe_v1",
                "file": ("chunk.wav", audio_bytes),
            }
            if language:
                kwargs["language_code"] = language
            result = await asyncio.to_thread(client.speech_to_text.convert, **kwargs)
            text = str(getattr(result, "text", "")).strip()
            logger.info(
                "Scribe transcribed {} bytes -> {} chars",
                len(audio_bytes),
                len(text),
            )
            return text
        except Exception as exc:
            logger.error("Scribe SDK transcription error: {!r}", exc)

    data: dict[str, str] = {"model_id": "scribe_v1"}
    if language:
        data["language_code"] = language

    try:
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.post(
                _SCRIBE_URL,
                headers={"xi-api-key": api_key},
                files={"file": ("chunk.wav", audio_bytes, "audio/wav")},
                data=data,
            )
            response.raise_for_status()
            payload = response.json()
    except Exception as exc:
        logger.error("Scribe transcription error: {!r}", exc)
        return ""

    text = str(payload.get("text", "")).strip()
    logger.info(
        "Scribe transcribed {} bytes -> {} chars",
        len(audio_bytes),
        len(text),
    )
    return text
