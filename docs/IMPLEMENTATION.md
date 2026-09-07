# Implementation plan

- Status: accepted (human-directed curation)
- Date: 2026-09-08
- Author: Arena agent (human-directed) on `arena/01a07da5-vibe-kanban-ops`
- Roadmap: [`docs/ROADMAP.md`](ROADMAP.md) (vision + the 15 non-negotiable rules)
- Audience: implement lanes (OpenCode and later agents), human maintainer
- **V0.1 status: implemented** — see `src/vibe_kanban_ops/`. Verify with
  `pytest -q`, `ruff check .`, `mypy src`, or drive it with the `ops` CLI.

This document turns the curated roadmap into a buildable plan. It is split
into two halves: **how we build it** (§1–§5, §9–§12) and **what GitHub and the
runtime environment require** (§6–§8).

---

## 1. Where the code lives (ADR-0001)

Two sources currently disagree:

- `AGENTS.md` / `docs/PIPELINE.md` say product code lives in a *product repo*
  and `vibe-kanban-ops` holds pipeline conventions only.
- The curated roadmap's module layout (originally plan §36) puts the product
  here, under `core/`, `api/`, `agents/`, …

**Recommendation (needs human sign-off):** make `vibe-kanban-ops` the product
repo for the control plane and keep the pipeline-convention docs
(`AGENTS.md`, `docs/PIPELINE.md`, `.github/*`) where they are. Rationale: this
is already the ops repo, there is no separate product repo, and the product is
*about* the pipeline — splitting them now adds friction with no payoff.
Alternative (equally workable): build in `aatmn2000-ship-it/coding` and keep
only conventions here. Either way, record it as `docs/decisions/0001-*.md`
before V0.1 code.

**Binding constraint either way:** the 15 rules stay non-negotiable, and Git
remains the source of truth for code (Rule 13).

---

## 2. Architecture (target shape)

Three planes, one core engine. Headless-first: CLI and API and CI all drive
the same engine; the dashboard is last.

```
USER ── CLI / API / UI
          │
   ┌──────▼────────────┐
   │  CONTROL PLANE    │  project registry · task registry · policy engine
   │                   │  workflow engine · skill router · agent router
   └──────┬────────────┘
          ▼
   ┌──────────────────┐
   │  EXECUTION PLANE │  scheduler · queue · workers · sandboxes · worktrees
   └──────┬────────────┘
     Codex / Claude / (OpenCode, Gemini, …)   ← adapters, replaceable
          ▼
   ┌──────────────────┐
   │  ASSURANCE PLANE │  tests · security · evaluation · evidence · gates
   └──────┬────────────┘
          ▼
      Git / GitHub / CI
```

Everything important is an event (`*.created`, `*.started`, `*.completed`,
`gate.failed`, `approval.requested`, …) and every run is a `RUN-xxxxxx` record
(Rule 10). All agent↔agent communication is a structured artifact, never
conversation (Rule 6).

---

## 3. Repository layout

```
vibe-kanban-ops/
├── core/            # models (Pydantic), events, policies, interfaces (ports)
├── api/             # FastAPI routers: projects tasks agents roles skills
│                    # workflows runs evaluations gates policies artifacts
├── agents/          # adapters/ (codex claude opencode …), roles/, router/
├── skills/          # registry/ router/ loader/ evaluator/
├── workflows/       # engine/ scheduler/ executor/ recovery/  (wraps a host engine)
├── evaluation/      # criteria/ scenarios/ runners/ scoring/
├── gates/           # build/ tests/ lint/ security/ architecture/ approval/
├── security/        # identity/ permissions/ sandbox/ secrets/ policy/
├── knowledge/       # retrieval/ projects/ decisions/
├── evidence/        # collector/ provenance/ reports/
├── integrations/    # github/ git/ ci/ webhooks/
├── workers/
├── cli/             # `ops` Typer/Click CLI
├── tests/           # unit/ conformance/ integration/ adversarial/
├── docs/            # ROADMAP, IMPLEMENTATION, specs/, decisions/
└── examples/        # sample projects, skills, workflows
```

Interfaces (ports) sit in `core/interfaces/`; every infrastructure dependency
(database, queue, sandbox, Git provider, observability) is behind one, per
Rule 15. No module imports another module's concrete implementation.

---

## 4. Build phases (what "implement" means, concretely)

