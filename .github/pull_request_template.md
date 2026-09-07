## Summary

<!-- What changed, in one short paragraph. -->

## Issue

<!-- The gate fails a PR that does not link a card. Use one line per card. -->

Fixes #
Refs #

## Agent

- [ ] OpenCode (`agent:opencode`)
- [ ] Codex (`agent:codex`)
- [ ] Claude Code (`agent:claude`)

Workspace / branch:

<!-- If your platform pinned you to a branch other than vk/<issue>-<slug>, say so here. -->

## Test evidence

- Commands run:
- Result:
- What was not tested:

<!-- `npm test` and `npm run check` are the repo's own gates; paste real output, do not
summarise it. Hard rule 6 in AGENTS.md. -->

## Review

- [ ] `agent:<executor>` and `needs-review` labels applied
- [ ] Review lane (`agent:codex` + `phase:review`) posted findings: blocker / should-fix / nit
- [ ] Blockers resolved, or waived in a comment by the human

<!-- A green gate means formatted and uncompromised, not correct. Do not merge this while
the boxes above are empty (AGENTS.md hard rule 9). -->

## Residual risk

<!-- What could still be wrong after merge. -->

## Checklist

- [ ] I did not push to `main`
- [ ] Diff is scoped to the linked issue
- [ ] No secrets in the diff
- [ ] Handoff comment left for the next lane
