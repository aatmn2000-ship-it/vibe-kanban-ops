# Roadmap — curated

- Status: accepted (human-directed curation)
- Scope: selects the features from the earlier 56-section plan that fit the
  project vision and current market demand; respectfully retires the rest.
- Date: 2026-09-08
- Author: Arena agent (human-directed) on `arena/01a07da5-vibe-kanban-ops`
- Replaces: the `## suggested plan:` section formerly appended to `README.md`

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

These 15 rules are binding and unchanged. Every keep/park/supersede decision
below is filtered through them. No feature may violate a rule to reach a
milestone faster.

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
    fails, agent identity is unknown, evidence is missing, or workflow state is
    inconsistent, stop rather than continue.
13. **Git is the source of truth for code.** OPS stores orchestration state;
    Git stores source history. OPS is never an alternative VCS.
14. **Compatibility first.** Support existing conventions (`AGENTS.md`,
    `CLAUDE.md`, `.agent/`, `.agents/`, `.github/skills/`,
    `.claude/skills/`). Do not invent vendor lock-in.
15. **Everything must be replaceable.** LLM, agent, skill, workflow, database,
    queue, sandbox, CI provider, Git provider, observability provider.

---

## 3. How this plan was curated

The earlier 56-section plan was filtered through three lenses:

- **Market demand** (what buyers are actually asking for today): agent
  security and containment, auditability and evidence, cost control, and
  running more than one agent without chaos. These are the wedge.
- **Vision** (what makes this durable): the control plane — governance +
  orchestration + evaluation — not a point tool and not another agent.
- **The 15 rules** (non-negotiable): anything that contradicts them was
  rejected regardless of appeal.

Three dispositions were used. Nothing below is a judgment that an idea was
bad — only that it is not the v0 product.

- **Keep** — highest value, on the roadmap now.
- **Park** — real value, deliberately deferred. Not dead; revisit after
  traction.
- **Supersede** — replaced by a better version of the same intent.

---

## 4. Keep — the curated feature set

### P0 — Trust & security *(the moat; the market's #1 pain)*

The single biggest objection to shipping AI-generated code is "can I trust
what it did and that it didn't touch anything else." This is the
differentiator and the first pillar to build.

- **Policy engine** — deny-by-default permission evaluation before execution
  (Rules 4, 8, 11, 12).
- **Permission model** — READ / WRITE / EXECUTE / NETWORK / GIT / GITHUB /
  SECRETS / DATABASE / DEPLOY / PRODUCTION, least privilege.
- **Secret broker** — temporary, scoped credentials issued at tool-request
  time; secrets never enter model context.
- **Sandboxing** — levels 1–3 (local restricted process, container, ephemeral
  container/worktree). Levels 4–5 are parked (§5).
- **Prompt-injection defense** — repository content is context, never policy;
  platform security policy cannot be overridden (Rule 45).
- **Fail-closed execution** (Rule 12) enforced by the workflow engine.

### P0 — Evidence & evaluation *(auditability; the differentiator that scales)*

Turns "AI says it worked" into "AI produced a verifiable engineering result."

- **Evidence engine** — every claim (tests pass, build passes, no secrets) is
  backed by command + output (Rule 5).
- **Quality gates** — BuildGate, TestGate, LintGate, SecurityGate, DiffGate,
  ArchitectureGate, HumanApprovalGate; pluggable, each returning
  `{gate, status, severity, evidence}`.
- **Evaluation engine** — scenario-based acceptance criteria per task
  (functional correctness, security, scope adherence, evidence quality).
- **Reproducible run record** — one canonical schema (Rule 9/10); see §6.
- **Closed-loop model** — REQUIREMENT → PLAN → … → TEST → SECURITY → REVIEW →
  EVALUATE → FAIL→REPAIR or PASS→APPROVE→MERGE (the actual product loop).

### P0 — Agent interoperability *(Rules 1, 2, 3)*

- **Agent adapter interface + conformance suite** — the keystone contract:
  `start / stream / cancel / status / result / failure / timeout / tool /
  workspace`, tested against mock agents so any provider breaks loudly when it
  changes (§40).
- **Adapters** — Codex and Claude at P0; Gemini/OpenCode at P1. The interface
  is generic, so others join on demand (Rule 15).
- **Roles registry** — provider-independent (planner, implementer, tester,
  reviewer, security-reviewer, …).
- **Agent registry + router** — capabilities, cost, security profile; a
  deterministic rules-based router at first. Quality/latency scoring is
  parked (§5).

### P0 — Task & workflow orchestration

- **Project registry** and **task registry** (id, risk, priority, acceptance
  criteria, required skills, allowed agents).
- **Workflow engine** — sequential, parallel, dependencies, branching,
  retries, timeouts, human-approval, rollback, recovery. **Integrate an
  existing engine; do not write one** (§6).
