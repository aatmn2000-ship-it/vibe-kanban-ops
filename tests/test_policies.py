"""Deny-by-default and fail-closed behavior (rules 4 and 12)."""

from __future__ import annotations

from vibe_kanban_ops.core.models import (
    AgentSpec,
    Decision,
    Permission,
    Policy,
    Risk,
    Task,
)
from vibe_kanban_ops.core.policies import PolicyEngine

AGENT = AgentSpec(id="mock-agent", provider="mock")


def make_task(risk: Risk = Risk.LOW) -> Task:
    return Task(id="task-000001", project_id="proj-000001", description="x", risk=risk)


def test_unknown_agent_is_denied(policy: PolicyEngine) -> None:
    decision = policy.evaluate(
        agent=None, role_id=None, permission=Permission.READ, resource="x"
    )
    assert decision.decision == Decision.DENY
    assert "identity" in decision.reason


def test_blank_agent_id_is_denied(policy: PolicyEngine) -> None:
    decision = policy.evaluate(
        agent=AgentSpec(id="", provider="mock"),
        role_id="implementer",
        permission=Permission.READ,
        resource="x",
    )
    assert decision.decision == Decision.DENY


def test_default_write_is_ask_without_role(policy: PolicyEngine) -> None:
    decision = policy.evaluate(
        agent=AGENT, role_id=None, permission=Permission.WRITE, resource="x"
    )
    assert decision.decision == Decision.ASK


def test_implementer_write_is_allowed(policy: PolicyEngine) -> None:
    decision = policy.evaluate(
        agent=AGENT, role_id="implementer", permission=Permission.WRITE, resource="x"
    )
    assert decision.decision == Decision.ALLOW


def test_reviewer_cannot_write(policy: PolicyEngine) -> None:
    decision = policy.evaluate(
        agent=AGENT, role_id="reviewer", permission=Permission.WRITE, resource="x"
    )
    assert decision.decision == Decision.ASK  # controlled, not granted


def test_network_is_denied_even_for_implementer(policy: PolicyEngine) -> None:
    decision = policy.evaluate(
        agent=AGENT, role_id="implementer", permission=Permission.NETWORK, resource="x"
    )
    assert decision.decision == Decision.DENY


def test_production_is_always_denied(policy: PolicyEngine) -> None:
    decision = policy.evaluate(
        agent=AGENT, role_id="implementer", permission=Permission.PRODUCTION, resource="x"
    )
    assert decision.decision == Decision.DENY


def test_high_risk_escalates_allow_to_ask(policy: PolicyEngine) -> None:
    decision = policy.evaluate(
        agent=AGENT,
        role_id="implementer",
        permission=Permission.WRITE,
        resource="x",
        task=make_task(Risk.HIGH),
    )
    assert decision.decision == Decision.ASK


def test_unknown_role_fails_closed(policy: PolicyEngine) -> None:
    decision = policy.evaluate(
        agent=AGENT, role_id="nope", permission=Permission.READ, resource="x"
    )
    assert decision.decision == Decision.DENY
    assert "unknown role" in decision.reason


def test_missing_policy_fails_closed() -> None:
    engine = PolicyEngine(None)
    decision = engine.evaluate(
        agent=AGENT, role_id="implementer", permission=Permission.READ, resource="x"
    )
    assert decision.decision == Decision.DENY


def test_empty_policy_denies_everything() -> None:
    # Deny-by-default: an empty policy grants nothing.
    engine = PolicyEngine(Policy(defaults={}, roles={}))
    decision = engine.evaluate(
        agent=AGENT, role_id=None, permission=Permission.WRITE, resource="x"
    )
    assert decision.decision == Decision.DENY
