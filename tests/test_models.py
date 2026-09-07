"""Model validation and JSON round-trip tests (rule 9: reproducible records)."""

from __future__ import annotations

from vibe_kanban_ops.core.models import (
    AgentStatus,
    Artifact,
    Decision,
    Event,
    EvidenceRecord,
    GateResult,
    GateStatus,
    Permission,
    PolicyDecision,
    Run,
    RunState,
)


def test_evidence_round_trip() -> None:
    ev = EvidenceRecord(kind="command", claim="build passed", detail={"exit_code": 0})
    again = EvidenceRecord.model_validate_json(ev.model_dump_json())
    assert again == ev


def test_run_round_trip() -> None:
    run = Run(
        id="RUN-000001",
        task_id="task-000001",
        agent_id="mock-agent",
        state=RunState.PASSED,
        decisions=[
            PolicyDecision(
                permission=Permission.WRITE,
                resource="task:task-000001",
                decision=Decision.ALLOW,
                reason="role 'implementer' grants write",
            )
        ],
        events=[Event(run_id="RUN-000001", type="run.completed")],
        gate_results=[
            GateResult(
                gate="build",
                status=GateStatus.PASSED,
                evidence=[EvidenceRecord(kind="command", claim="build ok")],
            )
        ],
        evidence=[EvidenceRecord(kind="agent_result", claim="mock completed")],
    )
    run.agent_result = None
    again = Run.model_validate_json(run.model_dump_json())
    assert again.id == run.id
    assert again.decisions[0].decision == Decision.ALLOW
    assert again.gate_results[0].status == GateStatus.PASSED


def test_artifact_and_agent_status_round_trip() -> None:
    artifact = Artifact(stage="implementation", kind="diff", summary="change")
    assert artifact.model_dump()["stage"] == "implementation"
    assert AgentStatus.SUCCESS.value == "success"
