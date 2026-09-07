# ADR-0001 — Where the product code lives

- Status: accepted
- Date: 2026-09-08
- Author: Arena agent (human-directed) on `arena/01a07da5-vibe-kanban-ops`

## Context

`AGENTS.md` and `docs/PIPELINE.md` describe `vibe-kanban-ops` as the repo that
holds *pipeline conventions*, with product code living in a separate product
repo (`aatmn2000-ship-it/coding`). The curated roadmap
(`docs/ROADMAP.md`) and implementation plan (`docs/IMPLEMENTATION.md`)
describe building the control plane itself, with a module layout
(`core/`, `api/`, `agents/`, `gates/`, …).

Two options:

1. **Build here.** `vibe-kanban-ops` becomes the product repo for the control
   plane; pipeline-convention docs stay at the repo root.
2. **Build elsewhere.** Keep `vibe-kanban-ops` conventions-only and build the
   product in `aatmn2000-ship-it/coding` (or another repo).

## Decision

Build the control plane **in `vibe-kanban-ops`**, under `src/vibe_kanban_ops/`
(src layout), with pipeline-convention docs (`AGENTS.md`, `docs/PIPELINE.md`,
`.github/*`) remaining at the repo root.

Rationale:

- This is already the ops repo, and the product *is* the pipeline's
  governance layer — splitting them adds friction with no payoff at V0.x.
- The session (and its branch) are fixed to this repo; implementing here is
  the only path that can be verified in this environment.
- Rules 13 and 15 are unaffected: Git stays the source of truth for code, and
  orchestration state stays out of Git (`.ops/` is gitignored).

## Consequences

- Product code and conventions share one repo; the README's "Copy this
  pipeline onto another repo" section remains valid for downstream repos.
- If the product later needs to live in its own repo, the `src/` layout makes
  the move mechanical.
- `docs/IMPLEMENTATION.md` §1 is superseded by this decision (its
  recommendation is now the accepted outcome).
