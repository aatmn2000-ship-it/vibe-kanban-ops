# 0007 — Complete the pipeline: tested gate, CI, setup scripts, reconciled docs

- Status: proposed
- Lane: `agent:claude` + `phase:plan` and `agent:opencode` + `phase:implement`, combined
  because this session executed both (see "Handoff to OpenCode" for why). Card: #7 — the
  session token has no `issues:write`, so the tracking issue could not be opened and GitHub
  assigned #7 to this PR. `docs/specs/README.md` covers that case: name the number that exists.
- Target repo: `aatmn2000-ship-it/vibe-kanban-ops`
- Date: 2026-09-07
- Author: Arena agent session `arena/01a07d1c-vibe-kanban-ops`

## Problem

The first wave ran the pipeline and exposed four defects in it:

1. **The gate does not enforce its own contract.** `AGENTS.md` "Done means" requires a linked
   issue and no secrets, and `docs/specs/0002-first-product-change.md` listed the linked-issue
   check as an explicit follow-up. `.github/workflows/agent-pr-gate.yml` checks four headings and
   one label — and its rules are inline `github-script` JavaScript, so nothing tests them and a
   product repo that copies the file copies untestable logic.
2. **The docs and the repo disagree.** `docs/PIPELINE.md` documented `phase:plan` as `d0bfff`,
   `phase:implement` as `a5d8ff`, `phase:review` as `ffd8a8`, `ready-to-merge` as `22c55e`;
   the labels that actually exist are `a78bfa`, `3b82f6`, `f59e0b`, `16a34a`. `agent:codex` and
   `phase:review` are the *same* color (`f59e0b`), so a colored board cannot tell who owns a card
   from where the card is. Nothing in CI can notice, because the table is hand-typed.
3. **A PR reached `main` with the review card open.** PR #6 merged at 18:22Z; issue #4 ("review
   the OpenCode pull request") was still open. Neither the PR template nor the gate makes "the
   review lane has not spoken" visible at merge time, so the process relied on remembering.
4. **`vk/<issue>-<slug>` is unsatisfiable for platform-pinned agents.** Both PR #5 and PR #6 spent
   a paragraph in `## Agent` apologising for using their Arena session branch. A rule that every
   agent must violate is a rule that trains agents to narrate violations instead of following rules.

Consequence: the repo documents a strict pipeline, enforces a fraction of it, and its one piece of
executable logic is untested and unreuseable.

## Non-goals

- No change to lane *ownership*: Claude plans, OpenCode implements, Codex reviews, human merges.
  Hard rules 1–8 of `AGENTS.md` are untouched; rule 9 is added, and the branch rule is widened
  only to permit the branch platforms already pin.
- No product-code changes in `aatmn2000-ship-it/coding`, `whatsapper`, or any other repo. The
  gate is *made* copyable here; applying it there stays a human command.
- No new dependencies, no build step, no `npm install`. Everything is Node 22 built-ins
  (`node:test`, `node:util parseArgs`, `node:fs`), so a clone with no `node_modules` runs all of
  it. Sizes below are the implemented files' line counts, not estimates.
