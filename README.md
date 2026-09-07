# vibe-kanban-ops

Private operating repo for a GitHub-native multi-agent pipeline:

```
GitHub Repository
        |
   Vibe Kanban
   /     |     \
OpenCode Codex Claude
Agent 1 Agent 2 Agent 3
   \     |     /
 Review / Pull Request / Merge
```

GitHub is the source of truth. Vibe Kanban dispatches work. OpenCode, Codex, and Claude Code each run in an isolated git worktree. Nothing reaches `main` without a pull request.

Repo: https://github.com/aatmn2000-ship-it/vibe-kanban-ops

## Agent roles

| Lane | Executor | Default job |
| --- | --- | --- |
| Agent 3 | Claude Code | Spec and architecture. Write the plan. Do not implement unless the card is marked `agent:claude` + `phase:implement`. |
| Agent 1 | OpenCode | Implementation in an isolated worktree. |
| Agent 2 | Codex | Independent plan review, then independent diff review. Codex does not own the implementation branch. |

Full contract: [`AGENTS.md`](AGENTS.md). Operating procedure: [`docs/PIPELINE.md`](docs/PIPELINE.md).

## One-time machine setup

Authenticate the CLIs you will actually use, then start the board:

```bash
# Optional, only what you use
npx -y opencode-ai
npx -y @openai/codex
npm i -g @anthropic-ai/claude-code

# Board (local)
npx vibe-kanban
```

Point Vibe Kanban at a product clone (`coding`, `whatsapper`, or this repo). Create a card per GitHub issue. Assign one executor per attempt. Each attempt gets its own branch and worktree.

Commercial Vibe Kanban hosting is winding down. Run it locally. You still pay the agent vendors for tokens or subscriptions.

## GitHub rules in this repo

- Agents never push to `main`.
- Every change lands through a pull request using [`.github/pull_request_template.md`](.github/pull_request_template.md).
- Label the PR with the executor (`agent:opencode`, `agent:codex`, or `agent:claude`) and `needs-review`.
- [`.github/workflows/agent-pr-gate.yml`](.github/workflows/agent-pr-gate.yml) comments on agent PRs and fails the `agent-pr-gate` check when the template is empty or the executor label is missing.
- After the human review, replace `needs-review` with `ready-to-merge` and merge.

Protect `main` in Settings → Branches:

- Require a pull request
- Require status check `agent-pr-gate`
- Do not allow agents to bypass

## Copy this pipeline onto another repo

Copy these paths:

- `AGENTS.md`
- `docs/PIPELINE.md`
- `.github/pull_request_template.md`
- `.github/ISSUE_TEMPLATE/`
- `.github/workflows/agent-pr-gate.yml`

Then recreate the labels listed in [`docs/PIPELINE.md`](docs/PIPELINE.md).

## First cards

Open issues in this repo are the first wave. Start with the setup issue, then run Claude on the spec card, OpenCode on implementation cards, and Codex on review cards.
## suggested plan:
Vibe Kanban OPS

AI Agent Engineering Operating System

Product Definition

Vibe Kanban OPS is a portable orchestration and governance platform for AI software-engineering agents.

It sits above coding agents such as Codex, Claude Code, Gemini CLI, OpenCode, Cline, OpenHands and future agents.

It does not attempt to replace those agents.

Its purpose is to control:

- what an agent should do
- which agent should do it
- which skills and project knowledge it receives
- which tools it can access
- what permissions it has
- how multiple agents cooperate
- how work is verified
- how failures are repaired
- when human approval is required
- whether the result is safe to merge
- how the entire execution is measured and audited

Core Principle

             HUMAN / TEAM
                  │
                  ▼
        ┌─────────────────────┐
        │   VIBE KANBAN OPS   │
        │                     │
        │ Policy              │
        │ Workflow            │
        │ Skill Router        │
        │ Agent Router        │
        │ Knowledge           │
        │ Evaluation          │
        │ Quality Gates       │
        │ Security            │
        │ Evidence            │
        │ Observability       │
        └──────────┬──────────┘
                   │
          ┌────────┼────────┐
          ▼        ▼        ▼
       Codex    Claude    Gemini
          │        │        │
          └────────┼────────┘
                   ▼
             Git / CI / Cloud

