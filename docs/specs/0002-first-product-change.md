# 0002 — First product change: spec-file convention for this repo

- Status: proposed
- Lane: `agent:claude` + `phase:plan` (issue #2)
- Target repo: `aatmn2000-ship-it/vibe-kanban-ops` (human override; issue #2
  defaulted to `aatmn2000-ship-it/coding` unless the human named another repo,
  and the human named this ops repo)
- Date: 2026-09-07
- Author: Claude plan lane via Arena agent session
  (`arena/01a07cf3-vibe-kanban-ops`; this session is fixed to that branch and
  cannot create `vk/2-first-product-spec`, so the spec lands from there)

## Problem

The Claude plan lane is required to produce specs at `docs/specs/<issue>.md`
(see `AGENTS.md` — "Produce, in the issue or in `docs/specs/<issue-number>.md`"),
but the convention does not exist yet:

- `docs/` contains only `PIPELINE.md`; there is no `docs/specs/` directory.
- There is no spec template, so every plan card improvises its own structure
  and required sections get dropped or renamed.
- There is no documented naming rule (`NNNN-<slug>.md`) or pointer from the
  pipeline docs to the specs directory.

Consequence: plan → implement handoffs vary in quality, and OpenCode cards
waste time asking for missing sections (risks, rollback, test plan) that
`AGENTS.md` already mandates.

## Non-goals

- No changes to `.github/workflows/agent-pr-gate.yml` behavior. (Follow-up
  candidate, not this change: fail the gate when the PR body lacks a linked
  issue such as `Fixes #N` / `Refs #N`, which `AGENTS.md` "Done means"
  already requires.)
- No changes to `AGENTS.md` lane rules, `ARENA.md`, issue templates, or the
  PR template.
- No product-code changes in `aatmn2000-ship-it/coding` or any other repo.
- No branch-protection changes (the human does that in GitHub Settings).
- No new dependencies, scripts, or executable code of any kind.

## Proposed change (file-level)

Two new files, plus one one-line pointer. All paths relative to the repo root
of `aatmn2000-ship-it/vibe-kanban-ops`. Docs only.

### 1. New: `docs/specs/README.md` (~30–45 lines)

Documents the convention:

- Purpose: one file per plan card; specs are plans, not implementations.
- Naming: `NNNN-<short-slug>.md`, where `NNNN` is the zero-padded GitHub
  issue number (e.g. `0002-first-product-change.md`).
- Required sections, mirroring the `AGENTS.md` Claude lane contract:
  problem, non-goals, file-level proposed change, risks, rollback, test
  plan, explicit handoff to OpenCode.
- Front-matter block at the top: status, lane, target repo, date, author.
- Pointer: start from `docs/specs/TEMPLATE.md`; `AGENTS.md` stays binding
  and is not duplicated here.

### 2. New: `docs/specs/TEMPLATE.md` (~45–65 lines)

Copy-paste skeleton with the front-matter block and every required heading
pre-filled with one-line guidance comments, so a plan card cannot silently
drop a section. Must contain all seven sections: problem, non-goals,
file-level proposed change, risks, rollback, test plan, handoff to OpenCode.

### 3. Edit: `docs/PIPELINE.md` (one line)

In the Flow step 2 ("Claude writes the spec"), append a pointer to the new
convention, e.g.:

```text
2. In Vibe Kanban, create a workspace from that issue. Claude writes the spec
   (format: `docs/specs/README.md`, skeleton: `docs/specs/TEMPLATE.md`).
```

No other edits to `PIPELINE.md`.

## Risks

- Near zero: docs-only change, no runtime code, no workflow behavior change,
  no secrets involved.
- Template drift: if `AGENTS.md` lane rules change later, the template could
  go stale. Mitigation: the template references `AGENTS.md` as binding
  instead of restating rules.
- Parallel plan attempts could conflict. Mitigation: each spec file is named
  after its own issue number, so concurrent cards touch different files.

## Rollback

Revert the merge commit (`git revert <sha>`). Docs-only, no migrations, no
state, no dependent code. Nothing else in the repo reads `docs/specs/` at
build or CI time.

## Test plan (for OpenCode to execute on the implementation PR)

- [ ] `ls docs/specs/` shows `README.md`, `TEMPLATE.md`, and the existing
  `0002-first-product-change.md`.
- [ ] Every required `AGENTS.md` Claude-lane section (problem, non-goals,
  file-level change, risks, rollback, test plan, handoff) appears as a
  heading in `TEMPLATE.md` — attach the section-to-heading mapping in the
  PR as test evidence.
- [ ] Markdown renders correctly on GitHub (headings, fenced code blocks,
  no broken relative links).
- [ ] `agent-pr-gate` is green on the implementation PR (PR body uses
  `.github/pull_request_template.md` headings; exactly one executor label).
- [ ] `git diff --check` clean; `git diff` contains no secrets, no `.env`,
  no local Vibe Kanban state.
- Not tested: no executable code exists to unit-test; gate workflow behavior
  itself is intentionally untouched (see Non-goals).

## Handoff to OpenCode

OpenCode (issue #3, `agent:opencode` + `phase:implement`):

- Implement exactly the two new files plus the one-line `PIPELINE.md`
  pointer described above. Do not improvise extra docs, do not touch the
  workflow, and do not reword `AGENTS.md`.
- Work on your own branch per `AGENTS.md` (`vk/3-implement-spec`).
- Open a PR against `main` with labels `agent:opencode` and `needs-review`,
  using `.github/pull_request_template.md`. Link this spec (`Refs #2` and
  the spec path `docs/specs/0002-first-product-change.md`).
- Leave a handoff comment for Codex: what changed, how to verify (the test
  plan above), what you did not do. Do not merge.
- Acceptance for your PR: the files exist, match this spec section for
  section, render on GitHub, and `agent-pr-gate` is green.
