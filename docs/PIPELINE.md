# Pipeline

GitHub is the source of truth. Vibe Kanban dispatches. The gate rejects anything
that skips the process. Agents never merge.

## Flow

1. Create the card. `node scripts/new-card.mjs --executor claude --phase plan --title "..."` prints the labels, body, branch, and worktree command; add `--create` to open it. Hand-written cards must carry the same three labels, or use `.github/ISSUE_TEMPLATE/agent-task.yml`.
2. In Vibe Kanban, create a workspace from that issue. Claude writes the spec (format: `docs/specs/README.md`, skeleton: `docs/specs/TEMPLATE.md`). One card, one spec file, named after the card.
3. Open the implementation card, or flip the same one to `phase:implement` + `agent:opencode`. The implement lane stops and asks if no spec exists.
4. OpenCode works in its own worktree and opens a PR from `vk/<issue>-<slug>`, using `.github/pull_request_template.md`.
5. Label the PR `agent:opencode` + `needs-review`. `agent-pr-gate` runs: it fails the PR on a missing executor label, missing template headings, no linked issue, or committed credentials (see below).
6. Codex reviews. Findings land as PR review comments grouped `blocker` / `should-fix` / `nit`. Codex does not take over the branch.
7. The human reads the review, requests another pass or replaces `needs-review` with `ready-to-merge`.
8. **The human merges on GitHub**, then `git worktree remove <dir>` and `git branch -d vk/<issue>-<slug>`. The PR's `Fixes #N` closes the card.

Parallel attempts on the same issue are allowed. Each attempt is a separate
workspace and branch. Pick one PR, close the others.

## Labels

`labels.json` is the source of truth. The table below is its rendering —
`node scripts/check-docs.mjs` fails the build when the two disagree, and
`node scripts/check-docs.mjs --write-label-table` regenerates it.

| Label | Color | Meaning |
| --- | --- | --- |
| `agent:claude` | `8b5cf6` | Claude Code owns this card |
| `agent:codex` | `f59e0b` | Codex owns this card |
| `agent:opencode` | `22c55e` | OpenCode owns this card |
| `phase:plan` | `d0bfff` | Spec and architecture |
| `phase:implement` | `a5d8ff` | Implementation |
| `phase:review` | `ffd8a8` | Independent review only |
| `needs-review` | `ef4444` | Human or Codex must look |
| `ready-to-merge` | `16a34a` | Gate passed, safe to merge |
| `blocked` | `1e1e1e` | Waiting on a decision or secret |

To create or correct them in a repo:

```bash
node scripts/sync-labels.mjs --repo <owner>/<repo>          # report drift, exit 1
node scripts/sync-labels.mjs --repo <owner>/<repo> --apply  # fix it
```

Colors must stay distinct per family: `agent:*` says who owns the card,
`phase:*` says where it is. The first wave shipped `agent:codex` and
`phase:review` as the same `f59e0b`, which made the board unreadable.

## Status check

Workflow: `.github/workflows/agent-pr-gate.yml`, job name `agent-pr-gate` —
do not rename it, branch protection references the check by name.

Rules live in `scripts/pr-gate.mjs` (pure, no network) and are covered by
`tests/pr-gate.test.mjs`. The gate **fails** a PR when:

- there is not exactly one of `agent:opencode` / `agent:codex` / `agent:claude`,
- the body is missing a `## Summary`, `## Issue`, `## Agent`, or `## Test evidence` heading,
- nothing links the card (`Fixes #N`, `Refs #N`, `Closes owner/repo#N`, or a full issue URL),
- head and base are both `main`,
- a changed file is a credential or local-state path (`.env*`, `*.pem`, `id_*`, `.vibe-kanban/`, `*.worktree/`),
- an **added** line contains a credential-shaped string (GitHub, AWS, Slack, Anthropic, Google, OpenAI-style tokens, or a private key block).

The gate **warns**, in the PR comment, and never blocks:

- a branch that is neither `vk/<issue>-<slug>` nor `arena/<session>`,
- a `vk/N-...` branch whose number disagrees with the linked card,
- no `APPROVED` review on a non-draft PR to `main` (the PR #6 failure mode),
- missing `needs-review`, or `needs-review` alongside `ready-to-merge`.

Advisory items are advisory on purpose: a gate that can lock a repo out of its
own escape hatch gets switched off. Secrets and lane ownership are not
escapable. `[skip-gate]` in a title does nothing.

## Review before merge

`agent-pr-gate` passing means the PR is *formatted* and *uncompromised*, not that
it is correct. PR #6 was merged with the review card still open, so issue #4
ended up reviewing a commit instead of a diff. Merge order is therefore:

1. gate green,
2. review lane posts findings (blockers gone),
3. `ready-to-merge` replaces `needs-review`,
4. human merges.

Agents do not perform step 4. If you are an agent reading a merged-but-unreviewed
PR, review the merge commit and open a follow-up card rather than amending history.

## Branches and worktrees

```text
vk/<issue-number>-<short-slug>        # normal case, from new-card.mjs
arena/<session-id>-<repo>             # platform-pinned agents (see AGENTS.md)
```

One worktree per attempt, so two agents on one repo never fight over the index:

```bash
node scripts/new-card.mjs --issue 12 --title "Auth refresh" --executor opencode --phase implement --worktree
git worktree add ../vibe-kanban-ops-worktrees/vk-12-auth-refresh -b vk/12-auth-refresh
```

## Adopting this repo in a product repo

```bash
git clone git@github.com:aatmn2000-ship-it/coding.git
cd ../vibe-kanban-ops && node scripts/install-pipeline.mjs ../coding
cd ../coding && node scripts/sync-labels.mjs --repo aatmn2000-ship-it/coding --apply
```

`install-pipeline.mjs` copies the manifest in `scripts/check-docs.mjs`
(`AGENTS.md`, `labels.json`, `docs/PIPELINE.md`, `docs/specs/`, the scripts, the
issue and PR templates, and the gate workflow), never overwrites a file that
differs, and prints the follow-up list. Re-run it with `--check` before each
review pass to see whether the product repo has fallen behind. Also protect
`main` in Settings → Branches: require a PR, require `agent-pr-gate`, no agent
bypasses. Keep product code in the product repo; keep pipeline conventions here.

## Checks you can run locally

```bash
npm test                     # node --test, zero dependencies, no npm install
npm run check                # docs + labels + templates + secrets contract
npm run verify               # both, plus an install round-trip
npm run gate -- --payload pr.json --markdown   # run the gate on a captured PR
```
