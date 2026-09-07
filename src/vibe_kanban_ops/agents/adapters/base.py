"""The agent adapter contract.

This is the keystone interface (ROADMAP §P0 — agent interoperability). Every
provider adapter implements it; a conformance suite (V0.2) will assert that
each one exposes start/stream/status/result/cancel plus timeout and workspace
handling. Providers stay replaceable (rule 15), roles stay stable (rule 2).
"""

from __future__ import annotations

from collections.abc import Iterator
from typing import Protocol

from ...core.models import AgentContext, AgentResult, AgentStatus, Event, Task


class AgentAdapter(Protocol):
    """Contract every provider adapter (Codex, Claude, …) must satisfy."""

    provider: str

    def start(self, *, task: Task, context: AgentContext) -> str:
        """Begin a run; returns an opaque handle."""
        ...

    def stream(self, handle: str) -> Iterator[Event]:
        """Yield events produced by the running agent."""
        ...

    def status(self, handle: str) -> AgentStatus:
        """Current status of the run identified by ``handle``."""
        ...

    def result(self, handle: str) -> AgentResult:
        """Final structured result of the run."""
        ...

    def cancel(self, handle: str) -> None:
        """Request cancellation of the run."""
        ...
