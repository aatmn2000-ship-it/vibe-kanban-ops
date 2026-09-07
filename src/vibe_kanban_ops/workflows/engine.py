"""Minimal sequential workflow engine.

The walking skeleton: policy check -> agent execution -> quality gates ->
final state, with every step recorded on the run. A real workflow engine
(Temporal / Prefect / Celery — open decision) will replace this executor
behind the same call sites (rule 15: everything replaceable).
"""

from __future__ import annotations

from typing import Any

from ..agents.adapters.base import AgentAdapter
from ..core.events import EventBus
from ..core.models import (
    AgentContext,
    AgentResult,
    AgentSpec,
    AgentStatus,
    Decision,
    Event,
    EvidenceRecord,
    GateStatus,
    Permission,
    Run,
    RunState,
    Task,
)
from ..core.policies import PolicyEngine
from ..gates.base import Gate
from ..storage.repo import RunStore


class WorkflowEngine:
    def __init__(
        self,
        *,
        policy: PolicyEngine,
        store: RunStore,
        bus: EventBus | None = None,
        adapters: dict[str, AgentAdapter] | None = None,
        gates: list[Gate] | None = None,
    ) -> None:
        self.policy = policy
        self.store = store
        self.bus = bus or EventBus()
        self.adapters = adapters or {}
        self.gates = gates or []

    def run(self, *, task: Task, agent: AgentSpec, role_id: str | None) -> Run:
        run = self.store.create_run(task=task, agent=agent)
        run.state = RunState.RUNNING
        self._emit(run, "run.started")

        # Policy gate before execution (rules 4, 12). An implementing agent
        # both EXECUTEs and WRITEs; check both.
        for permission in (Permission.EXECUTE, Permission.WRITE):
            decision = self.policy.evaluate(
                agent=agent,
                role_id=role_id,
                permission=permission,
                resource=f"task:{task.id}",
                task=task,
            )
            run.decisions.append(decision)
            run.evidence.append(
                EvidenceRecord(
                    kind="policy_decision",
                    claim=f"{permission.value} on task:{task.id}",
                    detail=decision.model_dump(),
                )
            )
            if decision.decision == Decision.DENY:
                run.state = RunState.FAILED
                run.evidence.append(
                    EvidenceRecord(
                        kind="fail_closed",
                        claim=f"execution denied for {permission.value}; agent did not run",
                    )
                )
                self._emit(run, "run.denied", {"permission": permission.value})
                self.store.save_run(run)
                return run
            if decision.decision == Decision.ASK:
                run.state = RunState.NEEDS_REVIEW
                run.evidence.append(
                    EvidenceRecord(
                        kind="approval_required",
                        claim=f"human approval required for {permission.value}",
                    )
                )
                self._emit(run, "run.needs_review", {"permission": permission.value})
                self.store.save_run(run)
                return run

        adapter = self.adapters.get(agent.provider)
        if adapter is None:
            run.state = RunState.FAILED
            run.evidence.append(
                EvidenceRecord(
                    kind="fail_closed",
                    claim=f"no adapter registered for provider {agent.provider!r}",
                )
            )
            self.store.save_run(run)
            return run

        context = AgentContext(
            run_id=run.id,
            role_id=role_id,
            skills=task.required_skills,
            permissions=[d.permission for d in run.decisions if d.decision == Decision.ALLOW],
        )
        try:
            handle = adapter.start(task=task, context=context)
            result = adapter.result(handle)
        except Exception as exc:  # noqa: BLE001 — record adapter failure as evidence
            result = AgentResult(
                provider=agent.provider,
                status=AgentStatus.FAILED,
                summary=f"adapter error: {exc}",
            )
        run.agent_result = result
        run.evidence.append(
            EvidenceRecord(
                kind="agent_result",
                claim=f"{agent.provider} completed",
                detail=result.model_dump(),
            )
        )
        self._emit(run, "agent.completed", {"status": result.status.value})

        for gate in self.gates:
            gate_result = gate.evaluate(run)
            run.gate_results.append(gate_result)
            run.evidence.extend(gate_result.evidence)
            self._emit(
                run,
                "gate.evaluated",
                {"gate": gate_result.gate, "status": gate_result.status.value},
            )

        run.state = self._final_state(run)
        self.store.save_run(run)
        self._emit(run, "run.completed", {"state": run.state.value})
        return run

    @staticmethod
    def _final_state(run: Run) -> RunState:
        if any(gr.status == GateStatus.FAILED for gr in run.gate_results):
            return RunState.FAILED
        if any(gr.status == GateStatus.PENDING for gr in run.gate_results):
            return RunState.NEEDS_REVIEW
        if run.agent_result is not None and run.agent_result.status != AgentStatus.SUCCESS:
            return RunState.FAILED
        return RunState.PASSED

    def _emit(self, run: Run, event_type: str, payload: dict[str, Any] | None = None) -> None:
        event = Event(run_id=run.id, type=event_type, payload=payload or {})
        run.events.append(event)
        self.bus.publish(event)
