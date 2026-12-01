"""TTS voice registry and offline fallback tests.

These tests cover the per-language voice table, language normalization, and
the ElevenLabs cache and fallback behaviour. They run with no network and no
API key.
"""

from __future__ import annotations

import asyncio
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.core.config import settings
from app.core.languages import normalize_language_code
from app.services import tts_client

TWELVE = ["en", "hi", "kn", "ta", "bn", "mr", "ml", "te", "gu", "pa", "ur", "ar"]


def test_registry_covers_twelve_languages():
    for code in TWELVE:
        assert code in tts_client.VOICE_REGISTRY, code


def test_registry_records_hold_required_fields():
    for code in TWELVE:
        record = tts_client.VOICE_REGISTRY[code]
        assert record.elevenlabs_voice_id, code
        assert isinstance(record.engine_priority, tuple), code
        assert record.engine_priority[0] == "elevenlabs", code
        assert "elevenlabs" in record.engine_priority, code
        assert any(engine in record.engine_priority for engine in ("piper", "mms")), (
            code
        )


def test_registry_offline_voices_for_piper_and_mms_languages():
    assert tts_client.VOICE_REGISTRY["en"].piper_voice == "en_US-lessac-medium"
    assert tts_client.VOICE_REGISTRY["hi"].piper_voice == "hi_IN-pratham-medium"
    assert tts_client.VOICE_REGISTRY["ar"].piper_voice == "ar_JO-kareem-medium"
    assert tts_client.VOICE_REGISTRY["kn"].mms_model_id == "facebook/mms-tts-kan"
    assert tts_client.VOICE_REGISTRY["ta"].mms_model_id == "facebook/mms-tts-tam"
    assert tts_client.VOICE_REGISTRY["bn"].mms_model_id == "facebook/mms-tts-ben"
    assert tts_client.VOICE_REGISTRY["ur"].mms_model_id.endswith("urd-script_arabic")


def test_registry_keeps_legacy_entries_for_other_languages():
    assert "de" in tts_client.VOICE_REGISTRY
    assert "so" in tts_client.VOICE_REGISTRY
    assert "zh-tw" in tts_client.VOICE_REGISTRY


def test_default_voice_ids_are_distinct_per_language():
    voice_ids = [settings.ELEVENLABS_VOICES_BY_LANGUAGE[code] for code in TWELVE]
    assert len(set(voice_ids)) >= 9
    assert (
        settings.ELEVENLABS_VOICES_BY_LANGUAGE["en"]
        != settings.ELEVENLABS_VOICES_BY_LANGUAGE["hi"]
    )
    assert (
        settings.ELEVENLABS_VOICES_BY_LANGUAGE["en"]
        != settings.ELEVENLABS_VOICES_BY_LANGUAGE["kn"]
    )


def test_registry_voice_ids_come_from_settings_with_default_fallback():
    for code in TWELVE:
        expected = settings.ELEVENLABS_VOICES_BY_LANGUAGE.get(
            code, settings.ELEVENLABS_VOICE_ID
        )
        assert tts_client.VOICE_REGISTRY[code].elevenlabs_voice_id == expected, code


def test_normalize_language_code_zh_tw_variants():
    assert normalize_language_code("zh TW") == "zh-tw"
    assert normalize_language_code("ZH TW") == "zh-tw"
    assert normalize_language_code("zh TW ") == "zh-tw"
    assert normalize_language_code("zh_TW") == "zh-tw"
    assert normalize_language_code("ZH_TW") == "zh-tw"
    assert normalize_language_code("Zh-Tw") == "zh-tw"
    assert normalize_language_code("ZH-TW") == "zh-tw"


def test_normalize_language_code_case_variants():
    assert normalize_language_code("EN") == "en"
    assert normalize_language_code("Hi") == "hi"
    assert normalize_language_code("KN") == "kn"
    assert normalize_language_code(" TA ") == "ta"
    assert normalize_language_code("En_US") == "en-us"
    assert normalize_language_code("HI") == "hi"


def test_normalize_language_code_is_pure_and_defaults_to_en():
    assert normalize_language_code(None) == "en"
    assert normalize_language_code("") == "en"
    assert normalize_language_code("xx") == "xx"


