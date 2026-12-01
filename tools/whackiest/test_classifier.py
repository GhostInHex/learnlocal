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
