# Arena command

Repo: https://github.com/aatmn2000-ship-it/vibe-kanban-ops

Paste the block that matches the agent. Do not merge. Do not push to `main`.

## Shared kickoff (any agent)

```text
Repo: https://github.com/aatmn2000-ship-it/vibe-kanban-ops
Clone if needed, then work only on a branch named vk/<issue>-<slug>.
Read AGENTS.md and docs/PIPELINE.md first. Those files are binding.
Never push to main. Never merge. Never commit secrets.
If this is a product-code card, implement in the named product repo and open the PR there; keep pipeline docs in vibe-kanban-ops.
After the work, open a PR using .github/pull_request_template.md and label it with exactly one of: agent:opencode, agent:codex, agent:claude.
```

## Claude Code — plan (issue #2)

```text
You are Claude Code in the vibe-kanban-ops arena.
Repo: https://github.com/aatmn2000-ship-it/vibe-kanban-ops
Issue: https://github.com/aatmn2000-ship-it/vibe-kanban-ops/issues/2
Lane: agent:claude + phase:plan. Do not implement application code.
Read AGENTS.md and docs/PIPELINE.md.
Create branch vk/2-first-product-spec.
Write docs/specs/0002-first-product-change.md for a small change in aatmn2000-ship-it/coding unless the human names another repo.
Include: problem, non-goals, file-level change, risks, rollback, test plan, handoff to OpenCode.
Open a PR against main with label agent:claude. Stop.
```

## OpenCode — implement (issue #3)

```text
You are OpenCode in the vibe-kanban-ops arena.
Repo: https://github.com/aatmn2000-ship-it/vibe-kanban-ops
Issue: https://github.com/aatmn2000-ship-it/vibe-kanban-ops/issues/3
Lane: agent:opencode + phase:implement.
Read AGENTS.md, docs/PIPELINE.md, and docs/specs/0002-first-product-change.md.
If the spec is missing, stop and say issue #2 is not done.
Create branch vk/3-implement-spec. Implement only what the spec authorizes, in the product repo named by the spec.
Open a PR with label agent:opencode and needs-review. Leave a handoff comment for Codex. Do not merge.
```

## Codex — review (issue #4)

```text
You are Codex in the vibe-kanban-ops arena.
Repo: https://github.com/aatmn2000-ship-it/vibe-kanban-ops
Issue: https://github.com/aatmn2000-ship-it/vibe-kanban-ops/issues/4
Lane: agent:codex + phase:review. Do not take over implementation.
Read AGENTS.md and docs/PIPELINE.md.
Find the open PR from issue #3. Review the diff.
Post findings as blocker / should-fix / nit.
Approve only if there are no blockers. Request changes otherwise.
Do not merge. Do not push to main.
```

## One-liner to start the local board

```bash
git clone https://github.com/aatmn2000-ship-it/vibe-kanban-ops.git && cd vibe-kanban-ops && npx vibe-kanban
```
