"""Evidence capture. Every claim about what happened is backed by a real
command execution: command, exit code, stdout, stderr, timing (rule 5)."""

from __future__ import annotations

import subprocess
import time

from ..core.models import CommandExecution, utcnow


def run_command(command: str, *, cwd: str | None = None, timeout_s: int = 60) -> CommandExecution:
    """Run a single shell command and capture its full output as evidence."""
    started = utcnow()
    started_monotonic = time.monotonic()
    try:
        proc = subprocess.run(
            command, shell=True, cwd=cwd, capture_output=True, text=True, timeout=timeout_s
        )
        exit_code = proc.returncode
        stdout = proc.stdout or ""
        stderr = proc.stderr or ""
    except subprocess.TimeoutExpired as exc:
        exit_code = 124
        stdout = exc.stdout if isinstance(exc.stdout, str) else (exc.stdout or b"").decode()
        stderr = f"command timed out after {timeout_s}s"
    duration_ms = int((time.monotonic() - started_monotonic) * 1000)
    return CommandExecution(
        command=command,
        exit_code=exit_code,
        stdout=stdout,
        stderr=stderr,
        started_at=started,
        duration_ms=duration_ms,
    )