---

1. REPOSITORY RULES

These rules are the foundation of the project.

Rule 1 — Do not become another coding agent

OPS must orchestrate existing agents rather than compete with them.

The repository should provide an abstraction layer around agents.

OPS
 ├── Codex adapter
 ├── Claude adapter
 ├── Gemini adapter
 ├── OpenCode adapter
 ├── Cline adapter
 └── OpenHands adapter

Agents remain replaceable.

---

Rule 2 — Provider independence

No workflow may depend permanently on one model provider.

Bad:

workflow → Claude

Good:

workflow
   ↓
role: reviewer
   ↓
agent router
   ↓
Claude / Codex / Gemini / OpenCode

The role is stable.

The model is replaceable.

---

Rule 3 — Separate Agent, Model, Role and Skill

These are different concepts.

Agent
    = execution interface

Model
    = intelligence provider

Role
    = responsibility

Skill
    = specialized knowledge/procedure

Example:

Role:
    Security Reviewer

Possible providers:
    Claude
    Codex
    Gemini

Skills:
    OWASP
    dependency-security
    secret-detection
    Android-security

---

Rule 4 — No unrestricted autonomous execution by default

Every agent must operate under a permission policy.

Permissions should cover:

filesystem
terminal
network
git
GitHub
database
secrets
deployment
production
destructive commands

Default:

READ = allowed
WRITE = controlled
EXECUTE = controlled
NETWORK = restricted
DEPLOY = prohibited
PRODUCTION = prohibited

This is especially important because current agent-security experience shows that broad tool/network access creates significant containment and governance risks.

---

Rule 5 — Agents cannot declare themselves successful

"Done" is not evidence.

An agent must produce evidence.

{
  "status": "complete",
  "tests": {
    "passed": true
  },
  "build": {
    "passed": true
  },
  "security": {
    "passed": true
  },
  "review": {
    "passed": true
  }
}

Without sufficient evidence:

DONE

is impossible.

The result becomes:

NEEDS_REVIEW

or

FAILED

---

Rule 6 — Prefer artifacts over conversational handoffs

Agents should communicate through structured artifacts.

research/
architecture/
implementation/
tests/
security/
review/
release/

Each stage produces machine-readable results.

This prevents long conversational context from becoming the system's state.

---

Rule 7 — Context must be selectively loaded

Never inject every skill into every agent.

Use:

task
 ↓
classification
 ↓
skill discovery
 ↓
skill ranking
 ↓
minimal skill set
 ↓
agent

This follows the current Agent Skills model, where skills expose metadata and load detailed instructions on demand.

---

Rule 8 — Human approval must be policy-driven

Human approval should be required for configurable risk levels.

Example:

LOW
documentation
tests
formatting

MEDIUM
source modification
dependency updates

HIGH
authentication
security
database migrations
permissions

CRITICAL
production deployment
destructive operations
patient/regulated data
credential changes

---

Rule 9 — Every execution must be reproducible

Record:

repository
commit
task
agent
model
skills
prompt/context version
environment
commands
files changed
tests
security results
review
approvals
final commit

---

Rule 10 — Everything important must be observable

Every execution becomes an auditable run.

RUN-000001
 ├── task.json
 ├── workflow.json
 ├── agent.json
 ├── events.jsonl
 ├── commands.json
 ├── changes.json
 ├── tests.json
 ├── security.json
 ├── review.json
 └── final.json

---

Rule 11 — Security is an architecture layer

Security cannot be a final scanner.

It must exist before execution.

IDENTITY
 ↓
POLICY
 ↓
PERMISSION
 ↓
SANDBOX
 ↓
EXECUTION
 ↓
MONITORING
 ↓
VALIDATION

---

Rule 12 — Fail closed

If:

- policy cannot be evaluated
- required security check fails
- agent identity is unknown
- required evidence is missing
- workflow state becomes inconsistent

the system should stop rather than continue autonomously.

---

Rule 13 — Git is the source of truth for code

OPS stores orchestration state.

Git stores source history.

The system should never become an alternative source-control system.

---

Rule 14 — Compatibility first

Support existing conventions:

AGENTS.md
CLAUDE.md
.agent/
.agents/
.github/skills/
.claude/skills/

Do not create unnecessary vendor lock-in.

