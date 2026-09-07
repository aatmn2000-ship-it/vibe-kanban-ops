"""Domain models.

One canonical, versioned schema for everything the control plane records
(ROADMAP rules 9 and 10: every run is reproducible and observable). These are
the single source of truth — the handoff envelope, the evidence record, the
gate result, and the run record all live here, not in four separate places.
"""

from __future__ import annotations

from datetime import UTC, datetime
from enum import StrEnum
from typing import Any

from pydantic import BaseModel, Field


def utcnow() -> datetime:
    return datetime.now(UTC)


class Permission(StrEnum):
    """The permission model (ROADMAP rule 4). Least privilege by default."""

    READ = "read"
    WRITE = "write"
    EXECUTE = "execute"
    NETWORK = "network"
    GIT = "git"
    GITHUB = "github"
    SECRETS = "secrets"
    DATABASE = "database"
    DEPLOY = "deploy"
    PRODUCTION = "production"


class Decision(StrEnum):
    ALLOW = "allow"
    ASK = "ask"  # controlled: requires a grant or human approval
    DENY = "deny"


class Risk(StrEnum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class Priority(StrEnum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    URGENT = "urgent"


class RunState(StrEnum):
    PENDING = "pending"
    RUNNING = "running"
    NEEDS_REVIEW = "needs_review"
    PASSED = "passed"
    FAILED = "failed"


class GateStatus(StrEnum):
    PASSED = "passed"
    FAILED = "failed"
    PENDING = "pending"  # blocked on human approval


class Severity(StrEnum):
    NONE = "none"
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class AgentStatus(StrEnum):
    PENDING = "pending"
    RUNNING = "running"
    SUCCESS = "success"
    FAILED = "failed"
    TIMEOUT = "timeout"
    CANCELLED = "cancelled"


class Project(BaseModel):
    """Registry entry for a project under governance."""

    id: str
    name: str
    repository: str | None = None
    default_branch: str = "main"


class Task(BaseModel):
    """Registry entry for a unit of work."""

    id: str
    project_id: str
    description: str
    risk: Risk = Risk.LOW
    priority: Priority = Priority.MEDIUM
    required_skills: list[str] = Field(default_factory=list)
    allowed_agents: list[str] = Field(default_factory=list)
    acceptance_criteria: list[str] = Field(default_factory=list)


class AgentSpec(BaseModel):
    """A concrete agent identity (provider + model). Rule 3: agent != model."""

    id: str
    provider: str
    model: str | None = None
    capabilities: list[str] = Field(default_factory=list)


class Role(BaseModel):
    """A provider-independent responsibility (planner, implementer, reviewer…)."""

    id: str
    grants: list[Permission] = Field(default_factory=list)  # explicit ALLOW
    denies: list[Permission] = Field(default_factory=list)  # explicit DENY


class Policy(BaseModel):
    """Deny-by-default permission policy.

    Any permission absent from ``defaults`` is DENIED. Roles may grant or deny
    specific permissions on top of the defaults.
    """

    defaults: dict[Permission, Decision] = Field(default_factory=dict)
    roles: dict[str, Role] = Field(default_factory=dict)


class AgentContext(BaseModel):
    """Structured context handed to an agent (rule 6: artifacts, not prose)."""

    run_id: str
    role_id: str | None = None
    skills: list[str] = Field(default_factory=list)
    permissions: list[Permission] = Field(default_factory=list)
    working_dir: str | None = None


class PolicyDecision(BaseModel):
    """A single, auditable policy evaluation (rule 12: fail closed)."""

    permission: Permission
    resource: str
    decision: Decision
    reason: str
    at: datetime = Field(default_factory=utcnow)


class Event(BaseModel):
    """A typed event on a run (rule 10: everything observable)."""

    run_id: str
    type: str
    payload: dict[str, Any] = Field(default_factory=dict)
    at: datetime = Field(default_factory=utcnow)


class CommandExecution(BaseModel):
    """Real command + output. The unit of evidence (rule 5)."""

    command: str
    exit_code: int
    stdout: str = ""
    stderr: str = ""
    started_at: datetime = Field(default_factory=utcnow)
    duration_ms: int = 0


class Artifact(BaseModel):
    """A machine-readable stage output (rule 6)."""

    stage: str
    kind: str
    summary: str = ""
    data: dict[str, Any] = Field(default_factory=dict)


class EvidenceRecord(BaseModel):
    """A claim plus what backs it. "Done" is impossible without these (rule 5)."""

    kind: str
    claim: str
    detail: dict[str, Any] = Field(default_factory=dict)
    collected_at: datetime = Field(default_factory=utcnow)


class AgentResult(BaseModel):
    """Structured result envelope from an agent adapter."""

    provider: str
    status: AgentStatus
    summary: str = ""
    artifacts: list[Artifact] = Field(default_factory=list)
    files_changed: list[str] = Field(default_factory=list)
    exit_code: int | None = None
    duration_ms: int = 0


class GateResult(BaseModel):
    """A quality-gate verdict with evidence."""

    gate: str
    status: GateStatus
    severity: Severity = Severity.NONE
    evidence: list[EvidenceRecord] = Field(default_factory=list)


class Run(BaseModel):
    """The auditable run record (rule 10). Reproduces the whole execution."""

    id: str
    task_id: str
    agent_id: str
    risk: Risk = Risk.LOW
    state: RunState = RunState.PENDING
    decisions: list[PolicyDecision] = Field(default_factory=list)
    events: list[Event] = Field(default_factory=list)
    commands: list[CommandExecution] = Field(default_factory=list)
    agent_result: AgentResult | None = None
    gate_results: list[GateResult] = Field(default_factory=list)
    evidence: list[EvidenceRecord] = Field(default_factory=list)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)
