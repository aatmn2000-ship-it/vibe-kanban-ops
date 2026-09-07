"""Gate behavior: build and human-approval (rules 5 and 8)."""

from __future__ import annotations

from vibe_kanban_ops.core.models import (
    AgentResult,
    AgentStatus,
    GateStatus,
    Risk,
    Run,
    RunState,
)
from vibe_kanban_ops.gates.approval import HumanApprovalGate
from vibe_kanban_ops.gates.build import BuildGate


def make_run(risk: Risk = Risk.LOW, agent_status: AgentStatus = AgentStatus.SUCCESS) -> Run:
    run = Run(id="RUN-000001", task_id="task-000001", agent_id="mock-agent", risk=risk)
    run.agent_result = AgentResult(provider="mock", status=agent_status)
    return run


def test_build_gate_passes_with_success_and_no_command() -> None:
    result = BuildGate(command=None).evaluate(make_run())
    assert result.status == GateStatus.PASSED


def test_build_gate_fails_when_agent_failed() -> None:
    result = BuildGate(command=None).evaluate(make_run(agent_status=AgentStatus.FAILED))
    assert result.status == GateStatus.FAILED


def test_build_gate_runs_command_and_captures_evidence() -> None:
    run = make_run()
    result = BuildGate(command="python -c \"print('build ok')\"").evaluate(run)
    assert result.status == GateStatus.PASSED
    assert run.commands
    assert "build ok" in run.commands[0].stdout


def test_build_gate_fails_on_failing_command() -> None:
    run = make_run()
    result = BuildGate(command="python -c \"raise SystemExit(2)\"").evaluate(run)
    assert result.status == GateStatus.FAILED
    assert run.commands[0].exit_code != 0


def test_approval_gate_not_required_for_low_risk() -> None:
    result = HumanApprovalGate().evaluate(make_run(Risk.LOW))
    assert result.status == GateStatus.PASSED


def test_approval_gate_pending_for_high_risk() -> None:
    result = HumanApprovalGate().evaluate(make_run(Risk.HIGH))
    assert result.status == GateStatus.PENDING


def test_final_state_logic() -> None:
    from vibe_kanban_ops.workflows.engine import WorkflowEngine

    assert WorkflowEngine._final_state(make_run()) == RunState.PASSED
    failed = make_run(agent_status=AgentStatus.FAILED)
    assert WorkflowEngine._final_state(failed) == RunState.FAILED