Each phase ends with its acceptance bar met and evidence committed — an agent
cannot declare a phase done (Rule 5).

### V0.1 — Walking skeleton *(implemented this session)*

Goal: one end-to-end governed run with no real agent or token spent.

- [ ] `core/models/` — project, task, agent, role, run, artifact, gate-result,
      policy schemas (Pydantic). One canonical run/artifact/evidence schema.
- [ ] `core/policies/` — deny-by-default permission evaluator (Rule 4/12):
      unknown → deny; policy error → fail closed.
- [ ] `core/events/` — in-process event bus with typed events.
- [ ] `agents/adapters/` — `AgentAdapter` protocol
      (`start/stream/cancel/status/result/failure/timeout/tool/workspace`) plus
      a `MockAgent`.
- [ ] `workflows/engine/` — wrap the chosen engine (decision §6.1 of the
      roadmap); sequential run of task → adapter → gate → evidence.
- [ ] `gates/` — one `BuildGate`-style stub + `HumanApprovalGate` stub returning
      `{gate, status, severity, evidence}`.
- [ ] `evidence/collector/` — capture command + stdout/stderr + exit code into
      the run record.
- [ ] `cli/` — `ops init`, `ops task create`, `ops workflow run`, `ops run
      status`.
- [ ] `tests/` — unit tests + one end-to-end mock run; a demonstrated
      fail-closed path (denied action does not execute).
- [ ] `docs/decisions/0001-*.md` — ADR-0001.

**Acceptance:** a mock run produces a fully reproducible `RUN-000001` record;
a policy-denied action fails closed with evidence.

### V0.2 — Multi-agent interoperability

- [ ] `agents/adapters/codex` + `claude` (+ `opencode`) implementing the
      protocol via each CLI (`start/stream/cancel/status/…`).
- [ ] `agents/roles/` registry (planner, implementer, tester, reviewer,
      security-reviewer) with per-role permissions.
- [ ] `agents/router/` — deterministic rules-based selection.
- [ ] `tests/conformance/` — the adapter contract suite; every adapter must
      pass it (`start/stream/cancel/status/result/failure/timeout/tool/…`).
- [ ] Structured handoff artifacts between lanes.

**Acceptance:** the same task routed to any adapter yields identical artifact
and evidence shapes; conformance suite N/N green.

### V0.3 — Skills

- [ ] `skills/registry` + `skills/router` — portable SKILL.md + metadata
      (Rule 14), discovery → ranking → minimal set (Rule 7).
- [ ] `skills/loader` — load instructions on demand, not all up front.
- [ ] `skills/security` — per-skill permissions + risk declared and enforced.

**Acceptance:** a task selects the minimal skill set; a high-risk skill is
blocked by policy.

### V0.4 — Verification

- [ ] `evaluation/` — scenario + acceptance criteria, runners, scoring.
- [ ] Full `gates/` set (build, test, lint, security, diff, architecture,
      approval).
- [ ] `workflows/recovery/` — bounded repair loop (`max_repair_attempts`), then
      HUMAN_REQUIRED.

**Acceptance:** a failing task auto-repairs ≤ N times, then escalates with
evidence.

### V0.5 — Security hardening

- [ ] `security/identity`, `security/permissions`, `security/policy` — full
      policy engine with risk tiers (LOW/MEDIUM/HIGH/CRITICAL) and
      policy-driven human approval (Rule 8).
- [ ] `security/sandbox/` — levels 1–3.
- [ ] `security/secrets/` — secret broker issuing scoped, short-lived
      credentials at tool-request time; secrets never enter model context.
- [ ] `security/prompt-injection` — repository content can never override
      platform policy.
- [ ] `tests/adversarial/` — prompt injection, exfiltration, destructive-command
      scenarios run in-sandbox.

**Acceptance:** the adversarial suite passes in a sandbox; no secret reaches
model context.

### V0.6 — GitHub / CI integration

- [ ] `integrations/github/` — App auth, webhooks, Checks API, PR review.
- [ ] `integrations/webhooks/` — ingest `pull_request`, `check_run`,
      `issue_comment`, `push`, `workflow_run`, `installation*` (see §6.4).
- [ ] `integrations/ci/` — gates surfaced as commit statuses / check runs.
- [ ] PR-triggered workflow; automated PR review (code/security/test/
      architecture/dependency reviewers, aggregated).
