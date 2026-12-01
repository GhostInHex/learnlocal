"""Benchmark harness for chunk/live-class translation perf.

Mocks route_generate_with_fallback in both route modules, counts model
calls, records per-call prompt char totals, and measures wall time with a
fake simulated model latency (120ms per call). Live Ollama is not required.

Runnable as:
    .venv/bin/python learnlocal/tests/bench_translation_perf.py
    .venv/bin/python -m pytest learnlocal/tests/bench_translation_perf.py

DB approach for live_class._translate_and_store:
    Uses a real temporary sqlite file via settings.DB_PATH override.
    The real _get_session runs against that temp DB (seeded with one
    live_classes row and one live_class_translations row), and the final
    UPDATE runs against the same file. No DB stubbing. The temp file is
    created per process run and removed afterwards.
"""

from __future__ import annotations

import asyncio
import json
import sys
import tempfile
import time
from collections.abc import AsyncGenerator
from pathlib import Path
from typing import Any

# Make `app` importable regardless of CWD.
_REPO_ROOT = Path(__file__).resolve().parents[2]
_APP_ROOT = Path(__file__).resolve().parents[1]
if str(_APP_ROOT) not in sys.path:
    sys.path.insert(0, str(_APP_ROOT))

from app.api.routes import live_class as live_class_mod
from app.api.routes import translate as translate_mod
from app.core.config import settings

CHUNK_TEXT = (
    "Today we will learn about fractions and how to add them together step by step "
    "with simple examples so everyone can follow along in the classroom during "
    "today's lesson session. Today"
)
assert len(CHUNK_TEXT) == 181, len(CHUNK_TEXT)

# Valid Sinhala output (Sinhala script U+0D80..U+0DFF).
SINHALA_OK = "ආයුබෝවන්, අද අපි භාග ගැන ඉගෙන ගනිමු."
# Wrong-script output for Sinhala target (Latin script).
SINHALA_WRONG = "Hello, today we will learn fractions step by step together."

SIM_LATENCY_S = 0.12
TOKENS_PER_CALL = ["token1", "token2"]


def _valid_tokens(target_language: str, attempt_index: int, case: str) -> list[str]:
    """Return the token stream for one simulated model call.

    Case A: valid first try.
    Case B: wrong-script first try, then right-script.
    Case C: empty always.
    """
    if case == "C":
        return []
    if target_language == "si":
        if case == "A":
            return [SINHALA_OK]
        if case == "B":
            return [SINHALA_WRONG] if attempt_index == 0 else [SINHALA_OK]
    return [TOKENS_PER_CALL[0], TOKENS_PER_CALL[1]]


class FakeRouteCounter:
    """Counts calls and prompt chars for one module patch."""

    def __init__(self, target_language: str, case: str) -> None:
        self.target_language = target_language
        self.case = case
        self.calls = 0
        self.prompt_chars_total = 0
        self.prompt_chars_per_call: list[int] = []
        self.num_predict_seen: list[int] = []
        self.system_prompt_lens: list[int] = []

    def factory(self, module_name: str) -> Any:
        target_language = self.target_language
        case = self.case
        counter = self

        async def fake_route(
            prompt: str,
            route_type: str,
            system_prompt: str = "",
            **kwargs: Any,
        ) -> AsyncGenerator[str, None]:
            # Record before yielding so prompt_chars are counted even on retry paths.
            counter.calls += 1
            total = len(system_prompt) + len(prompt)
            counter.prompt_chars_total += total
            counter.prompt_chars_per_call.append(total)
            opts = kwargs.get("ollama_options") or {}
            counter.num_predict_seen.append(int(opts.get("num_predict", -1)))
            counter.system_prompt_lens.append(len(system_prompt))
            await asyncio.sleep(SIM_LATENCY_S)
            async for tok in _gen_tokens(target_language, counter.calls - 1, case):
                yield tok

        return fake_route


async def _gen_tokens(
    target_language: str, attempt_index: int, case: str
) -> AsyncGenerator[str, None]:
    for tok in _valid_tokens(target_language, attempt_index, case):
        yield tok


async def _run_translate_case(case: str) -> dict:
    counter = FakeRouteCounter("si", case)
    original = translate_mod.route_generate_with_fallback
    translate_mod.route_generate_with_fallback = counter.factory("translate")
    try:
        start = time.monotonic()
        text, switched = await translate_mod._translate_text(
            CHUNK_TEXT, "si", "7th", 12
        )
        elapsed_ms = (time.monotonic() - start) * 1000
        return {
            "model_calls": counter.calls,
            "prompt_chars_total": counter.prompt_chars_total,
            "prompt_chars_per_call": counter.prompt_chars_per_call,
            "num_predict_seen": counter.num_predict_seen,
            "system_prompt_lens": counter.system_prompt_lens,
            "wall_ms": round(elapsed_ms, 2),
            "result_text_len": len(text),
            "switched": switched,
        }
    finally:
        translate_mod.route_generate_with_fallback = original