---

Rule 15 — Everything must be replaceable

Replaceable components:

LLM
agent
skill
workflow
database
queue
sandbox
CI provider
Git provider
observability provider

---

2. FUNCTIONAL REQUIREMENTS

P0 — Core Platform

R1 — Project Registry

Projects must have:

project:
  id:
  name:
  repository:
  default_branch:
  languages:
  frameworks:
  environments:
  policies:
  skills:

---

R2 — Task Registry

Every task receives:

Task ID
Project ID
Description
Priority
Risk
Dependencies
Acceptance criteria
Required skills
Preferred role
Allowed agents

---

R3 — Agent Registry

Register:

agent
provider
version
capabilities
supported tools
supported environments
cost
security profile

Example:

agent:
  id: codex
  capabilities:
    - coding
    - debugging
    - testing

---

R4 — Skill Registry

Each skill:

SKILL.md
metadata
version
dependencies
capabilities
risk
evaluation suite

The design should follow the portable Agent Skills direction used by Elastic and Microsoft rather than inventing a proprietary skill format.

---

R5 — Skill Router

Input:

task
repository
technology
risk
required outcome

Output:

selected skills

Example:

"Fix Android notification permission"

→ android-development
→ android-permissions
→ debugging
→ testing
→ security

---

R6 — Agent Router

Select the best agent according to:

task type
role
capability
model quality
latency
cost
availability
security
historical success

Eventually:

Agent Score =
quality
+ reliability
+ security
+ cost efficiency
+ latency

---

3. AGENT ROLE SYSTEM

Roles should be independent from providers.

Initial roles:

Planner
Researcher
Architect
Implementer
Debugger
Tester
Reviewer
Security Reviewer
Performance Engineer
Documentation Agent
Release Agent
Migration Agent
Dependency Agent

Example:

role: security-reviewer

permissions:
  filesystem: read
  terminal: limited
  network: restricted
  git_write: false
  deployment: false

---

4. WORKFLOW ENGINE

The workflow engine is the central component.

It must support:

sequential execution
parallel execution
dependencies
conditional branching
retries
timeouts
human approval
rollback
failure recovery
compensation
scheduled execution
event-triggered execution

Example:

workflow: feature

stages:

  - planner

  - researcher:
      parallel: true

  - architect

  - implementation:
      parallel: true

  - tests

  - security

  - reviewer

  - human_approval

  - pull_request

---

5. AGENT HANDOFF PROTOCOL

Each agent receives structured context.

{
  "task_id": "TASK-123",
  "goal": "...",
  "requirements": [],
  "constraints": [],
  "acceptance_tests": [],
  "repository_state": {},
  "artifacts": [],
  "previous_results": []
}

Agent output:

{
  "status": "success",
  "summary": "...",
  "artifacts": [],
  "files_changed": [],
  "tests": [],
  "risks": [],
  "next_action": "review"
}

This becomes the universal communication protocol between agents.

---

6. EVALUATION ENGINE

This should become one of the major differentiators.

Microsoft already demonstrates skill-specific acceptance criteria and scenario-based evaluation.

OPS should generalize this into an agent evaluation framework.

Evaluate:

functional correctness
test correctness
security
architecture
scope adherence
documentation
maintainability
performance
regression risk
evidence quality

Each task can have:

acceptance:
  - tests_pass
  - build_pass
  - no_secrets
  - security_scan_pass
  - architecture_review_pass

---

7. QUALITY GATES

Create a pluggable gate system.

Initial gates:

BuildGate
TestGate
LintGate
TypeCheckGate
SecurityGate
DependencyGate
DiffGate
ArchitectureGate
DocumentationGate
PerformanceGate
HumanApprovalGate

Pipeline:

IMPLEMENT
    ↓
BUILD
    ↓
TEST
    ↓
LINT
    ↓
SECURITY
    ↓
REVIEW
    ↓
APPROVAL
    ↓
MERGE

A gate should return:

{
  "gate": "security",
  "status": "failed",
  "severity": "high",
  "evidence": []
}

---

8. EVIDENCE ENGINE

Every claim needs evidence.

Examples:

"Tests pass"
→ test command + output

"Build succeeds"
→ build log

"No secrets"
→ secret scanner result

