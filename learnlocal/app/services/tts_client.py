"""Hybrid TTS client: piper for local voices, MMS-TTS for selected languages.

Uses ThreadPoolExecutor for all synthesis so it works on both
asyncio.ProactorEventLoop and asyncio.SelectorEventLoop. This matters on
Windows, where uvicorn --reload can use an event loop that cannot run asyncio
subprocesses.
"""

import asyncio
import concurrent.futures
import hashlib
import io
import re
import subprocess
import wave
from collections.abc import AsyncGenerator
from dataclasses import dataclass
from pathlib import Path

import httpx
from loguru import logger

from app.core.config import settings
from app.core.languages import normalize_language_code

logger.info("TTS client initialised")
logger.info("Piper binary: {}", settings.PIPER_BINARY)
logger.info("Voices dir: {}", settings.VOICES_DIR)
logger.info("MMS languages with native voice: ta, so, bn (am/ur need uroman)")
logger.info(
    "Languages using English piper fallback: si, ti, am, ur (unless uroman installed)"
)

# (engine, voice_name_or_model_id)
VOICE_MAP: dict[str, tuple[str, str]] = {
    # Piper - voice files downloaded locally.
    "en": ("piper", "en_US-lessac-medium"),
    "ar": ("piper", "ar_JO-kareem-medium"),
    "de": ("piper", "de_DE-thorsten-medium"),
    "es": ("piper", "es_ES-davefx-medium"),
    "fr": ("piper", "fr_FR-siwis-medium"),
    "hi": ("piper", "hi_IN-pratham-medium"),
    "pt": ("piper", "pt_BR-faber-medium"),
    "ru": ("piper", "ru_RU-dmitri-medium"),
    "sw": ("piper", "sw_CD-lanfrica-medium"),
    "tr": ("piper", "tr_TR-dfki-medium"),
    "zh": ("piper", "zh_CN-huayan-medium"),
    "zh-TW": ("piper", "zh_CN-huayan-medium"),  # Traditional - closest available
    # MMS-TTS uses ISO 639-3 model suffixes.
    "ta": ("mms", "facebook/mms-tts-tam"),  # Tamil - works, no uroman
    "kn": ("mms", "facebook/mms-tts-kan"),  # Kannada - MMS-TTS
    "so": ("mms", "facebook/mms-tts-som"),  # Somali - works, Latin script
    "bn": ("mms", "facebook/mms-tts-ben"),  # Bengali - works
    "am": ("mms", "facebook/mms-tts-amh"),  # Amharic - needs uroman check
    "si": ("piper", "en_US-lessac-medium"),  # Sinhala - no MMS model exists
    "ti": ("piper", "en_US-lessac-medium"),  # Tigrinya - no MMS model exists
    "ur": ("mms", "facebook/mms-tts-urd-script_arabic"),  # Urdu - needs uroman check
}


@dataclass(frozen=True)
class VoiceRecord:
    elevenlabs_voice_id: str
    piper_voice: str
    mms_model_id: str
    engine_priority: tuple[str, ...]


def _registry_entry(
    lang: str,
    piper_voice: str,
    mms_model_id: str,
    priority: tuple[str, ...],
) -> VoiceRecord:
    voice_id = settings.ELEVENLABS_VOICES_BY_LANGUAGE.get(
        lang, settings.ELEVENLABS_VOICE_ID
    )
    return VoiceRecord(
        elevenlabs_voice_id=voice_id,
        piper_voice=piper_voice,
        mms_model_id=mms_model_id,
        engine_priority=priority,
    )