async def _run_live_case(case: str, db_path: str) -> dict:
    counter = FakeRouteCounter("si", case)
    original = live_class_mod.route_generate_with_fallback
    live_class_mod.route_generate_with_fallback = counter.factory("live_class")
    original_db_path = settings.DB_PATH
    settings.DB_PATH = db_path
    try:
        start = time.monotonic()
        await live_class_mod._translate_and_store("bench-session", 0, CHUNK_TEXT, "si")
        elapsed_ms = (time.monotonic() - start) * 1000
        # Read back the stored translation to prove the write happened.
        import aiosqlite

        async with aiosqlite.connect(db_path) as conn:
            conn.row_factory = aiosqlite.Row
            cur = await conn.execute(
                "SELECT translated_text, status FROM live_class_translations "
                "WHERE session_id=? AND chunk_index=? AND target_language=?",
                ("bench-session", 0, "si"),
            )
            row = await cur.fetchone()
        stored = dict(row) if row else {}
        return {
            "model_calls": counter.calls,
            "prompt_chars_total": counter.prompt_chars_total,
            "prompt_chars_per_call": counter.prompt_chars_per_call,
            "num_predict_seen": counter.num_predict_seen,
            "system_prompt_lens": counter.system_prompt_lens,
            "wall_ms": round(elapsed_ms, 2),
            "stored_status": stored.get("status"),
            "stored_text_len": len(stored.get("translated_text") or ""),
            "stored_text": stored.get("translated_text") or "",
        }
    finally:
        live_class_mod.route_generate_with_fallback = original
        settings.DB_PATH = original_db_path


async def _setup_bench_db(path: str) -> None:
    import aiosqlite

    async with aiosqlite.connect(path) as conn:
        await conn.execute(
            "CREATE TABLE IF NOT EXISTS live_classes ("
            "id TEXT PRIMARY KEY, teacher_id TEXT, title TEXT NOT NULL,"
            " subject TEXT, source_language TEXT NOT NULL DEFAULT 'en',"
            " audience_type TEXT NOT NULL DEFAULT 'all', audience_ids TEXT DEFAULT '[]',"
            " join_code TEXT UNIQUE NOT NULL, status TEXT NOT NULL DEFAULT 'active',"
            " created_at TEXT, started_at TEXT, ended_at TEXT)"
        )
        await conn.execute(
            "CREATE TABLE IF NOT EXISTS live_class_translations ("
            "id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),"
            " session_id TEXT NOT NULL REFERENCES live_classes(id),"
            " chunk_index INTEGER NOT NULL, target_language TEXT NOT NULL,"
            " translated_text TEXT DEFAULT '', status TEXT NOT NULL DEFAULT 'pending',"
            " created_at TEXT, UNIQUE(session_id, chunk_index, target_language))"
        )
        await conn.execute(
            "INSERT OR REPLACE INTO live_classes "
            "(id, teacher_id, title, source_language, join_code) "
            "VALUES (?, ?, ?, ?, ?)",
            ("bench-session", "t1", "Bench", "en", "BENCH01"),
        )
        await conn.execute(
            "INSERT OR REPLACE INTO live_class_translations "
            "(session_id, chunk_index, target_language, translated_text, status) "
            "VALUES (?, ?, ?, '', 'pending')",
            ("bench-session", 0, "si"),
        )
        await conn.commit()


def _median(values: list[float]) -> float:
    s = sorted(values)
    n = len(s)
    mid = n // 2
    if n % 2 == 1:
        return s[mid]
    return (s[mid - 1] + s[mid]) / 2


async def _collect_all() -> dict:
    """Run translate A,B,C and live A,B,C. Returns raw repeats."""
    tmp = tempfile.TemporaryDirectory(prefix="bench_translation_")
    db_path = str(Path(tmp.name) / "bench.db")
    await _setup_bench_db(db_path)
    results: dict[str, Any] = {"translate": {}, "live": {}}
    try:
        for case in ("A", "B", "C"):
            results["translate"][case] = []
            results["live"][case] = []
        # Single interleaved pass; caller alternates before/after runs.
        for case in ("A", "B", "C"):
            results["translate"][case].append(await _run_translate_case(case))
            results["live"][case].append(await _run_live_case(case, db_path))
    finally:
        tmp.cleanup()
    return results


async def _main_async() -> dict:
    raw = await _collect_all()
    summary = _summarize(raw)
    return {"raw": raw, "summary": summary}


