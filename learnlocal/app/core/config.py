"""
app/core/config.py — centralised configuration via pydantic-settings BaseSettings.

All other files import `settings` from here. No file may read os.environ directly.
"""

import os
import sys

from pydantic_settings import BaseSettings, SettingsConfigDict

_IS_WINDOWS = sys.platform == "win32"

# Desktop app passes ENV_FILE pointing to the user data dir. Web/dev mode uses
# the default .env next to the project root.
_env_file = os.environ.get("ENV_FILE", ".env")


class Settings(BaseSettings):
    """Application settings loaded from the .env file."""

    model_config = SettingsConfigDict(
        env_file=_env_file,
        env_file_encoding="utf-8",
        case_sensitive=True,
    )

    # Model backend
    USE_LOCAL_OLLAMA: bool = True

    # Demo seeding (hosted demo only). When true, startup seeds a demo
    # teacher, demo students, materials, a quiz and progress data, and
    # /api/health advertises the public demo credentials. Keep false on
    # real classroom installs.
    SEED_DEMO: bool = False

    # Gemini API (online fallback when USE_LOCAL_OLLAMA=false and internet available)
    GEMMA_API_KEY: str = ""
    GEMINI_MODEL: str = "gemma-4-31b-it"
    GEMMA_26B_API_KEY: str = ""
    GEMMA_26B_MODEL: str = "gemma-4-31b-it"
    GEMMA_26B_BASE_URL: str = "https://generativelanguage.googleapis.com"

    # Groq (online AI for the hosted demo — OpenAI-compatible API.
    # When GROQ_API_KEY is set and network mode is auto, the tutor chat
    # is served by Groq instead of the local Ollama model.)
    GROQ_API_KEY: str = ""
    GROQ_MODEL: str = "llama-3.3-70b-versatile"

    # Ollama (primary — offline/local)
    OLLAMA_HOST: str = "http://localhost:11434"
    OLLAMA_MODEL_FAST: str = "gemma4:e2b"
    OLLAMA_MODEL_DEEP: str = "gemma4:e4b"
    OLLAMA_TUTOR_MODEL: str = "gemma4:e2b"

    # Language detection
    LANGDETECT_CONFIDENCE_THRESHOLD: float = 0.85

    # Storage
    DB_PATH: str = "./data/learnlocal.db"
    FAISS_INDEX_PATH: str = "./data/curriculum.index"
    FAISS_META_PATH: str = "./data/curriculum_meta.json"
    CURRICULUM_DIR: str = "./data/curriculum"

    # Embeddings
    EMBED_MODEL: str = "paraphrase-multilingual-MiniLM-L12-v2"
    HF_LOCAL_FILES_ONLY: bool = True

    # Image processing
    IMAGE_MAX_PX: int = 1024

    # Materials storage
    MATERIALS_DIR: str = "./data/materials"

    # Beyond Presence (AI avatar video — online only)
    BEY_API_KEY: str = ""

    # ElevenLabs (optional online expressive voice cache — falls back to Piper/MMS offline)
    ELEVENLABS_API_KEY: str = ""
    ELEVENLABS_VOICE_ID: str = "21m00Tcm4TlvDq8ikWAM"
    ELEVENLABS_MODEL_ID: str = "eleven_multilingual_v2"
    ELEVENLABS_CACHE_DIR: str = "./data/voices/elevenlabs_cache"
    ELEVENLABS_SDK_ENABLED: bool = True
    # Verified 2026-12-01 against the ElevenLabs account behind ELEVENLABS_API_KEY:
    # en/hi/kn/ta/te are dedicated workspace voices for that language. The rest
    # are valid multilingual-capable workspace voices (eleven_multilingual_v2
    # renders any language with any voice) acting as placeholders — swap them
    # for native shared voices (see .env.example) when voice slots allow.
    ELEVENLABS_VOICES_BY_LANGUAGE: dict[str, str] = {
        "en": "21m00Tcm4TlvDq8ikWAM",  # Rachel — verified
        "hi": "1qEiC6qsybMkmnNdVMbK",  # Monika-Hindi — verified
        "kn": "h6z04PyD8k6aHkYgXLyJ",  # KrishnaPriya-Kannada — verified
        "ta": "gqFUMFHCD2nbbcYVtPGB",  # Nila-Tamil — verified
        "bn": "Xb7hH8MSUJpSbSDYk0k2",  # Alice (placeholder, multilingual)
        "mr": "onwK4e9ZLuTAKqWW03F9",  # Daniel (placeholder, multilingual)
        "ml": "XrExE9yKIg1WjnnlVkGX",  # Matilda (placeholder, multilingual)
        "te": "mIVQVyTUp0kTvgxJaNOc",  # Seeta-Telugu — verified
        "gu": "cjVigY5qzO86Huf0OWal",  # Eric (placeholder, multilingual)
        "pa": "JBFqnCBsd6RMkjVDRZzb",  # George (placeholder, multilingual)
        "ur": "EXAVITQu4vr4xnSDxMaL",  # Sarah (placeholder, multilingual)
        "ar": "IKne3meq5aSn9XLyUdCD",  # Charlie (placeholder, multilingual)
    }

    # AWS S3 & Offline Sync Hub (optional cloud sync — falls back to local folder/USB hub)
    AWS_ACCESS_KEY_ID: str = ""
    AWS_SECRET_ACCESS_KEY: str = ""
    AWS_REGION: str = "ap-south-1"
    AWS_S3_BUCKET: str = ""
    AWS_S3_PREFIX: str = "learnlocal"
    SYNC_FOLDER_PATH: str = "./data/sync_hub"
    # Shared HMAC secret used to sign/verify content packs exchanged between
    # classroom servers. Set the SAME value on every classroom in the trust
    # group: when set, import_content_pack rejects packs whose signature is
    # missing or mismatched. When empty (dev default), packs are still
    # imported but flagged signature_verified=False / unverified.
    CONTENT_PACK_SECRET: str = ""

    # Speech-to-text
    STT_USE_SCRIBE: bool = False

    # Whisper / TTS (Phase 2–3, not used yet)
    WHISPER_BINARY: str = "./bin/whisper.exe" if _IS_WINDOWS else "./bin/whisper"
    WHISPER_MODEL: str = "./data/whisper-models/ggml-base.bin"
    WHISPER_HF_MODEL: str = "openai/whisper-tiny"
    PIPER_BINARY: str = "./bin/piper.exe" if _IS_WINDOWS else "./bin/piper"
    VOICES_DIR: str = "./data/voices"

    # Server
    HOST: str = "0.0.0.0"
    PORT: int = 8000
    FRONTEND_DIST: str = "./frontend/dist"

    # HTTPS (self-signed cert for student microphone access over LAN)
    HTTPS_PORT: int = 8443
    SSL_CERT_PATH: str = "./data/ssl/cert.pem"
    SSL_KEY_PATH: str = "./data/ssl/key.pem"


# Singleton — import this in all other modules
settings = Settings()
