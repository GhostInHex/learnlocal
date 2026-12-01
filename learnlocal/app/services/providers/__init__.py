"""app/services/providers/ — model provider adapters.

OllamaAdapter (local), GeminiAdapter (Google GenAI) and GroqAdapter
(hosted cloud) own the provider HTTP paths. Routing, network state and
the public ModelClient interface stay in app.services.model_client.
"""

from app.services.providers.base import (
    MODEL_PROFILES,
    ROUTE_ADMIN,
    ROUTE_TRANSLATION,
    ROUTE_TUTOR,
    ModelProfile,
    ToolCallEvent,
    _map_type,
    _messages_to_prompt,
    _profile_local_model,
    _strip_thinking,
    _to_genai_tool_config,
    get_model_profiles,
    resolve_model_profile,
)
from app.services.providers.gemini import GeminiAdapter
from app.services.providers.groq import GroqAdapter
from app.services.providers.ollama import OllamaAdapter

__all__ = [
    "GeminiAdapter",
    "GroqAdapter",
    "OllamaAdapter",
    "MODEL_PROFILES",
    "ROUTE_ADMIN",
    "ROUTE_TRANSLATION",
    "ROUTE_TUTOR",
    "ModelProfile",
    "ToolCallEvent",
]
