"""app/services/providers/groq.py — Groq cloud adapter (hosted online tutor)."""

from __future__ import annotations

import json
from collections.abc import AsyncGenerator
from typing import Any

import httpx
from loguru import logger

from app.core.config import settings
from app.services import model_scheduler
from app.services.providers.base import (
    ROUTE_TUTOR,
    ToolCallEvent,
    _CLOUD_DOWN_MSG,
    _OLLAMA_TIMEOUT,
    _OLLAMA_TIMEOUT_MSG,
    _has_groq_api_key,
)

_GROQ_BASE_URL = "https://api.groq.com/openai/v1"
_groq_resolved_model: str | None = None
_GROQ_PREFERRED_MODELS = (
    "llama-3.3-70b-versatile",
    "llama-3.1-8b-instant",
    "meta-llama/llama-4-scout-17b-16e-instruct",
    "meta-llama/llama-4-maverick-17b-128e-instruct",
    "gemma2-9b-it",
    "qwen/qwen3-32b",
    "openai/gpt-oss-20b",
    "openai/gpt-oss-120b",
)
_GROQ_NON_CHAT_HINTS = ("whisper", "tts", "guard", "orpheus", "embed")


async def _pick_available_groq_model(
    client: httpx.AsyncClient,
    headers: dict[str, str],
    failed_model: str,
) -> str | None:
    """Query Groq /models and pick the best accessible chat model when the configured one is 404."""
    global _groq_resolved_model
    try:
        r = await client.get(f"{_GROQ_BASE_URL}/models", headers=headers, timeout=10.0)
        if r.status_code != 200:
            return None
        ids = [
            m.get("id", "")
            for m in r.json().get("data", [])
            if m.get("id")
            and m.get("id") != failed_model
            and not any(h in m.get("id", "").lower() for h in _GROQ_NON_CHAT_HINTS)
        ]
        if not ids:
            return None
        for preferred in _GROQ_PREFERRED_MODELS:
            if preferred in ids:
                _groq_resolved_model = preferred
                return preferred
        _groq_resolved_model = ids[0]
        return ids[0]
    except Exception as exc:
        logger.debug("Groq /models lookup failed: {}", exc)
        return None



