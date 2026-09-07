# Roadmap

- Status: accepted (human-directed curation)
- Scope: the feature set the project will build, and what was discarded.
- Date: 2026-09-08
- Author: Arena agent (human-directed) on `arena/01a07da5-vibe-kanban-ops`
- Implementation: see [`docs/IMPLEMENTATION.md`](IMPLEMENTATION.md)

---

## 1. Vision

**Vibe Kanban OPS is the open control plane for governed, multi-agent software
engineering.** It sits above coding agents — it does not replace them. It
decides what an agent should do, which agent should do it, which skills and
knowledge it receives, what it is allowed to do, how the work is verified and
repaired, when a human must approve, and whether the result is safe to merge —
and it proves all of that with evidence.

The product exists to answer six questions about every AI-generated change:

1. WHY was this change requested?
2. WHICH agent performed it?
3. WHAT knowledge and skills did it receive?
4. WHAT was the agent allowed to do?
5. WHAT evidence proves the result is correct and safe?
6. WHO or WHAT authorized it to move forward?

One-line positioning: *"Run Codex, Claude, Gemini, OpenCode and other coding
agents through one governed engineering workflow."*

---

## 2. Non-negotiable rules

These 15 rules are binding and unchanged. No feature may violate a rule to
reach a milestone faster.

1. **Do not become another coding agent.** OPS orchestrates existing agents
   behind an abstraction layer (adapters). Agents stay replaceable.
2. **Provider independence.** No workflow depends permanently on one provider.
   The role is stable; the model is replaceable.
3. **Separate Agent, Model, Role, Skill.** Agent = execution interface;
   Model = intelligence provider; Role = responsibility; Skill = specialized
   knowledge/procedure.
4. **No unrestricted autonomous execution by default.** Every agent runs under
   a permission policy. Default: READ = allowed, WRITE = controlled,
   EXECUTE = controlled, NETWORK = restricted, DEPLOY = prohibited,
   PRODUCTION = prohibited.
5. **Agents cannot declare themselves successful.** "Done" requires evidence
   (tests, build, security, review). Without it, the result is NEEDS_REVIEW
   or FAILED.
6. **Prefer artifacts over conversational handoffs.** Each stage
   (research, architecture, implementation, tests, security, review, release)
   produces machine-readable results. Conversation is not system state.
7. **Context must be selectively loaded.** task → classification → skill
   discovery → skill ranking → minimal skill set → agent. Never inject every
   skill into every agent.
8. **Human approval must be policy-driven.** Approval is required at
   configurable risk levels (LOW/MEDIUM/HIGH/CRITICAL).
9. **Every execution must be reproducible.** Record repository, commit, task,
   agent, model, skills, prompt/context version, environment, commands, files
   changed, tests, security results, review, approvals, final commit.
10. **Everything important must be observable.** Every execution becomes an
    auditable run (`RUN-xxxxxx`).
11. **Security is an architecture layer**, not a final scanner:
    IDENTITY → POLICY → PERMISSION → SANDBOX → EXECUTION → MONITORING →
    VALIDATION.
12. **Fail closed.** If policy cannot be evaluated, a required security check
    fails, agent identity is unknown, evidence is missing, or workflow state
    is inconsistent, stop rather than continue.
13. **Git is the source of truth for code.** OPS stores orchestration state;
    Git stores source history. OPS is never an alternative VCS.
14. **Compatibility first.** Support existing conventions (`AGENTS.md`,
    `CLAUDE.md`, `.agent/`, `.agents/`, `.github/skills/`,
    `.claude/skills/`). Do not invent vendor lock-in.
15. **Everything must be replaceable.** LLM, agent, skill, workflow, database,
    queue, sandbox, CI provider, Git provider, observability provider.

---

## 3. Curated feature set — what we build

Curated for market demand and vision fit, filtered through the 15 rules.

### P0 — Trust & security *(the moat; the market's #1 pain)*

The biggest objection to shipping AI-generated code is "can I trust what it
did and that it didn't touch anything else."

- **Policy engine** — deny-by-default permission evaluation before execution
  (Rules 4, 8, 11, 12).
- **Permission model** — READ / WRITE / EXECUTE / NETWORK / GIT / GITHUB /
  SECRETS / DATABASE / DEPLOY / PRODUCTION, least privilege.
- **Secret broker** — temporary, scoped credentials issued at tool-request
  time; secrets never enter model context.
- **Sandboxing** — levels 1–3 (local restricted process, container, ephemeral
  container/worktree).
- **Prompt-injection defense** — repository content is context, never policy.
- **Fail-closed execution** (Rule 12) enforced by the workflow engine.

### P0 — Evidence & evaluation *(auditability; the differentiator)*

Turns "AI says it worked" into "AI produced a verifiable engineering result."

- **Evidence engine** — every claim (tests pass, build passes, no secrets) is
  backed by command + output (Rule 5).
- **Quality gates** — BuildGate, TestGate, LintGate, SecurityGate, DiffGate,
  ArchitectureGate, HumanApprovalGate; pluggable, each returning
  `{gate, status, severity, evidence}`.
