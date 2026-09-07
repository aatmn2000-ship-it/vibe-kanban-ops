#!/usr/bin/env node
/**
 * check-docs: this repo's own contract, verified.
 *
 * The pipeline is documentation plus one gate. That only works if the docs stay
 * mutually consistent — issue #4 exists because a spec section got dropped in
 * review, and the label colors in docs/PIPELINE.md had already drifted from the
 * labels that actually exist. This script makes drift a CI failure instead of a
 * discovery.
 *
 * Checks (all local, no network):
 *   required      every path the README/PIPELINE promises exists
 *   specs         docs/specs/NNNN-<slug>.md naming, front matter, and the seven
 *                 required AGENTS.md sections; same for TEMPLATE.md
 *   labels        labels.json is well-formed and docs/PIPELINE.md's table mirrors it
 *   template      .github/pull_request_template.md carries the gate's headings
 *   links         relative markdown links resolve
 *   gate          the workflow keeps the job name branch protection depends on
 *   scripts       every script is documented
 *   hygiene       trailing whitespace, tabs, CRLF, missing final newline
 *   secrets       no committed credential-shaped paths or values
 *
 * Usage: node scripts/check-docs.mjs [--root <dir>] [--json] [--emit-label-table]
 * Exit codes: 0 clean, 1 findings, 2 bad usage.
 */

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve as resolvePath } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import {
  REQUIRED_HEADINGS,
  SECRET_FILE_PATTERNS,
  SECRET_VALUE_PATTERNS,
  EXECUTOR_LABELS,
} from './pr-gate.mjs';

export const REPO_ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');

/** Required by AGENTS.md' Claude plan lane; mirrored by docs/specs/README.md. */
export const REQUIRED_SPEC_SECTIONS = [
  '## Problem',
  '## Non-goals',
  '## Proposed change (file-level)',
  '## Risks',
  '## Rollback',
  '## Test plan',
  '## Handoff to OpenCode',
];

export const REQUIRED_SPEC_FRONT_MATTER = ['Status:', 'Lane:', 'Target repo:', 'Date:', 'Author:'];

export const SPEC_NAME_RE = /^(\d{4})-[a-z0-9][a-z0-9-]*\.md$/;

export const REQUIRED_PATHS = [
  'README.md',
  'AGENTS.md',
  'ARENA.md',
  'LICENSE',
  '.gitignore',
  'labels.json',
  'package.json',
  'docs/PIPELINE.md',
  'docs/specs/README.md',
  'docs/specs/TEMPLATE.md',
  'scripts/pr-gate.mjs',
  'scripts/check-docs.mjs',
  'scripts/sync-labels.mjs',
  'scripts/new-card.mjs',
  'scripts/install-pipeline.mjs',
  '.github/pull_request_template.md',
  '.github/ISSUE_TEMPLATE/agent-task.yml',
  '.github/ISSUE_TEMPLATE/config.yml',
  '.github/workflows/agent-pr-gate.yml',
  '.github/workflows/ci.yml',
  'tests/pr-gate.test.mjs',
  'tests/check-docs.test.mjs',
  'tests/labels.test.mjs',
  'tests/new-card.test.mjs',
  'tests/install-pipeline.test.mjs',
];

/** Paths a product repo needs in order to run the same gate. */
export const PIPELINE_MANIFEST = [
  'AGENTS.md',
  'labels.json',
  'docs/PIPELINE.md',
  'docs/specs/README.md',
  'docs/specs/TEMPLATE.md',
  'scripts/pr-gate.mjs',
  'scripts/check-docs.mjs',
  'scripts/sync-labels.mjs',
  'scripts/new-card.mjs',
  'scripts/install-pipeline.mjs',
  '.github/pull_request_template.md',
  '.github/ISSUE_TEMPLATE/agent-task.yml',
  '.github/workflows/agent-pr-gate.yml',
];

const TEXT_EXT = /\.(md|mjs|json|ya?ml|js|ts|sh|txt|ncl|toml|example)$/i;

export function loadLabels(root = REPO_ROOT) {
  const raw = JSON.parse(readFileSync(join(root, 'labels.json'), 'utf8'));
  return raw.labels || [];
}

export function renderLabelTable(labels) {
  const rows = labels.map(
    (l) => `| \`${l.name}\` | \`${l.color}\` | ${l.description} |`,
  );
  return ['| Label | Color | Meaning |', '| --- | --- | --- |', ...rows].join('\n');
}

/**
 * Replace the `| Label | Color | Meaning |` table (header, separator, and every
 * following row) in place. Line-based on purpose: a regex over the whole document
 * is how the docs and labels drifted apart in the first place.
 * @returns {string|null} updated markdown, or null when no table is present
 */