class GroqAdapter:
    """Online tutor provider over Groq's OpenAI-compatible API."""

    @staticmethod
    def has_key() -> bool:
        return _has_groq_api_key()

    @staticmethod
    def is_enabled(force_local: bool = False) -> bool:
        """Groq serves the tutor chat only in auto (online) mode with a key set."""
        from app.services import model_client as _routing

        return (
            _has_groq_api_key() and not force_local and not _routing._is_force_offline()
        )

    @staticmethod
    async def stream(
        messages: list[dict],
        extra_options: dict[str, Any] | None = None,
        lane: str | None = None,
        feature: str = "chat.stream",
        cache_status: str = "miss",
        route_type: str = ROUTE_TUTOR,
        schedule: bool = True,
    ) -> AsyncGenerator[str, None]:
        """Stream a chat response from Groq using its OpenAI-compatible API.

        Used only when GROQ_API_KEY is configured and network mode is auto
        (the hosted demo). Local installs keep using Ollama exactly as before.
        Images are not forwarded: the default Groq model here is text-only.
        """
        normalised: list[dict] = []
        for msg in messages:
            role = msg.get("role", "user")
            if role == "model":
                role = "assistant"
            normalised.append({"role": role, "content": msg.get("content", "")})

        temperature = 1.0
        top_p = 0.95
        if extra_options:
            temperature = float(extra_options.get("temperature", temperature))
            top_p = float(extra_options.get("top_p", top_p))

        active_model = _groq_resolved_model or settings.GROQ_MODEL
        body: dict[str, Any] = {
            "model": active_model,
            "messages": normalised,
            "stream": True,
            "temperature": temperature,
            "top_p": top_p,
            "max_tokens": 1024,
        }
        headers = {
            "Authorization": f"Bearer {settings.GROQ_API_KEY.strip()}",
            "Content-Type": "application/json",
        }
        url = f"{_GROQ_BASE_URL}/chat/completions"
        logger.info("Groq /chat/completions stream -> model={}", active_model)

        async def request_stream() -> AsyncGenerator[str, None]:
            try:
                async with httpx.AsyncClient(timeout=_OLLAMA_TIMEOUT) as client:
                    for attempt in range(2):
                        async with client.stream(
                            "POST", url, json=body, headers=headers
                        ) as response:
                            if response.is_error:
                                await response.aread()
                                if (
                                    attempt == 0
                                    and response.status_code == 404
                                    and "model_not_found" in response.text
                                ):
                                    fallback = await _pick_available_groq_model(
                                        client, headers, body["model"]
                                    )
                                    if fallback:
                                        logger.warning(
                                            "Groq model '{}' unavailable; retrying with '{}'",
                                            body["model"],
                                            fallback,
                                        )
                                        body["model"] = fallback
                                        continue
                            response.raise_for_status()
                            async for raw in response.aiter_lines():
                                if not raw.strip() or not raw.startswith("data:"):
                                    continue
                                data = raw[5:].strip()
                                if data == "[DONE]":
                                    break
                                try:
                                    chunk = json.loads(data)
                                except json.JSONDecodeError:
                                    continue
                                choices = chunk.get("choices") or []
                                if not choices:
                                    continue
                                token = (choices[0].get("delta") or {}).get(
                                    "content", ""
                                )
                                if token:
                                    yield token
                            return
            except httpx.HTTPStatusError as exc:
                logger.error(
                    "Groq HTTP {} - body={}",
                    exc.response.status_code,
                    exc.response.text[:500],
                )
                raise RuntimeError(_CLOUD_DOWN_MSG) from exc
            except (
                httpx.ConnectError,
                httpx.ConnectTimeout,
                ConnectionRefusedError,
            ) as exc:
                logger.error("Groq not reachable (stream): {}", exc)
                raise RuntimeError(_CLOUD_DOWN_MSG) from exc
            except httpx.TimeoutException as exc:
                logger.error("Groq stream timed out: {}", exc)
                raise RuntimeError(_OLLAMA_TIMEOUT_MSG) from exc

        if not schedule:
            async for token in request_stream():
                yield token
            return

        async for token in model_scheduler.stream_with_lane(
            lane=lane,
            feature=feature,
            route_type=route_type,
            input_size=sum(len(str(m.get("content", ""))) for m in normalised),
            cache_status=cache_status,
            generator_factory=request_stream,
        ):
            yield token


    @staticmethod
    async def complete(
        messages: list[dict],
        extra_options: dict[str, Any] | None = None,
        lane: str | None = None,
        feature: str = "chat.complete",
        cache_status: str = "miss",
    ) -> ToolCallEvent | str:
        """Non-streaming Groq completion. Mirrors the Ollama complete contract:
        returns the reply text (tool dispatch is handled by the caller)."""
        normalised: list[dict] = []
        for msg in messages:
            role = msg.get("role", "user")
            if role == "model":
                role = "assistant"
            normalised.append({"role": role, "content": msg.get("content", "")})

        temperature = 1.0
        top_p = 0.95
        if extra_options:
            temperature = float(extra_options.get("temperature", temperature))
            top_p = float(extra_options.get("top_p", top_p))

        active_model = _groq_resolved_model or settings.GROQ_MODEL
        body: dict[str, Any] = {
            "model": active_model,
            "messages": normalised,
            "stream": False,
            "temperature": temperature,
            "top_p": top_p,
            "max_tokens": 1024,
        }
        headers = {
            "Authorization": f"Bearer {settings.GROQ_API_KEY.strip()}",
            "Content-Type": "application/json",
        }
        url = f"{_GROQ_BASE_URL}/chat/completions"
        logger.info("Groq /chat/completions complete -> model={}", active_model)

        async def call() -> ToolCallEvent | str:
            try:
                async with httpx.AsyncClient(timeout=_OLLAMA_TIMEOUT) as client:
                    response = await client.post(url, json=body, headers=headers)
                    if (
                        response.status_code == 404
                        and "model_not_found" in response.text
                    ):
                        fallback = await _pick_available_groq_model(
                            client, headers, body["model"]
                        )
                        if fallback:
                            logger.warning(
                                "Groq model '{}' unavailable; retrying with '{}'",
                                body["model"],
                                fallback,
                            )
                            body["model"] = fallback
                            response = await client.post(
                                url, json=body, headers=headers
                            )
                    response.raise_for_status()
                    data = response.json()
                    choices = data.get("choices") or []
                    if not choices:
                        return ""
                    text = (choices[0].get("message") or {}).get("content", "")
                    return _strip_thinking(text)
            except httpx.HTTPStatusError as exc:
                logger.error(
                    "Groq HTTP {} - body={}",
                    exc.response.status_code,
                    exc.response.text[:500],
                )
                raise RuntimeError(_CLOUD_DOWN_MSG) from exc
            except (
                httpx.ConnectError,
                httpx.ConnectTimeout,
                ConnectionRefusedError,
            ) as exc:
                logger.error("Groq not reachable (complete): {}", exc)
                raise RuntimeError(_CLOUD_DOWN_MSG) from exc
            except httpx.TimeoutException as exc:
                logger.error("Groq complete timed out: {}", exc)
                raise RuntimeError(_OLLAMA_TIMEOUT_MSG) from exc

        return await model_scheduler.run_with_lane(
            lane=lane,
            feature=feature,
            route_type=ROUTE_TUTOR,
            input_size=sum(len(str(m.get("content", ""))) for m in normalised),
            cache_status=cache_status,
            call_factory=call,
        )

