# Pipeline

## Flow

1. Create or pick a GitHub issue. Apply `phase:plan` and `agent:claude`.
2. In Vibe Kanban, create a workspace from that issue. Claude writes the spec (format: `docs/specs/README.md`, skeleton: `docs/specs/TEMPLATE.md`).
3. Open an implementation issue or flip the same issue to `phase:implement` + `agent:opencode`.
4. OpenCode works in its own worktree and opens a PR.
5. Label the PR `needs-review` + `agent:codex`. Codex reviews the diff.
6. Human reads the Codex review, replies, and either requests another agent pass or applies `ready-to-merge`.
7. Merge on GitHub. Delete the worktree and the feature branch.

Parallel attempts on the same issue are allowed. Each attempt is a separate workspace and branch. Pick one PR. Close the others.

## Labels

| Label | Color | Meaning |
| --- | --- | --- |
| `agent:opencode` | `22c55e` | OpenCode owns this card |
| `agent:codex` | `f59e0b` | Codex owns this card |
| `agent:claude` | `8b5cf6` | Claude Code owns this card |
| `phase:plan` | `d0bfff` | Spec / architecture |
| `phase:implement` | `a5d8ff` | Build |
| `phase:review` | `ffd8a8` | Review only |
| `needs-review` | `ef4444` | Human or Codex must look |
| `ready-to-merge` | `22c55e` | Gate passed |
| `blocked` | `1e1e1e` | Waiting on a decision or secret |

## Status check

Workflow: `.github/workflows/agent-pr-gate.yml`

The job `agent-pr-gate` fails when:

- the PR has no `agent:*` label, or
- the PR body is missing the required template headings

Require this check on `main`.

## Applying this repo to a product repo

Example against `aatmn2000-ship-it/coding`:

```bash
git clone git@github.com:aatmn2000-ship-it/coding.git
cd coding
# copy AGENTS.md, docs/PIPELINE.md, and the .github paths from vibe-kanban-ops
npx vibe-kanban
```

Keep product code in the product repo. Keep pipeline conventions here, then copy them.