def test_normalize_language_code_has_no_settings_import():
    import inspect

    from app.core import languages

    source = inspect.getsource(languages.normalize_language_code)
    assert "settings" not in source


def test_normalize_bcp47_regional_codes_to_primary():
    assert normalize_language_code("hi_IN") == "hi"
    assert normalize_language_code("hi-IN") == "hi"
    assert normalize_language_code("kn_IN") == "kn"
    assert normalize_language_code("ml_IN") == "ml"
    assert normalize_language_code("mr_IN") == "mr"
    assert normalize_language_code("te_IN") == "te"
    assert normalize_language_code("gu_IN") == "gu"
    assert normalize_language_code("pa_IN") == "pa"
    assert normalize_language_code("zh_TW") == "zh-tw"
    assert normalize_language_code("zh_TW") == "zh-tw"


def test_resolve_voice_normalizes_input():
    assert (
        tts_client.resolve_voice("ZH-TW").piper_voice
        == tts_client.resolve_voice("zh TW").piper_voice
    )
    assert tts_client.resolve_voice("HI") == tts_client.resolve_voice("hi")
    assert tts_client.resolve_voice("xx") == tts_client.VOICE_REGISTRY["en"]


def test_cache_key_varies_by_voice_id(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "ELEVENLABS_CACHE_DIR", str(tmp_path))
    path_a = tts_client._elevenlabs_cache_path("hello", "hi", voice_id="voice-a")
    path_b = tts_client._elevenlabs_cache_path("hello", "hi", voice_id="voice-b")
    assert path_a != path_b


def test_cache_key_varies_by_model_id(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "ELEVENLABS_CACHE_DIR", str(tmp_path))
    monkeypatch.setattr(settings, "ELEVENLABS_MODEL_ID", "model-one")
    path_one = tts_client._elevenlabs_cache_path("hello", "hi", voice_id="voice-a")
    monkeypatch.setattr(settings, "ELEVENLABS_MODEL_ID", "model-two")
    path_two = tts_client._elevenlabs_cache_path("hello", "hi", voice_id="voice-a")
    assert path_one != path_two


def test_cache_key_varies_by_language(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "ELEVENLABS_CACHE_DIR", str(tmp_path))
    path_hi = tts_client._elevenlabs_cache_path("hello", "hi")
    path_ml = tts_client._elevenlabs_cache_path("hello", "ml")
    assert path_hi != path_ml


def test_get_tts_status_reports_twelve_languages(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "ELEVENLABS_CACHE_DIR", str(tmp_path))
    monkeypatch.setattr(settings, "VOICES_DIR", str(tmp_path / "voices"))
    monkeypatch.setattr(settings, "PIPER_BINARY", str(tmp_path / "piper"))
    status = tts_client.get_tts_status()
    assert set(TWELVE) <= set(status["languages"].keys())
    for code in TWELVE:
        entry = status["languages"][code]
        assert entry["engine"] == "elevenlabs", code
        assert entry["elevenlabs_voice_id"], code
    assert status["elevenlabs_voice_id"] == settings.ELEVENLABS_VOICE_ID
    assert "mms_models" in status
    assert "ready" in status


def test_elevenlabs_payload_sends_language_code(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "ELEVENLABS_CACHE_DIR", str(tmp_path))
    monkeypatch.setattr(settings, "ELEVENLABS_API_KEY", "test-key")
    monkeypatch.setattr(settings, "ELEVENLABS_MODEL_ID", "eleven_multilingual_v2")

    async def fake_reachable():
        return True

    monkeypatch.setattr(
        "app.services.elevenlabs_client.elevenlabs_reachable", fake_reachable
    )

    captured: dict = {}

    class FakeResponse:
        status_code = 200
        content = b"\x00\x01\x02\x03"

    class FakeClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def post(self, url, headers=None, json=None):
            captured["url"] = url
            captured["json"] = json
            return FakeResponse()

    monkeypatch.setattr(tts_client.httpx, "AsyncClient", FakeClient)

    result = asyncio.run(tts_client._elevenlabs_speak_or_cache("hello world", "HI"))

    assert result
    assert captured["json"]["language_code"] == "hi"
    assert captured["json"]["model_id"] == "eleven_multilingual_v2"

    captured2: dict = {}

    class FakeClient2(FakeClient):
        async def post(self, url, headers=None, json=None):
            captured2["json"] = json
            return FakeResponse()

    monkeypatch.setattr(tts_client.httpx, "AsyncClient", FakeClient2)
    asyncio.run(tts_client._elevenlabs_speak_or_cache("hello world", "ml"))
    # eleven_multilingual_v2 rejects language_code=ml — it must be omitted
    # so the model auto-detects instead of returning 400.
    assert "language_code" not in captured2["json"]


