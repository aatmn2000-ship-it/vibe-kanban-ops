#!/usr/bin/env node
/**
 * new-card: one command for pipeline steps 1 and 2 of docs/PIPELINE.md.
 *
 * Creating a card by hand means hand-rolling the issue body, remembering both
 * labels, and guessing a branch name. Both merged PRs in this repo's first wave
 * had to explain in the body why they could not use `vk/<issue>-<slug>`; that is
 * what this script is for. It prints (and with --create runs) the exact commands
 * for the card, the branch, and an isolated worktree.
 *
 * Usage:
 *   node scripts/new-card.mjs --executor claude --phase plan --title "..." [options]
 *
 *   --title       card title (required)
 *   --executor    claude | opencode | codex  (required)
 *   --phase       plan | implement | review  (required)
 *   --outcome     what done looks like
 *   --constraints non-goals, files that must not change, secrets
 *   --repo        owner/name to open the card in (default: this repo's remote)
 *   --product-repo owner/name if the change lands elsewhere
 *   --create      run `gh issue create` instead of only printing the plan
 *   --worktree    also print/execute git worktree commands, rooted at --worktree-dir
 *   --worktree-dir parent dir for worktrees (default: ../<repo>-worktrees)
 *
 * Exit codes: 0 ok, 1 gh failed, 2 invalid arguments.
 */

import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';

export const EXECUTORS = {
  claude: { label: 'agent:claude', defaultPhase: 'plan', lane: 'Claude Code' },
  opencode: { label: 'agent:opencode', defaultPhase: 'implement', lane: 'OpenCode' },
  codex: { label: 'agent:codex', defaultPhase: 'review', lane: 'Codex' },
};

export const PHASES = {
  plan: { label: 'phase:plan', doc: true },
  implement: { label: 'phase:implement', doc: true },
  review: { label: 'phase:review', doc: true },
};

/** AGENTS.md lane rules: which executor/phase pairings are legitimate. */
export const LANE_RULES = [
  {
    when: (c) => c.executor === 'claude' && c.phase === 'implement',
    hint: 'Claude plans. Implementing here needs `phase:plan` + `phase:implement` on the same card (AGENTS.md, Claude lane).',
  },
  {
    when: (c) => c.executor === 'codex' && c.phase === 'implement',
    hint: 'Codex reviews and does not own the implementation branch (AGENTS.md, Codex lane). Use --executor opencode or --phase review.',
  },
  {
    when: (c) => c.executor === 'opencode' && c.phase === 'plan',
    hint: 'OpenCode implements from a spec. Plans belong to the Claude lane; either add --phase implement or switch --executor claude.',
  },
  {
    when: (c) => c.executor === 'opencode' && c.phase === 'implement' && !c.hasSpec,
    hint: 'OpenCode must read a spec first (AGENTS.md). Add docs/specs/NNNN-<slug>.md or pass --spec to reference it.',
  },
];

export function slugify(input = '') {
  return String(input)
    .toLowerCase()
    .replace(/\[[a-z]+\]\s*/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36)
    .replace(/-+$/g, '');
}

export function branchName(issueNumber, title) {
  const slug = slugify(title) || 'card';
  return issueNumber ? `vk/${issueNumber}-${slug}` : `vk/<issue>-${slug}`;
}

export function worktreePath(repoDir, branch) {
  return `${repoDir.replace(/\/+$/, '')}-worktrees/${branch.replace(/[\\/]/g, '-')}`;
}

/**
 * @param {{title: string, executor: keyof typeof EXECUTORS, phase: keyof typeof PHASES,
 *   outcome?: string, constraints?: string, spec?: string, productRepo?: string,
 *   hasSpec?: boolean}} card
 * @returns {{title: string, labels: string[], body: string, branch: string, warnings: string[]}}
 */
export function buildCard(card = {}) {
  const warnings = [];
  const executor = EXECUTORS[card.executor];
  const phase = PHASES[card.phase];
  if (!executor) throw new Error(`unknown --executor "${card.executor}" (claude | opencode | codex)`);
  if (!phase) throw new Error(`unknown --phase "${card.phase}" (plan | implement | review)`);

  for (const rule of LANE_RULES) {
    if (rule.when({ ...card })) warnings.push(rule.hint);
  }

  const labels = [executor.label, phase.label, 'needs-review'];
  const branch = branchName(card.issue, card.title);
  const outcome =
    card.outcome && card.outcome.trim()
      ? card.outcome.trim()
      : `${executor.lane} ${card.phase}s this card. Fill in what done looks like before dispatching.`;

  const body = [
    '## Executor',
    '',
    `${executor.lane} (${card.phase})`,
    '',
    '## Phase',
    '',
    card.phase,
    '',
    '## Desired outcome',
    '',
    outcome,
    '',
    '## Constraints',
    '',
    card.constraints && card.constraints.trim()
      ? card.constraints.trim()
      : '- Follow `AGENTS.md`; it is binding.',
    '',
    '## Spec',
    '',
    card.spec ? `\`${card.spec}\`` : card.phase === 'plan' ? 'This card writes the spec at `docs/specs/NNNN-<slug>.md`.' : 'Missing — link it before implementation starts.',
    '',
    '## Product repository',
    '',
    card.productRepo ? `\`${card.productRepo}\`` : 'this repo',
    '',
    '## Pipeline',
    '',
    '```text',
    'labels   ' + labels.join(', '),
    'branch   ' + branch,
    'gate     agent-pr-gate (scripts/pr-gate.mjs)',
    'merge    human, after the review lane posts findings',
    '```',
    '',
  ].join('\n');

  return { title: `[${executor.lane}] ${card.title}`, labels, body, branch, warnings, labelsNeeded: labels };
}

