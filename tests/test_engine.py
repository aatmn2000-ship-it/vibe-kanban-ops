"""End-to-end governed runs through the walking-skeleton engine."""

from __future__ import annotations

from vibe_kanban_ops.core.models import AgentSpec, Decision, Risk, RunState, Task


def test_successful_run_records_everything(engine, store, task, implementer) -> None:
    run = engine.run(task=task, agent=implementer, role_id="implementer")
    assert run.state == RunState.PASSED
    assert run.id.startswith("RUN-")
    assert run.agent_result is not None
    assert run.agent_result.status.value == "success"
    # Policy, agent, and gate steps all left evidence (rule 5).
    kinds = {ev.kind for ev in run.evidence}
    assert {"policy_decision", "agent_result", "gate"} <= kinds
    assert len(run.gate_results) == 2
    # The run persists and round-trips (rule 9).
    assert store.get_run(run.id) is not None


def test_deny_fails_closed_and_agent_never_runs(engine, task) -> None:
    ghost = AgentSpec(id="", provider="mock")  # no identity -> DENY
    run = engine.run(task=task, agent=ghost, role_id="implementer")
    assert run.state == RunState.FAILED
    assert run.agent_result is None  # the agent was never started
    assert any(ev.kind == "fail_closed" for ev in run.evidence)
    assert any(d.decision == Decision.DENY for d in run.decisions)


def test_high_risk_needs_review_before_execution(engine, store, project) -> None:
    high = Task(
        id=store.next_task_id(),
        project_id=project.id,
        description="touch production config",
        risk=Risk.HIGH,
    )
    store.save_task(high)
    run = engine.run(
        task=high,
        agent=AgentSpec(id="mock-agent", provider="mock"),
        role_id="implementer",
    )
    assert run.state == RunState.NEEDS_REVIEW
    assert run.agent_result is None  # approval required before the agent runs
    assert any(d.decision == Decision.ASK for d in run.decisions)


def test_unknown_provider_fails_closed(engine, task) -> None:
    run = engine.run(
        task=task, agent=AgentSpec(id="x", provider="codex"), role_id="implementer"
    )
    assert run.state == RunState.FAILED
    assert any(ev.kind == "fail_closed" for ev in run.evidence)
    assert run.agent_result is None