def test_elevenlabs_omits_unsupported_language_codes():
    assert tts_client._elevenlabs_language_code("hi", "eleven_multilingual_v2") == "hi"
    assert tts_client._elevenlabs_language_code("ta", "eleven_multilingual_v2") == "ta"
    assert tts_client._elevenlabs_language_code("ar", "eleven_multilingual_v2") == "ar"
    for code in ["kn", "bn", "mr", "ml", "te", "gu", "pa", "ur"]:
        assert (
            tts_client._elevenlabs_language_code(code, "eleven_multilingual_v2") is None
        ), code
    # Newer models accept the full set, so the code is always sent there.
    assert tts_client._elevenlabs_language_code("kn", "eleven_v3") == "kn"


def test_elevenlabs_skipped_when_unreachable(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "ELEVENLABS_CACHE_DIR", str(tmp_path))
    monkeypatch.setattr(settings, "ELEVENLABS_API_KEY", "test-key")

    async def fake_unreachable():
        return False

    monkeypatch.setattr(
        "app.services.elevenlabs_client.elevenlabs_reachable", fake_unreachable
    )

    def _fail(*args, **kwargs):
        raise AssertionError("no network attempt when unreachable")

    monkeypatch.setattr(tts_client.httpx, "AsyncClient", _fail)
    result = asyncio.run(tts_client._elevenlabs_speak_or_cache("hello", "hi"))
    assert result == b""


def test_elevenlabs_attempted_when_force_offline_but_reachable(
    tmp_path, monkeypatch
):
    """Deployment behavior: key + internet is enough, no mode toggle needed."""
    monkeypatch.setattr(settings, "ELEVENLABS_CACHE_DIR", str(tmp_path))
    monkeypatch.setattr(settings, "ELEVENLABS_API_KEY", "test-key")
    monkeypatch.setattr(settings, "ELEVENLABS_MODEL_ID", "eleven_multilingual_v2")
    from app.services import model_client

    monkeypatch.setattr(model_client, "_is_force_offline", lambda: True)

    async def fake_reachable():
        return True

    monkeypatch.setattr(
        "app.services.elevenlabs_client.elevenlabs_reachable", fake_reachable
    )
    monkeypatch.setattr(
        "app.services.elevenlabs_client.get_elevenlabs_client", lambda: None
    )

    class FakeResponse:
        status_code = 200
        content = b"\x00\x01\x02\x03"

    class FakeClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def post(self, url, headers=None, json=None):
            assert headers["xi-api-key"] == "test-key"
            return FakeResponse()

    monkeypatch.setattr(tts_client.httpx, "AsyncClient", FakeClient)
    result = asyncio.run(tts_client._elevenlabs_speak_or_cache("hello", "hi"))
    assert result.startswith(b"RIFF")


def test_speak_offline_falls_back_to_offline_engine(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "ELEVENLABS_CACHE_DIR", str(tmp_path))
    monkeypatch.setattr(settings, "ELEVENLABS_API_KEY", "")
    from app.services import model_client

    monkeypatch.setattr(model_client, "_is_force_offline", lambda: True)

    async def fake_piper(text: str, voice: str) -> bytes:
        return b"piper:" + voice.encode()

    monkeypatch.setattr(tts_client, "_piper_speak", fake_piper)
    result = asyncio.run(tts_client.speak("hello", "hi"))
    assert result == b"piper:hi_IN-pratham-medium"

    async def fake_mms(text: str, model_id: str) -> bytes:
        return b"mms:" + model_id.encode()

    monkeypatch.setattr(tts_client, "_mms_speak", fake_mms)
    result_mms = asyncio.run(tts_client.speak("hello", "kn"))
    assert result_mms.startswith(b"mms:")


