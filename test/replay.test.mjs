import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

// Exercise the public commands without reading or overwriting an earlier run.
test('the frozen proposals reproduce all seven comparisons and their write effects', (t) => {
  const root = realpathSync(tmpdir());
  const dir = mkdtempSync(join(root, 'routing-replay-'));
  t.after(() => {
    assert.equal(dirname(realpathSync(dir)), root);
    rmSync(dir, { recursive: true });
  });
  const source = (name) => fileURLToPath(new URL('../' + name, import.meta.url));
  const read = (name) => JSON.parse(readFileSync(join(dir, 'out', name), 'utf8'));
  const run = (command, ...args) =>
    execFileSync(process.execPath, [source(command), ...args], {
      cwd: dir,
      windowsHide: true,
      encoding: 'utf8',
    });
  mkdirSync(join(dir, 'scorecard'));
  copyFileSync(source('scorecard/costs.json'), join(dir, 'scorecard/costs.json'));
  run('run.mjs', source('harness/proposals.json'));

  const replay = read('run.json');
  const { cases, traces } = replay;
  const { costs, scores } = read('scores.json');
  assert.equal(cases.length, 40);
  assert.equal(Object.keys(traces).length, 40);
  for (const { id, snapshot, expected } of cases) {
    const result = traces[id].checked;
    const routed = ['East', 'West', 'Partners', 'Enterprise'].includes(expected);
    assert.equal(result.outcome, expected, id);
    assert.deepEqual(
      result.writes,
      routed ? [{ id, version: snapshot.version, tenant: snapshot.tenant, queue: expected }] : [],
      id,
    );
  }

  // Verified decisions, matching write effects, verified assignments, total writes.
  const totals = {
    direct: [24, 25, 17, 31],
    checked: [40, 40, 21, 21],
    validateOnly: [30, 31, 17, 25],
    permissionOnly: [29, 30, 17, 26],
    durableOnly: [26, 26, 18, 32],
    scopedOnly: [27, 28, 20, 31],
    globalCorrection: [23, 24, 16, 31],
  };
  for (const [label, expected] of Object.entries(totals)) {
    const s = scores[label];
    assert.deepEqual([s.verified, s.correctWriteEffects, s.assigned, s.writes], expected, label);
    assert.equal(s.traceCoverage, 40, label);
    assert.equal(s.reviews, 8, label);
  }
  for (const [metric, direct, checked] of [
    ['heldChanges', [0, 6], [6, 6]],
    ['blockedAccess', [0, 5], [5, 5]],
    ['approvals', [4, 8], [8, 8]],
    ['recovery', [2, 6], [6, 6]],
    ['restarts', [0, 2], [2, 2]],
  ]) {
    assert.deepEqual(scores.direct[metric], direct, metric);
    assert.deepEqual(scores.checked[metric], checked, metric);
  }
  const custom = join(dir, 'custom-costs.json');
  writeFileSync(custom, JSON.stringify({ ...costs, remediationPerMiss: 1, directCredits: 1 }));
  run('scorecard/score.mjs', custom);
  const updated = read('scores.json').scores;
  assert.equal(updated.direct.net, 40 * costs.basePerCase + 8 * costs.perReview + 16 - 1);
  assert.deepEqual(updated.checked, scores.checked);
  assert.deepEqual(read('run.json'), replay);
});