- **Evaluation engine** — scenario-based acceptance criteria per task.
- **Reproducible run record** — one canonical schema (Rules 9, 10).
- **Closed-loop model** — REQUIREMENT → PLAN → … → TEST → SECURITY → REVIEW →
  EVALUATE → FAIL→REPAIR or PASS→APPROVE→MERGE.

### P0 — Agent interoperability *(Rules 1, 2, 3)*

- **Agent adapter interface + conformance suite** — the keystone contract:
  `start / stream / cancel / status / result / failure / timeout / tool /
  workspace`, tested against mock agents.
- **Adapters** — Codex and Claude at P0; Gemini/OpenCode at P1. Generic
  interface, so others join on demand (Rule 15).
- **Roles registry** — provider-independent (planner, implementer, tester,
  reviewer, security-reviewer, …).
- **Agent registry + router** — capabilities, cost, security profile; a
  deterministic rules-based router at first.

### P0 — Task & workflow orchestration

- **Project registry** and **task registry** (id, risk, priority, acceptance
  criteria, required skills, allowed agents).
- **Workflow engine** — sequential, parallel, dependencies, branching,
  retries, timeouts, human-approval, rollback, recovery. Integrate an
  existing engine; do not write one.
- **Structured handoff protocol** — machine-readable envelopes (Rule 6).
- **Self-repair loop** — bounded by policy (`max_repair_attempts`), ending in
  HUMAN_REQUIRED.

### P1 — Skills & knowledge

- **Skill registry + router** — portable Agent Skills (SKILL.md + metadata,
  Elastic/Microsoft direction, Rule 14); selective loading (Rule 7).
- **Skill security** — each skill declares permissions and risk; a skill never
  silently expands an agent's privileges.
- **Project knowledge** — ADRs, conventions, decisions, known bugs, retrieved
  only when relevant.

### P1 — Observability & cost

- **Runs + event stream** — `RUN-xxxxxx` with task/workflow/agent/events/
  commands/changes/tests/security/review/final artifacts (Rule 10).
- **Structured JSON logs + OpenTelemetry** traces.
- **Cost tracking** per run/task/agent/model — raw accounting first.

### P1 — Interfaces & integrations

- **CLI first, then API, dashboard last** — headless-first.
  `ops init`, `ops task create`, `ops workflow run`, `ops run status/approve`,
  `ops policy check`.
- **REST API** over the same core engine (`/projects`, `/tasks`, `/agents`,
  `/roles`, `/skills`, `/workflows`, `/runs`, `/gates`, `/policies`,
  `/artifacts`).
- **GitHub/CI integration** — PR-triggered workflows, automated PR review,
  gates surfaced as CI checks. The OPS repo dog-foods the platform on its own
  PRs.

---

## 4. Discarded

The remainder of the earlier 56-section plan is **discarded** — not deferred,
not parked. It will not be resourced or roadmap'd; it can only come back via a
fresh, evidence-backed proposal.

Discarded categories:

- Marketplaces (skill / workflow / agent).
- Model router and difficulty-based cost *optimization*.
- Agent performance analytics dashboard.
- Multi-tenancy, SSO, enterprise RBAC.
- Scale-out infrastructure (Redis/NATS/Kafka queue, Kubernetes workers,
  1000-developer scaling).
- Organization-level rate-limit quotas (per-run limits stay).
- Supply-chain signing, SBOM, image signing.
- Automated dependency-upgrade and release workflows.
- Commercial model, pricing, and go-to-market (positioning line is kept).
- Extra adapters beyond the P0/P1 set (the interface stays generic).
- A custom workflow engine (integrate instead).
- The 17-item MVP (replaced by the V0.1 walking skeleton).
- The 56-section plan document itself.

---

## 5. Roadmap & cut lines

Each version ships a thin, usable increment with a testable success bar.
Detailed build tasks live in [`docs/IMPLEMENTATION.md`](IMPLEMENTATION.md).

- **V0.1 — Walking skeleton.** One governed vertical slice: project registry →
  task registry → one adapter (mock + Codex) → one workflow run → one gate →
  one evidence record → one status/PR, deny-by-default and fail-closed.
- **V0.2 — Multi-agent.** Codex + Claude (+ OpenCode) adapters; conformance
  suite green; roles; structured handoff artifacts.
- **V0.3 — Skills.** Registry, discovery, router, validation; selective
  context loading.
- **V0.4 — Verification.** Evaluation engine, quality gates, bounded repair
  loop.
- **V0.5 — Security hardening.** Sandbox levels 1–3, secret broker, full
  policy engine, adversarial agent tests.
- **V0.6 — CI/GitHub.** PR-triggered workflows, automated PR review, gates as
  CI checks; OPS repo dog-foods itself.
- **V0.7 — Observability.** Dashboard, run history, cost tracking, agent
  analytics from real data.

---

## 6. Open decisions

Resolve before V0.1 code (each becomes an ADR).

1. **ADR-0001 — where product code lives.** See
   [`docs/IMPLEMENTATION.md`](IMPLEMENTATION.md) §1 for the recommendation.
2. **Naming.** The product is named after Vibe Kanban while that product's
   commercial hosting winds down. Confirm or rename before public launch.
3. **Workflow engine choice.** Pick the engine to integrate (Temporal,
   Prefect, Celery, …) and fix the interface.
4. **P0 adapter set.** Confirm Codex + Claude (+ OpenCode).
