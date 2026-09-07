"""Build gate: the agent must have succeeded, and (optionally) a real build
command must exit 0. The command's stdout/stderr/exit code are captured as
evidence — a claim is never trusted without its backing output (rule 5)."""

from __future__ import annotations

from ..core.models import (
    AgentStatus,
    EvidenceRecord,
    GateResult,
    GateStatus,
    Run,
    Severity,
)
from ..evidence.collector import run_command


class BuildGate:
    name = "build"

    def __init__(self, command: str | None = None) -> None:
        # None -> no build step configured; the gate is trivially green.
        self.command = command

    def evaluate(self, run: Run) -> GateResult:
        if run.agent_result is None or run.agent_result.status != AgentStatus.SUCCESS:
            agent_status = run.agent_result.status.value if run.agent_result else None
            return GateResult(
                gate=self.name,
                status=GateStatus.FAILED,
                severity=Severity.HIGH,
                evidence=[
                    EvidenceRecord(
                        kind="gate",
                        claim="build blocked: the agent did not succeed",
                        detail={"agent_status": agent_status},
                    )
                ],
            )

        if self.command is None:
            return GateResult(
                gate=self.name,
                status=GateStatus.PASSED,
                severity=Severity.NONE,
                evidence=[
                    EvidenceRecord(
                        kind="gate",
                        claim="build: no command configured; trivially passed",
                    )
                ],
            )

        cmd = run_command(self.command)
        run.commands.append(cmd)
        evidence = EvidenceRecord(
            kind="command",
            claim=f"build command `{self.command}`",
            detail=cmd.model_dump(),
        )
        if cmd.exit_code == 0:
            return GateResult(
                gate=self.name,
                status=GateStatus.PASSED,
                severity=Severity.NONE,
                evidence=[evidence],
            )
        return GateResult(
            gate=self.name,
            status=GateStatus.FAILED,
            severity=Severity.HIGH,
            evidence=[evidence],
        )