export function replaceLabelTable(markdown, table) {
  const lines = markdown.split('\n');
  const start = lines.findIndex((line) => /^\|\s*Label\s*\|\s*Color\s*\|\s*Meaning\s*\|\s*$/.test(line));
  if (start === -1) return null;
  let end = start + 1;
  while (end < lines.length && /^\s*\|/.test(lines[end])) end += 1;
  lines.splice(start, end - start, ...table.split('\n'));
  return lines.join('\n');
}

function listFiles(root) {
  const git = spawnSync('git', ['-C', root, 'ls-files'], { encoding: 'utf8' });
  if (git.status === 0 && git.stdout.trim()) {
    return git.stdout.trim().split('\n');
  }
  const out = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === '.git' || entry.name === 'node_modules') continue;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else out.push(relative(root, full));
    }
  };
  walk(root);
  return out;
}

function readIf(root, rel) {
  const full = join(root, rel);
  if (!existsSync(full)) return null;
  return readFileSync(full, 'utf8');
}

export function parseLabelTable(markdown) {
  const found = [];
  const lines = markdown.split('\n');
  for (const line of lines) {
    const m = /^\|\s*`([^`]+)`\s*\|\s*`([0-9a-fA-F]{6})`\s*\|\s*([^|]+?)\s*\|$/.exec(line);
    if (m) found.push({ name: m[1], color: m[2].toLowerCase(), description: m[3] });
  }
  return found;
}

/**
 * @param {string} root
 * @returns {{findings: {rule: string, file: string, message: string}[], checked: Record<string, number>}}
 */
export function checkRepo(root = REPO_ROOT) {
  const findings = [];
  const add = (rule, file, message) => findings.push({ rule, file, message });
  const files = listFiles(root);
  // Path checks cover every tracked file; value checks only readable text, so a
  // binary never gets slurped. `.example` files are the documented template for
  // secrets and stay out of both (.gitignore allows exactly `!.env.example`).
  const allText = files.filter((f) => TEXT_EXT.test(f) && !f.endsWith('.example'));
  const scannable = files.filter((f) => !f.endsWith('.example'));

  for (const rel of REQUIRED_PATHS) {
    if (!existsSync(join(root, rel))) {
      add('required', rel, 'promised by README.md / docs/PIPELINE.md but missing from the repo');
    }
  }

  // --- specs -----------------------------------------------------------------
  const specsDir = join(root, 'docs', 'specs');
  const specFiles = existsSync(specsDir)
    ? readdirSync(specsDir)
        .filter((f) => f.endsWith('.md') && f !== 'README.md' && f !== 'TEMPLATE.md')
        .sort()
    : [];
  const seenNumbers = new Map();
  for (const name of specFiles) {
    const rel = `docs/specs/${name}`;
    const match = SPEC_NAME_RE.exec(name);
    if (!match) {
      add('specs', rel, `name must match NNNN-<short-slug>.md, zero-padded issue/PR number`);
      continue;
    }
    const num = match[1];
    if (seenNumbers.has(num)) {
      add('specs', rel, `two spec files claim card #${num} (see also ${seenNumbers.get(num)})`);
    }
    seenNumbers.set(num, rel);
    const content = readIf(root, rel) || '';
    for (const heading of REQUIRED_SPEC_SECTIONS) {
      const ok = content
        .split('\n')
        .some((line) => line.trim() === heading || line.trim().startsWith(`${heading} (`));
      if (!ok) add('specs', rel, `missing required section "${heading}"`);
    }
    const head = content.split('\n').slice(0, 12).join('\n');
    for (const key of REQUIRED_SPEC_FRONT_MATTER) {
      if (!head.includes(key)) add('specs', rel, `front matter is missing "${key}"`);
    }
    if (!/\n\n/.test(content.trim())) add('specs', rel, 'spec body is empty');
  }

  const template = readIf(root, 'docs/specs/TEMPLATE.md');
  if (template !== null) {
    for (const heading of REQUIRED_SPEC_SECTIONS) {
      const ok = template
        .split('\n')
        .some((line) => line.trim() === heading || line.trim().startsWith(`${heading} (`));
      if (!ok) add('specs', 'docs/specs/TEMPLATE.md', `skeleton is missing "${heading}"`);
    }
  }

  // --- labels ----------------------------------------------------------------
  let labels = [];
  try {
    labels = loadLabels(root);
  } catch (err) {
    add('labels', 'labels.json', `unreadable: ${err.message}`);
  }
  if (labels.length) {
    const names = labels.map((l) => l.name);
    for (const dup of names.filter((n, i) => names.indexOf(n) !== i)) {
      add('labels', 'labels.json', `duplicate label ${dup}`);
    }
    for (const label of labels) {
      if (!/^[0-9a-f]{6}$/.test(String(label.color || '').toLowerCase())) {
        add('labels', 'labels.json', `${label.name} color must be 6 hex digits, got "${label.color}"`);
      }
      if (!label.description || !label.description.trim()) {
        add('labels', 'labels.json', `${label.name} has no description`);
      }
    }
    for (const executor of EXECUTOR_LABELS) {
      if (!names.includes(executor)) {
        add('labels', 'labels.json', `executor label ${executor} is missing; the gate requires it to exist`);
      }
    }
    const pipeline = readIf(root, 'docs/PIPELINE.md');
    if (pipeline !== null) {
      const table = parseLabelTable(pipeline);
      if (!table.length) {
        add('labels', 'docs/PIPELINE.md', 'no label table found; expected `node scripts/check-docs.mjs --emit-label-table` output');
      }
      const byName = new Map(table.map((row) => [row.name, row]));
      for (const label of labels) {
        const row = byName.get(label.name);
        if (!row) {
          add('labels', 'docs/PIPELINE.md', `label \`${label.name}\` is in labels.json but not documented`);
          continue;
        }
        if (row.color !== String(label.color).toLowerCase()) {
          add('labels', 'docs/PIPELINE.md', `\`${label.name}\` documented as \`${row.color}\` but labels.json says \`${String(label.color).toLowerCase()}\``);
        }
        if (row.description.trim() !== label.description.trim()) {
          add('labels', 'docs/PIPELINE.md', `\`${label.name}\` meaning differs from labels.json (docs: "${row.description}", labels.json: "${label.description}")`);
        }
        byName.delete(label.name);
      }
      for (const extra of byName.keys()) {
        add('labels', 'docs/PIPELINE.md', `label \`${extra}\` is documented but not in labels.json`);
      }
    }
  }

  // --- PR template vs gate ---------------------------------------------------
  const prTemplate = readIf(root, '.github/pull_request_template.md');
  if (prTemplate !== null) {
    for (const heading of REQUIRED_HEADINGS) {
      if (!prTemplate.includes(heading)) {
        add('template', '.github/pull_request_template.md', `missing "${heading}", which agent-pr-gate requires on every PR`);
      }
    }
    if (!/(Fixes|Refs)\s*#/.test(prTemplate)) {
      add('template', '.github/pull_request_template.md', 'no `Fixes #`/`Refs #` placeholder; the gate fails PRs with no linked card');
    }
  }

  // --- gate workflow ---------------------------------------------------------
  const gateWorkflow = readIf(root, '.github/workflows/agent-pr-gate.yml');
  if (gateWorkflow !== null) {
    if (!/^ {2}agent-pr-gate:\s*$/m.test(gateWorkflow)) {
      add('gate', '.github/workflows/agent-pr-gate.yml', 'job id must stay `agent-pr-gate` — branch protection references the check by name');
    }
    if (!/^ {4}name: agent-pr-gate$/m.test(gateWorkflow)) {
      add('gate', '.github/workflows/agent-pr-gate.yml', 'the job needs `name: agent-pr-gate` so the reported check name does not drift');
    }
    if (!gateWorkflow.includes('scripts/pr-gate.mjs')) {
      add('gate', '.github/workflows/agent-pr-gate.yml', 'workflow should call scripts/pr-gate.mjs instead of re-implementing the rules inline');
    }
    const workflowNames = existsSync(join(root, '.github', 'workflows'))
      ? readdirSync(join(root, '.github', 'workflows'))
      : [];
    for (const name of workflowNames) {
      const content = readFileSync(join(root, '.github', 'workflows', name), 'utf8');
      for (const line of content.split('\n')) {
        if (/\t/.test(line)) add('hygiene', `.github/workflows/${name}`, 'YAML must not contain tabs');
      }
      if (/uses:\s*[\w./-]+@main\b/.test(content)) {
        add('gate', `.github/workflows/${name}`, 'pin third-party actions to a version tag, not `@main`');
      }
    }
  }

  // --- scripts are documented ------------------------------------------------
  const docsCorpus = ['README.md', 'AGENTS.md', 'ARENA.md', 'docs/PIPELINE.md']
    .map((rel) => readIf(root, rel) || '')
    .join('\n');
  const scriptsDir = join(root, 'scripts');
  if (existsSync(scriptsDir)) {
    for (const name of readdirSync(scriptsDir)) {
      if (!name.endsWith('.mjs')) continue;
      if (!docsCorpus.includes(`scripts/${name}`)) {
        add('scripts', `scripts/${name}`, `scripts/${name} is not referenced by README.md, AGENTS.md, ARENA.md, or docs/PIPELINE.md — document it or drop it`);
      }
    }
  }

  // --- relative links --------------------------------------------------------
  for (const rel of allText.filter((f) => f.endsWith('.md'))) {
    const content = readIf(root, rel) || '';
    const linkRe = /\]\((?!https?:\/\/|mailto:|#|data:)([^)\s#]+)/g;
    let link;
    while ((link = linkRe.exec(content)) !== null) {
      const target = link[1];
      if (target.startsWith('{') || target.includes('${{')) continue;
      const abs = resolvePath(dirname(join(root, rel)), target);
      if (!existsSync(abs)) {
        add('links', rel, `broken relative link: ${target}`);
      }
    }
  }

  // --- hygiene ---------------------------------------------------------------
  for (const rel of allText) {
    const content = readIf(root, rel) || '';
    const lines = content.split('\n');
    const trailing = lines.findIndex((l) => /[ \t]+$/.test(l));
    if (trailing !== -1) add('hygiene', rel, `trailing whitespace on line ${trailing + 1}`);
    if (content.length && !content.endsWith('\n')) add('hygiene', rel, 'missing final newline');
    if (content.includes('\r')) add('hygiene', rel, 'CRLF line endings');
    if (rel.endsWith('.yml') || rel.endsWith('.yaml')) {
      const tab = lines.findIndex((l) => /^\s*\t/.test(l) || l.includes('\t'));
      if (tab !== -1) add('hygiene', rel, `tab character on line ${tab + 1}`);
    }
    if (/\.(mjs|js|json)$/.test(rel)) {
      try {
        JSON.parse(content);
      } catch (err) {
        if (rel.endsWith('.json')) add('hygiene', rel, `invalid JSON: ${err.message}`);
      }
    }
  }

  // --- secrets ---------------------------------------------------------------
  for (const rel of scannable) {
    const fileHit = SECRET_FILE_PATTERNS.find(({ re }) => re.test(rel));
    if (fileHit) {
      add('secrets', rel, `tracked file that must never be committed (${fileHit.why})`);
      continue;
    }
    if (!allText.includes(rel)) continue;
    const content = readIf(root, rel) || '';
    for (const line of content.split('\n')) {
      const hit = SECRET_VALUE_PATTERNS.find(({ re }) => re.test(line));
      if (hit) {
        add('secrets', rel, `credential-shaped string (${hit.why}) — AGENTS.md hard rule 7`);
        break;
      }
    }
  }

  const checked = {
    files: allText.length,
    tracked: files.length,
    specs: specFiles.length,
    labels: labels.length,
    required: REQUIRED_PATHS.length,
  };
  return { findings, checked };
}

