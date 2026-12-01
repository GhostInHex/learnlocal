"""app/services/providers/ollama.py — local Ollama adapter (offline-first)."""

from __future__ import annotations

import asyncio
import json
import subprocess
import sys
from collections.abc import AsyncGenerator
from typing import Any

import httpx
from loguru import logger

from app.core.config import settings
from app.services import model_scheduler
_tutor_model_ready = False
_tutor_model_loading = False
_tutor_model_error = ""
_tutor_warmup_lock = asyncio.Lock()
_tutor_warmup_task: asyncio.Task | None = None


def _routing_offline() -> bool:
    from app.services import model_client as _routing

    return _routing._is_force_offline()


from app.services.providers.base import (
    ROUTE_TUTOR,
    MODEL_PROFILES,
    ToolCallEvent,
    _OLLAMA_DOWN_MSG,
    _OLLAMA_TIMEOUT,
    _OLLAMA_TIMEOUT_MSG,
    _has_groq_api_key,
    _messages_to_prompt,
    _profile_local_model,
    _strip_thinking,
    resolve_model_profile,
)


class OllamaAdapter:
    """Local inference provider over Ollama (tutor, translation, admin fallback)."""

    @staticmethod
    async def is_present(model_name: str) -> bool:
        """Check if a model is already pulled in Ollama (no download triggered)."""
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                r = await client.get(f"{settings.OLLAMA_HOST}/api/tags")
            if r.status_code != 200:
                return False
            names = [m.get("name", "") for m in r.json().get("models", [])]
            # Exact match, or tagless lookup (e.g. "gemma4" matches "gemma4:latest")
            has_tag = ":" in model_name
            return any(
                n == model_name or (not has_tag and n.split(":")[0] == model_name)
                for n in names
            )
        except Exception:
            return False


    @staticmethod
    async def pull(model_name: str) -> bool:
        """Pull a model from Ollama registry. Streams progress to logs. Returns success."""
        logger.info("Pulling Ollama model {} (not present locally)…", model_name)
        try:
            async with (
                httpx.AsyncClient(
                    timeout=httpx.Timeout(connect=10.0, read=1800.0, write=30.0, pool=10.0)
                ) as client,
                client.stream(
                    "POST",
                    f"{settings.OLLAMA_HOST}/api/pull",
                    json={"name": model_name, "stream": True},
                ) as response,
            ):
                if response.status_code != 200:
                    logger.error("Ollama pull failed: status={}", response.status_code)
                    return False
                async for raw in response.aiter_lines():
                    if not raw.strip():
                        continue
                    try:
                        chunk = json.loads(raw)
                    except json.JSONDecodeError:
                        continue
                    status = chunk.get("status", "")
                    total = chunk.get("total", 0)
                    completed = chunk.get("completed", 0)
                    if total and completed:
                        pct = int(completed / total * 100)
                        logger.info("Pulling {}: {}% ({})", model_name, pct, status)
                    elif status:
                        logger.info("Pulling {}: {}", model_name, status)
            logger.info("Ollama model {} ready", model_name)
            return True
        except Exception as exc:
            logger.error("Ollama pull error for {}: {}", model_name, exc)
            return False


    @staticmethod
    async def ensure(model_name: str) -> bool:
        """
        Check if the model is present in Ollama.
        - If present: return True immediately (no warmup, no download).
        - If missing and offline mode: pull it, then return result.
        - If missing and online/auto mode: skip pull, return False (API will be used).
        """
        present = await OllamaAdapter.is_present(model_name)
        if present:
            logger.info("Ollama model {} found locally", model_name)
            return True
        if _routing_offline():
            logger.warning(
                "Model {} not found — pulling (offline mode requires it)", model_name
            )
            return await OllamaAdapter.pull(model_name)
        logger.info(
            "Model {} not in Ollama — skipping pull (online/auto mode active)", model_name
        )
        return False


    @staticmethod
    def tutor_status() -> dict[str, Any]:
        return {
            "ready": _tutor_model_ready,
            "loading": _tutor_model_loading,
            "error": _tutor_model_error,
            "model": settings.OLLAMA_TUTOR_MODEL,
        }


    @staticmethod
    def start_warmup() -> dict[str, Any]:
        """Start tutor model warmup in the current event loop if needed."""
        global _tutor_warmup_task
        if _tutor_model_ready:
            return OllamaAdapter.tutor_status()
        if _tutor_warmup_task is None or _tutor_warmup_task.done():
            _tutor_warmup_task = asyncio.create_task(OllamaAdapter.warmup())
        status = OllamaAdapter.tutor_status()
        return {**status, "loading": True}


    @staticmethod
    async def warmup() -> dict[str, Any]:
        """Load the local tutor model into Ollama memory before the first student chat."""
        global _tutor_model_ready, _tutor_model_loading, _tutor_model_error
        if _tutor_model_ready:
            return OllamaAdapter.tutor_status()

        async with _tutor_warmup_lock:
            if _tutor_model_ready:
                return OllamaAdapter.tutor_status()
            _tutor_model_loading = True
            _tutor_model_error = ""
            if _has_groq_api_key() and not _routing_offline():
                # Hosted demo: the tutor is served by Groq, no local model to warm.
                _tutor_model_ready = True
                logger.info("Tutor chat ready via Groq cloud model {}", settings.GROQ_MODEL)
                return OllamaAdapter.tutor_status()
            model_profile = MODEL_PROFILES["tutor_fast"]
            model_name = _profile_local_model(model_profile)
            try:
                present = await OllamaAdapter.ensure(model_name)
                if not present:
                    raise RuntimeError(
                        f"Tutor model is not available in Ollama: {model_name}"
                    )

                payload = {
                    "model": model_name,
                    "messages": [
                        {
                            "role": "system",
                            "content": "You are LearnLocal. Reply with one short word.",
                        },
                        {"role": "user", "content": "ready"},
                    ],
                    "stream": False,
                    "options": {"num_ctx": 1024, "num_predict": 1, "temperature": 0},
                    "keep_alive": model_profile.keep_alive,
                }
                if model_profile.think is not None:
                    payload["think"] = model_profile.think

                async with httpx.AsyncClient(
                    timeout=httpx.Timeout(connect=5.0, read=120.0, write=10.0, pool=5.0)
                ) as client:
                    response = await client.post(
                        f"{settings.OLLAMA_HOST}/api/chat", json=payload
                    )
                response.raise_for_status()
                _tutor_model_ready = True
                logger.info("Tutor model warmup ready: {}", model_name)
            except Exception as exc:
                _tutor_model_error = str(exc) or repr(exc)
                logger.warning("Tutor model warmup skipped: {}", _tutor_model_error)
            finally:
                _tutor_model_loading = False
        return OllamaAdapter.tutor_status()


    @staticmethod
    async def get_active(preferred: str = "fast") -> str:
        if preferred == "deep":
            try:
                result = await asyncio.to_thread(
                    subprocess.run,
                    ["ollama", "list"],
                    capture_output=True,
                    text=True,
                    timeout=5,
                    creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
                )
                if settings.OLLAMA_MODEL_DEEP in result.stdout:
                    return settings.OLLAMA_MODEL_DEEP
            except Exception:
                pass
        return settings.OLLAMA_MODEL_FAST


    @staticmethod
    async def stream_generate(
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
        opts: dict[str, Any] = {"temperature": 1.0, "top_p": 0.95, "top_k": 64}
        if extra_options:
            opts.update(extra_options)
        body: dict[str, Any] = {
            "model": model_name,
            "prompt": prompt,
            "system": system_prompt,
            "stream": True,
            "options": opts,
            "keep_alive": keep_alive,
        }
        if think is not None:
            body["think"] = think
        if image_b64:
            body["images"] = [image_b64]

        async def request_stream() -> AsyncGenerator[str, None]:
            try:
                async with (
                    httpx.AsyncClient(timeout=_OLLAMA_TIMEOUT) as client,
                    client.stream(
                        "POST", f"{settings.OLLAMA_HOST}/api/generate", json=body
                    ) as response,
                ):
                    response.raise_for_status()
                    buffer = ""
                    async for raw in response.aiter_lines():
                        if not raw.strip():
                            continue
                        try:
                            chunk = json.loads(raw)
                        except json.JSONDecodeError:
                            continue
                        token = chunk.get("response", "")
                        thinking = chunk.get("thinking", "")
                        if thinking and enable_thinking and not token:
                            continue
                        if token:
                            buffer += token
                            if enable_thinking:
                                clean = _strip_thinking(buffer)
                                prev_clean = _strip_thinking(buffer[: -len(token)])
                                new_portion = clean[len(prev_clean) :]
                                if new_portion:
                                    yield new_portion
                            else:
                                yield token
                        if chunk.get("done"):
                            break
            except (
                httpx.ConnectError,
                httpx.ConnectTimeout,
                ConnectionRefusedError,
            ) as exc:
                logger.error(
                    "Ollama not reachable at {} (routed stream): {}",
                    settings.OLLAMA_HOST,
                    exc,
                )
                raise RuntimeError(_OLLAMA_DOWN_MSG) from exc
            except httpx.TimeoutException as exc:
                logger.error(
                    "Ollama routed stream timed out at {}: {}", settings.OLLAMA_HOST, exc
                )
                raise RuntimeError(_OLLAMA_TIMEOUT_MSG) from exc

        try:
            async for token in model_scheduler.stream_with_lane(
                lane=lane,
                feature=feature,
                route_type=route_type,
                input_size=len(prompt) + len(system_prompt),
                cache_status=cache_status,
                generator_factory=request_stream,
            ):
                yield token
        except (httpx.ConnectError, httpx.ConnectTimeout, ConnectionRefusedError) as exc:
            logger.error(
                "Ollama not reachable at {} (routed stream): {}", settings.OLLAMA_HOST, exc
            )
            raise RuntimeError(_OLLAMA_DOWN_MSG) from exc
        except httpx.TimeoutException as exc:
            logger.error(
                "Ollama routed stream timed out at {}: {}", settings.OLLAMA_HOST, exc
            )
            raise RuntimeError(_OLLAMA_TIMEOUT_MSG) from exc


    @staticmethod
    async def chat_stream(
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
        """Stream a chat response from Ollama using the /api/chat endpoint.

        Uses the native multi-turn messages format so the system prompt is
        preserved as a proper 'system' role message rather than being flattened
        into a prompt string. This ensures the hidden system prompt reaches the
        model faithfully.

        Thinking mode: Gemma 4 E2B extended thinking is enabled by default.
        Thinking tokens (<|channel>thought...</channel|>) are stripped before
        yielding to the client.
        """
        model_profile = resolve_model_profile(profile, ROUTE_TUTOR)
        model_name = (
            await OllamaAdapter.get_active("deep")
            if preferred == "deep"
            else _profile_local_model(model_profile)
        )

        # Normalise role names: /api/chat expects 'assistant' not 'model'
        normalised: list[dict] = []
        for msg in messages:
            role = msg.get("role", "user")
            if role == "model":
                role = "assistant"
            entry: dict[str, Any] = {"role": role, "content": msg.get("content", "")}
            normalised.append(entry)

        opts: dict[str, Any] = {"temperature": 1.0, "top_p": 0.95, "top_k": 64}
        if extra_options:
            opts.update(extra_options)

        body: dict[str, Any] = {
            "model": model_name,
            "messages": normalised,
            "stream": True,
            "options": opts,
            "keep_alive": model_profile.keep_alive,
        }
        if model_profile.think is not None:
            body["think"] = model_profile.think

        # Attach image to the last user message when provided
        if image_b64:
            for i in range(len(body["messages"]) - 1, -1, -1):
                if body["messages"][i]["role"] == "user":
                    body["messages"][i]["images"] = [image_b64]
                    break

        url = f"{settings.OLLAMA_HOST}/api/chat"
        logger.info(
            "Ollama /api/chat stream → model={} thinking={}",
            model_name,
            enable_thinking,
        )

        async def request_stream() -> AsyncGenerator[str, None]:
            try:
                async with (
                    httpx.AsyncClient(timeout=_OLLAMA_TIMEOUT) as client,
                    client.stream("POST", url, json=body) as response,
                ):
                    if response.is_error:
                        await response.aread()
                    response.raise_for_status()
                    buffer = ""
                    async for raw in response.aiter_lines():
                        if not raw.strip():
                            continue
                        try:
                            chunk = json.loads(raw)
                        except json.JSONDecodeError:
                            continue
                        # /api/chat response format: chunk["message"]["content"]
                        token = chunk.get("message", {}).get("content", "")
                        thinking = chunk.get("message", {}).get("thinking", "")
                        if thinking and enable_thinking and not token:
                            continue
                        if token:
                            buffer += token
                            if enable_thinking:
                                clean = _strip_thinking(buffer)
                                prev_clean = _strip_thinking(buffer[: -len(token)])
                                new_portion = clean[len(prev_clean) :]
                                if new_portion:
                                    yield new_portion
                            else:
                                yield token
                        if chunk.get("done"):
                            break
            except httpx.HTTPStatusError as exc:
                logger.error(
                    "Ollama /api/chat HTTP {} — body={}",
                    exc.response.status_code,
                    exc.response.text[:500],
                )
                raise RuntimeError(_OLLAMA_DOWN_MSG) from exc
            except (httpx.ConnectError, httpx.ConnectTimeout, ConnectionRefusedError):
                logger.error(
                    "Ollama not reachable at {} (stream)", settings.OLLAMA_HOST
                )
                raise RuntimeError(_OLLAMA_DOWN_MSG)
            except httpx.TimeoutException as exc:
                logger.error(
                    "Ollama stream timed out at {}: {}", settings.OLLAMA_HOST, exc
                )
                raise RuntimeError(_OLLAMA_TIMEOUT_MSG) from exc

        try:
            async for token in model_scheduler.stream_with_lane(
                lane=lane,
                feature=feature,
                route_type=ROUTE_TUTOR,
                input_size=sum(len(str(m.get("content", ""))) for m in normalised),
                cache_status=cache_status,
                generator_factory=request_stream,
            ):
                yield token
        except Exception as exc:
            logger.error("Ollama stream error: {}", exc)
            raise


    @staticmethod
    async def complete(
        messages: list[dict],
        image_b64: str | None,
        preferred: str = "fast",
        extra_options: dict[str, Any] | None = None,
        lane: str | None = None,
        feature: str = "chat.complete",
        cache_status: str = "miss",
        profile: str | None = "tutor_fast",
    ) -> ToolCallEvent | str:
        model_profile = resolve_model_profile(profile, ROUTE_TUTOR)
        model_name = (
            await OllamaAdapter.get_active("deep")
            if preferred == "deep"
            else _profile_local_model(model_profile)
        )
        system_text, prompt = _messages_to_prompt(messages)

        opts: dict[str, Any] = {"temperature": 1.0, "top_p": 0.95, "top_k": 64}
        if extra_options:
            opts.update(extra_options)

        body: dict[str, Any] = {
            "model": model_name,
            "prompt": prompt,
            "system": system_text,
            "stream": False,
            "options": opts,
            "keep_alive": model_profile.keep_alive,
        }
        if model_profile.think is not None:
            body["think"] = model_profile.think
        if image_b64:
            body["images"] = [image_b64]

        url = f"{settings.OLLAMA_HOST}/api/generate"
        logger.info("Ollama /api/generate complete → model={}", model_name)

        async def call() -> ToolCallEvent | str:
            try:
                async with httpx.AsyncClient(timeout=_OLLAMA_TIMEOUT) as client:
                    response = await client.post(url, json=body)
                    response.raise_for_status()
                    data = response.json()
                    return _strip_thinking(data.get("response", ""))
            except (
                httpx.ConnectError,
                httpx.ConnectTimeout,
                ConnectionRefusedError,
            ) as exc:
                logger.error(
                    "Ollama not reachable at {} (complete): {}",
                    settings.OLLAMA_HOST,
                    exc,
                )
                raise RuntimeError(_OLLAMA_DOWN_MSG) from exc
            except httpx.TimeoutException as exc:
                logger.error(
                    "Ollama complete timed out at {}: {}", settings.OLLAMA_HOST, exc
                )
                raise RuntimeError(_OLLAMA_TIMEOUT_MSG) from exc

        try:
            return await model_scheduler.run_with_lane(
                lane=lane,
                feature=feature,
                route_type=ROUTE_TUTOR,
                input_size=len(prompt) + len(system_text),
                cache_status=cache_status,
                call_factory=call,
            )
        except Exception as exc:
            logger.error("Ollama complete error: {}", exc)
            raise

