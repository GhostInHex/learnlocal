"""Scribe STT flag tests.

These tests cover the STT_USE_SCRIBE default and the gating in
transcribe_chunk. They run with no network and no API key.
"""

from __future__ import annotations

import asyncio
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.core.config import settings
from app.services import scribe_client, whisper_client


def _restore_flag(original: bool) -> None:
    settings.STT_USE_SCRIBE = original


def test_flag_defaults_false():
    fresh = settings.__class__()
    assert fresh.STT_USE_SCRIBE is False


def test_transcribe_chunk_skips_scribe_when_flag_false(monkeypatch):
    original = settings.STT_USE_SCRIBE
    settings.STT_USE_SCRIBE = False

    calls: list = []

    async def fake_scribe(audio_bytes, language=None):
        calls.append((len(audio_bytes), language))
        return "should not reach here"

    async def fake_whisper_cpp(audio_bytes, language=None):
        return "whisper-cpp-text"

    monkeypatch.setattr(scribe_client, "transcribe", fake_scribe)
    monkeypatch.setattr(
        whisper_client, "_transcribe_with_whisper_cpp", fake_whisper_cpp
    )
    monkeypatch.setattr(
        Path, "exists", lambda self: bool(str(self).endswith((".bin", "whisper")))
    )

    try:
        result = asyncio.run(whisper_client.transcribe_chunk(b"fakewav", "en"))
    finally:
        _restore_flag(original)

    assert calls == []
    assert result == "whisper-cpp-text"


def test_transcribe_chunk_calls_scribe_when_flag_true(monkeypatch):
    original = settings.STT_USE_SCRIBE
    settings.STT_USE_SCRIBE = True
    original_key = settings.ELEVENLABS_API_KEY
    settings.ELEVENLABS_API_KEY = "test-key"

    calls: list = []

    async def fake_scribe(audio_bytes, language=None):
        calls.append((len(audio_bytes), language))
        return "scribe-text"

    async def fake_reachable():
        return True

    monkeypatch.setattr(scribe_client, "transcribe", fake_scribe)
    monkeypatch.setattr(
        "app.services.elevenlabs_client.elevenlabs_reachable", fake_reachable
    )

    try:
        result = asyncio.run(whisper_client.transcribe_chunk(b"fakewav", "hi"))
    finally:
        _restore_flag(original)
        settings.ELEVENLABS_API_KEY = original_key

    assert calls == [(7, "hi")]
    assert result == "scribe-text"


def test_transcribe_chunk_skips_scribe_when_unreachable(monkeypatch):
    original = settings.STT_USE_SCRIBE
    settings.STT_USE_SCRIBE = True
    original_key = settings.ELEVENLABS_API_KEY
    settings.ELEVENLABS_API_KEY = "test-key"

    calls: list = []

    async def fake_scribe(audio_bytes, language=None):
        calls.append((len(audio_bytes), language))
        return "scribe-text"

    async def fake_transformers(audio_bytes, language=None):
        return "transformers-text"

    async def fake_unreachable():
        return False

    monkeypatch.setattr(scribe_client, "transcribe", fake_scribe)
    monkeypatch.setattr(
        whisper_client, "_transcribe_with_transformers", fake_transformers
    )
    monkeypatch.setattr(Path, "exists", lambda self: False)
    monkeypatch.setattr(
        "app.services.elevenlabs_client.elevenlabs_reachable", fake_unreachable
    )

    try:
        result = asyncio.run(whisper_client.transcribe_chunk(b"fakewav", "hi"))
    finally:
        _restore_flag(original)
        settings.ELEVENLABS_API_KEY = original_key

    assert calls == []
    assert result == "transformers-text"


def test_transcribe_chunk_uses_scribe_when_force_offline_but_reachable(monkeypatch):
    """Deployment behavior: flag + key + internet is enough, no mode toggle."""
    original = settings.STT_USE_SCRIBE
    settings.STT_USE_SCRIBE = True
    original_key = settings.ELEVENLABS_API_KEY
    settings.ELEVENLABS_API_KEY = "test-key"

    calls: list = []

    async def fake_scribe(audio_bytes, language=None):
        calls.append((len(audio_bytes), language))
        return "scribe-text"

    async def fake_reachable():
        return True

    from app.services import model_client

    monkeypatch.setattr(scribe_client, "transcribe", fake_scribe)
    monkeypatch.setattr(model_client, "_is_force_offline", lambda: True)
    monkeypatch.setattr(
        "app.services.elevenlabs_client.elevenlabs_reachable", fake_reachable
    )

    try:
        result = asyncio.run(whisper_client.transcribe_chunk(b"fakewav", "hi"))
    finally:
        _restore_flag(original)
        settings.ELEVENLABS_API_KEY = original_key

    assert calls == [(7, "hi")]
    assert result == "scribe-text"


def test_transcribe_chunk_falls_back_when_scribe_empty(monkeypatch):
    original = settings.STT_USE_SCRIBE
    settings.STT_USE_SCRIBE = True

    async def empty_scribe(audio_bytes, language=None):
        return ""

    async def fake_transformers(audio_bytes, language=None):
        return "transformers-text"

    monkeypatch.setattr(scribe_client, "transcribe", empty_scribe)
    monkeypatch.setattr(
        whisper_client, "_transcribe_with_transformers", fake_transformers
    )
    monkeypatch.setattr(Path, "exists", lambda self: False)

    try:
        result = asyncio.run(whisper_client.transcribe_chunk(b"fakewav", None))
    finally:
        _restore_flag(original)

    assert result == "transformers-text"


def test_scribe_transcribe_returns_empty_without_key(monkeypatch):
    original_key = settings.ELEVENLABS_API_KEY
    settings.ELEVENLABS_API_KEY = ""
    try:
        result = asyncio.run(scribe_client.transcribe(b"fakewav", "en"))
    finally:
        settings.ELEVENLABS_API_KEY = original_key
    assert result == ""


def test_scribe_sdk_used_when_client_exists(monkeypatch):
    original_key = settings.ELEVENLABS_API_KEY
    settings.ELEVENLABS_API_KEY = "test-key"
    called: dict = {}

    class FakeSTT:
        def convert(self, *, model_id, file, language_code=None):
            called["model_id"] = model_id
            called["file"] = file
            called["language_code"] = language_code

            class R:
                text = "sdk-transcript"

            return R()

    class FakeClient:
        def __init__(self):
            self.speech_to_text = FakeSTT()

    monkeypatch.setattr(
        "app.services.elevenlabs_client.get_elevenlabs_client",
        lambda: FakeClient(),
    )
    try:
        result = asyncio.run(scribe_client.transcribe(b"fakewav", "hi"))
    finally:
        settings.ELEVENLABS_API_KEY = original_key
    assert result == "sdk-transcript"
    assert called["model_id"] == "scribe_v1"
    assert called["language_code"] == "hi"
    assert called["file"][0] == "chunk.wav"
    assert called["file"][1] == b"fakewav"