const HELP = `Usage: node scripts/check-docs.mjs [--root <dir>] [--json] [--emit-label-table]

  --root               repo to check (default: this repo)
  --json               machine-readable output
  --quiet              only print the summary line
  --emit-label-table   print the docs/PIPELINE.md label table from labels.json and exit
  --write-label-table  rewrite the table in docs/PIPELINE.md in place
`;

export function main(argv = process.argv.slice(2)) {
  const { values } = parseArgs({
    args: argv,
    options: {
      root: { type: 'string', default: REPO_ROOT },
      json: { type: 'boolean', default: false },
      quiet: { type: 'boolean', default: false },
      'emit-label-table': { type: 'boolean', default: false },
      'write-label-table': { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
  if (values.help) {
    process.stdout.write(HELP);
    return 0;
  }
  const root = resolvePath(values.root);

  if (values['emit-label-table'] || values['write-label-table']) {
    const table = renderLabelTable(loadLabels(root));
    if (values['emit-label-table']) {
      process.stdout.write(table + '\n');
      return 0;
    }
    const target = join(root, 'docs', 'PIPELINE.md');
    const original = readFileSync(target, 'utf8');
    const next = replaceLabelTable(original, table);
    if (next === null) {
      process.stderr.write('no `| Label | Color | Meaning |` table found in docs/PIPELINE.md\n');
      return 2;
    }
    if (next === original) {
      process.stdout.write('label table already matches labels.json\n');
      return 0;
    }
    writeFileSync(target, next);
    process.stdout.write(`updated label table in ${relative(root, target)}\n`);
    return 0;
  }

  const { findings, checked } = checkRepo(root);
  if (values.json) {
    process.stdout.write(JSON.stringify({ ok: findings.length === 0, findings, checked }, null, 2) + '\n');
    return findings.length ? 1 : 0;
  }
  if (findings.length) {
    process.stdout.write(`check-docs: ${findings.length} finding(s)\n`);
    for (const f of findings) {
      process.stdout.write(`  [${f.rule}] ${f.file}: ${f.message}\n`);
    }
    return 1;
  }
  if (!values.quiet) {
    process.stdout.write(
      `check-docs: clean (${checked.files} files, ${checked.specs} spec(s), ${checked.labels} labels)\n`,
    );
  }
  return 0;
}

const invokedDirectly = process.argv[1] && import.meta.url === `file://${process.argv[1]}`;
if (invokedDirectly) process.exitCode = main();