def build_voice_registry() -> dict[str, VoiceRecord]:
    """Build the voice registry from live settings on every call."""
    registry: dict[str, VoiceRecord] = {
        "en": _registry_entry("en", "en_US-lessac-medium", "", ("elevenlabs", "piper")),
        "hi": _registry_entry("hi", "hi_IN-pratham-medium", "", ("elevenlabs", "piper")),
        "kn": _registry_entry(
            "kn", "", "facebook/mms-tts-kan", ("elevenlabs", "mms", "piper")
        ),
        "ta": _registry_entry(
            "ta", "", "facebook/mms-tts-tam", ("elevenlabs", "mms", "piper")
        ),
        "bn": _registry_entry(
            "bn", "", "facebook/mms-tts-ben", ("elevenlabs", "mms", "piper")
        ),
        "mr": _registry_entry(
            "mr", "", "facebook/mms-tts-mar", ("elevenlabs", "mms", "piper")
        ),
        "ml": _registry_entry(
            "ml", "", "facebook/mms-tts-mal", ("elevenlabs", "mms", "piper")
        ),
        "te": _registry_entry(
            "te", "", "facebook/mms-tts-tel", ("elevenlabs", "mms", "piper")
        ),
        "gu": _registry_entry(
            "gu", "", "facebook/mms-tts-guj", ("elevenlabs", "mms", "piper")
        ),
        "pa": _registry_entry(
            "pa", "", "facebook/mms-tts-pan", ("elevenlabs", "mms", "piper")
        ),
        "ur": _registry_entry(
            "ur", "", "facebook/mms-tts-urd-script_arabic", ("elevenlabs", "mms", "piper")
        ),
        "ar": _registry_entry("ar", "ar_JO-kareem-medium", "", ("elevenlabs", "piper")),
    }

    for _lang, (_engine, _voice) in VOICE_MAP.items():
        if _lang in registry:
            continue
        _norm = normalize_language_code(_lang)
        registry[_norm] = _registry_entry(
            _norm,
            _voice if _engine == "piper" else "",
            _voice if _engine == "mms" else "",
            (_engine,),
        )
    return registry


def _get_registry() -> dict[str, VoiceRecord]:
    return build_voice_registry()


VOICE_REGISTRY: dict[str, VoiceRecord] = _get_registry()

TWELVE_LANGUAGES: tuple[str, ...] = (
    "en",
    "hi",
    "kn",
    "ta",
    "bn",
    "mr",
    "ml",
    "te",
    "gu",
    "pa",
    "ur",
    "ar",
)

# Immutable templates captured at import time. The live registry re-pins
# elevenlabs_voice_id from current settings on every resolve so a voice
# change via POST /api/settings/api-keys reaches synthesis without restart.
# Freezing the templates (not the live registry) keeps the unknown-code
# fallback pinned to the startup English voice instead of chasing live
# defaults.
_TEMPLATES: dict[str, VoiceRecord] = dict(VOICE_REGISTRY)


def build_voice_registry() -> dict[str, VoiceRecord]:
    """Return a fresh registry with voice ids re-pinned from live settings."""
    registry: dict[str, VoiceRecord] = {}
    for code, template in _TEMPLATES.items():
        voice_id = settings.ELEVENLABS_VOICES_BY_LANGUAGE.get(
            code, settings.ELEVENLABS_VOICE_ID
        )
        registry[code] = VoiceRecord(
            elevenlabs_voice_id=voice_id,
            piper_voice=template.piper_voice,
            mms_model_id=template.mms_model_id,
            engine_priority=template.engine_priority,
        )
    return registry


def rebuild_voice_registry() -> dict[str, VoiceRecord]:
    """Rebuild the live registry in place, re-pinning voice ids from settings."""
    fresh = build_voice_registry()
    VOICE_REGISTRY.clear()
    VOICE_REGISTRY.update(fresh)
    return VOICE_REGISTRY


def resolve_voice(language: str) -> VoiceRecord:
    """Return the registry record for a language, falling back to English."""
    rebuild_voice_registry()
    code = normalize_language_code(language)
    registry = _get_registry()
    record = registry.get(code)
    if record is not None:
        return record
return _TEMPLATES["en"]


_executor = concurrent.futures.ThreadPoolExecutor(
    max_workers=4, thread_name_prefix="tts"
)
_tts_no_voices_warned = False

# Lazy MMS-TTS model cache: loaded once per language, reused across requests.
_mms_cache: dict[str, tuple] = {}
# Models confirmed unavailable or unusable: skip retrying, use piper English.
_mms_unavailable: set[str] = set()


