"""The gate contract. A gate returns a verdict with evidence, never prose."""

from __future__ import annotations

from typing import Protocol

from ..core.models import GateResult, Run


class Gate(Protocol):
    name: str

    def evaluate(self, run: Run) -> GateResult:
        """Evaluate the run and return a structured verdict."""
        ...