def test_speak_sentences_offline_yields_offline_audio(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "ELEVENLABS_CACHE_DIR", str(tmp_path))
    monkeypatch.setattr(settings, "ELEVENLABS_API_KEY", "")
    from app.services import model_client

    monkeypatch.setattr(model_client, "_is_force_offline", lambda: True)

    async def fake_mms(text: str, model_id: str) -> bytes:
        return b"mms:" + text.encode()

    monkeypatch.setattr(tts_client, "_mms_speak", fake_mms)

    async def collect() -> list[bytes]:
        chunks = []
        async for chunk in tts_client.speak_sentences("First. Second.", "ta"):
            chunks.append(chunk)
        return chunks

    chunks = asyncio.run(collect())
    assert len(chunks) == 2
    assert all(chunk.startswith(b"mms:") for chunk in chunks)


def test_speak_uses_cached_elevenlabs_audio_first(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "ELEVENLABS_CACHE_DIR", str(tmp_path))
    cache_path = tts_client._elevenlabs_cache_path("cached text", "hi")
    cache_path.write_bytes(b"cached-wav-bytes")

    async def fail_piper(text: str, voice: str) -> bytes:
        raise AssertionError("offline path must not run on cache hit")

    monkeypatch.setattr(tts_client, "_piper_speak", fail_piper)

    result = asyncio.run(tts_client.speak("cached text", "hi"))
    assert result == b"cached-wav-bytes"


def test_speak_sentences_uses_cache_first(tmp_path, monkeypatch):
    voices_dir = tmp_path / "voices"
    voices_dir.mkdir()
    (voices_dir / "en_US-lessac-medium.onnx").write_bytes(b"fake voice")
    monkeypatch.setattr(settings, "ELEVENLABS_CACHE_DIR", str(tmp_path))
    monkeypatch.setattr(settings, "ELEVENLABS_API_KEY", "")
    monkeypatch.setattr(settings, "VOICES_DIR", str(voices_dir))
    tts_client._tts_no_voices_warned = False
    from app.services import model_client

    monkeypatch.setattr(model_client, "_is_force_offline", lambda: True)

    async def fake_piper_speak(text: str, voice: str) -> bytes:
        return b"offline:" + text.encode()

    monkeypatch.setattr(tts_client, "_piper_speak", fake_piper_speak)
    monkeypatch.setattr(
        tts_client, "_piper_speak_sync", lambda vp, tx: b"offline:" + tx.encode()
    )
    cache_path = tts_client._elevenlabs_cache_path("First.", "en")
    cache_path.write_bytes(b"cached-first")

    async def collect() -> list[bytes]:
        chunks = []
        async for chunk in tts_client.speak_sentences("First. Second.", "en"):
            chunks.append(chunk)
        return chunks

    chunks = asyncio.run(collect())
    assert chunks
    assert chunks[0] == b"cached-first"


def test_sdk_client_used_when_key_exists(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "ELEVENLABS_CACHE_DIR", str(tmp_path))
    monkeypatch.setattr(settings, "ELEVENLABS_API_KEY", "test-key")
    monkeypatch.setattr(settings, "ELEVENLABS_MODEL_ID", "eleven_multilingual_v2")

    async def fake_reachable():
        return True

    monkeypatch.setattr(
        "app.services.elevenlabs_client.elevenlabs_reachable", fake_reachable
    )

    called: dict = {}

    class FakeTTS:
        def convert(
            self, voice_id, *, text, model_id, language_code=None, output_format
        ):
            called["voice_id"] = voice_id
            called["text"] = text
            called["model_id"] = model_id
            called["language_code"] = language_code
            return [b"\x00\x01\x02\x03"]

    class FakeClient:
        def __init__(self):
            self.text_to_speech = FakeTTS()

    monkeypatch.setattr(
        "app.services.elevenlabs_client.get_elevenlabs_client",
        lambda: FakeClient(),
    )
    # Ensure the httpx fallback is never reached.
    def _fail(*args, **kwargs):
        raise AssertionError("raw httpx path must not run when SDK client exists")

    monkeypatch.setattr(tts_client.httpx, "AsyncClient", _fail)

    result = asyncio.run(tts_client._elevenlabs_speak_or_cache("hello world", "HI"))
    assert result
    assert called["language_code"] == "hi"
    assert called["model_id"] == "eleven_multilingual_v2"
    assert called["text"] == "hello world"
    assert called["voice_id"]


