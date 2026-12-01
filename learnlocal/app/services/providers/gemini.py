"""app/services/providers/gemini.py — Google GenAI adapters (26B + flash)."""

from __future__ import annotations

import asyncio
import random
from collections.abc import AsyncGenerator
from typing import Any

from loguru import logger

from app.core.config import settings
from app.services.providers.base import (
    ToolCallEvent,
    _strip_thinking,
    _to_genai_tool_config,
)

_API_MAX_RETRIES = 3
_API_RETRY_DELAY = (1.5, 3.0, 6.0)


class GeminiAdapter:
    """Google GenAI provider: 26B cloud stream plus legacy flash client."""

    def __init__(self) -> None:
        self._genai_client: Any = None
        if not settings.USE_LOCAL_OLLAMA and settings.GEMMA_API_KEY:
            self.ensure_client()

    def ensure_client(self) -> None:
        try:
            from google import genai

            self._genai_client = genai.Client(api_key=settings.GEMMA_API_KEY)
            logger.info(
                "ModelClient: Gemini client initialised model={}", settings.GEMINI_MODEL
            )
        except Exception as exc:
            logger.warning("Gemini client init failed: {} — Ollama only", exc)


    @staticmethod
    def get_client() -> Any:
        from google import genai

        return genai.Client(api_key=settings.GEMMA_26B_API_KEY)


    @staticmethod
    async def stream_text(
        prompt: str,
        system_prompt: str = "",
        enable_thinking: bool = False,
        image_b64: str | None = None,
    ) -> AsyncGenerator[str, None]:
        """Stream tokens from Gemma 4 26B via Google Generative AI API."""
        import base64

        from google.genai import types as genai_types

        client = _get_26b_client()
        # Image-first ordering improves extraction quality for vision models
        if image_b64:
            parts: list[Any] = [
                genai_types.Part(
                    inline_data=genai_types.Blob(
                        mime_type="image/jpeg",
                        data=base64.b64decode(image_b64),
                    )
                ),
                genai_types.Part(text=prompt),
            ]
        else:
            parts = [genai_types.Part(text=prompt)]
        contents = [genai_types.Content(role="user", parts=parts)]
        try:
            thinking_cfg_kwargs: dict[str, Any] = {"include_thoughts": enable_thinking}
            if not enable_thinking:
                thinking_cfg_kwargs["thinking_budget"] = 0
            thinking_cfg = genai_types.ThinkingConfig(**thinking_cfg_kwargs)
        except Exception:
            thinking_cfg = genai_types.ThinkingConfig(include_thoughts=enable_thinking)

        config_kwargs: dict[str, Any] = {
            "temperature": 1.0 if enable_thinking else 0.2,
            "top_p": 0.95,
            "top_k": 64,
            "thinking_config": thinking_cfg,
        }
        if not enable_thinking:
            config_kwargs["max_output_tokens"] = 2048 if image_b64 else 1024
        if system_prompt:
            config_kwargs["system_instruction"] = system_prompt
        config = genai_types.GenerateContentConfig(**config_kwargs)
        logger.info(
            "26B API stream start -> model={} prompt_chars={} image={}",
            settings.GEMMA_26B_MODEL,
            len(prompt),
            bool(image_b64),
        )
        for attempt in range(_API_MAX_RETRIES):
            try:
                stream = await asyncio.to_thread(
                    client.models.generate_content_stream,
                    model=settings.GEMMA_26B_MODEL,
                    contents=contents,
                    config=config,
                )
                chunk_count = 0
                char_count = 0
                for chunk in stream:
                    if getattr(chunk, "text", None):
                        chunk_count += 1
                        char_count += len(chunk.text)
                        yield chunk.text
                logger.info(
                    "26B API stream complete -> model={} chunks={} chars={}",
                    settings.GEMMA_26B_MODEL,
                    chunk_count,
                    char_count,
                )
                return
            except Exception as exc:
                msg = str(exc)
                is_transient = (
                    "500" in msg
                    or "INTERNAL" in msg
                    or "503" in msg
                    or "UNAVAILABLE" in msg
                )
                if is_transient and attempt < _API_MAX_RETRIES - 1:
                    delay = _API_RETRY_DELAY[attempt] * (0.75 + random.random() * 0.5)
                    logger.warning(
                        "26B transient error (attempt {}/{}), retrying in {:.1f}s: {}",
                        attempt + 1,
                        _API_MAX_RETRIES,
                        delay,
                        exc,
                    )
                    await asyncio.sleep(delay)
                    continue
                logger.error("26B API stream error: {}", exc)
                raise


    @staticmethod
    def build_contents(
        self, messages: list[dict], image_b64: str | None
    ) -> tuple[str | None, list[Any]]:
        import base64

        from google.genai import types as genai_types

        system_instruction: str | None = None
        contents: list[Any] = []
        image_attached = False

        for msg in messages:
            role = msg.get("role", "user")
            text = msg.get("content", "")
            if role == "system":
                system_instruction = text
                continue
            if role in ("assistant", "model"):
                contents.append(
                    genai_types.Content(
                        role="model", parts=[genai_types.Part(text=text)]
                    )
                )
                continue
            parts: list[Any] = [genai_types.Part(text=text)]
            if image_b64 and not image_attached:
                img_bytes = base64.b64decode(image_b64)
                parts.append(
                    genai_types.Part(
                        inline_data=genai_types.Blob(
                            mime_type="image/jpeg", data=img_bytes
                        )
                    )
                )
                image_attached = True
            contents.append(genai_types.Content(role="user", parts=parts))

        return system_instruction, contents


    async def complete(
        self,
        messages: list[dict],
        tools: list[dict],
        image_b64: str | None,
    ) -> ToolCallEvent | str:
        from google.genai import types as genai_types

        if not self._genai_client:
            self.ensure_client()

        system_instruction, contents = self._build_genai_contents(messages, image_b64)
        config_kwargs: dict[str, Any] = {}
        if system_instruction:
            config_kwargs["system_instruction"] = system_instruction
        if tools:
            config_kwargs["tools"] = _to_genai_tool_config(tools)
        config = (
            genai_types.GenerateContentConfig(**config_kwargs)
            if config_kwargs
            else None
        )

        loop = asyncio.get_event_loop()

        def _call() -> Any:
            kwargs: dict[str, Any] = {
                "model": settings.GEMINI_MODEL,
                "contents": contents,
            }
            if config:
                kwargs["config"] = config
            return self._genai_client.models.generate_content(**kwargs)

        for attempt in range(_API_MAX_RETRIES):
            try:
                response = await loop.run_in_executor(None, _call)
                for candidate in response.candidates:
                    for part in candidate.content.parts:
                        if getattr(part, "thought", False):
                            continue
                        if part.function_call:
                            fn = part.function_call
                            return ToolCallEvent(
                                tool_name=fn.name,
                                arguments=dict(fn.args) if fn.args else {},
                            )
                text = response.text or ""
                return _strip_thinking(text)
            except ToolCallEvent:
                raise
            except Exception as exc:
                msg = str(exc)
                is_transient = (
                    "500" in msg
                    or "INTERNAL" in msg
                    or "503" in msg
                    or "UNAVAILABLE" in msg
                )
                if is_transient and attempt < _API_MAX_RETRIES - 1:
                    delay = _API_RETRY_DELAY[attempt] * (0.75 + random.random() * 0.5)
                    logger.warning(
                        "Gemini transient error (attempt {}/{}), retrying in {:.1f}s: {}",
                        attempt + 1,
                        _API_MAX_RETRIES,
                        delay,
                        exc,
                    )
                    await asyncio.sleep(delay)
                    continue
                raise
        return ""


    async def stream(
        self,
        messages: list[dict],
        tools: list[dict],
        image_b64: str | None,
    ) -> AsyncGenerator[str, None]:
        from google.genai import types as genai_types

        if not self._genai_client:
            self.ensure_client()

        system_instruction, contents = self._build_genai_contents(messages, image_b64)
        config_kwargs: dict[str, Any] = {}
        if system_instruction:
            config_kwargs["system_instruction"] = system_instruction
        if tools:
            config_kwargs["tools"] = _to_genai_tool_config(tools)
        config = (
            genai_types.GenerateContentConfig(**config_kwargs)
            if config_kwargs
            else None
        )

        loop = asyncio.get_event_loop()

        def _call() -> Any:
            kwargs: dict[str, Any] = {
                "model": settings.GEMINI_MODEL,
                "contents": contents,
            }
            if config:
                kwargs["config"] = config
            return self._genai_client.models.generate_content_stream(**kwargs)

        def _call_non_stream() -> Any:
            kwargs: dict[str, Any] = {
                "model": settings.GEMINI_MODEL,
                "contents": contents,
            }
            if config:
                kwargs["config"] = config
            return self._genai_client.models.generate_content(**kwargs)

        for attempt in range(_API_MAX_RETRIES):
            try:
                # Use non-streaming with retry, then yield the full text at once.
                # Streaming iterators surface errors mid-iteration after tokens are
                # already sent, making retry impossible. Non-streaming is safe to retry.
                response = await loop.run_in_executor(None, _call_non_stream)
                for candidate in response.candidates:
                    if not candidate.content or not candidate.content.parts:
                        continue
                    for part in candidate.content.parts:
                        if part.function_call:
                            fn = part.function_call
                            raise ToolCallEvent(
                                tool_name=fn.name,
                                arguments=dict(fn.args) if fn.args else {},
                            )
                        if getattr(part, "thought", False):
                            continue
                        if part.text:
                            yield part.text
                return
            except ToolCallEvent:
                raise
            except Exception as exc:
                msg = str(exc)
                is_transient = (
                    "500" in msg
                    or "INTERNAL" in msg
                    or "503" in msg
                    or "UNAVAILABLE" in msg
                )
                if is_transient and attempt < _API_MAX_RETRIES - 1:
                    delay = _API_RETRY_DELAY[attempt] * (0.75 + random.random() * 0.5)
                    logger.warning(
                        "Gemini transient error (attempt {}/{}), retrying in {:.1f}s: {}",
                        attempt + 1,
                        _API_MAX_RETRIES,
                        delay,
                        exc,
                    )
                    await asyncio.sleep(delay)
                    continue
                raise

