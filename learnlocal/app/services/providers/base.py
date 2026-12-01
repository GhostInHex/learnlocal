"""app/services/providers/base.py — shared provider constants and helpers."""



from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import httpx

from app.core.config import settings
from app.services import model_scheduler



ROUTE_TUTOR = "TUTOR"
ROUTE_TRANSLATION = "TRANSLATION"
ROUTE_ADMIN = "ADMIN"



_OLLAMA_TIMEOUT = httpx.Timeout(connect=10.0, read=300.0, write=30.0, pool=30.0)


# ──────────────────────────────────────────────────────────────
# Friendly error shown to users when Ollama is not reachable
# ──────────────────────────────────────────────────────────────
_OLLAMA_DOWN_MSG = (
    "The local AI model is not running. "
    "Please start Ollama (run 'ollama serve' in a terminal) and try again."
)
_OLLAMA_TIMEOUT_MSG = (
    "The local AI model is taking longer than expected. "
    "LearnLocal is keeping the classroom server stable; please try again in a moment."
)


_CLOUD_DOWN_MSG = (
    "The online AI is not reachable right now. "
    "Please check the internet connection and try again."
)


def _has_26b_api_key() -> bool:
    key = (settings.GEMMA_26B_API_KEY or "").strip()
    return bool(key and not key.startswith("<"))


def _has_groq_api_key() -> bool:
    key = (settings.GROQ_API_KEY or "").strip()
    return bool(key and not key.startswith("<"))


@dataclass(frozen=True)
class ModelProfile:
    """Reusable capability profile for the local and cloud models."""

    name: str
    route_type: str
    local_model_setting: str
    lane: str
    think: bool | str | None = False
    keep_alive: str = "60m"
    use_cloud_when_auto: bool = False


MODEL_PROFILES: dict[str, ModelProfile] = {
    "tutor_fast": ModelProfile(
        name="tutor_fast",
        route_type=ROUTE_TUTOR,
        local_model_setting="OLLAMA_TUTOR_MODEL",
        lane=model_scheduler.LANE_STUDENT_CHAT,
        think=False,
    ),
    "translation_fast": ModelProfile(
        name="translation_fast",
        route_type=ROUTE_TRANSLATION,
        local_model_setting="OLLAMA_MODEL_FAST",
        lane=model_scheduler.LANE_LIVE_TRANSLATION,
        think=False,
        use_cloud_when_auto=True,
    ),
    "notes_balanced": ModelProfile(
        name="notes_balanced",
        route_type=ROUTE_TRANSLATION,
        local_model_setting="OLLAMA_MODEL_FAST",
        lane=model_scheduler.LANE_BACKGROUND,
        think=False,
        use_cloud_when_auto=True,
    ),
    "admin_balanced": ModelProfile(
        name="admin_balanced",
        route_type=ROUTE_ADMIN,
        local_model_setting="OLLAMA_MODEL_FAST",
        lane=model_scheduler.LANE_ADMIN,
        think=False,
        use_cloud_when_auto=True,
    ),
    "deep_optional": ModelProfile(
        name="deep_optional",
        route_type=ROUTE_ADMIN,
        local_model_setting="OLLAMA_MODEL_DEEP",
        lane=model_scheduler.LANE_BACKGROUND,
        think=True,
        use_cloud_when_auto=True,
    ),
}


def resolve_model_profile(
    profile: str | None = None, route_type: str = ROUTE_TUTOR
) -> ModelProfile:
    if profile and profile in MODEL_PROFILES:
        return MODEL_PROFILES[profile]
    route = (route_type or ROUTE_TUTOR).upper()
    if route == ROUTE_TRANSLATION:
        return MODEL_PROFILES["translation_fast"]
    if route == ROUTE_ADMIN:
        return MODEL_PROFILES["admin_balanced"]
    return MODEL_PROFILES["tutor_fast"]


def _profile_local_model(profile: ModelProfile) -> str:
    return str(getattr(settings, profile.local_model_setting))


def get_model_profiles() -> dict[str, dict[str, Any]]:
    return {
        name: {
            "name": profile.name,
            "route_type": profile.route_type,
            "local_model": _profile_local_model(profile),
            "lane": profile.lane,
            "think": profile.think,
            "keep_alive": profile.keep_alive,
            "use_cloud_when_auto": profile.use_cloud_when_auto,
        }
        for name, profile in MODEL_PROFILES.items()
    }


# ──────────────────────────────────────────────────────────────
# Prompt formatting helpers
# ──────────────────────────────────────────────────────────────
def _messages_to_prompt(messages: list[dict]) -> tuple[str, str]:
    """
    Flatten OpenAI-style messages into (system_text, prompt_string).
    The prompt_string concatenates all non-system turns.
    """
    system_parts: list[str] = []
    turn_parts: list[str] = []

    for msg in messages:
        role = msg.get("role", "user")
        content = msg.get("content", "")
        if role == "system":
            system_parts.append(content)
        elif role in ("assistant", "model"):
            turn_parts.append(f"Assistant: {content}")
        else:
            turn_parts.append(f"User: {content}")

    return "\n\n".join(system_parts), "\n".join(turn_parts)


def _strip_thinking(text: str) -> str:
    """Remove <|channel>thought ... <channel|> blocks from model output."""
    import re

    return re.sub(
        r"<\|channel>thought.*?<channel\|>", "", text, flags=re.DOTALL
    ).strip()


# ──────────────────────────────────────────────────────────────
# ToolCallEvent
# ──────────────────────────────────────────────────────────────
@dataclass
class ToolCallEvent(Exception):
    tool_name: str
    arguments: dict[str, Any]


# ──────────────────────────────────────────────────────────────
# Gemini SDK helpers (only imported when needed)
# ──────────────────────────────────────────────────────────────
def _to_genai_tool_config(tools: list[dict]) -> Any:
    from google.genai import types as genai_types

    fn_declarations = []
    for tool_def in tools:
        params = tool_def.get("parameters", {})
        props_raw = params.get("properties", {})
        required = params.get("required", [])

        schema_props: dict[str, Any] = {}
        for prop_name, prop_info in props_raw.items():
            schema_kwargs: dict[str, Any] = {
                "type": _map_type(prop_info.get("type", "string")),
                "description": prop_info.get("description", ""),
            }
            if prop_info.get("type") == "array" and "items" in prop_info:
                schema_kwargs["items"] = genai_types.Schema(
                    type=_map_type(prop_info["items"].get("type", "string"))
                )
            schema_props[prop_name] = genai_types.Schema(**schema_kwargs)

        fn_declarations.append(
            genai_types.FunctionDeclaration(
                name=tool_def["name"],
                description=tool_def.get("description", ""),
                parameters=genai_types.Schema(
                    type="OBJECT",
                    properties=schema_props,
                    required=required,
                ),
            )
        )

    return [genai_types.Tool(function_declarations=fn_declarations)]


def _map_type(type_str: str) -> str:
    return {
        "string": "STRING",
        "integer": "INTEGER",
        "number": "NUMBER",
        "boolean": "BOOLEAN",
        "array": "ARRAY",
        "object": "OBJECT",
    }.get(type_str.lower(), "STRING")