export function buildCommands({ repo, card, create, worktreeDir, branch }) {
  const commands = [];
  const labelArgs = card.labels.map((l) => `--label ${l}`).join(' ');
  commands.push(
    [
      'gh',
      'issue',
      'create',
      '--repo',
      repo,
      '--title',
      JSON.stringify(card.title),
      '--body-file',
      '<body.md>',
      labelArgs,
    ]
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' '),
  );
  if (branch.includes('<issue>')) {
    commands.push('# branch name needs the issue number: re-run with --issue <n> after creating the card');
  } else {
    commands.push(`git switch -c ${branch}`);
    if (worktreeDir) {
      commands.push(`git worktree add ${worktreeDir}/${branch.replace(/[\\/]/g, '-')} -b ${branch}`);
    }
  }
  if (!create) {
    commands.unshift('# dry run — pass --create to open the card');
  }
  return commands;
}

function run(cmdArgs) {
  const result = spawnSync(cmdArgs[0], cmdArgs.slice(1), { encoding: 'utf8', stdio: 'inherit' });
  if (result.error) throw new Error(`${cmdArgs[0]} unavailable: ${result.error.message}`);
  return result.status ?? 1;
}

const HELP = `Usage: node scripts/new-card.mjs --title <t> --executor <claude|opencode|codex> --phase <plan|implement|review> [options]

Run it dry first: it prints the labels, body, branch, and worktree command.
--create opens the issue. --issue <n> fills in the number for the branch name.
`;

export function main(argv = process.argv.slice(2)) {
  const { values } = parseArgs({
    args: argv,
    options: {
      title: { type: 'string' },
      executor: { type: 'string' },
      phase: { type: 'string' },
      outcome: { type: 'string' },
      constraints: { type: 'string' },
      spec: { type: 'string' },
      repo: { type: 'string' },
      'product-repo': { type: 'string' },
      issue: { type: 'string' },
      create: { type: 'boolean', default: false },
      worktree: { type: 'boolean', default: false },
      'worktree-dir': { type: 'string' },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
  if (values.help) {
    process.stdout.write(HELP);
    return 0;
  }
  if (!values.title || !values.executor || !values.phase) {
    process.stderr.write(HELP);
    return 2;
  }
  let card;
  try {
    card = buildCard({
      title: values.title,
      executor: values.executor,
      phase: values.phase,
      outcome: values.outcome,
      constraints: values.constraints,
      spec: values.spec,
      productRepo: values['product-repo'],
      hasSpec: Boolean(values.spec),
      issue: values.issue,
    });
  } catch (err) {
    process.stderr.write(`${err.message}\n`);
    return 2;
  }

  const repo = values.repo || 'aatmn2000-ship-it/vibe-kanban-ops';
  const branch = values.issue ? `vk/${values.issue}-${slugify(values.title)}` : card.branch;
  const worktreeDir = values.worktree ? values['worktree-dir'] || `${repo.split('/')[1] || repo}-worktrees` : '';

  process.stdout.write(`title    ${card.title}\n`);
  process.stdout.write(`labels   ${card.labels.join(' ')}\n`);
  process.stdout.write(`branch   ${branch}\n`);
  if (worktreeDir) process.stdout.write(`worktree ${worktreeDir}/${branch.replace(/[\\/]/g, '-')}\n`);
  for (const warning of card.warnings) process.stdout.write(`warning  ${warning}\n`);
  process.stdout.write('\n--- issue body ---\n' + card.body);

  if (!values.create) {
    process.stdout.write(
      '\n--- next ---\n' +
        buildCommands({ repo, card, create: false, worktreeDir, branch }).join('\n') +
        '\n',
    );
    return 0;
  }

  const args = [
    'issue',
    'create',
    '--repo',
    repo,
    '--title',
    card.title,
    '--body',
    card.body,
  ];
  for (const label of card.labels) args.push('--label', label);
  try {
    return run(['gh', ...args]);
  } catch (err) {
    process.stderr.write(`${err.message}\n`);
    return 1;
  }
}

const invokedDirectly = process.argv[1] && import.meta.url === `file://${process.argv[1]}`;
if (invokedDirectly) process.exitCode = main();