- [ ] Dog-food: the OPS repo's own PRs run through OPS gates.

**Acceptance:** an OPS PR is gated end-to-end by OPS itself.

### V0.7 — Observability

- [ ] OpenTelemetry traces + structured JSON logs (Rule 10).
- [ ] Run history, cost tracking, agent analytics computed from real runs only.
- [ ] Dashboard (last) over the same API.

**Acceptance:** any run answers the six questions from ROADMAP §1 in one
screen.

---

## 5. Technology stack & dependencies

Adopted from the curated plan, trimmed to what each phase actually needs.
**Everything below sits behind an interface and is replaceable (Rule 15).**

| Layer | Choice | Why |
| --- | --- | --- |
| Language | Python 3.12+ | per curated plan §35/§37 |
| API | FastAPI | async, typed, Pydantic-native |
| Schema/validation | Pydantic v2 | one source of truth for run/artifact/evidence models |
| ORM/migrations | SQLAlchemy 2 + Alembic | schema versioning for the run store |
| Database | PostgreSQL | registry + runs + events (store references, not source trees) |
| Workflow engine | **host engine, TBD** (Temporal / Prefect / Celery) | integrate, do not build |
| Queue | engine-provided; Redis **only if** the engine needs it | keep abstract |
| Agent execution | provider CLIs via adapters (subprocess) | Rule 1/2/3 |
| Sandbox | Docker SDK (levels 1–3) | containment before execution |
| Git | Git CLI + GitHub REST/GraphQL client (`PyGithub` or `gidgethub`) | Rule 13 |
| Secrets | secret-manager adapter (env / Vault / cloud SM) + OIDC where available | Rule 4/10 |
| Observability | OpenTelemetry + structured JSON logging | Rule 10 |
| Testing | pytest, pytest-asyncio, coverage | Rule 5 evidence |
| Lint/type | ruff + mypy | kept in CI from V0.1 |
| Packaging | uv + `pyproject.toml` | reproducible envs |
| CI | GitHub Actions | dog-food on self |

**Runtime dependencies** (the deliberately short list): `fastapi`, `uvicorn`,
`pydantic`, `sqlalchemy`, `alembic`, `docker`, `gitpython` (or subprocess git),
a GitHub client, `opentelemetry-*`, `structlog`, `typer`, `rich`. Dev/test:
`pytest`, `pytest-asyncio`, `ruff`, `mypy`, `coverage`. Do not add a dependency
unless a real capability requires it.

---

## 6. GitHub integration requirements

### 6.1 Authentication model

