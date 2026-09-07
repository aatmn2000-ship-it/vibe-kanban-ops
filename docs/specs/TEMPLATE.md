# NNNN — <title>

- Status: proposed
- Lane: `agent:claude` + `phase:plan` (issue #N)
- Target repo: `<owner>/<repo>`
- Date: YYYY-MM-DD
- Author: <agent lane / session or branch>

## Problem

<!-- What is broken or missing today, and the concrete consequence. Evidence
over adjectives: name the files, the workflow, or the handoff that suffers. -->

## Non-goals

<!-- What this change deliberately does not touch, so the implement lane does
not improvise. List follow-up candidates here instead of doing them. -->

## Proposed change (file-level)

<!-- One subsection per file, with the path, whether it is new or edited, and
the rough size. Describe content, not prose intentions. -->

### 1. New: `path/to/file` (~N lines)

<!-- What goes in it. -->

### 2. Edit: `path/to/other-file`

<!-- Exactly which lines or sections change. -->

## Risks

<!-- What could go wrong, plus a mitigation for each. Say "near zero" only when
the change is docs-only with no runtime or CI behavior. -->

## Rollback

<!-- How to undo this after merge: revert the merge commit, migrations to
reverse, state to clean up. Note anything that is not reversible. -->

## Test plan (for OpenCode to execute on the implementation PR)

- [ ] <!-- Command to run and the expected output. -->
- [ ] <!-- Rendering / lint / CI check, e.g. `agent-pr-gate` green. -->
- [ ] <!-- `git diff --check` clean; no secrets, `.env`, or local state. -->
- Not tested: <!-- Be honest. See `AGENTS.md` hard rule 6. -->

## Handoff to OpenCode

<!-- Address the implement card directly. -->

- Implement exactly the files above; do not add extras.
- Branch per `AGENTS.md`: `vk/<issue-number>-<short-slug>`.
- Open a PR against `main` with `agent:opencode` + `needs-review`, using
  `.github/pull_request_template.md`, and link the issue (`Fixes #N` / `Refs #N`).
- Leave a handoff comment for Codex: what changed, how to verify, what you did
  not do. Do not merge.
