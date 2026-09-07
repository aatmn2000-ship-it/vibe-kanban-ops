# Arena command

Repo: https://github.com/aatmn2000-ship-it/vibe-kanban-ops

Paste the block that matches the agent. Do not merge. Do not push to `main`.

Every lane runs on the branch Arena pins it to (`arena/<session>-<repo>`). That is legal per
`AGENTS.md` — say so once in the PR body under `## Agent`, never rename or force-push your way
into a `vk/` name.

## Shared kickoff (any agent)

```text
Repo: https://github.com/aatmn2000-ship-it/vibe-kanban-ops
Clone if needed, then work on the branch you were given (vk/<issue>-<slug> if you can create one).
Read AGENTS.md and docs/PIPELINE.md first. Those files are binding.
Never push to main. Never merge. Never commit secrets.
If this is a product-code card, implement in the named product repo and open the PR there; keep pipeline docs in vibe-kanban-ops.
Before opening the PR run: npm run check && npm test — and paste real output into ## Test evidence.
Open a PR using .github/pull_request_template.md and label it with exactly one of: agent:opencode, agent:codex, agent:claude.
```

## Card creation (human or agent)

```bash
node scripts/new-card.mjs --title "Harden the gate" --executor opencode --phase implement --worktree
# add --create to open it; --issue <n> once the number is known, for the branch name
```

## Claude Code — plan (issue #2)

```text
You are Claude Code in the vibe-kanban-ops arena.
Repo: https://github.com/aatmn2000-ship-it/vibe-kanban-ops
Issue: https://github.com/aatmn2000-ship-it/vibe-kanban-ops/issues/2
Lane: agent:claude + phase:plan. Do not implement application code.
Read AGENTS.md and docs/PIPELINE.md.
Create branch vk/2-first-product-spec if you can; otherwise work on your session branch.
Write docs/specs/0002-first-product-change.md for a small change in aatmn2000-ship-it/coding unless the human names another repo.
Use docs/specs/TEMPLATE.md; all seven headings must match literally so node scripts/check-docs.mjs passes.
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
Run npm run check and npm test; put the real output in ## Test evidence.
Open a PR with label agent:opencode and needs-review. Leave a handoff comment for Codex. Do not merge.
```

## Codex — review (issue #4)

```text
You are Codex in the vibe-kanban-ops arena.
Repo: https://github.com/aatmn2000-ship-it/vibe-kanban-ops
Issue: https://github.com/aatmn2000-ship-it/vibe-kanban-ops/issues/4
Lane: agent:codex + phase:review. Do not take over implementation.
Read AGENTS.md and docs/PIPELINE.md.
Find the open PR from issue #3. Review the diff. If it was already merged, review the merge commit and open a follow-up card instead of rewriting history.
Post findings as blocker / should-fix / nit.
Approve only if there are no blockers. Request changes otherwise.
Do not merge. Do not push to main. Do not apply ready-to-merge.
```

## Human — merge

```bash
gh pr view <n> --repo aatmn2000-ship-it/vibe-kanban-ops --json reviews,statusCheckRollup
# gate green + review findings resolved → swap needs-review for ready-to-merge, merge, then:
git worktree remove <dir> && git branch -d vk/<issue>-<slug>
```

## One-liner to start the local board

```bash
git clone https://github.com/aatmn2000-ship-it/vibe-kanban-ops.git && cd vibe-kanban-ops && npm run verify && npx vibe-kanban
```
