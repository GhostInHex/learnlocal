"""Persona voice mode persistence.

Stores one value per classroom in the same user_settings.json file as the
network mode. This module never imports model_client, so the persona router
can use it without pulling the model routing side effects.
"""

from __future__ import annotations

import json
from pathlib import Path

from app.core.config import settings

PERSONA_MODES: tuple[str, ...] = ("bey", "elevenlabs", "both")
DEFAULT_MODE = "bey"


def _settings_path() -> Path:
    return Path(settings.DB_PATH).resolve().parent / "user_settings.json"


def get_persona_voice_mode() -> str:
    """Return the persisted persona voice mode, defaulting to bey."""
    path = _settings_path()
    try:
        if not path.exists():
            return DEFAULT_MODE
        data = json.loads(path.read_text(encoding="utf-8"))
        mode = data.get("persona_voice_mode")
        if mode in PERSONA_MODES:
            return str(mode)
    except Exception:
        return DEFAULT_MODE
    return DEFAULT_MODE


def set_persona_voice_mode(mode: str) -> str:
    """Persist the persona voice mode and return the stored value."""
    if mode not in PERSONA_MODES:
        raise ValueError("mode must be bey, elevenlabs, or both")
    path = _settings_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    data: dict = {}
    try:
        if path.exists():
            data = json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        data = {}
    data["persona_voice_mode"] = mode
    path.write_text(json.dumps(data, indent=2), encoding="utf-8")
    return mode