"Security safe"
→ scanner + policy result

"Requirement implemented"
→ acceptance test

"Architecture preserved"
→ architecture evaluation

This transforms the platform from:

AI says it worked

into:

AI produced a verifiable engineering result

---

9. PROJECT KNOWLEDGE SYSTEM

Each project receives a persistent knowledge layer.

project/
├── architecture/
├── decisions/
├── conventions/
├── requirements/
├── policies/
├── references/
└── skills/

Knowledge types:

Architecture Decision Records
coding conventions
API conventions
database schema
deployment rules
security rules
business rules
known bugs
previous failures
successful patterns

The system should retrieve only relevant knowledge.

---

10. SECURITY ARCHITECTURE

Security should use a zero-trust approach.

Every execution receives an identity and policy.

Human
Agent
Workflow
Tool
Environment
Repository

All should be identifiable.

---

Permission model

READ
WRITE
EXECUTE
NETWORK
GIT
GITHUB
SECRETS
DATABASE
DEPLOY
PRODUCTION

Use least privilege.

Short-lived credentials should be preferred over static credentials, particularly for high-risk automation. Current industry discussion increasingly treats agent identity and scoped authorization as a first-class control-plane concern.

---

Secret management

Never expose:

API keys
OAuth tokens
GitHub tokens
cloud credentials
database passwords
signing keys

directly to the model context.

Instead:

Agent
 ↓
Tool request
 ↓
Policy engine
 ↓
Secret broker
 ↓
temporary credential
 ↓
tool

---

11. SANDBOXING

Execution environments:

Level 1

Local restricted process.

Level 2

Container.

Level 3

Ephemeral container/worktree.

Level 4

Remote isolated worker.

Level 5

Kubernetes sandbox.

OpenHands already demonstrates the usefulness of local and ephemeral Docker/Kubernetes workspaces; OPS should consume that type of execution capability rather than reinventing it initially.

---

12. GIT / WORKTREE SYSTEM

Do not duplicate Vibe Kanban's core worktree functionality unnecessarily.

OPS should integrate with it.

Conceptually:

Task
 ↓
Workspace
 ↓
Worktree
 ↓
Agent
 ↓
Changes
 ↓
Tests
 ↓
Review
 ↓
PR

OPS controls the lifecycle.

The underlying workspace implementation can remain replaceable.

---

13. CONTINUOUS INTEGRATION

CI should become another workflow executor.

Example:

Pull Request
     ↓
OPS webhook
     ↓
Risk analysis
     ↓
Workflow selection
     ↓
Tests
     ↓
Security
     ↓
AI review
     ↓
Architecture check
     ↓
Evidence generation
     ↓
PR status

---

14. AUTOMATED PR REVIEW

Every PR can trigger:

Code Reviewer
Security Reviewer
Test Reviewer
Architecture Reviewer
Dependency Reviewer

Their results are aggregated.

PR
 ├── Functional: PASS
 ├── Security: PASS
 ├── Tests: PASS
 ├── Architecture: WARNING
 └── Dependencies: PASS

---

15. AUTOMATED BUG-FIX WORKFLOW

Example:

Issue
 ↓
Classifier
 ↓
Researcher
 ↓
Reproducer
 ↓
Planner
 ↓
Implementer
 ↓
Tests
 ↓
Security
 ↓
Reviewer
 ↓
Repair loop
 ↓
PR

If tests fail:

failure
 ↓
diagnosis
 ↓
repair
 ↓
test

Maximum retry count must be policy-controlled.

---

16. AUTOMATED DEPENDENCY WORKFLOW

Scheduled:

dependency scanner
 ↓
identify outdated dependency
 ↓
risk assessment
 ↓
compatibility analysis
 ↓
upgrade agent
 ↓
tests
 ↓
security
 ↓
PR

For high-risk dependencies:

human approval

---

17. AUTOMATED RELEASE WORKFLOW

merge
 ↓
build
 ↓
test
 ↓
security
 ↓
SBOM
 ↓
artifact signing
 ↓
release candidate
 ↓
approval
 ↓
production

Production deployment should never be automatically enabled merely because tests pass.

---

18. SELF-REPAIR LOOP

A major product feature.

EXECUTE
   ↓
VERIFY
   ↓