def get_tts_status() -> dict:
    """Return offline TTS asset readiness without loading synthesis models."""
    rebuild_voice_registry()
    voices_dir = Path(settings.VOICES_DIR)
    piper_binary = Path(settings.PIPER_BINARY)
    voice_files = list(voices_dir.glob("*.onnx")) if voices_dir.exists() else []
    piper_voices = sorted(
        {voice for engine, voice in VOICE_MAP.values() if engine == "piper"}
    )
    missing_piper_voices = [
        voice for voice in piper_voices if not (voices_dir / f"{voice}.onnx").exists()
    ]
    mms_models = sorted(
        {model_id for engine, model_id in VOICE_MAP.values() if engine == "mms"}
    )
    ready = piper_binary.exists() and voices_dir.exists() and bool(voice_files)
    el_cache_dir = Path(settings.ELEVENLABS_CACHE_DIR)
    el_cached = len(list(el_cache_dir.glob("*.wav"))) if el_cache_dir.exists() else 0
    languages: dict[str, dict] = {}
    registry = _get_registry()
    for code in TWELVE_LANGUAGES:
        record = registry[code]
        languages[code] = {
            "engine": record.engine_priority[0],
            "elevenlabs_voice_id": record.elevenlabs_voice_id,
            "piper_voice": record.piper_voice or None,
            "mms_model_id": record.mms_model_id or None,
            "engine_priority": list(record.engine_priority),
        }
    return {
        "ready": ready,
        "piper_binary": str(piper_binary),
        "piper_binary_exists": piper_binary.exists(),
        "voices_dir": str(voices_dir),
        "voices_dir_exists": voices_dir.exists(),
        "installed_voice_count": len(voice_files),
        "missing_piper_voices": missing_piper_voices,
        "mms_models": mms_models,
        "mms_loaded": sorted(_mms_cache.keys()),
        "mms_unavailable": sorted(_mms_unavailable),
        "elevenlabs_configured": bool(settings.ELEVENLABS_API_KEY),
        "elevenlabs_voice_id": settings.ELEVENLABS_VOICE_ID,
        "elevenlabs_cached_clips": el_cached,
        "languages": languages,
    }


# Helpers
def raw_pcm_to_wav(raw_bytes: bytes, sample_rate: int = 22050) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(raw_bytes)
    return buf.getvalue()


def split_sentences(text: str) -> list[str]:
    """Split text into sentences across Latin, Devanagari, Ethiopic, Arabic scripts."""
    sentences = re.split(r"(?<=[.!?\u0964\u1362\u061f\u06d4])\s+", text.strip())
    result = []
    for s in sentences:
        s = s.strip()
        if not s:
            continue
        if len(s) > 200:
            parts = re.split(r"(?<=[,\u060c])\s+", s)
            result.extend(p.strip() for p in parts if p.strip())
        else:
            result.append(s)
    return result or [text.strip()]


# MMS-TTS
def _get_mms_model(model_id: str) -> tuple | None:
    if model_id in _mms_cache:
        return _mms_cache[model_id]
    if model_id in _mms_unavailable:
        return None
    try:
        logger.info(
            "Loading MMS-TTS model {} (first use - may download ~80MB)", model_id
        )
        from transformers import VitsModel, VitsTokenizer

        tokenizer = VitsTokenizer.from_pretrained(model_id)
        model = VitsModel.from_pretrained(model_id)
        model.eval()
        # Check if uroman romanisation is required
        if getattr(tokenizer, "is_uroman", False):
            logger.warning(
                "MMS model {} requires uroman (Perl tool) for text romanisation. "
                "uroman is not installed. Will fall back to English piper for this language. "
                "To enable native voice: install Perl from perl.org then run: "
                "pip install uroman",
                model_id,
            )
            _mms_unavailable.add(model_id)
            return None
        _mms_cache[model_id] = (tokenizer, model)
        return _mms_cache[model_id]
    except Exception as e:
        err = str(e)
        if any(
            x in err for x in ["not a valid model", "not a local folder", "401", "404"]
        ):
            logger.warning(
                "MMS model {} not available on HuggingFace: {}", model_id, err
            )
        else:
            logger.error("MMS model {} failed to load: {}", model_id, err)
        _mms_unavailable.add(model_id)
        return None