- **Structured handoff protocol** — machine-readable in/out envelopes between
  agents (Rule 6).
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
- **Cost tracking** per run/task/agent/model — raw accounting first, no
  optimization yet (see §5).

### P1 — Interfaces & integrations

- **CLI first, then API, dashboard last** — headless-first (the most
  important design decision, §54). `ops init`, `ops task create`,
  `ops workflow run`, `ops run status/approve`, `ops policy check`.
- **REST API** over the same core engine (`/projects`, `/tasks`, `/agents`,
  `/roles`, `/skills`, `/workflows`, `/runs`, `/gates`, `/policies`,
  `/artifacts`).
- **GitHub/CI integration** — PR-triggered workflows, automated PR review
  (code/security/test/architecture/dependency reviewers), gates surfaced as
  CI checks. The OPS repo dogs-food the platform on its own PRs.

---

## 5. Park — valuable, deliberately deferred

These are strong ideas that lose to focus right now. They stay on the
backlog and get revisited after the closed loop is trusted in production.

| Idea | Why parked |
| --- | --- |
| Skill / workflow / agent **marketplaces** (§23, §25) | Commercial GTM; requires adoption and trust first. |
| **Model router** + difficulty-based **cost optimization** (§22, §21) | Needs your own historical run data first — per §20, numbers must come from real runs, not model marketing. |
| **Agent performance analytics** dashboard (§20) | Needs accumulated run data; raw events are kept now, scoring later. |
| **Multi-tenancy**, SSO/RBAC (§32) | Enterprise tier; premature for v0. |
| **Scale-out infra** — Redis/NATS/Kafka queue, K8s workers, 1000-dev scaling (§29, §30, §31) | Premature. The queue and worker interfaces stay abstract (Rule 15) so this is additive, not a rewrite. |
| **Rate-limiting quotas / full resource governance** (§33, §34) | Per-run limits (`max_time`, `max_cost`, `max_retries`, `max_workers`) ship now; tenant/organization quotas later. |
| **Supply-chain signing, SBOM, image signing** (§43) | Valuable hardening; P1/late, after the security pillar exists. |
| **Automated dependency & release workflows** (§16, §17) | Compelling, but they automate *changes to code* — ship only after the core governed loop is trusted. |
| **Commercial model / pricing / GTM** (§47, §49) | Belongs in a separate go-to-market doc; the one-line positioning is kept (§1). |
| **Extra adapters** (Cline, OpenHands, …) | The interface is generic (Rule 15); ship 2–3, add the rest on demand. |

---

## 6. Supersede — replaced by a better version of the same intent

| Old idea | Superseded by |
| --- | --- |
| **Custom workflow engine** (§4) | Integrate an existing workflow engine behind an interface. Building one from scratch is the #1 scope trap. |
| **Four duplicate schemas** — handoff (§5), evidence (§8), reproducibility (Rule 9), run (Rule 10) | One canonical, versioned run/artifact/evidence schema. |
| **Vibe Kanban as the substrate** (§12, dispatch) | Vibe Kanban becomes one replaceable integration (its own Rule 15). GitHub Issues + labels + the PR gate are the neutral dispatch layer. |
| **17-item MVP** (§52) | A walking skeleton: one governed vertical slice (see §7, V0.1). |
| **The 56-section plan itself** | This curated document. |
| **Ops-repo-as-product-code conflict** | Resolved by ADR-0001 (see §8). |

---

## 7. Roadmap & cut lines

Each version ships a thin, usable increment with a testable success bar.

**V0.1 — Walking skeleton.** Project registry → task registry → one adapter
(mock + Codex) → one workflow run → one gate → one evidence record → one
status/PR, with deny-by-default policy and fail-closed behavior, via the CLI
and a minimal API.
*Success: an end-to-end governed run on a mock agent, fully reproducible from
its run record, with a demonstrated fail-closed path.*

**V0.2 — Multi-agent.** Codex + Claude (+ OpenCode) adapters; conformance
suite N/N green; roles; structured handoff artifacts between agents.
*Success: the same task routed to any adapter with identical artifacts and
evidence shape.*

**V0.3 — Skills.** Skill registry, discovery, router, validation; selective
context loading.
*Success: a task picks the minimal skill set, and a high-risk skill is
blocked by policy.*

**V0.4 — Verification.** Evaluation engine, quality gates, bounded repair
loop.
*Success: a failing task auto-repairs ≤ N times, then escalates to
HUMAN_REQUIRED with evidence.*

**V0.5 — Security hardening.** Sandbox levels 1–3, secret broker, full policy
engine, adversarial agent tests.
*Success: the adversarial suite (§44) passes in a sandbox; no secret reaches
model context.*

**V0.6 — CI/GitHub.** PR-triggered workflows, automated PR review, gates as
CI checks; OPS repo dog-foods itself.
*Success: an OPS PR is gated end-to-end by OPS itself.*

**V0.7 — Observability.** Dashboard, run history, cost tracking, agent
analytics (from real data).
*Success: any run answers the six questions from §1 in one screen.*