- No renaming the `agent-pr-gate` check, no GitHub App, no bot-identity work, no branch-protection
  changes (Settings is the human's), no Vibe Kanban configuration.
- No labels written to GitHub from this change: the token here cannot mutate labels.
  `scripts/sync-labels.mjs` is the fix; running it is the human's call.

## Proposed change (file-level)

### 1. New: `scripts/pr-gate.mjs` (372 lines)

The gate as a pure module. `evaluate(payload)` returns `{ok, failures[], warnings[],
linkedIssues[], closingIssues[], executor}`; `renderComment()` produces the PR comment, keeping the
`<!-- agent-pr-gate -->` marker so it updates in place. Failures: exactly one known `agent:*`
label; the four template headings; a linked card (`Fixes`/`Refs`/`Closes`/`Resolves` with `#N`,
`owner/repo#N`, or a full issue URL); `main` onto `main`; credential-shaped *paths* (`.env*`,
`*.pem`, `id_*`, `.vibe-kanban/`, `*.worktree/`, `service-account*.json`); credential-shaped
strings on **added** lines only (`ghp_`, `github_pat_`, `AKIA`, `xoxb-`, `sk-`, `AIza`, bearer
tokens, PEM blocks). CLI: `--payload <file|-> --comment <f> --json <f> --markdown`, exit 0/1/2.

Advisory, never failing: branch shape outside `vk/` and `arena/`, branch-number vs linked-card
mismatch, no `APPROVED` review on a non-draft PR to `main`, missing or contradictory `needs-review`
/ `ready-to-merge`. Rationale: a check that can lock a repo out of its own escape hatch gets
switched off; secrets and lane ownership do not get an escape hatch.

### 2. New: `scripts/check-docs.mjs` (469 lines)

Repo self-check, eight rules: required paths exist; `docs/specs/*.md` naming, duplicate card
numbers, five front-matter keys, seven literal headings; `labels.json` well-formed and mirrored by
`docs/PIPELINE.md`; `.github/pull_request_template.md` carries every heading the gate demands
(imported from `pr-gate.mjs`, so the template and the code cannot drift apart); relative markdown
links resolve; the gate workflow keeps its job id and name and calls the module; every script is
documented; hygiene (trailing whitespace, CRLF, tabs in YAML, final newline) and a secret scan of
tracked text files reusing the gate's patterns. Also `PIPELINE_MANIFEST`, the single list of paths
a product repo needs. Flags: `--root --json --quiet --emit-label-table --write-label-table`.

### 3. New: `scripts/sync-labels.mjs`, `scripts/new-card.mjs`, `scripts/install-pipeline.mjs`

- `sync-labels.mjs` reads `labels.json`, diffs against a repo through `gh api`, and with `--apply`
  creates missing labels and patches colors/descriptions (idempotent; case-insensitive hex compare).
  `--emit-table` prints the docs table offline.
- `new-card.mjs` builds the issue body from the template sections, sets `agent:*` + `phase:*` +
  `needs-review`, derives `vk/<issue>-<slug>`, warns on lane contradictions (Codex implementing,
  OpenCode planning, implementing without a spec) per `AGENTS.md`, and prints the worktree command.
  Dry run by default; `--create` opens the issue.
- `install-pipeline.mjs` copies `PIPELINE_MANIFEST` into a product checkout, reports
  create/identical/conflict per file, never overwrites without `--force`, `--check` exits 1 on
  drift, `--selftest` round-trips the install into a temp dir.

### 4. New: `labels.json` (50 lines)

The nine pipeline labels with names, colors, descriptions. Chosen to eliminate the `agent:codex` /
`phase:review` collision and to keep `agent:*` and `phase:*` visually distinct; colors are what
`sync-labels.mjs` will apply to the live repo.

### 5. New: `package.json`

`type: module`, `engines.node >= 22`, no dependencies. Scripts: `test` (`node --test`), `check`,
`verify` (check + test + install round-trip), `gate`, `labels`, `card`, `adopt`.

### 6. Edit: `.github/workflows/agent-pr-gate.yml`

Same trigger, same job id `agent-pr-gate`, same one-comment-per-PR behavior with the marker. Now:
checkout, Node 22, `node --test` (the gate tests its own rules before trusting its verdict),
`github-script` collects labels/body/refs/files/reviews into `/tmp/pr-payload.json`,
`node scripts/pr-gate.mjs` evaluates, comment posted, and a final step fails on
`!ok`. Fetch failures on file lists degrade to a warning rather than a silent pass, and the
truncated scan is reported.

### 7. New: `.github/workflows/ci.yml`

Two matrix steps on push/PR/dispatch: `node --test` and `node scripts/check-docs.mjs`. Zero install.

### 8. Edit: `.github/pull_request_template.md`

`## Issue` gains explicit `Fixes #` / `Refs #` lines; `## Agent` gains the session-branch note;
`## Test evidence` says paste real output; new `## Review` section with the three boxes (executor
label, review findings posted, blockers resolved) so an unreviewed PR is visible in the body, not
just in the label list.

### 9. Edit: `AGENTS.md`, `README.md`, `ARENA.md`, `docs/PIPELINE.md`, `docs/specs/README.md`

- `AGENTS.md`: new hard rule 9 (no merge recommendation while the review lane is silent); spec
  path corrected to `docs/specs/NNNN-<short-slug>.md`; Codex lane gains "if it was already merged,
  review the merge commit and open a follow-up"; branch naming documents the pinned-session
  exception; new `## Gate` section; "Done means" points at what the gate now enforces.
- `docs/PIPELINE.md`: eight-step flow with the scripts inlined; generated label table plus
  `sync-labels`; gate section listing exactly what fails vs warns vs what is not escapable; new
  "Review before merge" section naming PR #6; install/`--check` adoption replacing the hand-copy list.
- `docs/specs/README.md`: numbering rule for a PR-as-card, duplicate-number enforcement, the seven
  headings as literal text, `check-docs` as the tool that says so.
- `README.md`: file map, zero-dependency verification commands, npm versions checked against the
  registry, first-wave table (#1–#4, #7) with the two lessons, scripted adoption.
- `ARENA.md`: kickoff blocks tell each lane which command to run, permit the session branch
  explicitly, add the "already merged" instruction to Codex, add a human merge block, and add
  `new-card.mjs` for card creation.

## Risks

- **A stricter gate blocks real PRs.** Three new hard rules (linked issue, credential paths,
  credential strings) could fail a legitimate change. Mitigation: token patterns are deliberately
  narrow and matched only on added lines; docs-only changes have no linked-issue problem because a
  card always exists; branch and review checks are warnings. Rollback is one commit.
- **The workflow refactor could break the required check mid-migration.** Mitigation: job id and
  `name:` unchanged and asserted by `check-docs`; `node --test` inside the job means the shipped
  logic is verified before it renders a verdict; if `listFiles` is unavailable the gate warns and
  still evaluates the body rather than passing silently.
- **`labels.json` disagrees with the live repo until someone runs `sync-labels --apply`.** Expected
  and reported (`sync-labels --check` exits 1). Nothing in CI consults GitHub.
- **`check-docs` is opinionated** (literal headings, all scripts documented) and could turn into
  noise. Mitigation: every rule maps to a promise already made in `AGENTS.md` or the README; a rule
  with no promise behind it does not get to fail a build.
- **Self-review**: this session wrote the spec, the code, and the review, so lane independence —
  the point of the pipeline — is not proven by it. Mitigated by making every claim machine-checkable
  and by leaving merge to the human; `## Review` stays unchecked on purpose.

## Rollback

`git revert <merge sha>` of this PR, then `node scripts/sync-labels.mjs --repo
aatmn2000-ship-it/vibe-kanban-ops --apply` to restore the previous label colors if they had been
applied. No runtime state, no migrations, no dependencies to uninstall. Two caveats: the live
`main` workflow is read by GitHub at the ref it runs on, so the gate reverts with the revert; and
`## Review` boxes left unchecked on already-merged PRs stay unchecked — they are historical
records, not retroactive blockers.

## Test plan (for OpenCode to execute on the implementation PR)

- [ ] `npm test` — 76 tests across 5 suites pass: 25 gate rules, 20 `check-docs` behaviors on
  injected defects, 9 label contract, 12 card generation, 10 install round-trip. Paste the tail in
  `## Test evidence`.
- [ ] `npm run check` → `check-docs: clean (N files, 2 specs, 9 labels)` and exit 0.
- [ ] `node scripts/check-docs.mjs --root docs/specs` fails on the specs dir alone (proves the
  checker can fail rather than being vacuously green).
- [ ] `node scripts/install-pipeline.mjs --selftest` → `ok` with created == verified == manifest length.
- [ ] `printf ... | node scripts/pr-gate.mjs --payload - --markdown` on a payload with no labels and
  no linked issue → comment body lists both fixes; exit code 1.
- [ ] `node scripts/sync-labels.mjs --repo aatmn2000-ship-it/vibe-kanban-ops` → reports exactly the
  drift the repo currently has (4 color patches) and exits 1. `--apply` is the human's call.
- [ ] On the PR: `agent-pr-gate` comment present, check green; body carries the four headings and a
  `Fixes #`/`Refs #` line; exactly one `agent:*` label; `needs-review` present.
- [ ] `git diff --check` clean; diff adds no `.env`, no key material, no local Vibe Kanban state
  (`node scripts/check-docs.mjs --json` → no `secrets` findings).
- [x] On the PR after opening: `agent-pr-gate` check green **and** the comment posted by the
  workflow itself, byte-identical to the local run apart from the appended `[Run log]` link (which
  only appears in CI, proving `GITHUB_RUN_URL` plumbing reaches the renderer). `ci.yml`'s two matrix
  jobs green. Verified on run `34153273642` after this PR opened — the gate's verdict on its own
  diff is the evidence, so this row is checked by the human-visible artifact, not by the module tests.
- Not tested here: the *failure* path on GitHub. Proving the job turns red needs a second PR from a
  branch this session may not create (one session, one branch), so it is a 30-second human check:
  throwaway PR, no labels, no linked card. Locally the same path is asserted by 8 of the 25 gate
  tests plus the CLI exit-code test. Also untested: branch protection behavior, and
  `new-card.mjs --create` / `sync-labels --apply` / issue comments, which this token cannot perform
  (`issues:write` and repo label writes are unavailable; `pulls:write` is why PR labels and comments work).

## Handoff to OpenCode

This card was planned and implemented by one session, because the wave's content is the pipeline's
own plumbing and no other lane was dispatched. For the next card, the lanes stay separate.

Implemented as specified above: `scripts/pr-gate.mjs`, `scripts/check-docs.mjs`,
`scripts/sync-labels.mjs`, `scripts/new-card.mjs`, `scripts/install-pipeline.mjs`, `labels.json`,
`package.json`, `tests/*.test.mjs`, `.github/workflows/ci.yml`, the refactored
`agent-pr-gate.yml`, and the reconciled docs. Not done, deliberately: no label writes to GitHub, no
branch protection, no merge, no `ready-to-merge` on this PR.

For the human, in order:

1. Read the `agent-pr-gate` comment and `## Test evidence`. If anything in the diff should have been
   reviewed by a second lane, open a `phase:review` card instead of merging.
2. `node scripts/sync-labels.mjs --repo aatmn2000-ship-it/vibe-kanban-ops --apply` to align the
   real labels with `labels.json`.
3. Confirm `agent-pr-gate` is required on `main` (Settings → Branches) and try a deliberately
   broken PR (no label, no linked issue) to watch the gate fail.
4. Merge when satisfied; the `Fixes #2` / `Fixes #4` lines close the stale cards.
5. Adopt it in a product repo with `node scripts/install-pipeline.mjs ../coding`.