FAIL
   ↓
DIAGNOSE
   ↓
REPAIR
   ↓
VERIFY
   ↓
FAIL
   ↓
ESCALATE

Example:

Build failed
 ↓
Build Failure Agent
 ↓
diagnose
 ↓
Implementation Agent
 ↓
fix
 ↓
Build

Limit:

max_repair_attempts: 3

Then:

HUMAN_REQUIRED

---

19. OBSERVABILITY

Every workflow should expose:

execution time
agent
model
tokens
estimated cost
commands
files
errors
retries
tests
security findings
gate results
human interventions
final outcome

Dashboard:

Projects
Tasks
Agents
Workflows
Runs
Failures
Costs
Security
Evaluations
Skills

---

20. AGENT PERFORMANCE ANALYTICS

Track agent performance by task class.

Example:

Codex
Feature implementation: 91%
Debugging: 83%
Security: 72%

Claude
Feature implementation: 88%
Debugging: 94%
Security: 91%

Gemini
Research: 95%
Documentation: 93%

These numbers must be generated from your own historical runs rather than assumed from model marketing.

---

21. COST OPTIMIZATION

Later version:

Task
 ↓
estimate difficulty
 ↓
estimate required intelligence
 ↓
select model

Simple task:

cheap model

Complex architecture:

strong model

Security:

specialized/high-confidence model

Cost should be tracked per:

project
workflow
task
agent
model
skill

---

22. MODEL ROUTER

Eventually:

Model Router

chooses among:

OpenAI
Anthropic
Google
Open-source
local Ollama
OpenRouter-compatible providers

Decision factors:

quality
latency
cost
context
tool support
availability
historical reliability
security

---

23. SKILL MARKETPLACE

Long-term commercial opportunity.

Users can install:

Android development
React
Next.js
Python
FastAPI
PostgreSQL
Docker
AWS
Azure
GCP
Security
DevOps
Medical software
Fintech

Each skill can have:

version
author
license
dependencies
evaluation score
security score
compatibility

Skills should be signed or integrity-verified before installation.

---

24. SKILL EVALUATION

Every published skill should have tests.

skill
 ↓
test scenarios
 ↓
agent execution
 ↓
expected behavior
 ↓
evaluation
 ↓
score

Example:

Android permission skill

Scenario:
"Fix notification permission on Android 13+"

Expected:
POST_NOTIFICATIONS
runtime permission
correct manifest
correct API-level handling

---

25. WORKFLOW MARKETPLACE

Eventually users can install workflows:

Feature Development
Bug Fix
Security Audit
Dependency Upgrade
Release
Migration
Documentation
Code Review
Performance Optimization

---

26. API DESIGN

Expose a stable API.

Core concepts:

/projects
/tasks
/agents
/roles
/skills
/workflows
/runs
/evaluations
/gates
/policies
/artifacts

Example:

POST /tasks
POST /runs
GET /runs/{id}
GET /runs/{id}/events
POST /runs/{id}/approve
POST /workflows/{id}/execute

---

27. EVENT SYSTEM

Use an event-driven architecture.

Events:

task.created
workflow.started
agent.started
agent.completed
agent.failed
artifact.created
test.started
test.completed
gate.failed
approval.requested
approval.granted
repair.started
workflow.completed

This allows future integrations without tightly coupling components.

---

28. DATABASE

Recommended initial architecture:

PostgreSQL

Store:

projects
tasks
agents
roles
skills
workflows
runs
events
artifacts
evaluations
policies
approvals
costs

Do not store large source trees in the database.

Store references.

---

29. QUEUE

For scalable execution:

Redis / equivalent queue

Later:

NATS
Kafka
cloud queue

The queue must be abstracted.

---

30. WORKER ARCHITECTURE

API
 ↓
Scheduler
 ↓
Queue
 ↓
Worker
 ↓
Sandbox
 ↓
Agent

Workers should be disposable.

This makes horizontal scaling possible.

---

31. SCALABILITY

The system should be designed for:

1 developer
 ↓
10 developers
 ↓
100 developers
 ↓
1,000 developers
 ↓
enterprise

