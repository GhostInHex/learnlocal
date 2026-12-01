"""
app/services/model_client.py — unified AI model client.

Routing:
  TUTOR routes always use local E2B via Ollama.
  TRANSLATION and ADMIN routes use Gemma 4 26B API only when auto mode is
  enabled, a 26B key is configured, and measured latency is below threshold.
  Otherwise they fall back to local E2B via Ollama.

Legacy compatibility:
  USE_LOCAL_OLLAMA=true  → always use Ollama (offline-first)
  USE_LOCAL_OLLAMA=false → check internet; if online use Gemini API,
                           if offline fall back to Ollama automatically

Ollama streaming path uses /api/chat (native multi-turn messages format).
  - System prompt is sent as {"role": "system", "content": "..."}
  - Student messages and history are sent as-is
  - Thinking mode is controlled via the options dict

Ollama non-streaming path (used for tool dispatch / quiz generation) still
uses /api/generate because it needs a flat prompt for structured JSON output.

26B path uses google-genai SDK for online translation, notes, and admin tasks.
Whisper transcription stays local and is not routed through the API.

Provider implementations live in app/services/providers/ (OllamaAdapter,
GeminiAdapter, GroqAdapter); this module keeps routing, network state and
the public ModelClient interface with identical behavior.
"""



import asyncio
import json
import re
import subprocess
import sys
import time
from collections.abc import AsyncGenerator
from pathlib import Path
from typing import Any

import httpx
from loguru import logger

from app.core.config import settings
from app.services import model_scheduler
from app.services.providers import GeminiAdapter, GroqAdapter, OllamaAdapter
from app.services.providers.base import (
    MODEL_PROFILES,
    ROUTE_ADMIN,
    ROUTE_TRANSLATION,
    ROUTE_TUTOR,
    ModelProfile,
    ToolCallEvent,
    _has_26b_api_key,
    _has_groq_api_key,
    _map_type,
    _messages_to_prompt,
    _profile_local_model,
    _strip_thinking,
    _to_genai_tool_config,
    get_model_profiles,
    resolve_model_profile,
)

MODEL_SWITCH_TOKEN = "__MODEL_SWITCH__"


_network_status_cache: dict | None = None
_network_status_timestamp: float = 0
NETWORK_CACHE_TTL = 30

_USER_SETTINGS_PATH = Path(settings.DB_PATH).resolve().parent / "user_settings.json"
_runtime_network_mode: str | None = None



# Circuit breaker: after this many consecutive 500s, stop trying 26B for _26B_COOLDOWN seconds.
_26B_FAIL_THRESHOLD = 3
_26B_COOLDOWN = 60.0
_26b_consecutive_failures = 0
_26b_open_until: float = 0.0


# ──────────────────────────────────────────────────────────────
# Connectivity + model selection helpers
# ──────────────────────────────────────────────────────────────
async def check_connectivity() -> bool:
    try:
        async with httpx.AsyncClient(timeout=3.0) as client:
            await client.get("https://dns.google")
        return True
    except Exception:
        return False


def _is_force_offline() -> bool:
    return get_network_mode() == "offline"


def is_force_offline() -> bool:
    """Public alias for _is_force_offline — use this for cross-module imports."""
    return _is_force_offline()


def has_26b_api_key() -> bool:
    """Public alias for _has_26b_api_key — use this for cross-module imports."""
    return _has_26b_api_key()


def load_user_network_settings() -> None:
    """Load persisted network-mode preference at server startup.

    Dashboard toggle always wins: a teacher-set offline/auto preference
    persists across restarts. .env sets the default only when no saved
    preference exists.
    """
    global _runtime_network_mode
    try:
        if not _USER_SETTINGS_PATH.exists():
            # No saved preference — fall back to .env default
            _runtime_network_mode = "offline" if settings.USE_LOCAL_OLLAMA else "auto"
            return
        data = json.loads(_USER_SETTINGS_PATH.read_text(encoding="utf-8"))
        mode = data.get("network_mode")
        if mode in {"auto", "offline"}:
            _runtime_network_mode = mode
        else:
            _runtime_network_mode = "offline" if settings.USE_LOCAL_OLLAMA else "auto"
    except Exception as exc:
        logger.warning("Could not load user network settings: {}", exc)
        _runtime_network_mode = "offline" if settings.USE_LOCAL_OLLAMA else "auto"


