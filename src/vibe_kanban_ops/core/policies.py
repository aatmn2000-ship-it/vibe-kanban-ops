"""Deny-by-default policy engine.

Implements ROADMAP rules 4, 8, 11, 12:

- Default: READ allowed, WRITE/EXECUTE controlled (ASK), NETWORK restricted
  (DENY), DEPLOY/PRODUCTION prohibited (DENY). Anything absent -> DENY.
- Roles may grant or deny specific permissions on top of the defaults.
- HIGH/CRITICAL tasks escalate sensitive ALLOW decisions to ASK (human approval).
- Fail closed: unknown identity, unknown role, missing policy, or an
  evaluation error all resolve to DENY.
"""

from __future__ import annotations

from .models import (
    AgentSpec,
    Decision,
    Permission,
    Policy,
    PolicyDecision,
    Risk,
    Role,
    Task,
)

# Permissions where an ALLOW decision gets escalated to ASK on HIGH/CRITICAL work.
SENSITIVE_PERMISSIONS: frozenset[Permission] = frozenset(
    {
        Permission.WRITE,
        Permission.EXECUTE,
        Permission.GIT,
        Permission.GITHUB,
        Permission.SECRETS,
        Permission.DATABASE,
        Permission.DEPLOY,
        Permission.PRODUCTION,
    }
)

DEFAULT_DECISIONS: dict[Permission, Decision] = {
    Permission.READ: Decision.ALLOW,
    Permission.WRITE: Decision.ASK,
    Permission.EXECUTE: Decision.ASK,
    Permission.NETWORK: Decision.DENY,
    Permission.GIT: Decision.ASK,
    Permission.GITHUB: Decision.ASK,
    Permission.SECRETS: Decision.DENY,
    Permission.DATABASE: Decision.ASK,
    Permission.DEPLOY: Decision.DENY,
    Permission.PRODUCTION: Decision.DENY,
}

DEFAULT_ROLES: dict[str, Role] = {
    "implementer": Role(
        id="implementer",
        grants=[
            Permission.READ,
            Permission.WRITE,
            Permission.EXECUTE,
            Permission.GIT,
            Permission.GITHUB,
        ],
    ),
    "reviewer": Role(id="reviewer", grants=[Permission.READ, Permission.GITHUB]),
    "security-reviewer": Role(id="security-reviewer", grants=[Permission.READ, Permission.GITHUB]),
}


def default_policy() -> Policy:
    """The built-in deny-by-default policy, used when no policy file exists."""
    return Policy(defaults=DEFAULT_DECISIONS, roles=DEFAULT_ROLES)


class PolicyError(Exception):
    """Raised when a policy file cannot be loaded."""


class PolicyEngine:
    def __init__(self, policy: Policy | None = None) -> None:
        self._policy = policy

    @classmethod
    def with_defaults(cls) -> PolicyEngine:
        return cls(default_policy())

    @classmethod
    def from_file(cls, path: str) -> PolicyEngine:
        """Load a policy from JSON. Raises :class:`PolicyError` on failure."""
        import json

        try:
            with open(path, encoding="utf-8") as fh:
                policy = Policy.model_validate(json.load(fh))
        except Exception as exc:  # noqa: BLE001 — fail loudly to the caller
            raise PolicyError(f"could not load policy from {path!r}: {exc}") from exc
        return cls(policy)

    def evaluate(
        self,
        *,
        agent: AgentSpec | None,
        role_id: str | None,
        permission: Permission,
        resource: str,
        task: Task | None = None,
    ) -> PolicyDecision:
        """Evaluate one permission request. Never raises; resolves to DENY on
        any uncertainty (rule 12)."""

        def denied(reason: str) -> PolicyDecision:
            return PolicyDecision(
                permission=permission, resource=resource, decision=Decision.DENY, reason=reason
            )

        # Fail closed: identity is required.
        if agent is None or not agent.id:
            return denied("unknown agent identity (fail closed)")

        # Fail closed: a policy that could not be loaded denies everything.
        if self._policy is None:
            return denied("policy not loaded (fail closed)")

        try:
            base = self._policy.defaults.get(permission, Decision.DENY)
            reason = f"default policy: {permission.value} -> {base.value}"

            if role_id:
                role = self._policy.roles.get(role_id)
                if role is None:
                    return denied(f"unknown role {role_id!r} (fail closed)")
                if permission in role.denies:
                    base = Decision.DENY
                    reason = f"role {role_id!r} explicitly denies {permission.value}"
                elif permission in role.grants:
                    base = Decision.ALLOW
                    reason = f"role {role_id!r} grants {permission.value}"

            if (
                task is not None
                and task.risk in (Risk.HIGH, Risk.CRITICAL)
                and permission in SENSITIVE_PERMISSIONS
                and base == Decision.ALLOW
            ):
                base = Decision.ASK
                reason = f"{reason}; escalated to ASK: task risk={task.risk.value}"

            return PolicyDecision(
                permission=permission, resource=resource, decision=base, reason=reason
            )
        except Exception as exc:  # noqa: BLE001 — fail closed on any error
            return denied(f"policy evaluation error (fail closed): {exc}")