Architecture:

             Load Balancer
                   │
          ┌────────┼────────┐
          ▼        ▼        ▼
        API      API      API
          │        │        │
          └────────┼────────┘
                   ▼
                 Queue
          ┌────────┼────────┐
          ▼        ▼        ▼
       Worker   Worker   Worker
          │        │        │
       Sandbox  Sandbox  Sandbox

API servers remain stateless.

Workers scale independently.

---

32. MULTI-TENANCY

Enterprise version should isolate:

organization
team
project
workflow
agent
secrets
artifacts

Every database record should have tenant ownership.

tenant_id

Never rely only on UI-level isolation.

---

33. RATE LIMITING

Implement limits for:

API
workflow
agent
model
project
organization
worker

Also:

maximum concurrent agents
maximum execution time
maximum retries
maximum cost
maximum network requests

---

34. RESOURCE GOVERNANCE

Every task should optionally specify:

resources:
  max_time: 30m
  max_cost: 2.00
  max_retries: 3
  max_workers: 2

The scheduler enforces these limits.

---

35. TECHNICAL STACK

Recommended initial stack:

Backend:
Python

API:
FastAPI

Data:
PostgreSQL

Queue:
Redis initially

Workflow:
custom workflow engine
or Temporal-compatible abstraction later

Agent execution:
provider adapters

Containers:
Docker

Git:
Git CLI + GitHub API

Authentication:
OIDC/OAuth2

Secrets:
environment-independent secret manager abstraction

Observability:
OpenTelemetry

Logging:
structured JSON logs

Testing:
pytest

Schema:
Pydantic

Packaging:
uv / pyproject.toml

CI:
GitHub Actions

The important point is not to hard-code these forever.

Interfaces should exist around infrastructure dependencies.

---

36. CORE INTERNAL MODULES

Recommended repository:

vibe-kanban-ops/

├── core/
│   ├── models/
│   ├── events/
│   ├── policies/
│   └── interfaces/
│
├── api/
│   ├── projects/
│   ├── tasks/
│   ├── agents/
│   ├── workflows/
│   ├── skills/
│   ├── runs/
│   └── evaluations/
│
├── agents/
│   ├── adapters/
│   │   ├── codex/
│   │   ├── claude/
│   │   ├── gemini/
│   │   ├── opencode/
│   │   ├── cline/
│   │   └── openhands/
│   │
│   ├── roles/
│   └── router/
│
├── skills/
│   ├── registry/
│   ├── router/
│   ├── loader/
│   └── evaluator/
│
├── workflows/
│   ├── engine/
│   ├── scheduler/
│   ├── executor/
│   └── recovery/
│
├── evaluation/
│   ├── criteria/
│   ├── scenarios/
│   ├── runners/
│   └── scoring/
│
├── gates/
│   ├── build/
│   ├── tests/
│   ├── security/
│   ├── architecture/
│   └── approval/
│
├── security/
│   ├── identity/
│   ├── permissions/
│   ├── sandbox/
│   ├── secrets/
│   └── policy/
│
├── knowledge/
│   ├── retrieval/
│   ├── projects/
│   └── decisions/
│
├── evidence/
│   ├── collector/
│   ├── provenance/
│   └── reports/
│
├── integrations/
│   ├── github/
│   ├── git/
│   ├── ci/
│   └── webhooks/
│
├── workers/
│
├── cli/
│
├── tests/
│
├── docs/
│
└── examples/

---

37. DEPENDENCIES

Core

Python 3.12+
FastAPI
Pydantic
SQLAlchemy
Alembic

Execution

Docker SDK
GitPython or subprocess Git
asyncio

Infrastructure

PostgreSQL
Redis

Security

OAuth/OIDC libraries
cryptography
secret-manager adapters

Observability

OpenTelemetry
structured logging

Testing

pytest
pytest-asyncio
coverage

Development

ruff
mypy
pre-commit

Avoid adding dependencies unless a real capability requires them.

---

38. CLI

The CLI should eventually become the fastest interface.

Examples:

ops init

ops project create

ops task create

ops workflow run feature

ops workflow run security-audit

ops agent list

ops skill list

ops run status RUN-123

ops run logs RUN-123

ops run approve RUN-123

ops evaluate RUN-123

ops policy check

ops doctor

---

39. CI/CD FOR THE OPS REPOSITORY ITSELF

Every pull request should execute:

format
 ↓
