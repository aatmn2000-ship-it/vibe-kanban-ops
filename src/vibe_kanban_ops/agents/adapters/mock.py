"""A deterministic in-memory adapter for tests and the walking skeleton.

It never calls a real model and never spends a token — which is exactly what
V0.1 wants: prove the governed loop end-to-end before wiring a provider.
"""

from __future__ import annotations

from collections.abc import Iterator
from dataclasses import dataclass
from itertools import count

from ...core.models import (
    AgentContext,
    AgentResult,
    AgentStatus,
    Artifact,
    Event,
    Task,
)


@dataclass
class _MockRun:
    task: Task
    context: AgentContext


class MockAdapter:
    provider = "mock"

    def __init__(
        self,
        outcome: AgentStatus = AgentStatus.SUCCESS,
        files_changed: list[str] | None = None,
    ) -> None:
        self._outcome = outcome
        self._files_changed = files_changed or []
        self._handles: dict[str, _MockRun] = {}
        self._seq = count()

    def start(self, *, task: Task, context: AgentContext) -> str:
        handle = f"mock-{next(self._seq)}"
        self._handles[handle] = _MockRun(task=task, context=context)
        return handle

    def stream(self, handle: str) -> Iterator[Event]:
        run = self._handles[handle]
        yield Event(run_id=run.context.run_id, type="agent.started")
        yield Event(
            run_id=run.context.run_id,
            type="agent.completed",
            payload={"status": self._outcome.value},
        )

    def status(self, handle: str) -> AgentStatus:
        if handle not in self._handles:
            raise KeyError(f"unknown handle {handle!r}")
        return self._outcome

    def result(self, handle: str) -> AgentResult:
        if handle not in self._handles:
            raise KeyError(f"unknown handle {handle!r}")
        succeeded = self._outcome == AgentStatus.SUCCESS
        summary = (
            "mock implementation complete"
            if succeeded
            else f"mock run finished with status {self._outcome.value}"
        )
        artifacts = [
            Artifact(
                stage="implementation",
                kind="diff",
                summary=summary,
                data={"files": self._files_changed},
            )
        ]
        return AgentResult(
            provider=self.provider,
            status=self._outcome,
            summary=summary,
            artifacts=artifacts,
            files_changed=self._files_changed,
            exit_code=0 if succeeded else 1,
            duration_ms=1,
        )

    def cancel(self, handle: str) -> None:
        if handle in self._handles:
            self._outcome = AgentStatus.CANCELLED