def _mms_synthesise(text: str, model_id: str) -> bytes:
    import io
    import wave

    import numpy as np
    import torch

    if model_id in _mms_unavailable:
        return b""

    result = _get_mms_model(model_id)
    if result is None:
        return b""

    tokenizer, model = result
    try:
        inputs = tokenizer(text, return_tensors="pt")
        with torch.no_grad():
            output = model(**inputs).waveform
        audio_np = output.squeeze().numpy()
        audio_int16 = (audio_np / max(abs(audio_np.max()), 1e-6) * 32767).astype(
            np.int16
        )
        buf = io.BytesIO()
        with wave.open(buf, "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(model.config.sampling_rate)
            wf.writeframes(audio_int16.tobytes())
        return buf.getvalue()
    except Exception as e:
        logger.error("MMS synthesis error for {}: {}", model_id, e)
        return b""


async def _mms_speak(text: str, model_id: str) -> bytes:
    loop = asyncio.get_event_loop()
    result = await loop.run_in_executor(_executor, _mms_synthesise, text, model_id)
    if not result:
        # Model unavailable or synthesis failed - use English piper as fallback.
        logger.info("MMS unavailable for {} - using English piper fallback", model_id)
        return await _piper_speak(text, "en_US-lessac-medium")
    return result


# Piper
_PIPER_SAMPLE_RATE = 22050


def _elevenlabs_prune_cache(max_files: int = 200, max_age_days: int = 30) -> None:
    """Evict stale ElevenLabs cache files (oldest first); logs failures only."""
    try:
        import time as _time

        cache_dir = Path(settings.ELEVENLABS_CACHE_DIR)
        if not cache_dir.exists():
            return
        files = [(p, p.stat().st_mtime) for p in cache_dir.glob("*.wav") if p.is_file()]
        now = _time.time()
        cutoff = now - max_age_days * 86400
        for path, mtime in files:
            if mtime < cutoff:
                try:
                    path.unlink()
                except OSError:
                    pass
        remaining = sorted(
            (p for p in cache_dir.glob("*.wav") if p.is_file()),
            key=lambda p: p.stat().st_mtime,
        )
        for stale in remaining[: max(0, len(remaining) - max_files)]:
            try:
                stale.unlink()
            except OSError:
                pass
    except Exception as exc:
        logger.debug("ElevenLabs cache prune skipped: {}", exc)


def _piper_speak_sync(voice_path: str, text: str) -> bytes:
    result = subprocess.run(
        [
            settings.PIPER_BINARY,
            "--model",
            voice_path,
            "--output-raw",
            "--sample-rate",
            str(_PIPER_SAMPLE_RATE),
            "--length-scale",
            "0.9",
        ],
        input=text.encode("utf-8"),
        stdout=subprocess.PIPE,
        check=False,
        stderr=subprocess.DEVNULL,
        timeout=30,
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
    )
    if result.returncode != 0 or not result.stdout:
        logger.warning(
            "Piper exited with code {} for voice {}", result.returncode, voice_path
        )
        return b""
    return raw_pcm_to_wav(result.stdout, sample_rate=_PIPER_SAMPLE_RATE)


async def _piper_speak(text: str, voice_name: str) -> bytes:
    voice_path = Path(settings.VOICES_DIR) / f"{voice_name}.onnx"
    if not voice_path.exists():
        logger.warning(
            "Voice not found: {} - falling back to en_US-lessac-medium", voice_path
        )
        voice_path = Path(settings.VOICES_DIR) / "en_US-lessac-medium.onnx"
    if not voice_path.exists():
        logger.error("No voice models found in {}", settings.VOICES_DIR)
        return b""
    loop = asyncio.get_event_loop()
    return await loop.run_in_executor(
        _executor, _piper_speak_sync, str(voice_path), text
    )


# ElevenLabs optional online cache (W4)
def _elevenlabs_cache_path(
    text: str, language: str, voice_id: str | None = None
) -> Path:
    code = normalize_language_code(language)
    record = resolve_voice(code)
    vid = voice_id or record.elevenlabs_voice_id
    model_id = settings.ELEVENLABS_MODEL_ID or "eleven_multilingual_v2"
    digest = hashlib.sha256(
        f"{code}:{vid}:{model_id}:{text.strip()}".encode()
    ).hexdigest()[:24]
    cache_dir = Path(settings.ELEVENLABS_CACHE_DIR)
    cache_dir.mkdir(parents=True, exist_ok=True)
    _elevenlabs_prune_cache()
    return cache_dir / f"{digest}.wav"


async def _elevenlabs_speak_or_cache(text: str, language: str) -> bytes:
    """Return cached ElevenLabs WAV if present; fetch & cache when online + key set."""
    code = normalize_language_code(language)
    record = resolve_voice(code)
    cache_file = _elevenlabs_cache_path(text, code, record.elevenlabs_voice_id)
    if cache_file.exists():
        try:
            data = cache_file.read_bytes()
            if data:
                return data
        except OSError:
            pass

    from app.services.model_client import _is_force_offline

    if not settings.ELEVENLABS_API_KEY or _is_force_offline():
        return b""

    voice_id = record.elevenlabs_voice_id or "21m00Tcm4TlvDq8ikWAM"
    model_id = settings.ELEVENLABS_MODEL_ID or "eleven_multilingual_v2"

    try:
        from app.services.elevenlabs_client import get_elevenlabs_client

        el_client = get_elevenlabs_client()
        if el_client is not None:
            audio_chunks = await asyncio.to_thread(
                lambda: list(
                    el_client.text_to_speech.convert(
                        voice_id,
                        text=text[:2000],
                        model_id=model_id,
                        language_code=code,
                        output_format="pcm_22050",
                    )
                )
            )
            pcm_bytes = b"".join(audio_chunks)
            if pcm_bytes:
                wav_bytes = raw_pcm_to_wav(pcm_bytes, sample_rate=22050)
                cache_file.write_bytes(wav_bytes)
                return wav_bytes
    except Exception as exc:
        logger.debug("ElevenLabs SDK unavailable (offline fallback to Piper/MMS): {}", exc)

    url = f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}?output_format=pcm_22050"
    headers = {
        "xi-api-key": settings.ELEVENLABS_API_KEY,
        "Content-Type": "application/json",
    }
    payload = {
        "text": text[:2000],
        "model_id": model_id,
        "language_code": code,
    }
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.post(url, headers=headers, json=payload)
        if resp.status_code == 200 and resp.content:
            wav_bytes = raw_pcm_to_wav(resp.content, sample_rate=22050)
            cache_file.write_bytes(wav_bytes)
            return wav_bytes
        logger.warning("ElevenLabs returned status {}", resp.status_code)
    except Exception as exc:
        logger.debug("ElevenLabs unavailable (offline fallback to Piper/MMS): {}", exc)
    return b""