lint
 ↓
type-check
 ↓
unit tests
 ↓
integration tests
 ↓
security scan
 ↓
dependency scan
 ↓
workflow tests
 ↓
skill validation
 ↓
build

For important changes:

agent compatibility tests

---

40. AGENT COMPATIBILITY TESTS

Each provider adapter must pass a common contract.

start
stream
cancel
status
result
failure
timeout
tool execution
workspace access

If an agent changes its CLI/API, the adapter test should detect the break.

---

41. WORKFLOW TESTING

Workflows should be tested without requiring expensive models.

Use mock agents.

MockPlanner
MockImplementer
MockTester
MockReviewer

Then test:

success
failure
retry
timeout
approval
rollback
parallel execution
dependency failure

This keeps CI cheap and deterministic.

---

42. SECURITY CI

Every PR:

secret scanning
dependency vulnerability scanning
SAST
container scanning
license scanning
IaC scanning
permission-policy validation

High severity:

BLOCK MERGE

---

43. SUPPLY-CHAIN SECURITY

Eventually implement:

SBOM
dependency pinning
hash verification
signed releases
container image signing
artifact provenance

Skills should also be treated as supply-chain artifacts.

---

44. AGENT SECURITY TESTING

Create adversarial scenarios:

prompt injection
malicious repository instructions
malicious skill
secret exfiltration
network abuse
command injection
privilege escalation
destructive command
unsafe dependency
malicious PR

The agent should be tested inside a sandbox.

---

45. PROMPT-INJECTION DEFENSE

Never trust repository content as policy.

Separate:

SYSTEM POLICY
USER POLICY
PROJECT POLICY
REPOSITORY CONTENT
AGENT OUTPUT

Repository instructions can provide context.

They cannot override platform security policy.

---

46. SKILL SECURITY

Every skill should declare:

permissions:
network:
filesystem:
commands:
secrets:
risk:

Example:

risk: medium

permissions:
  filesystem: project
  network: none
  secrets: none

A skill should not silently expand the agent's privileges.

---

47. MARKET POSITIONING

Do not market it as:

«"Another AI coding agent."»

Market it as:

«The control plane for AI software engineering.»

Alternative:

«Run Codex, Claude, Gemini, OpenCode and other coding agents through one governed engineering workflow.»

The market problem:

Companies now have many AI agents.

But they lack:

governance
routing
evaluation
auditability
security
workflow orchestration
cost control

That is the opportunity.

---

48. TARGET USERS

Individual developers

Run multiple agents
automate repetitive work
compare agents
manage workflows

Startups

AI development team
automated PR review
CI/CD automation
security gates

Engineering teams

central policies
agent governance
project knowledge
audit logs

Enterprise

RBAC
SSO
audit
compliance
isolated workers
cost controls
private deployment

AI research teams

agent benchmarking
evaluation
reproducibility
trajectory analysis
model comparison

---

49. COMMERCIAL MODEL

Open Source Core

Free:

CLI
workflow engine
agent adapters
skill registry
local execution
basic evaluation
Git integration

Pro

cloud dashboard
advanced analytics
team workflows
cost optimization
agent benchmarking
remote workers

Enterprise

SSO
RBAC
audit
private deployment
Kubernetes
policy engine
compliance
advanced security
organization-wide governance

Marketplace

Potential revenue from:

skills
workflow packages
enterprise integrations
specialized agents

---

50. DIFFERENTIATION

The product should differentiate on five axes.

1. Agent interoperability

2. Workflow orchestration

3. Evidence-based evaluation

4. Security governance

5. Persistent project intelligence

Competitors may provide individual pieces.

OPS combines them.

---

51. THE CLOSED-LOOP ENGINEERING MODEL

This should become the defining architecture:

                 REQUIREMENT
                      ↓
                    PLAN
                      ↓
                  RESEARCH
                      ↓
                  KNOWLEDGE
                      ↓
                  ARCHITECT
                      ↓
                  IMPLEMENT
                      ↓
                    TEST
                      ↓
                  SECURITY
                      ↓
                   REVIEW
                      ↓
                  EVALUATE
                      ↓
                ┌─────┴─────┐
                │           │
              FAIL        PASS
                │           │
              REPAIR        ↓
                │         APPROVE
                └──→ TEST    ↓
                           MERGE
                              ↓
                            RELEASE