def test_registry_reflects_live_settings_change(monkeypatch):
    original = dict(settings.ELEVENLABS_VOICES_BY_LANGUAGE)
    monkeypatch.setattr(settings, "ELEVENLABS_VOICES_BY_LANGUAGE", {**original, "hi": "live-voice-999"})
    record = tts_client.resolve_voice("hi")
    assert record.elevenlabs_voice_id == "live-voice-999"
    assert tts_client.build_voice_registry()["hi"].elevenlabs_voice_id == "live-voice-999"


def _all_screen_sources():
    """Yield (label, source) for screens plus their extracted feature panels.

    Tier 6 split TranslateLearn/LiveTranslator into features/ panels, so the
    tripwire follows the code: same assertions apply wherever TTS UI lives.
    """
    frontend = ROOT / "frontend" / "src"
    yield "screens/TranslateLearn.jsx", (frontend / "screens" / "TranslateLearn.jsx").read_text(encoding="utf-8")
    yield "screens/LiveTranslator.jsx", (frontend / "screens" / "LiveTranslator.jsx").read_text(encoding="utf-8")
    for panel in sorted((frontend / "features" / "translateLearn").glob("*.jsx")):
        yield f"features/translateLearn/{panel.name}", panel.read_text(encoding="utf-8")
    for panel in sorted((frontend / "features" / "liveTranslator").glob("*.jsx")):
        yield f"features/liveTranslator/{panel.name}", panel.read_text(encoding="utf-8")


def test_no_local_speaking_copy_in_screens():
    for label, source in _all_screen_sources():
        assert "speakText" not in source, label
        assert "function useTTS" not in source, label
        assert "speak-stream" not in source, label
        assert "speechSynthesis" not in source, label
    # The shared TTS path must be referenced somewhere in the speaking UI,
    # not reimplemented per panel: screens or their panels use it.
    joined = "\n".join(source for _, source in _all_screen_sources())
    assert "TtsButton" in joined or "hooks/useTTS" in joined
def test_speak_sentences_serves_cache_without_piper_voices(tmp_path, monkeypatch):
    empty_voices = tmp_path / "empty-voices"
    empty_voices.mkdir()
    monkeypatch.setattr(settings, "ELEVENLABS_CACHE_DIR", str(tmp_path))
    monkeypatch.setattr(settings, "ELEVENLABS_API_KEY", "")
    monkeypatch.setattr(settings, "VOICES_DIR", str(empty_voices))
    from app.services import model_client

    monkeypatch.setattr(model_client, "_is_force_offline", lambda: True)

    cache_path = tts_client._elevenlabs_cache_path("Hello world.", "en")
    cache_path.write_bytes(b"cached-wav-no-piper")

    async def collect() -> list[bytes]:
        chunks = []
        async for chunk in tts_client.speak_sentences("Hello world.", "en"):
            chunks.append(chunk)
        return chunks

    chunks = asyncio.run(collect())
    assert chunks == [b"cached-wav-no-piper"]


def test_resolve_voice_picks_up_live_voice_change():
    original = dict(settings.ELEVENLABS_VOICES_BY_LANGUAGE)
    try:
        settings.ELEVENLABS_VOICES_BY_LANGUAGE["hi"] = "live-hindi-voice-id"
        assert tts_client.resolve_voice("hi").elevenlabs_voice_id == "live-hindi-voice-id"
    finally:
        settings.ELEVENLABS_VOICES_BY_LANGUAGE.clear()
        settings.ELEVENLABS_VOICES_BY_LANGUAGE.update(original)
        tts_client.build_voice_registry()