def get_network_mode() -> str:
    if _runtime_network_mode in {"auto", "offline"}:
        return _runtime_network_mode
    return "offline" if settings.USE_LOCAL_OLLAMA else "auto"


def set_network_mode(mode: str) -> dict:
    """Persist runtime network mode and invalidate the routing cache."""
    global _runtime_network_mode
    if mode not in {"auto", "offline"}:
        raise ValueError("mode must be 'auto' or 'offline'")
    _runtime_network_mode = mode
    _USER_SETTINGS_PATH.parent.mkdir(parents=True, exist_ok=True)
    _USER_SETTINGS_PATH.write_text(
        json.dumps({"network_mode": mode}, indent=2),
        encoding="utf-8",
    )
    invalidate_network_cache()
    return {"mode": get_network_mode(), "use_local_ollama": _is_force_offline()}


async def check_network_status() -> dict:
    """
    Returns network status.
    Runtime network mode (teacher toggle) takes priority over USE_LOCAL_OLLAMA.
    ``use_26b`` is retained for existing UI callers and means that a cloud
    provider is active. ``cloud_provider`` identifies the selected backend.
    """
    # Runtime toggle always wins over .env default
    if _is_force_offline():
        return {
            "connected": True,
            "latency_ms": None,
            "use_26b": False,
            "cloud_provider": None,
        }

    # Groq is the hosted deployment's primary online backend. Prefer it when
    # configured so features do not silently fall through to local Ollama.
    provider = (
        "groq" if _has_groq_api_key() else "gemini" if _has_26b_api_key() else None
    )
    if provider is None:
        return {
            "connected": True,
            "latency_ms": None,
            "use_26b": False,
            "cloud_provider": None,
        }
    # Auto mode: measure latency and decide
    latency = await _measure_network_latency()
    if latency is None:
        return {
            "connected": False,
            "latency_ms": None,
            "use_26b": False,
            "cloud_provider": None,
        }
    return {
        "connected": True,
        "latency_ms": latency,
        "use_26b": True,
        "cloud_provider": provider,
    }


async def _measure_network_latency() -> int | None:
    """Measure internet latency with HTTP probes, falling back to OS ping."""
    probe_urls = [
        "https://www.google.com/generate_204",
        "https://dns.google",
        settings.GEMMA_26B_BASE_URL,
    ]
    latencies: list[int] = []
    for url in probe_urls:
        start = time.monotonic()
        try:
            async with httpx.AsyncClient(
                timeout=3.0,
                follow_redirects=False,
            ) as client:
                response = await client.get(url)
            if response.status_code < 500:
                latencies.append(int((time.monotonic() - start) * 1000))
        except Exception:
            continue

    ping_latency = await asyncio.to_thread(_ping_latency_ms)
    if ping_latency is not None:
        latencies.append(ping_latency)

    return min(latencies) if latencies else None