**V0.8+ — Revisit the parked list.** Marketplaces, model router, multi-tenancy,
scale-out — only after real adoption signals, in the order market demand
dictates.

---

## 8. Open decisions

These are blocking and should be resolved as ADRs before V0.1 code.

1. **ADR-0001 — where product code lives.** `AGENTS.md`/`PIPELINE.md` say
   product code lives in a *product repo* and this repo holds pipeline
   conventions; the 56-section plan implied building the product *here*.
   Pick one and record it.
2. **Naming.** The product is named after Vibe Kanban while that product's
   commercial hosting winds down. Confirm or rename before public launch.
3. **Workflow engine choice.** Pick the engine to integrate (Temporal,
   Prefect, Celery, …) and fix the interface.
4. **Second/third adapter.** Confirm Codex + Claude (+ OpenCode) as the P0
   adapter set.

---

## 9. Discard log — the 56 sections, mapped

| # | Section | Disposition |
| --- | --- | --- |
| 1 | Repository rules | **Keep** — moved to §2, non-negotiable |
| 2 | Functional requirements (R1–R6) | **Keep** — registries + routers (router scoring deferred) |
| 3 | Agent role system | **Keep** — provider-independent roles |
| 4 | Workflow engine | **Supersede** — integrate an existing engine |
| 5 | Agent handoff protocol | **Keep** — folded into one canonical schema |
| 6 | Evaluation engine | **Keep** |
| 7 | Quality gates | **Keep** |
| 8 | Evidence engine | **Keep** — folded into one canonical schema |
| 9 | Project knowledge system | **Keep** (P1) |
| 10 | Security architecture | **Keep** (P0) |
| 11 | Sandboxing | **Keep** levels 1–3; 4–5 parked |
| 12 | Git / worktree system | **Keep** — integrate, don't duplicate; Vibe Kanban becomes one integration |
| 13 | Continuous integration | **Keep** — CI as workflow executor; dog-food |
| 14 | Automated PR review | **Keep** |
| 15 | Automated bug-fix workflow | **Keep** — folded into self-repair |
| 16 | Automated dependency workflow | **Park** — after core loop is trusted |
| 17 | Automated release workflow | **Park** — after core loop is trusted |
| 18 | Self-repair loop | **Keep** — policy-bounded |
| 19 | Observability | **Keep** (P1) |
| 20 | Agent performance analytics | **Park** — needs real run data first |
| 21 | Cost optimization | **Park** — needs data; raw cost tracking ships |
| 22 | Model router | **Park** — needs data |
| 23 | Skill marketplace | **Park** — commercial |
| 24 | Skill evaluation | **Keep** — folded into skills pillar |
| 25 | Workflow marketplace | **Park** — commercial |
| 26 | API design | **Keep** (P1, headless-first) |
| 27 | Event system | **Keep** |
| 28 | Database | **Keep** — PostgreSQL |
| 29 | Queue | **Keep interface** — Redis deferred (parked infra) |
| 30 | Worker architecture | **Keep interface** — local worker now, scale-out parked |
| 31 | Scalability | **Park** — premature |
| 32 | Multi-tenancy | **Park** — enterprise |
| 33 | Rate limiting | **Keep** per-run limits; quotas parked |
| 34 | Resource governance | **Keep** per-run limits (`max_time/cost/retries`) |
| 35 | Technical stack | **Keep** — adjusted (integrate engine, abstract queue, secret manager adapter) |
| 36 | Core internal modules | **Keep** — as product-repo layout (see ADR-0001) |
| 37 | Dependencies | **Keep** — trimmed, avoid unnecessary deps |
| 38 | CLI | **Keep** (P1) |
| 39 | CI/CD for the OPS repo itself | **Keep** — dog-food |
| 40 | Agent compatibility tests | **Keep** — the keystone |
| 41 | Workflow testing | **Keep** — mock agents |
| 42 | Security CI | **Keep** (P1) |
| 43 | Supply-chain security | **Park** — P1/late |
| 44 | Agent security testing | **Keep** (P1) |
| 45 | Prompt-injection defense | **Keep** (P0) |
| 46 | Skill security | **Keep** |
| 47 | Market positioning | **Keep** the one-liner (§1); rest → GTM doc |
| 48 | Target users | **Keep** — prioritization context |
| 49 | Commercial model | **Park** — GTM doc |
| 50 | Differentiation | **Keep** — frames pillar priorities |
| 51 | Closed-loop engineering model | **Keep** — the north-star architecture |
| 52 | Initial MVP | **Supersede** — V0.1 walking skeleton |
| 53 | Version roadmap | **Supersede** — §7 |
| 54 | Headless-first decision | **Keep** — promoted to a guiding principle |
| 55 | Final architecture | **Keep** — control/execution/assurance planes |
| 56 | Six-question product principle | **Keep** — §1 |
