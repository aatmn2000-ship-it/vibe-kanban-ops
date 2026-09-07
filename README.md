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

GitHub is the source of truth. Vibe Kanban dispatches work. OpenCode, Codex, and Claude Code each run in an isolated git worktree. Nothing reaches `main` without a pull request, and nothing merges without a review.

Repo: https://github.com/aatmn2000-ship-it/vibe-kanban-ops

## What is here

| Path | Role |
| --- | --- |
| `AGENTS.md` | Binding contract for every agent: hard rules, lanes, branch naming, what "done" means |
| `docs/PIPELINE.md` | Operating procedure, labels, gate semantics, merge order |
| `docs/specs/` | One plan per card: `NNNN-<slug>.md`, format in `docs/specs/README.md` |
| `scripts/pr-gate.mjs` | The gate's rules as a pure, tested module; `agent-pr-gate` calls it |
| `scripts/check-docs.mjs` | Repo self-check: specs complete, labels in sync, links resolve, no secrets |
| `scripts/new-card.mjs` | Card + labels + branch + worktree in one command |
| `scripts/sync-labels.mjs` | Applies `labels.json` to a repo, or reports drift |
| `scripts/install-pipeline.mjs` | Copies the pipeline into a product repo and keeps it honest with `--check` |
| `labels.json` | Single source of truth for the nine pipeline labels |
| `ARENA.md` | Paste-ready kickoff blocks for each lane |

No dependencies. Node 22 built-ins only, so a fresh clone runs everything:

```bash
npm test        # node --test  — gate rules, scripts, label contract
npm run check   # docs + labels + templates + secret scan
npm run verify  # both, plus an install round-trip
```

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

Verified against the npm registry on 2026-09-07: `vibe-kanban@0.1.44`,
`opencode-ai@1.18.29`, `@openai/codex@0.153.4`, `@anthropic-ai/claude-code@2.1.263`.

Point Vibe Kanban at a product clone (`coding`, `whatsapper`, or this repo). Create a card per
GitHub issue — `node scripts/new-card.mjs --executor claude --phase plan --title "..."` prints
the labels, branch, and worktree command. Assign one executor per attempt. Each attempt gets its
own branch and worktree.

Commercial Vibe Kanban hosting is winding down. Run it locally. You still pay the agent vendors
for tokens or subscriptions.

## GitHub rules in this repo

- Agents never push to `main`, never merge their own PR, and never apply `ready-to-merge`.
- Every change lands through a pull request using [`.github/pull_request_template.md`](.github/pull_request_template.md).
- Label the PR with exactly one executor (`agent:opencode`, `agent:codex`, or `agent:claude`) plus `needs-review`.
- [`.github/workflows/agent-pr-gate.yml`](.github/workflows/agent-pr-gate.yml) comments on the PR and fails the `agent-pr-gate` check when the label, template headings, linked card, or secret hygiene is wrong. The rules live in `scripts/pr-gate.mjs`.
- After the review lane posts findings and the human accepts, replace `needs-review` with `ready-to-merge` and merge.

Protect `main` in Settings → Branches:

- Require a pull request
- Require status check `agent-pr-gate`
- Do not allow agents to bypass

## Copy this pipeline onto another repo

```bash
node scripts/install-pipeline.mjs ../coding           # copy the manifest
node scripts/install-pipeline.mjs ../coding --check   # later: has it fallen behind?
node scripts/sync-labels.mjs --repo <owner>/coding --apply
```

Then protect `main` there, per the section above. `install-pipeline.mjs` never overwrites a file
the product repo has localised — read its output, and pass `--force` only when you mean it.

## First wave, and what it proved

The board in this repo is the pipeline's first run, and the run is what the tooling is for:

| Card | Lane | Result |
| --- | --- | --- |
| #1 | human | Stand up the local board; still open, it needs your machine |
| #2 | Claude plan | Spec shipped in PR #5; the card stays open until the merge that completes it |
| #3 | OpenCode implement | PR #6 merged — docs/specs convention, `README.md` + `TEMPLATE.md` |
| #4 | Codex review | Merged without it, which is the bug this wave fixes |
| #7 | OpenCode implement | Gate extracted into a tested module, CI, setup scripts, docs reconciled |

Two lessons came out of that wave and are now enforced rather than remembered: `docs/PIPELINE.md`'s
label colors had drifted from the real labels (`agent:codex` and `phase:review` were the same color),
and PR #6 reached `main` with the review card open. Hence `labels.json` + `check-docs.mjs`, hence
`review-lane-silent` in the gate comment and the `## Review` box in the PR template.

## Issues

Open issues in this repo are the queue. Start with the setup issue, then run Claude on the spec
card, OpenCode on implementation cards, and Codex on review cards.
