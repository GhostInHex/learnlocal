"""ElevenLabs SDK client for LearnLocal.

This module is the only place the ElevenLabs SDK is imported. It reads
ELEVENLABS_API_KEY from app settings so runtime key changes from the
settings API take effect. Never put the key in source or in browser code.
"""

from functools import lru_cache

from elevenlabs import ElevenLabs
from loguru import logger

logger.info("ElevenLabs SDK client initialised")


@lru_cache(maxsize=1)
def get_elevenlabs_client() -> ElevenLabs | None:
    """Return the singleton ElevenLabs client or None when no key is set."""
    from app.core.config import settings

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