def _summarize(raw: dict) -> dict:
    out: dict[str, Any] = {}
    for path in ("translate", "live"):
        out[path] = {}
        for case in ("A", "B", "C"):
            runs = raw[path][case]
            walls = [r["wall_ms"] for r in runs]
            calls = [r["model_calls"] for r in runs]
            chars = [r["prompt_chars_total"] for r in runs]
            out[path][case] = {
                "runs": len(runs),
                "wall_ms_median": round(_median(walls), 2),
                "wall_ms_range": [round(min(walls), 2), round(max(walls), 2)],
                "model_calls_median": _median(calls),
                "prompt_chars_median": _median(chars),
                "details": runs,
            }
    return out


def _ollama_available() -> bool:
    import subprocess

    try:
        proc = subprocess.run(
            ["curl", "-s", "-m", "3", "http://localhost:11434/api/tags"],
            capture_output=True,
            timeout=5,
            check=False,
        )
        return proc.returncode == 0 and bool(proc.stdout.strip())
    except Exception:
        return False


def _collect_side() -> dict:
    """Collect one full side (3 repeats interleaved) for the artifact."""
    tmp = tempfile.TemporaryDirectory(prefix="bench_translation_")
    db_path = str(Path(tmp.name) / "bench.db")
    raw: dict[str, Any] = {
        "translate": {"A": [], "B": [], "C": []},
        "live": {"A": [], "B": [], "C": []},
    }

    async def _run() -> None:
        await _setup_bench_db(db_path)
        for _repeat in range(3):
            for case in ("A", "B", "C"):
                raw["translate"][case].append(await _run_translate_case(case))
                raw["live"][case].append(await _run_live_case(case, db_path))

    try:
        asyncio.run(_run())
    finally:
        tmp.cleanup()
    return {"raw": raw, "summary": _summarize(raw)}


def main() -> None:
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--out",
        default=str(_REPO_ROOT / "bench_translation_perf.json"),
        help="Where to write the JSON artifact.",
    )
    parser.add_argument(
        "--side",
        choices=["before", "after"],
        default=None,
        help="Label this run as before/after. When set, merges into --out.",
    )
    args = parser.parse_args()

    ollama_ok = _ollama_available()
    side_data = _collect_side()

    out_path = Path(args.out)
    payload: dict[str, Any] = {
        "ollama_available": ollama_ok,
        "ollama_flag": "OK" if ollama_ok else "OLLAMA_CANNnot_RUN",
        "sim_latency_ms_per_call": int(SIM_LATENCY_S * 1000),
        "tokens_per_call": TOKENS_PER_CALL,
        "chunk_chars": len(CHUNK_TEXT),
        "chunk_text": CHUNK_TEXT,
        "db_approach": "temp sqlite file via settings.DB_PATH override; "
        "real _get_session and real final UPDATE against seeded temp DB",
        "repeats_per_side": 3,
        "interleave": "A,B,C alternating within each repeat; "
        "caller runs before/after alternating across sides",
    }
    if out_path.exists() and args.side is not None:
        try:
            existing = json.loads(out_path.read_text())
            if isinstance(existing, dict):
                payload.update(
                    {
                        k: v
                        for k, v in existing.items()
                        if k in payload and k != "ollama_flag"
                    }
                )
        except Exception:
            pass
    side_label = args.side or ("before" if not out_path.exists() else "after")
    payload[side_label] = side_data
    # Keep both sides if present.
    if out_path.exists():
        try:
            existing = json.loads(out_path.read_text())
            for side in ("before", "after"):
                if side in existing and side != side_label:
                    payload[side] = existing[side]
        except Exception:
            pass

    out_path.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n")

    # Print compact verdict for the terminal.
    s = side_data["summary"]
    print(f"side={side_label} ollama={'OK' if ollama_ok else 'OLLAMA_CANNnot_RUN'}")
    for path in ("translate", "live"):
        for case in ("A", "B", "C"):
            agg = s[path][case]
            print(
                f"{path} case={case}: calls={agg['model_calls_median']:.0f} "
                f"chars={agg['prompt_chars_median']:.0f} "
                f"wall_ms_median={agg['wall_ms_median']:.1f} "
                f"range={agg['wall_ms_range']}"
            )
    print(f"wrote {out_path}")


def test_bench_harness_counts_calls() -> None:
    """Pytest entry: one valid-translation case makes exactly one model call."""

    async def _once() -> dict:
        return await _run_translate_case("A")

    result = asyncio.run(_once())
    assert result["model_calls"] == 1
    assert result["prompt_chars_total"] > 0
    assert len(result["system_prompt_lens"]) == 1


if __name__ == "__main__":
    main()