def _ping_latency_ms() -> int | None:
    """Best-effort fallback for networks where HTTPS probes are blocked."""
    command = [
        "ping",
        "-n" if sys.platform.startswith("win") else "-c",
        "1",
        "google.com",
    ]
    try:
        result = subprocess.run(
            command,
            capture_output=True,
            text=True,
            check=False,
            timeout=5,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
    except Exception:
        return None
    if result.returncode != 0:
        return None

    output = f"{result.stdout}\n{result.stderr}"
    match = re.search(r"time[=<]\s*(\d+)\s*ms", output, re.IGNORECASE)
    if match:
        return int(match.group(1))
    match = re.search(r"Average\s*=\s*(\d+)\s*ms", output, re.IGNORECASE)
    if match:
        return int(match.group(1))
    match = re.search(r"avg[/=]\s*([\d.]+)", output, re.IGNORECASE)
    if match:
        return int(float(match.group(1)))
    return None


async def get_network_status() -> dict:
    global _network_status_cache, _network_status_timestamp
    now = time.monotonic()
    if (
        _network_status_cache is None
        or (now - _network_status_timestamp) > NETWORK_CACHE_TTL
    ):
        _network_status_cache = await check_network_status()
        _network_status_timestamp = now
    return _network_status_cache


def invalidate_network_cache() -> None:
    global _network_status_cache
    _network_status_cache = None


# ──────────────────────────────────────────────────────────────
# Provider adapters (singletons). Routing below delegates to these.
# ──────────────────────────────────────────────────────────────
_ollama_adapter = OllamaAdapter()
_groq_adapter = GroqAdapter()
_gemini_adapter = GeminiAdapter()


async def _ollama_stream(
    prompt: str,
    model_name: str,
    *,
    system_prompt: str = "",
    enable_thinking: bool = False,
    extra_options: dict[str, Any] | None = None,
    image_b64: str | None = None,
    lane: str | None = None,
    feature: str = "model.generate",
    route_type: str = "OLLAMA",
    cache_status: str = "miss",
    think: bool | str | None = False,
    keep_alive: str = "60m",
) -> AsyncGenerator[str, None]:
    async for token in _ollama_adapter.stream_generate(
        prompt,
        model_name,
        system_prompt=system_prompt,
        enable_thinking=enable_thinking,
        extra_options=extra_options,
        image_b64=image_b64,
        lane=lane,
        feature=feature,
        route_type=route_type,
        cache_status=cache_status,
        think=think,
        keep_alive=keep_alive,
    ):
        yield token


async def is_model_present(model_name: str) -> bool:
    """Check if a model is already pulled in Ollama (no download triggered)."""
    return await _ollama_adapter.is_present(model_name)


async def pull_model(model_name: str) -> bool:
    """Pull a model from Ollama registry. Streams progress to logs. Returns success."""
    return await _ollama_adapter.pull(model_name)


async def ensure_ollama_model(model_name: str) -> bool:
    """
    Check if the model is present in Ollama.
    - If present: return True immediately (no warmup, no download).
    - If missing and offline mode: pull it, then return result.
    - If missing and online/auto mode: skip pull, return False (API will be used).
    """
    return await _ollama_adapter.ensure(model_name)


def get_tutor_model_status() -> dict[str, Any]:
    return _ollama_adapter.tutor_status()


def start_tutor_model_warmup() -> dict[str, Any]:
    """Start tutor model warmup in the current event loop if needed."""
    return _ollama_adapter.start_warmup()


async def warmup_tutor_model() -> dict[str, Any]:
    """Load the local tutor model into Ollama memory before the first student chat."""
    return await _ollama_adapter.warmup()


async def stream_26b(
    prompt: str,
    system_prompt: str = "",
    enable_thinking: bool = False,
    image_b64: str | None = None,
) -> AsyncGenerator[str, None]:
    """Stream tokens from Gemma 4 26B via Google Generative AI API."""
    async for chunk in _gemini_adapter.stream_text(
        prompt,
        system_prompt=system_prompt,
        enable_thinking=enable_thinking,
        image_b64=image_b64,
    ):
        yield chunk


async def route_generate(
    prompt: str,
    route_type: str,
    system_prompt: str = "",
    enable_thinking: bool = False,
    stream: bool = True,
    image_b64: str | None = None,
    ollama_options: dict[str, Any] | None = None,
    lane: str | None = None,
    feature: str | None = None,
    cache_status: str = "miss",
    profile: str | None = None,
) -> AsyncGenerator[str, None]:
    """
    Routes to the correct model based on route_type and network status.
    TUTOR always uses local E2B.
    TRANSLATION and ADMIN use 26B when online, E2B when offline.
    """
    del stream
    feature_name = feature or f"route.{route_type.lower()}"
    model_profile = resolve_model_profile(profile, route_type)
    lane_name = lane or model_profile.lane
    if route_type == ROUTE_TUTOR:
        local_model = _profile_local_model(model_profile)
        logger.info(
            "MODEL ROUTE: {} -> local profile={} ({})",
            route_type,
            model_profile.name,
            local_model,
        )
        async for token in _ollama_stream(
            prompt,
            local_model,
            system_prompt=system_prompt,
            enable_thinking=enable_thinking,
            extra_options=ollama_options,
            image_b64=image_b64,
            lane=lane_name,
            feature=feature_name,
            route_type=route_type,
            cache_status=cache_status,
            think=model_profile.think,
            keep_alive=model_profile.keep_alive,
        ):
            yield token
        return

    status = await get_network_status()
    if status["use_26b"] and model_profile.use_cloud_when_auto:
        provider = status.get("cloud_provider")
        if provider == "groq" and not image_b64:
            logger.info(
                "MODEL ROUTE: {} -> Groq API ({}) latency={}ms",
                route_type,
                settings.GROQ_MODEL,
                status["latency_ms"],
            )
            async for token in model_client._groq_stream(
                [
                    *(
                        [{"role": "system", "content": system_prompt}]
                        if system_prompt
                        else []
                    ),
                    {"role": "user", "content": prompt},
                ],
                ollama_options,
                lane=lane_name,
                feature=feature_name,
                route_type=route_type,
            ):
                yield token
            return
        logger.info(
            "MODEL ROUTE: {} -> 26B API ({}) latency={}ms",
            route_type,
            settings.GEMMA_26B_MODEL,
            status["latency_ms"],
        )

        async def api_stream() -> AsyncGenerator[str, None]:
            async for piece in stream_26b(
                prompt,
                system_prompt=system_prompt,
                enable_thinking=enable_thinking,
                image_b64=image_b64,
            ):
                yield piece

        async for token in model_scheduler.stream_with_lane(
            lane=lane_name,
            feature=feature_name,
            route_type=route_type,
            input_size=len(prompt) + len(system_prompt),
            cache_status=cache_status,
            generator_factory=api_stream,
        ):
            yield token
        return

    # Vision bypass: local E2B cannot reliably extract dense text from images.
    # Only bypasses when in auto mode (not when teacher has set offline mode).
    if (
        image_b64
        and _has_26b_api_key()
        and model_profile.use_cloud_when_auto
        and not _is_force_offline()
    ):
        actually_connected = await check_connectivity()
        if actually_connected:
            logger.info(
                "MODEL ROUTE: {} -> 26B API ({}) [vision bypass]",
                route_type,
                settings.GEMMA_26B_MODEL,
            )

            async def vision_api_stream() -> AsyncGenerator[str, None]:
                async for piece in stream_26b(
                    prompt,
                    system_prompt=system_prompt,
                    enable_thinking=enable_thinking,
                    image_b64=image_b64,
                ):
                    yield piece

            async for token in model_scheduler.stream_with_lane(
                lane=lane_name,
                feature=feature_name,
                route_type=route_type,
                input_size=len(prompt) + len(system_prompt),
                cache_status=cache_status,
                generator_factory=vision_api_stream,
            ):
                yield token
            return

    reason = (
        "manual override"
        if _is_force_offline()
        else f"latency={status.get('latency_ms', '?')}ms"
        if status.get("connected")
        else "offline"
    )
    logger.info(
        "MODEL ROUTE: {} -> local profile={} ({}) reason={}",
        route_type,
        model_profile.name,
        _profile_local_model(model_profile),
        reason,
    )
    async for token in _ollama_stream(
        prompt,
        _profile_local_model(model_profile),
        system_prompt=system_prompt,
        enable_thinking=enable_thinking,
        extra_options=ollama_options,
        image_b64=image_b64,
        lane=lane_name,
        feature=feature_name,
        route_type=route_type,
        cache_status=cache_status,
        think=model_profile.think,
        keep_alive=model_profile.keep_alive,
    ):
        yield token


async def route_generate_with_fallback(
    prompt: str,
    route_type: str,
    system_prompt: str = "",
    enable_thinking: bool = False,
    stream: bool = True,
    image_b64: str | None = None,
    ollama_options: dict[str, Any] | None = None,
    lane: str | None = None,
    feature: str | None = None,
    cache_status: str = "miss",
    profile: str | None = None,
) -> AsyncGenerator[str, None]:
    """Like route_generate but catches 26B failures and falls back to E2B."""
    feature_name = feature or f"route.{route_type.lower()}"
    model_profile = resolve_model_profile(profile, route_type)
    lane_name = lane or model_profile.lane
    status = await get_network_status()
    if (
        not status["use_26b"]
        or route_type == ROUTE_TUTOR
        or not model_profile.use_cloud_when_auto
    ):
        if route_type != ROUTE_TUTOR:
            reason = (
                "manual override"
                if _is_force_offline()
                else f"latency={status['latency_ms']}ms"
                if status["connected"]
                else "offline"
            )
            logger.info(
                "MODEL ROUTE: {} -> local profile={} ({}) reason={}",
                route_type,
                model_profile.name,
                _profile_local_model(model_profile),
                reason,
            )
        async for token in route_generate(
            prompt,
            route_type,
            system_prompt=system_prompt,
            enable_thinking=enable_thinking,
            stream=stream,
            image_b64=image_b64,
            ollama_options=ollama_options,
            lane=lane_name,
            feature=feature_name,
            cache_status=cache_status,
            profile=model_profile.name,
        ):
            yield token
        return

    global _26b_consecutive_failures, _26b_open_until
    if time.time() < _26b_open_until:
        remaining = int(_26b_open_until - time.time())
        logger.warning(
            "MODEL ROUTE: {} -> local profile={} ({}) reason=26B circuit open ({}s remaining)",
            route_type,
            model_profile.name,
            _profile_local_model(model_profile),
            remaining,
        )
        async for token in _ollama_stream(
            prompt,
            _profile_local_model(model_profile),
            system_prompt=system_prompt,
            enable_thinking=enable_thinking,
            extra_options=ollama_options,
            image_b64=image_b64,
            lane=lane_name,
            feature=feature_name,
        ):
            yield token
        return

    got_tokens = False
    try:
        if status.get("cloud_provider") == "groq" and not image_b64:
            logger.info(
                "MODEL ROUTE: {} -> Groq API ({}) latency={}ms",
                route_type,
                settings.GROQ_MODEL,
                status["latency_ms"],
            )

            async def api_stream() -> AsyncGenerator[str, None]:
                async for piece in model_client._groq_stream(
                    [
                        *(
                            [{"role": "system", "content": system_prompt}]
                            if system_prompt
                            else []
                        ),
                        {"role": "user", "content": prompt},
                    ],
                    ollama_options,
                    lane=lane_name,
                    feature=feature_name,
                    route_type=route_type,
                    schedule=False,
                ):
                    yield piece
        else:
            logger.info(
                "MODEL ROUTE: {} -> 26B API ({}) latency={}ms",
                route_type,
                settings.GEMMA_26B_MODEL,
                status["latency_ms"],
            )

            async def api_stream() -> AsyncGenerator[str, None]:
                async for piece in stream_26b(
                    prompt,
                    system_prompt=system_prompt,
                    enable_thinking=enable_thinking,
                    image_b64=image_b64,
                ):
                    yield piece

        async for token in model_scheduler.stream_with_lane(
            lane=lane_name,
            feature=feature_name,
            route_type=route_type,
            input_size=len(prompt) + len(system_prompt),
            cache_status=cache_status,
            generator_factory=api_stream,
        ):
            got_tokens = True
            yield token
        _26b_consecutive_failures = 0
        return
    except Exception as exc:
        _26b_consecutive_failures += 1
        if _26b_consecutive_failures >= _26B_FAIL_THRESHOLD:
            _26b_open_until = time.time() + _26B_COOLDOWN
            logger.warning(
                "26B circuit breaker OPEN after {} consecutive failures — skipping for {}s",
                _26b_consecutive_failures,
                int(_26B_COOLDOWN),
            )
            _26b_consecutive_failures = 0
        logger.warning("26B stream failed after tokens={}: {}", got_tokens, exc)
        invalidate_network_cache()
        if got_tokens:
            yield MODEL_SWITCH_TOKEN
        else:
            logger.warning(
                "MODEL ROUTE: {} -> local profile={} ({}) reason=26B failed before first token",
                route_type,
                model_profile.name,
                _profile_local_model(model_profile),
            )

    async for token in _ollama_stream(
        prompt,
        _profile_local_model(model_profile),
        system_prompt=system_prompt,
        enable_thinking=enable_thinking,
        extra_options=ollama_options,
        image_b64=image_b64,
        lane=lane_name,
        feature=feature_name,
        route_type=route_type,
        cache_status=cache_status,
        think=model_profile.think,
        keep_alive=model_profile.keep_alive,
    ):
        yield token


async def should_use_gemini() -> bool:
    """True only when not force-offline, 26B key configured, and latency is acceptable."""
    status = await get_network_status()
    return status["use_26b"]


async def get_active_model(preferred: str = "fast") -> str:
    return await _ollama_adapter.get_active(preferred)


# ──────────────────────────────────────────────────────────────
# ModelClient
# ──────────────────────────────────────────────────────────────
class ModelClient:
    def __init__(self) -> None:
        self._ollama = _ollama_adapter
        self._groq = _groq_adapter
        self._gemini = _gemini_adapter

    async def stream_chat(
        self,
        messages: list[dict],
        tools: list[dict],
        image_b64: str | None,
        model_preference: str = "fast",
        enable_thinking: bool = True,
        ollama_options: dict[str, Any] | None = None,
        force_local: bool = False,
        lane: str | None = None,
        feature: str = "chat.stream",
        cache_status: str = "miss",
        profile: str | None = "tutor_fast",
    ) -> AsyncGenerator[str, None]:
        model_profile = resolve_model_profile(profile, ROUTE_TUTOR)
        lane_name = lane or model_profile.lane
        if self._groq.is_enabled(force_local):
            async for token in self._groq.stream(
                messages,
                ollama_options,
                lane=lane_name,
                feature=feature,
                cache_status=cache_status,
            ):
                yield token
            return
        async for token in self._ollama.chat_stream(
            messages,
            image_b64,
            model_preference,
            enable_thinking,
            ollama_options,
            lane=lane_name,
            feature=feature,
            cache_status=cache_status,
            profile=model_profile.name,
        ):
            yield token


    async def complete_with_tools(
        self,
        messages: list[dict],
        tools: list[dict],
        image_b64: str | None,
        model_preference: str = "fast",
        ollama_options: dict[str, Any] | None = None,
        force_local: bool = False,
        lane: str | None = None,
        feature: str = "chat.complete",
        cache_status: str = "miss",
        profile: str | None = "tutor_fast",
    ) -> ToolCallEvent | str:
        model_profile = resolve_model_profile(profile, ROUTE_TUTOR)
        lane_name = lane or model_profile.lane
        if self._groq.is_enabled(force_local):
            return await self._groq.complete(
                messages,
                ollama_options,
                lane=lane_name,
                feature=feature,
                cache_status=cache_status,
            )
        return await self._ollama.complete(
            messages,
            image_b64,
            model_preference,
            ollama_options,
            lane=lane_name,
            feature=feature,
            cache_status=cache_status,
            profile=model_profile.name,
        )


    # ── Ollama streaming (/api/chat — native multi-turn format) ─
    async def _ollama_stream(
        self,
        messages: list[dict],
        image_b64: str | None,
        preferred: str = "fast",
        enable_thinking: bool = True,
        extra_options: dict[str, Any] | None = None,
        lane: str | None = None,
        feature: str = "chat.stream",
        cache_status: str = "miss",
        profile: str | None = "tutor_fast",
    ) -> AsyncGenerator[str, None]:
        async for token in self._ollama.chat_stream(
            messages,
            image_b64,
            preferred,
            enable_thinking,
            extra_options,
            lane=lane,
            feature=feature,
            cache_status=cache_status,
            profile=profile,
        ):
            yield token

    # ── Ollama non-streaming (/api/generate) ──────────────────
    async def _ollama_complete(
        self,
        messages: list[dict],
        image_b64: str | None,
        preferred: str = "fast",
        extra_options: dict[str, Any] | None = None,
        lane: str | None = None,
        feature: str = "chat.complete",
        cache_status: str = "miss",
        profile: str | None = "tutor_fast",
    ) -> ToolCallEvent | str:
        return await self._ollama.complete(
            messages,
            image_b64,
            preferred,
            extra_options,
            lane=lane,
            feature=feature,
            cache_status=cache_status,
            profile=profile,
        )

    # ── Groq streaming (online tutor — OpenAI-compatible API) ─
    async def _groq_stream(
        self,
        messages: list[dict],
        extra_options: dict[str, Any] | None = None,
        lane: str | None = None,
        feature: str = "chat.stream",
        cache_status: str = "miss",
        route_type: str = ROUTE_TUTOR,
        schedule: bool = True,
    ) -> AsyncGenerator[str, None]:
        async for token in self._groq.stream(
            messages,
            extra_options,
            lane=lane,
            feature=feature,
            cache_status=cache_status,
            route_type=route_type,
            schedule=schedule,
        ):
            yield token

    async def _groq_complete(
        self,
        messages: list[dict],
        extra_options: dict[str, Any] | None = None,
        lane: str | None = None,
        feature: str = "chat.complete",
        cache_status: str = "miss",
    ) -> ToolCallEvent | str:
        return await self._groq.complete(
            messages,
            extra_options,
            lane=lane,
            feature=feature,
            cache_status=cache_status,
        )

    # ── Gemini (online fallback) ────────────────────
    def _build_genai_contents(
        self, messages: list[dict], image_b64: str | None
    ) -> tuple[str | None, list[Any]]:
        return self._gemini.build_contents(messages, image_b64)

    async def _gemma_complete(
        self,
        messages: list[dict],
        tools: list[dict],
        image_b64: str | None,
    ) -> ToolCallEvent | str:
        return await self._gemini.complete(messages, tools, image_b64)

    async def _gemma_stream(
        self,
        messages: list[dict],
        tools: list[dict],
        image_b64: str | None,
    ) -> AsyncGenerator[str, None]:
        async for token in self._gemini.stream(messages, tools, image_b64):
            yield token


# ── Singleton ──────────────────────────────────────────────────
model_client = ModelClient()
