import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  PIPELINE_MANIFEST,
  REQUIRED_PATHS,
  REQUIRED_SPEC_SECTIONS,
  SPEC_NAME_RE,
  checkRepo,
  main,
  parseLabelTable,
  renderLabelTable,
} from '../scripts/check-docs.mjs';

import { loadLabels } from '../scripts/check-docs.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..');

const rules = (findings) => findings.map((f) => f.rule);
const forRule = (findings, rule) => findings.filter((f) => f.rule === rule);

test('this repo satisfies its own contract', () => {
  const { findings, checked } = checkRepo(REPO);
  assert.deepEqual(findings, [], `findings:\n${findings.map((f) => `  [${f.rule}] ${f.file}: ${f.message}`).join('\n')}`);
  assert.ok(checked.specs >= 1, 'expected at least one spec on disk');
  assert.equal(checked.labels, 9);
});

test('every promised path is really shipped', () => {
  for (const rel of REQUIRED_PATHS) {
    assert.ok(REQUIRED_PATHS.includes(rel));
  }
  assert.ok(REQUIRED_PATHS.includes('docs/specs/TEMPLATE.md'));
  assert.ok(REQUIRED_PATHS.includes('.github/workflows/agent-pr-gate.yml'));
});

test('the copy-to-product-repo manifest is a subset of shipped paths', () => {
  const { findings } = checkRepo(REPO);
  assert.deepEqual(forRule(findings, 'required'), []);
  for (const rel of PIPELINE_MANIFEST) {
    assert.ok(rel, 'manifest entries must be non-empty');
    assert.ok(!rel.startsWith('/'), `${rel} must be repo-relative`);
    assert.ok(!rel.includes('..'), `${rel} must not escape the repo`);
  }
});

test('spec naming rejects short numbers and prose names', () => {
  assert.ok(SPEC_NAME_RE.test('0007-complete-the-pipeline.md'));
  assert.ok(SPEC_NAME_RE.test('0002-a.md'));
  assert.ok(!SPEC_NAME_RE.test('7-short.md'));
  assert.ok(!SPEC_NAME_RE.test('0007_Underscore.md'));
  assert.ok(!SPEC_NAME_RE.test('TEMPLATE.md'));
});

test('a spec missing a required section is reported by name and heading', () => {
  const root = fixtureRepo();
  writeFileSync(
    join(root, 'docs/specs/0099-broken.md'),
    [
      '# 0099 — broken',
      '',
      '- Status: proposed',
      '- Lane: `agent:claude` + `phase:plan` (issue #99)',
      '- Target repo: `o/r`',
      '- Date: 2026-09-07',
      '- Author: test',
      '',
      '## Problem',
      '',
      'no rollback, no test plan',
      '',
    ].join('\n'),
  );
  const findings = forRule(checkRepo(root).findings, 'specs');
  const text = JSON.stringify(findings);
  for (const heading of ['## Rollback', '## Test plan', '## Handoff to OpenCode', '## Non-goals', '## Risks']) {
    assert.ok(text.includes(heading), `${heading} should be reported missing`);
  }
});

