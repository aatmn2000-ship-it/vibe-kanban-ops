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

## Lanes

### Claude Code — Agent 3 — plan

Use when the card is labeled `agent:claude` and `phase:plan`.

Produce, in the issue or in `docs/specs/<issue-number>.md`:

- Problem and non-goals
- Proposed change, file-level
- Risks and rollback
- Test plan
- Explicit handoff to OpenCode

Stop after the spec unless the card also has `phase:implement`.

### OpenCode — Agent 1 — implement

Use when the card is labeled `agent:opencode` and `phase:implement`.

- Read the spec issue or spec file first. If it is missing, stop and ask.
- Implement only what the spec authorizes.
- Add or update tests when behavior changes.
- Open a draft PR if the work is incomplete; mark ready when the test plan is executed.
- Leave a short handoff comment for Codex: what changed, how to verify, what you did not do.

### Codex — Agent 2 — review

Use when the card is labeled `agent:codex` and `phase:review`.

- Review the spec before code exists, or the PR diff after code exists.
- Do not rewrite the feature on the implementation branch unless asked to fix a blocking defect.
- File findings as PR review comments, grouped: blocker / should-fix / nit.
- Approve only when blockers are gone. Request changes otherwise.

## Branch naming

```
vk/<issue-number>-<short-slug>
```

Examples: `vk/12-auth-refresh`, `vk/4-spec-agent-gate`.

## Done means

- Linked issue in the PR body (`Fixes #N` or `Refs #N`)
- Executor label on the PR
- `needs-review` until a human (or Codex + human) accepts it
- CI check `agent-pr-gate` green
- No secrets in the diff
