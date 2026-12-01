"""ElevenLabs SDK client for LearnLocal.

This module is the only place the ElevenLabs SDK is imported. It reads
ELEVENLABS_API_KEY from the process environment. The key is loaded from
.env by python-dotenv at startup. Never put the key in source or in
browser code.
"""

from functools import lru_cache

from dotenv import load_dotenv
from elevenlabs import ElevenLabs
from loguru import logger

load_dotenv()

logger.info("ElevenLabs SDK client initialised")


@lru_cache(maxsize=1)
def get_elevenlabs_client() -> ElevenLabs | None:
    """Return the singleton ElevenLabs client or None when no key is set."""
    import os

    key = os.environ.get("ELEVENLABS_API_KEY", "")
    if not key:
        logger.debug("ElevenLabs API key not set, client disabled")
        return None
    return ElevenLabs(api_key=key)


def clear_elevenlabs_client_cache() -> None:
    """Drop the cached client so a key change takes effect without restart."""
    get_elevenlabs_client.cache_clear()