# Public API
async def _offline_speak(text: str, record: VoiceRecord) -> bytes:
    """Run the offline engine for a registry record and return WAV bytes."""
    for engine in record.engine_priority:
        if engine == "elevenlabs":
            continue
        if engine == "piper" and record.piper_voice:
            result = await _piper_speak(text, record.piper_voice)
            if result:
                return result
            break
        if engine == "mms" and record.mms_model_id:
            result = await _mms_speak(text, record.mms_model_id)
            if result:
                return result
            break
    return await _piper_speak(text, "en_US-lessac-medium")


async def speak(text: str, language: str) -> bytes:
    """Single-shot synthesis: checks ElevenLabs cache/API first, then falls back to Piper/MMS."""
    code = normalize_language_code(language)
    record = resolve_voice(code)
    cached_or_el = await _elevenlabs_speak_or_cache(text, code)
    if cached_or_el:
        return cached_or_el
    try:
        return await _offline_speak(text, record)
    except Exception as e:
        logger.error("TTS speak() error: {}", e)
        return b""


async def speak_sentences(text: str, language: str) -> AsyncGenerator[bytes, None]:
    """Async generator: yields one WAV per sentence for streaming playback.

    Synthesis is sequential (one piper invocation per sentence in order).
    Per-sentence ElevenLabs cache hits are served first; misses fall back to
    Piper/MMS synthesis for that sentence.
    """
    code = normalize_language_code(language)
    record = resolve_voice(code)
    sentences = [s for s in split_sentences(text) if s.strip()]
    if not sentences:
        return

    loop = asyncio.get_event_loop()

    voice_path_str: str | None = None
    if record.piper_voice:
        voice_path = Path(settings.VOICES_DIR) / f"{record.piper_voice}.onnx"
        if not voice_path.exists():
            voice_path = Path(settings.VOICES_DIR) / "en_US-lessac-medium.onnx"
        if voice_path.exists():
            voice_path_str = str(voice_path)
        else:
            global _tts_no_voices_warned
            if not _tts_no_voices_warned:
                logger.warning(
                    "TTS unavailable: no voice models found in {} — read-aloud disabled",
                    settings.VOICES_DIR,
                )
                _tts_no_voices_warned = True

    for sentence in sentences:
        cached = await _elevenlabs_speak_or_cache(sentence, code)
        if cached:
            yield cached
            continue
        if voice_path_str is not None:
            try:
                wav = await loop.run_in_executor(
                    _executor, _piper_speak_sync, voice_path_str, sentence
                )
                if wav:
                    yield wav
            except Exception as e:
                logger.error("TTS piper error: {}", e)
        elif not record.piper_voice:
            try:
                wav = await _mms_speak(sentence, record.mms_model_id)
                if wav:
                    yield wav
            except Exception as e:
                logger.error("TTS error on sentence '{}': {}", sentence[:40], e)
