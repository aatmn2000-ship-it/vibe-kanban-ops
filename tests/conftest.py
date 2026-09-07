"""Shared fixtures for the walking-skeleton test suite."""

from __future__ import annotations

import pytest

from vibe_kanban_ops.agents.adapters.mock import MockAdapter
from vibe_kanban_ops.core.models import AgentSpec, Project, Risk, Task
from vibe_kanban_ops.core.policies import PolicyEngine
from vibe_kanban_ops.gates.approval import HumanApprovalGate
from vibe_kanban_ops.gates.build import BuildGate
from vibe_kanban_ops.storage.repo import LocalStore
from vibe_kanban_ops.workflows.engine import WorkflowEngine


@pytest.fixture()
def store(tmp_path) -> LocalStore:
    s = LocalStore(tmp_path / ".ops")
    s.ensure()
    return s


@pytest.fixture()
def policy() -> PolicyEngine:
    return PolicyEngine.with_defaults()


@pytest.fixture()
def project(store: LocalStore) -> Project:
    p = Project(
        id=store.next_project_id(),
        name="demo",
        repository="aatmn2000-ship-it/vibe-kanban-ops",
    )
    store.save_project(p)
    return p


@pytest.fixture()
def task(store: LocalStore, project: Project) -> Task:
    t = Task(
        id=store.next_task_id(),
        project_id=project.id,
        description="add a hello world function",
        risk=Risk.LOW,
    )
    store.save_task(t)
    return t


@pytest.fixture()
def implementer() -> AgentSpec:
    return AgentSpec(id="mock-agent", provider="mock")


@pytest.fixture()
def engine(store: LocalStore, policy: PolicyEngine) -> WorkflowEngine:
    return WorkflowEngine(
        policy=policy,
        store=store,
        adapters={"mock": MockAdapter()},
        gates=[BuildGate(command=None), HumanApprovalGate()],
    )
