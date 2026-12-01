"""Smoke tests for the wHACKiest classifier."""

from classifier import COMMIT_RE, has_secret, suggest_message


def test_bugfix_classifies_unbreak():
    msg, ranked = suggest_message(
        ["api/server.py"],
        "fix timeout error in api handler\nTraceback: timeout exception",
    )
    assert ranked[0].prefix == "unbreak", [r.prefix for r in ranked]
    assert COMMIT_RE.match(msg)


def test_docs_classifies_scribble():
    msg, _ = suggest_message(
        ["docs/guide.md", "README.md"], "update installation guide"
    )
    assert msg.startswith("scribble:")
    assert COMMIT_RE.match(msg)


def test_tests_classifies_checkpoint():
    msg, ranked = suggest_message(
        ["tests/test_auth.py"], "add asserts for login coverage"
    )
    assert ranked[0].prefix == "checkpoint"
    assert COMMIT_RE.match(msg)


def test_secret_blocked():
    fake = (
        "sk-live-" + "abcdef123456"
    )  # SKIP-SECRETE: split so the literal never lands in a diff
    assert has_secret(f'+API_KEY = "{fake}"')
    assert not has_secret("+fix login timeout")


def test_message_format_valid():
    for files, diff in [
        (["app/page.tsx"], "improve dashboard layout css responsive"),
        (["model/train.py"], "implement prediction pipeline embeddings"),
        (["Dockerfile"], "refactor infra architecture migrate"),
    ]:
        msg, _ = suggest_message(files, diff)
        assert COMMIT_RE.match(msg), msg


def test_uppercase_description_rejected():
    assert not COMMIT_RE.match("whack: Add google login")


def test_too_short_description_rejected():
    assert not COMMIT_RE.match("whack: fix")


def test_auto_readme_commit_passes():
    assert COMMIT_RE.match("scribble: update auto readme [skip ci]")


def test_validate_hook_pattern_in_sync():
    import pathlib
    import re as _re

    text = (pathlib.Path(__file__).parent / "validate_commit_msg.py").read_text(
        encoding="utf-8"
    )
    m = _re.search(r"COMMIT_RE = re\.compile\(\s*r\"([^\"]+)\"", text)
    assert m, "embedded COMMIT_RE not found in validate hook"
    assert m.group(1) == COMMIT_RE.pattern


def test_generated_readme_has_no_trailing_whitespace():
    import sys

    sys.path.insert(0, str(__import__("pathlib").Path(__file__).parent / "readme_gen"))
    from generate import merge_readme, normalize_text

    llm_style = "> PROBLEM STATEMENT — UnlockED > **Track:** foo > \nnext line  \n"
    merged = normalize_text(merge_readme("# Title\n", llm_style))
    assert merged.endswith("\n") and not merged.endswith("\n\n")
    for line in merged.splitlines():
        assert line == line.rstrip(), f"trailing whitespace: {line!r}"