| Credential | Role | Notes |
| --- | --- | --- |
| **GitHub App** | production, per-installation | preferred: granular permissions, 1-hour installation tokens, per-repo install scope, audit trail, survives the user leaving the org [1](https://looksgoodtomeow.in/glossary/github-app-permissions) |
| Fine-grained PAT | local dev + bootstrapping | per-repo, mandatory expiry; `metadata: read` is mandatory and auto-added [2](https://github.com/orgs/community/discussions/133558) |
| `GITHUB_TOKEN` | inside our own Actions | scoped per-job via `permissions:`; ~1,000 req/hr, lower than a PAT [3](https://www.docuwriter.ai/posts/github-rate-limit) |
| OAuth App | dashboard login only | broad scopes; not for the agent pipeline |

OPS itself must also **issue** fine-grained, scoped credentials to the agents
it runs (the secret broker), so an agent's token is never broader than its
policy allows (Rule 4).

### 6.2 Required repository permissions (least privilege)

For the agent-pipeline App, request **only** what the features need
[1](https://looksgoodtomeow.in/glossary/github-app-permissions):

| Permission | Level | Needed for |
| --- | --- | --- |
| Metadata | read | mandatory on every App; repo name/visibility |
| Contents | read (write only for the rare "commit back" path) | read diff, fetch code, create branches when authorized |
| Pull requests | read + write | create/update PRs, post review comments |
| Checks | read + write | write Check Runs that branch protection can gate on |
| Commit statuses | read + write | surface gate results as statuses |
| Issues | read | read task/issue cards and comments |
| Actions | read | read CI status; trigger workflows |
| Administration | read | read branch protection / required checks (write only if OPS configures protection) |
| Secrets | **none by default** | secret broker issues its own scoped creds; never read repo secrets broadly |

A PR-review lane needs roughly
`contents: read, pull-requests: write, checks: write, metadata: read` and
nothing else [1](https://looksgoodtomeow.in/glossary/github-app-permissions).
Fine-grained PAT equivalents for bootstrapping:
`metadata: read` (mandatory), `contents: read`, `pull-requests: read+write`,
`checks: read+write`, `actions: read`, `administration: read`
[4](https://github.com/cli/cli/issues/9403). Note: even with
`pull-requests: write`, some flows (e.g. `gh pr create`) also need
`contents: read` or they fail on the GraphQL default-branch lookup
[4](https://github.com/cli/cli/issues/9403).

### 6.3 Webhook subscriptions

Subscribe only to what we act on: `pull_request`, `push`, `issue_comment`,
`check_run`, `workflow_run`, `installation`, `installation_repositories`,
`status` [1](https://looksgoodtomeow.in/glossary/github-app-permissions).
Verify payloads with the App webhook secret; treat webhook bodies as untrusted
input (Rule 12: fail closed on validation errors).

### 6.4 Checks & statuses

- Gates are reported as **check runs** (REST `POST /repos/{o}/{r}/check-runs`)
  or commit statuses; branch protection gates on them.
- Use the `checks` and `pull-requests` permissions above; a check run named
  `agent-pr-gate` already exists in this repo and is the pattern to generalize.

### 6.5 Actions configuration for this repo

- Every workflow sets `permissions:` to the minimum (default `contents: read`,
  `pull-requests: write` only where a step comments) — never `write-all`
  [5](https://platformsecurity.com/blog/github-actions-secrets).
- Org hardening: restrict PAT lifetimes (≤90 days), require approval for
  fine-grained PATs, enable secret scanning + push protection, require
  approval for first-time fork contributors
  [5](https://platformsecurity.com/blog/github-actions-secrets).
- Use **OIDC** (`id-token: write` per job) for cloud/secret-manager access
  instead of long-lived static credentials
  [6](https://developer.hashicorp.com/well-architected-framework/secure-systems/secure-applications/ci-cd-secrets/github-actions).
- Hosted runners satisfy CPU/memory needs for build/test; sandboxed agent runs
  use Docker containers, not the Actions VM. Self-hosted runners need ≥2 GB
  RAM / 14 GB disk / Ubuntu 20.04–24.04
  [7](https://oneuptime.com/blog/post/2026-01-07-ubuntu-github-actions-runner/view).

### 6.6 Branch protection & merge safety

- Require the `agent-pr-gate` (and, later, OPS gates) as required status
  checks on `main`; do not allow agents to bypass.
- Human approval merges (Rule 8); agents never merge their own PRs.

### 6.7 Rate limits — plan for them

| Context | Limit | Consequence for OPS |
| --- | --- | --- |
| Unauthenticated REST | 60/hr/IP [8](https://dev.to/mehmetakar/api-rate-limit-exceeded-github-how-to-fix-4h6n) | never call unauthenticated |
| Authenticated PAT / App token | 5,000/hr [8](https://dev.to/mehmetakar/api-rate-limit-exceeded-github-how-to-fix-4h6n) | cache + conditional (ETag) requests |
| `GITHUB_TOKEN` in Actions | ~1,000/hr [3](https://www.docuwriter.ai/posts/github-rate-limit) | use a GitHub App installation token for heavy bot work, not `GITHUB_TOKEN` |
| App installation token | 5,000 + 50/repo >20 + 50/user >20, cap 12,500 (15,000 on Enterprise Cloud) [3](https://www.docuwriter.ai/posts/github-rate-limit) | scales with install; our primary production token |
| GraphQL | 5,000 points/hr [9](https://github.blog/developer-skills/github/exploring-github-cli-how-to-interact-with-githubs-graphql-api-endpoint/) | use GraphQL for multi-resource reads |

Mitigations: event-driven (webhooks, not polling), coalesce bursts, respect
`X-RateLimit-Remaining`/`X-RateLimit-Reset`, exponential backoff on 429, and
cache what doesn't change [8](https://dev.to/mehmetakar/api-rate-limit-exceeded-github-how-to-fix-4h6n).

### 6.8 GitHub compatibility checklist (summary)

- GitHub App (per-installation) for the agent pipeline; OAuth only for the
  dashboard; fine-grained PAT for dev bootstrapping.
- Least-privilege permission set from §6.2; `metadata: read` is mandatory.
- Webhook secret verification + fail-closed on malformed payloads.
- Gates as check runs/statuses; branch protection on `main`.
- `permissions:`-scoped Actions, OIDC over static secrets, no `write-all`.
- All API calls authenticated; respect primary and secondary rate limits.

---

## 7. System requirements

### Development

- Python 3.12+, `uv` (or pip) with `pyproject.toml`.
- Git 2.40+; `gh` CLI (optional, for debugging).
- Docker Engine 24.0+ (sandbox levels 2–3) — BuildKit on
  [10](https://markaicode.com/integrate/github-actions-with-docker/).
- A running PostgreSQL 15+ for local integration tests.

### Runtime (V0.1–V0.7, single-node)

- API/worker host: Linux, 2 vCPU / 4 GB RAM minimum.
- PostgreSQL 15+ for the control/assurance state; the queue is the workflow
  engine's concern (Redis only if the chosen engine requires it).
- Docker for sandboxed agent execution.
- Outbound HTTPS to `api.github.com` and the configured agent/LLM providers;
  inbound webhooks (or GitHub-hosted webhook delivery) for CI integration.

### Scale notes (later, only on demand)

Queue/worker/database scale out is **discarded** from the roadmap (§4 of
ROADMAP) — the interfaces exist, the infrastructure doesn't get built until
real load demands it.

---

## 8. Dependencies at a glance

**Runtime:** fastapi · uvicorn · pydantic · sqlalchemy · alembic · docker ·
gitpython (or subprocess git) · a GitHub REST/GraphQL client (PyGithub or
gidgethub) · opentelemetry-api/sdk · structlog · typer · rich · (workflow
engine client, e.g. temporalio or prefect — TBD).
**Dev/test:** pytest · pytest-asyncio · ruff · mypy · coverage · httpx
(API tests) · docker-py (integration).
**Infra:** PostgreSQL · Docker · the chosen workflow engine · a
secret-manager adapter (env file locally; Vault/cloud SM/OIDC in CI).

Every entry is replaceable behind an interface (Rule 15); none may hard-code a
provider (Rule 2).

---

## 9. CI for this repo (dog-food)

Start with the existing `agent-pr-gate`; extend as phases land:

1. `agent-pr-gate` (exists) — label + template enforcement.
2. `lint+type` — ruff + mypy (V0.1).
3. `test` — pytest, unit + mock end-to-end (V0.1).
4. `security-scan` — secret scanning, dependency audit, permission-policy
   validation (V0.5+).
5. `ops-self-gate` — the OPS repo's own PRs evaluated by OPS itself (V0.6).

A phase's acceptance bar becomes a CI job; green CI is the evidence, not a
claim (Rule 5).

---

## 10. Definition of done (per phase)

- Phase acceptance items from §4 are implemented **and** their tests pass in CI.
- `git diff --check` clean; no secrets, `.env`, or local Vibe Kanban state.
- The run/evidence record for the acceptance run is attached to the PR.
- PR body uses `.github/pull_request_template.md`; exactly one executor label;
  `agent-pr-gate` green; linked issue (`Fixes #N` / `Refs #N`).
- Handoff artifact (not prose) left for the next lane (Rule 6).

---

## 11. Risks & mitigations

| Risk | Mitigation |
| --- | --- |
| Agent CLIs change and break adapters | conformance suite per adapter (V0.2); pin CLI versions |
| Token cost escalation | per-run `max_cost`/`max_time` limits (Rule 4); cost tracking from V0.1 |
| Insecure agent execution | deny-by-default policy, sandbox, secret broker, fail-closed (Rules 4, 11, 12) |
| Over-broad GitHub permissions | App permission set from §6.2; least privilege; audit in install UI |
| Scope creep back toward discarded features | discarded list in ROADMAP §4 is explicit; new features need a fresh proposal |
| "It worked" claims without proof | Rule 5: gate on evidence records; CI = evidence |

---

## 12. Next actions (sequenced)

1. ~~Human signs ADR-0001 (code location)~~ → recorded as `docs/decisions/0001-code-location.md`;
   confirm P0 adapter set.
2. Pick the workflow engine (roadmap open decision #3).
3. ~~Scaffold V0.1~~ → done (this session).
4. ~~Ship the V0.1 walking skeleton; demonstrate the fail-closed path~~ → done (this session).
5. Proceed through V0.2 → V0.7 as evidence accumulates.
