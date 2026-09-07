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

## Product direction

The product vision and the 15 non-negotiable rules live in
[`docs/ROADMAP.md`](docs/ROADMAP.md). The build plan — phases, tech stack,
GitHub permissions, and requirements — lives in
[`docs/IMPLEMENTATION.md`](docs/IMPLEMENTATION.md). The earlier 56-section
plan was curated: the highest-value, market-aligned features were kept, and
the rest was discarded.

## Walking skeleton (V0.1)

A minimal governed loop is implemented in `src/vibe_kanban_ops/` as the
`ops` CLI: policy → mock agent → quality gates → auditable run record,
deny-by-default and fail-closed.

```bash
pip install -e ".[dev]"          # Python 3.11+
ops init
ops project demo --repository aatmn2000-ship-it/vibe-kanban-ops
ops task proj-000001 "add a hello world function" --risk low
ops workflow run task-000001 --agent mock --role implementer \
  --build-command "python -c \"print('build ok')\""
ops run status RUN-000001

pytest -q && ruff check . && mypy src
```
