"""The `ops` command — walking-skeleton interface to the control plane."""

from __future__ import annotations

import os
from pathlib import Path
from typing import Annotated

import typer

from ..agents.adapters.base import AgentAdapter
from ..agents.adapters.mock import MockAdapter
from ..core.models import (
    AgentSpec,
    AgentStatus,
    Priority,
    Project,
    Risk,
    Task,
)
from ..core.policies import PolicyEngine, default_policy
from ..gates.approval import HumanApprovalGate
from ..gates.build import BuildGate
from ..storage.repo import LocalStore
from ..workflows.engine import WorkflowEngine

app = typer.Typer(help="vibe-kanban-ops control plane (walking skeleton)")
workflow_app = typer.Typer(help="Run governed workflows")
run_app = typer.Typer(help="Inspect runs")
app.add_typer(workflow_app, name="workflow")
app.add_typer(run_app, name="run")


def _store() -> LocalStore:
    root = Path(os.environ.get("OPS_DIR", ".ops"))
    store = LocalStore(root)
    store.ensure()
    return store


def _policy(store: LocalStore) -> PolicyEngine:
    policy_path = store.root / "policy.json"
    if policy_path.exists():
        return PolicyEngine.from_file(str(policy_path))
    return PolicyEngine.with_defaults()


@app.command()
def init() -> None:
    """Create the ops workspace and write the default policy."""
    store = _store()
    policy_path = store.root / "policy.json"
    policy_path.write_text(default_policy().model_dump_json(indent=2), encoding="utf-8")
    typer.echo(f"initialized ops workspace at {store.root} (policy: {policy_path.name})")


@app.command()
def project(name: str, repository: str | None = None, default_branch: str = "main") -> None:
    """Register a project."""
    store = _store()
    project = Project(
        id=store.next_project_id(), name=name, repository=repository, default_branch=default_branch
    )
    store.save_project(project)
    typer.echo(f"registered project {project.id} ({project.name})")


@app.command()
def task(
    project_id: str,
    description: str,
    risk: Risk = Risk.LOW,
    priority: Priority = Priority.MEDIUM,
    skill: Annotated[list[str] | None, typer.Option(help="Required skill (repeatable)")] = None,
    agent: Annotated[list[str] | None, typer.Option(help="Allowed agent (repeatable)")] = None,
) -> None:
    """Register a task."""
    store = _store()
    if store.get_project(project_id) is None:
        typer.echo(f"unknown project {project_id!r}", err=True)
        raise typer.Exit(code=1)
    task = Task(
        id=store.next_task_id(),
        project_id=project_id,
        description=description,
        risk=risk,
        priority=priority,
        required_skills=list(skill or []),
        allowed_agents=list(agent or []),
    )
    store.save_task(task)
    typer.echo(f"registered task {task.id} (risk={task.risk.value})")


@workflow_app.command("run")
def workflow_run(
    task_id: str,
    agent: str = "mock",
    role: str = "implementer",
    build_command: str | None = None,
    outcome: AgentStatus = AgentStatus.SUCCESS,
) -> None:
    """Run a task through the governed loop: policy -> agent -> gates."""
    store = _store()
    task = store.get_task(task_id)
    if task is None:
        typer.echo(f"unknown task {task_id!r}", err=True)
        raise typer.Exit(code=1)

    adapters: dict[str, AgentAdapter] = {"mock": MockAdapter(outcome=outcome)}
    engine = WorkflowEngine(
        policy=_policy(store),
        store=store,
        adapters=adapters,
        gates=[BuildGate(command=build_command), HumanApprovalGate()],
    )
    spec = AgentSpec(id=f"{agent}-agent", provider=agent)
    run = engine.run(task=task, agent=spec, role_id=role)

    typer.echo(f"run {run.id} finished: {run.state.value}")
    for decision in run.decisions:
        typer.echo(
            f"  policy: {decision.permission.value} -> {decision.decision.value} "
            f"({decision.reason})"
        )
    for gate_result in run.gate_results:
        typer.echo(f"  gate {gate_result.gate}: {gate_result.status.value}")
    typer.echo(f"  record: {store.runs_dir / (run.id + '.json')}")


@run_app.command("status")
def run_status(run_id: str) -> None:
    """Show the record of a finished run."""
    store = _store()
    run = store.get_run(run_id)
    if run is None:
        typer.echo(f"unknown run {run_id!r}", err=True)
        raise typer.Exit(code=1)
    typer.echo(run.model_dump_json(indent=2))


if __name__ == "__main__":
    app()
