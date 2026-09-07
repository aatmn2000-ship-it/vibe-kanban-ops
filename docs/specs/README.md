# Specs

One file per plan card. A spec is a plan, not an implementation: it says what
should change and why, and stops before the code. OpenCode implements only what
the spec authorizes.

## Naming

```text
NNNN-<short-slug>.md
```

`NNNN` is the zero-padded GitHub issue number of the plan card. Example:
`0002-first-product-change.md` for issue #2. One issue, one spec file, so
parallel plan attempts never collide.

## Front matter

Open every spec with a short block:

- Status: `proposed` / `accepted` / `superseded`
- Lane: the `agent:*` + `phase:*` labels and the issue number
- Target repo: where the change lands
- Date
- Author

## Required sections

Mirrors the Claude plan lane contract in `AGENTS.md`:

1. Problem
2. Non-goals
3. Proposed change (file-level)
4. Risks
5. Rollback
6. Test plan
7. Handoff to OpenCode

## How to start

Copy `docs/specs/TEMPLATE.md` and fill in every heading. `AGENTS.md` stays
binding; this file documents the convention and does not restate lane rules.
