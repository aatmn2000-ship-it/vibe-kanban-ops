"""Human-approval gate (rule 8): approval is required for configurable risk
levels. HIGH/CRITICAL work blocks the run as PENDING until a human approves."""

from __future__ import annotations

from ..core.models import (
    EvidenceRecord,
    GateResult,
    GateStatus,
    Risk,
    Run,
    Severity,
)


class HumanApprovalGate:
    name = "human_approval"

    def evaluate(self, run: Run) -> GateResult:
        if run.risk in (Risk.HIGH, Risk.CRITICAL):
            return GateResult(
                gate=self.name,
                status=GateStatus.PENDING,
                severity=Severity.HIGH,
                evidence=[
                    EvidenceRecord(
                        kind="approval_required",
                        claim=f"human approval required: task risk={run.risk.value}",
                    )
                ],
            )
        return GateResult(
            gate=self.name,
            status=GateStatus.PASSED,
            severity=Severity.NONE,
            evidence=[
                EvidenceRecord(
                    kind="gate",
                    claim=f"human approval not required for risk={run.risk.value}",
                )
            ],
        )
