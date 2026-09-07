"""Evidence collector: command, exit code, stdout, stderr (rule 5)."""

from __future__ import annotations

from vibe_kanban_ops.evidence.collector import run_command


def test_captures_stdout_and_exit_zero() -> None:
    cmd = run_command("python -c \"print('hello world')\"")
    assert cmd.exit_code == 0
    assert "hello world" in cmd.stdout


def test_captures_failure_exit_code_and_stderr() -> None:
    cmd = run_command("python -c \"import sys; print('boom', file=sys.stderr); sys.exit(3)\"")
    assert cmd.exit_code == 3
    assert "boom" in cmd.stderr


def test_timeout_is_reported_as_evidence() -> None:
    cmd = run_command("python -c \"import time; time.sleep(30)\"", timeout_s=1)
    assert cmd.exit_code == 124
    assert "timed out" in cmd.stderr
