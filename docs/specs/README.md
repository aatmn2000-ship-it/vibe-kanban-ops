# Specs

One file per plan card. A spec is a plan, not an implementation: it says what
should change and why, and stops before the code. OpenCode implements only what
the spec authorizes.

## Naming

```text
NNNN-<short-slug>.md
```

`NNNN` is the zero-padded GitHub number of the plan card, lowercase `slug` of up to
36 characters. Example: `0002-first-product-change.md` for issue #2. One card, one
spec file, so parallel plan attempts never collide — `scripts/check-docs.mjs` fails
the build if two files claim the same number.

GitHub shares one numbering sequence between issues and pull requests. When a plan
was written on a PR because the executor could not open an issue (a token without
`issues:write`, for example), `NNNN` is that PR number and `Lane:` names the PR.
Name the number that exists, not the one you wanted.

## Front matter

Open every spec with a short block. `check-docs` requires all five keys within the
first lines of the file:

- Status: `proposed` / `accepted` / `superseded`
- Lane: the `agent:*` + `phase:*` labels and the card number
- Target repo: where the change lands
- Date
- Author

## Required sections

Mirrors the Claude plan lane contract in `AGENTS.md`. These seven headings,
verbatim (`check-docs` matches the literal text, so renumber or reword and the build
goes red):

1. `## Problem`
2. `## Non-goals`
3. `## Proposed change (file-level)`
4. `## Risks`
5. `## Rollback`
6. `## Test plan` — a suffix in parentheses is fine, e.g. `## Test plan (for OpenCode to execute on the implementation PR)`
7. `## Handoff to OpenCode`

## How to start

Copy `docs/specs/TEMPLATE.md` and fill in every heading, then run
`node scripts/check-docs.mjs`. `AGENTS.md` stays binding; this file documents the
convention and does not restate lane rules.