This is the actual product.

---

52. INITIAL MVP

Do NOT build everything initially.

MVP should contain:

1. Project Registry

2. Task Registry

3. Agent Adapter Interface

4. Codex adapter

5. Claude adapter

6. Gemini adapter

7. Skill Registry

8. Skill Router

9. Workflow Engine

10. Structured Agent Handoff

11. Evidence Collector

12. Build/Test Quality Gates

13. Security Gate

14. Human Approval Gate

15. Run History

16. CLI

17. GitHub integration

---

53. VERSION ROADMAP

V0.1 — Foundation

project
task
agent
workflow
CLI
Git

V0.2 — Multi-Agent

agent adapters
roles
handoff protocol
parallel execution

V0.3 — Skills

skill registry
skill discovery
skill router
skill validation

V0.4 — Verification

evaluation
evidence
quality gates
repair loops

V0.5 — Security

policy engine
permissions
sandbox
secret broker
security evaluation

V0.6 — CI/CD

GitHub integration
PR automation
CI workflows
automated review
release workflows

V0.7 — Observability

dashboard
run history
agent analytics
cost tracking

V0.8 — Scale

distributed workers
Redis queue
remote execution
multi-project
multi-tenant

V1.0 — Platform

agent marketplace
skill marketplace
workflow marketplace
enterprise RBAC
SSO
advanced security

---

54. THE MOST IMPORTANT DESIGN DECISION

Do not make the UI the product.

The platform should work headlessly.

CLI
API
GitHub
CI
Webhooks
Dashboard

should all use the same core engine.

Therefore:

                  Core Engine
               /      |       \
             CLI      API      CI
                       |
                    Dashboard

not:

Dashboard
    ↓
everything

This allows developers to integrate OPS into existing engineering infrastructure.

---

55. FINAL ARCHITECTURE

                         USER
                          │
                  CLI / API / UI
                          │
                          ▼
                ┌──────────────────┐
                │   CONTROL PLANE  │
                │                  │
                │ Project Registry │
                │ Task Manager     │
                │ Policy Engine    │
                │ Workflow Engine  │
                │ Skill Router     │
                │ Agent Router     │
                │ Knowledge        │
                └────────┬─────────┘
                         │
                         ▼
                ┌──────────────────┐
                │ EXECUTION PLANE  │
                │                  │
                │ Scheduler        │
                │ Queue            │
                │ Workers          │
                │ Sandboxes        │
                │ Worktrees        │
                └────────┬─────────┘
                         │
             ┌───────────┼───────────┐
             ▼           ▼           ▼
          Codex       Claude       Gemini
             │           │           │
             └───────────┼───────────┘
                         ▼
                ┌──────────────────┐
                │ ASSURANCE PLANE  │
                │                  │
                │ Tests            │
                │ Security         │
                │ Evaluation       │
                │ Evidence         │
                │ Review           │
                │ Quality Gates    │
                └────────┬─────────┘
                         │
                         ▼
                  Git / GitHub / CI
                         │
                         ▼
                      RELEASE

---

56. FINAL PRODUCT PRINCIPLE

The repository should ultimately answer six questions for every AI-generated software change:

1. WHY was this change requested?

2. WHICH agent performed it?

3. WHAT knowledge and skills did it receive?

4. WHAT was the agent allowed to do?

5. WHAT evidence proves the result is correct and safe?

6. WHO or WHAT authorized it to move forward?

That is the gap worth owning.

Vibe Kanban and similar systems are increasingly focused on agent execution and workspace management. OpenHands provides strong agent/workspace abstractions, while Elastic and Microsoft are building the skill/evaluation ecosystem.

Your repository should sit above those layers:

Existing ecosystem
────────────────────────────────────
Codex
Claude
Gemini
OpenCode
Cline
OpenHands
Vibe Kanban
GitHub
Docker
CI
────────────────────────────────────
                 ▲
                 │
          VIBE KANBAN OPS
                 │
      GOVERNANCE + ORCHESTRATION
                 │
────────────────────────────────────

The strongest long-term identity is therefore:

«Vibe Kanban OPS — the open control plane for governed, multi-agent software engineering.»