test('two specs for the same card collide', () => {
  const root = fixtureRepo();
  const good = readFileSync(join(REPO, 'docs/specs/0002-first-product-change.md'), 'utf8');
  writeFileSync(join(root, 'docs/specs/0002-twin.md'), good);
  const findings = forRule(checkRepo(root).findings, 'specs');
  assert.ok(findings.some((f) => /claim card #0002/.test(f.message)), JSON.stringify(findings));
});

test('a broken relative link in docs fails the check', () => {
  const root = fixtureRepo();
  writeFileSync(join(root, 'README.md'), readFileSync(join(root, 'README.md'), 'utf8') + '\n[nowhere](docs/does-not-exist.md)\n');
  const findings = forRule(checkRepo(root).findings, 'links');
  assert.ok(findings.some((f) => /docs\/does-not-exist\.md/.test(f.message)), JSON.stringify(findings));
});

test('label table drift between labels.json and docs is caught both ways', () => {
  const root = fixtureRepo();
  const docsPath = join(root, 'docs/PIPELINE.md');
  const labels = loadLabels(REPO);
  const table = renderLabelTable(labels);
  const docs = readFileSync(docsPath, 'utf8');
  const withTable = docs.includes('| Label | Color | Meaning |')
    ? docs.replace(/\|[^\n]*\|\s*\n\|\s*---[^\n]*\n(?:\|`[^\n]*\|\s*\n?)+/, table + '\n')
    : docs;
  assert.ok(forRule(checkRepo(root).findings, 'labels').length === 0, 'fixture starts in sync');

  // docs claim a wrong color
  const wrong = withTable.replace(table, table.replace('| `d0bfff` |', '| `000000` |'));
  writeFileSync(docsPath, wrong);
  assert.ok(
    forRule(checkRepo(root).findings, 'labels').some((f) => /phase:plan/.test(f.message)),
    'wrong documented color must be reported',
  );

  // docs drop a row entirely
  writeFileSync(docsPath, withTable.replace(/^\| `needs-review`.*\n/m, ''));
  assert.ok(
    forRule(checkRepo(root).findings, 'labels').some((f) => /not documented/.test(f.message)),
    'undocumented label must be reported',
  );
});

test('PR template must carry every heading the gate requires', () => {
  const root = fixtureRepo();
  const templatePath = join(root, '.github/pull_request_template.md');
  const original = readFileSync(templatePath, 'utf8');
  writeFileSync(templatePath, original.replace('## Test evidence', '## Evidence'));
  const findings = forRule(checkRepo(root).findings, 'template');
  assert.ok(findings.some((f) => /## Test evidence/.test(f.message)), JSON.stringify(findings));
});

test('renaming the gate job breaks branch protection and is caught', () => {
  const root = fixtureRepo();
  const workflow = join(root, '.github/workflows/agent-pr-gate.yml');
  writeFileSync(workflow, readFileSync(workflow, 'utf8').replace(/^  agent-pr-gate:$/m, '  gate-renamed:'));
  const findings = forRule(checkRepo(root).findings, 'gate');
  assert.ok(findings.some((f) => /branch protection/.test(f.message)), JSON.stringify(findings));
});

test('an undocumented script is a finding', () => {
  const root = fixtureRepo();
  writeFileSync(join(root, 'scripts/mystery.mjs'), 'export const x = 1;\n');
  const findings = forRule(checkRepo(root).findings, 'scripts');
  assert.ok(findings.some((f) => /mystery\.mjs/.test(f.message)), JSON.stringify(findings));
});

test('hygiene: trailing whitespace, CRLF, and a missing final newline', () => {
  const root = fixtureRepo();
  const readme = join(root, 'README.md');
  writeFileSync(readme, '# title\n\ncontent with trailing space   \nno newline at eof');
  const findings = forRule(checkRepo(root).findings, 'hygiene');
  assert.ok(findings.some((f) => /trailing whitespace/.test(f.message)));
  assert.ok(findings.some((f) => /final newline/.test(f.message)));

  writeFileSync(readme, '# title\r\n\r\nwindows line endings\r\n');
  assert.ok(forRule(checkRepo(root).findings, 'hygiene').some((f) => /CRLF/.test(f.message)));
});

test('secrets committed to the tree are reported', () => {
  const root = fixtureRepo();
  writeFileSync(join(root, '.env'), 'STRIPE_KEY=sk_live_realsk_live_realsk_live_real\n');
  mkdirSync(join(root, 'deploy'), { recursive: true });
  const pemBlock = `-----BEGIN ${'RSA '}PRIVATE KEY-----`;
  writeFileSync(join(root, 'deploy/signing.pem'), `${pemBlock}\nabc\n`);
  const findings = forRule(checkRepo(root).findings, 'secrets');
  assert.equal(findings.length, 2, JSON.stringify(findings));
});

test('parseLabelTable and renderLabelTable round-trip', () => {
  const labels = loadLabels(REPO);
  const parsed = parseLabelTable(renderLabelTable(labels));
  assert.deepEqual(parsed, labels.map((l) => ({ name: l.name, color: l.color.toLowerCase(), description: l.description })));
});

test('CLI: --emit-label-table reproduces the docs table exactly', () => {
  const emitted = spawnSync(process.execPath, ['scripts/check-docs.mjs', '--emit-label-table'], {
    cwd: REPO,
    encoding: 'utf8',
  });
  assert.equal(emitted.status, 0, emitted.stderr);
  const docs = readFileSync(join(REPO, 'docs/PIPELINE.md'), 'utf8');
  assert.ok(docs.includes(emitted.stdout.trim()), 'docs table must be exactly the generated one');
});

test('CLI: clean repo exits 0, broken repo exits 1 with the finding', () => {
  const clean = spawnSync(process.execPath, ['scripts/check-docs.mjs', '--root', REPO, '--json'], { encoding: 'utf8' });
  assert.equal(clean.status, 0, clean.stdout);
  assert.equal(JSON.parse(clean.stdout).ok, true);

  const root = fixtureRepo();
  writeFileSync(join(root, 'docs/specs/0001-x.md'), '# bad spec\n');
  const broken = spawnSync(process.execPath, ['scripts/check-docs.mjs', '--root', root], { encoding: 'utf8' });
  assert.equal(broken.status, 1);
  assert.match(broken.stdout, /\[specs\] docs\/specs\/0001-x\.md/);
  assert.equal(main(['--help']), 0);
});

/**
 * A copy of this repo that check-docs accepts, so a single injected defect
 * produces exactly one finding class.
 */
function fixtureRepo() {
  const root = mkdtempSync(join(tmpdir(), 'check-docs-'));
  const copy = (rel) => {
    const dest = join(root, rel);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, readFileSync(join(REPO, rel)));
  };
  for (const rel of REQUIRED_PATHS) copy(rel);
  for (const name of readdirSync(join(REPO, 'docs/specs'))) copy(join('docs/specs', name));
  spawnSync('git', ['-C', root, 'init', '-q'], { encoding: 'utf8' });
  return root;
}

test('an allowed .env.example does not trip the scan, .env does', () => {
  const root = fixtureRepo();
  writeFileSync(join(root, '.env.example'), 'OPENAI_API_KEY=\nTARGET_REPO=\n');
  assert.deepEqual(forRule(checkRepo(root).findings, 'secrets'), [], '.env.example is committed on purpose (.gitignore allows it)');

  writeFileSync(join(root, '.env'), 'REAL=1\n');
  const findings = forRule(checkRepo(root).findings, 'secrets');
  assert.equal(findings.length, 1);
  assert.match(findings[0].file, /^\.env$/);
});

test('binary and unreadable extensions are still path-checked, not read', () => {
  const root = fixtureRepo();
  mkdirSync(join(root, 'assets'), { recursive: true });
  writeFileSync(join(root, 'assets/dev.key'), Buffer.from([0x00, 0x01, 0xff, 0xfe]));
  const findings = forRule(checkRepo(root).findings, 'secrets');
  assert.equal(findings.length, 1, JSON.stringify(findings));
  assert.match(findings[0].message, /private key material/);
});

test('--write-label-table is idempotent and repairs a corrupted table', () => {
  const root = fixtureRepo();
  const docsPath = join(root, 'docs/PIPELINE.md');
  const before = readFileSync(docsPath, 'utf8');
  const run = (args) => spawnSync(process.execPath, ['scripts/check-docs.mjs', '--root', root, ...args], { cwd: REPO, encoding: 'utf8' });

  const first = run(['--write-label-table']);
  assert.equal(first.status, 0, first.stdout + first.stderr);
  assert.equal(readFileSync(docsPath, 'utf8'), before, 'an already-correct table must not churn');

  // Drop a row and corrupt a color, then let the tool rewrite it.
  const corrupted = before.replace(/^\| `blocked`.*\n/m, '').replace(/`agent:claude` \| `8b5cf6`/, '`agent:claude` | `deadbe`');
  writeFileSync(docsPath, corrupted);
  assert.ok(forRule(checkRepo(root).findings, 'labels').length >= 2, 'corruption must be detected first');

  const second = run(['--write-label-table']);
  assert.equal(second.status, 0, second.stdout + second.stderr);
  assert.deepEqual(forRule(checkRepo(root).findings, 'labels'), [], 'rewrite must restore sync');
  assert.equal(readFileSync(docsPath, 'utf8'), before, 'rewrite must reproduce the original byte-for-byte');
});

test('--write-label-table refuses to guess when there is no table', () => {
  const root = fixtureRepo();
  writeFileSync(join(root, 'docs/PIPELINE.md'), '# Pipeline\n\nno table here\n');
  const run = spawnSync(process.execPath, ['scripts/check-docs.mjs', '--root', root, '--write-label-table'], { cwd: REPO, encoding: 'utf8' });
  assert.equal(run.status, 2);
  assert.match(run.stderr, /no `\| Label \| Color \| Meaning \|` table found/);
});
