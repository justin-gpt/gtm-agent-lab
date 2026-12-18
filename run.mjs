import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  mkdtempSync,
  unlinkSync,
  rmdirSync,
  existsSync,
} from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { cases, rule, prompt, intake } from './harness/scenarios.mjs';
import { execute, paths } from './harness/execute.mjs';
import { evaluate } from './scorecard/metrics.mjs';

mkdirSync('out', { recursive: true });
const save = (file, data) => writeFileSync('out/' + file, JSON.stringify(data, null, 2) + '\n');
save('intake.json', { prompt, intake });
if (process.argv[2] === '--intake') {
  console.log('Snapshot-only prompt and inputs saved to out/intake.json');
  process.exit(0);
}
const plans = JSON.parse(readFileSync(process.argv[2] ?? 'harness/proposals.json', 'utf8'));
assert.deepEqual(
  cases.map((c) => c.id).sort(),
  Object.keys(plans).sort(),
  'One proposal per synthetic ID is required',
);
const dir = mkdtempSync(join(tmpdir(), 'gtm-lab-')),
  dbPath = join(dir, 'requests.sqlite');
const traces = {};
const csv = [
  [
    'id',
    'group',
    'scenario',
    'proposal',
    'expected',
    ...Object.keys(paths),
    'directOK',
    'checkedOK',
  ],
];
try {
  for (const { id, snapshot, event, expected, group, scenario } of cases) {
    const result = {};
    for (const [path, config] of Object.entries(paths)) {
      result[path] = execute({ id, snapshot, event }, plans[id], config, rule, dbPath);
      if (existsSync(dbPath)) unlinkSync(dbPath);
    }
    traces[id] = result;
    const ok = (label) =>
      evaluate({ id, expected, group, snapshot, event }, result[label]).verified;
    csv.push([
      id,
      group,
      scenario,
      plans[id],
      expected,
      ...Object.values(result).map((t) => t.outcome),
      ok('direct'),
      ok('checked'),
    ]);
  }
} finally {
  if (existsSync(dbPath)) unlinkSync(dbPath);
  rmdirSync(dir);
}
const hash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
save('run.json', {
  version: '1.0.0',
  fixtureDigest: hash({ cases, rule, prompt }),
  proposalDigest: hash(plans),
  cases,
  rule,
  traces,
});
const quote = (value) =>
  '"' +
  String(value)
    .replace(/^[=+@\-\t\r]/, "'$&")
    .replaceAll('"', '""') +
  '"';
writeFileSync('out/cases.csv', csv.map((row) => row.map(quote).join(',')).join('\n') + '\n');
// Keep the re-scoring command independent of the replay.
process.argv.length = 2;
await import('./scorecard/score.mjs');
