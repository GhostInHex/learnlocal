"""ElevenLabs SDK client for LearnLocal.

This module is the only place the ElevenLabs SDK is imported. It reads
ELEVENLABS_API_KEY from app settings so runtime key changes from the
settings API take effect. Never put the key in source or in browser code.
"""

from functools import lru_cache

try:
    from elevenlabs import ElevenLabs
except ImportError:  # lean demo requirements exclude the SDK; httpx fallback still works
    ElevenLabs = None  # type: ignore[no-redef]

from loguru import logger

logger.info("ElevenLabs SDK client initialised")

# Short-TTL reachability cache so offline classrooms don't pay for a network
# probe on every TTS cache miss. Worst case is one fast-failing probe (DNS
# refusal, ~ms) per minute; success/failure is cached for REACHABLE_TTL_S.
REACHABLE_TTL_S = 60.0
_reachable: dict = {"ok": False, "ts": 0.0}


@lru_cache(maxsize=1)
def get_elevenlabs_client() -> ElevenLabs | None:
    """Return the singleton ElevenLabs client or None when no key is set."""
    from app.core.config import settings

    if ElevenLabs is None:
        logger.debug("ElevenLabs SDK not installed, client disabled")
        return None
    if not getattr(settings, "ELEVENLABS_SDK_ENABLED", True):
        logger.debug("ElevenLabs SDK disabled via ELEVENLABS_SDK_ENABLED")
        return None
    key = settings.ELEVENLABS_API_KEY or ""
    if not key:
        logger.debug("ElevenLabs API key not set, client disabled")
        return None
    return ElevenLabs(api_key=key)


def clear_elevenlabs_client_cache() -> None:
    """Drop the cached client so a key or voice change takes effect without restart."""
    get_elevenlabs_client.cache_clear()


def reset_reachability_cache() -> None:
    """Clear the cached probe (tests only)."""
    _reachable["ok"] = False
    _reachable["ts"] = 0.0


async def elevenlabs_reachable() -> bool:
    """True when the ElevenLabs API is reachable with the configured key.

    Key presence alone decides eligibility: this deliberately ignores the
    tutor-model offline switch, so a deployment with internet (e.g. Render
    with USE_LOCAL_OLLAMA=true) uses cloud voices as soon as the key is set.
    Truly offline hosts fail the probe fast and fall back to Piper/MMS.
    """
    import time as _time

    from app.core.config import settings

    if not (settings.ELEVENLABS_API_KEY or "").strip():
        return False
    now = _time.monotonic()
    if _reachable["ts"] and now - _reachable["ts"] < REACHABLE_TTL_S:
        return _reachable["ok"]
    ok = await _probe_reachability(settings.ELEVENLABS_API_KEY)
    _reachable["ok"] = ok
    _reachable["ts"] = now
    return ok


async def _probe_reachability(api_key: str) -> bool:
    import httpx

    try:
        async with httpx.AsyncClient(timeout=3.0) as client:
            resp = await client.get(
                "https://api.elevenlabs.io/v1/models",
                headers={"xi-api-key": api_key},
            )
        return resp.status_code < 500
    except Exception:
        return False
