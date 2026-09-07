# Agent contract

This file is binding for every coding agent that touches a repository using this pipeline.

## Hard rules

1. Never push to `main` or any protected branch.
2. Never force-push shared branches.
3. Never merge your own pull request.
4. Work only on the branch created for your Vibe Kanban workspace / issue.
5. One issue, one primary executor. Do not silently switch models mid-card.
6. If you did not run the tests you claim, say so. Do not invent passing CI.
7. Do not commit secrets, `.env` files, API keys, or local Vibe Kanban state.
8. Keep diffs scoped to the issue. No drive-by refactors.
9. Do not merge, recommend a merge, or apply `ready-to-merge` while the review lane has
   not posted findings on the diff. A green gate is formatting and hygiene, not approval.

## Lanes

### Claude Code — Agent 3 — plan

Use when the card is labeled `agent:claude` and `phase:plan`.

Produce, in the issue or in `docs/specs/NNNN-<short-slug>.md` (`NNNN` = zero-padded
card number; format in `docs/specs/README.md`, skeleton `docs/specs/TEMPLATE.md`):

- Problem and non-goals
- Proposed change, file-level
- Risks and rollback
- Test plan
- Explicit handoff to OpenCode

Stop after the spec unless the card also has `phase:implement`. Run
`node scripts/check-docs.mjs` before opening the PR: it fails on a spec that dropped a
required section, which is cheaper than discovering it in review.

### OpenCode — Agent 1 — implement

Use when the card is labeled `agent:opencode` and `phase:implement`.

- Read the spec issue or spec file first. If it is missing, stop and ask.
- Implement only what the spec authorizes.
- Add or update tests when behavior changes.
- Run `npm test` and `npm run check`, and paste their real output into `## Test evidence`.
- Open a draft PR if the work is incomplete; mark ready when the test plan is executed.
- Leave a short handoff comment for Codex: what changed, how to verify, what you did not do.

### Codex — Agent 2 — review

Use when the card is labeled `agent:codex` and `phase:review`.

- Review the spec before code exists, or the PR diff after code exists.
- Do not rewrite the feature on the implementation branch unless asked to fix a blocking defect.
- File findings as PR review comments, grouped: blocker / should-fix / nit.
- Approve only when blockers are gone. Request changes otherwise.
- If the PR was merged before you reviewed it, review the merge commit and open a
  follow-up card. Do not revert on the human's behalf unless asked.

## Branch naming

```
vk/<issue-number>-<short-slug>
```

Examples: `vk/12-auth-refresh`, `vk/4-spec-agent-gate`. `node scripts/new-card.mjs`
prints the branch and worktree command for a card.

Some execution platforms pin an agent to a session branch it cannot rename (Arena uses
`arena/<session-id>-<repo>`). That is allowed: work on the branch you were given, and say
so once in the PR body under `## Agent`. Never imitate the pinned branch name by
force-pushing, and never open a PR from `main`. The gate treats an unrecognized branch
shape as an advisory, never as a failure.

## Gate

`agent-pr-gate` (`.github/workflows/agent-pr-gate.yml`, rules in `scripts/pr-gate.mjs`)
fails a PR with: no single executor label, a missing template heading, no linked card,
`main` onto `main`, or committed credentials. Reproduce it locally:

```bash
node scripts/pr-gate.mjs --payload - <<<"$(cat pr.json)"
```

## Done means

- Linked issue in the PR body (`Fixes #N` or `Refs #N`) — the gate fails without it
- Executor label on the PR (`agent:opencode`, `agent:codex`, or `agent:claude`)
- `needs-review` until a human (or Codex + human) accepts it
- CI check `agent-pr-gate` green, and the review lane's findings addressed or explicitly deferred
- No secrets in the diff — enforced by the gate, so check before you push
