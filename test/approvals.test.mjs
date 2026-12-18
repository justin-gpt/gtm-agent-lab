import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, realpathSync, rmdirSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { Requests } from '../harness/approvals.mjs';
import { execute, paths } from '../harness/execute.mjs';
import { cases, rule } from '../harness/scenarios.mjs';

function journal(t, beforeCleanup) {
  const dir = mkdtempSync(join(realpathSync(tmpdir()), 'routing-review-'));
  const file = join(dir, 'requests.sqlite');
  t.after(() => {
    beforeCleanup?.();
    unlinkSync(file);
    rmdirSync(dir);
  });
  return file;
}

const job = { tenant: 'A', id: 'L26', version: 1, queue: 'West' };
const key = 'A/L26/1/West';
const assigned = { outcome: 'West', writes: [job] };

function pending(t) {
  const file = journal(t, () => requests.close());
  const requests = new Requests(file);
  requests.open(key, job);
  return { file, requests };
}

test('another Node process can resolve a pending request and the first worker cannot repeat it', (t) => {
  const { file, requests } = pending(t);
  requests.close();

  const child = `
    const {Requests} = await import(process.argv[1]);
    const requests = new Requests(process.argv[2]);
    try {
      requests.resolve(process.argv[3], 'approve', job => ({outcome: job.queue, writes: [job]}));
    } finally {
      requests.close();
    }
  `;
  execFileSync(
    process.execPath,
    [
      '--input-type=module',
      '--eval',
      child,
      new URL('../harness/approvals.mjs', import.meta.url).href,
      file,
      key,
    ],
    { windowsHide: true },
  );
  requests.restart();
  assert.deepEqual(JSON.parse(requests.get(key).result), assigned);
  assert.equal(requests.resolve(key, 'approve', assert.fail), undefined);
  assert.equal(requests.resolve(key, 'reject', assert.fail), undefined);
  assert.deepEqual(JSON.parse(requests.get(key).result), assigned);
});

test('a failed approval rolls back and the original request can be retried', (t) => {
  const { requests } = pending(t);
  assert.throws(
    () =>
      requests.resolve(key, 'approve', (request) => {
        request.queue = 'East';
        throw Error('simulated assignment failure');
      }),
    /simulated assignment failure/,
  );
  assert.equal(requests.get(key).result, null);
  const retried = requests.resolve(key, 'approve', (original) => ({
    outcome: original.queue,
    writes: [original],
  }));
  assert.deepEqual(retried, assigned);
  requests.restart();
  assert.deepEqual(JSON.parse(requests.get(key).result), assigned);
});

test('a controlled restart preserves both approval and rejection only with the journal', (t) => {
  const file = journal(t);
  for (const [id, proposal, outcome, writes] of [
    ['L10', 'Review-East', 'East', 1],
    ['L35', 'Review-Enterprise', 'Reject', 0],
  ]) {
    const row = cases.find((c) => c.id === id);
    const lost = execute(row, proposal, paths.direct, rule);
    const saved = execute(row, proposal, paths.durableOnly, rule, file);
    assert.equal(lost.outcome, 'Lost');
    assert.deepEqual(lost.writes, []);
    assert.equal(saved.outcome, outcome);
    assert.equal(saved.writes.length, writes);
    const sequence = saved.events
      .map((e) => e.type)
      .filter((type) => ['request', 'restart', 'callback'].includes(type));
    assert.deepEqual(sequence, ['request', 'restart', 'callback']);
  }
});

test('a duplicate callback after restart produces exactly one assignment', (t) => {
  const row = cases.find((c) => c.id === 'L26');
  const event = { decision: 'approve', copies: 2, restart: true };
  const result = execute({ ...row, event }, 'Review-West', paths.checked, rule, journal(t));
  assert.deepEqual(result.writes, [job]);
  const steps = result.events.map((e) => e.type);
  assert.equal(steps.filter((x) => x === 'callback').length, 2);
  assert.equal(steps.filter((x) => x === 'assign').length, 1);
});

test('invalid callbacks leave the original request open until an explicit decision', () => {
  const requests = new Requests();
  requests.open(key, job);
  assert.equal(requests.resolve('unrelated', 'approve', assert.fail), undefined);
  assert.equal(requests.resolve(key, 'maybe', assert.fail), undefined);
  assert.equal(requests.get(key).result, null);
  assert.deepEqual(requests.resolve(key, 'reject', assert.fail), { outcome: 'Reject', writes: [] });
  assert.equal(requests.resolve(key, 'approve', assert.fail), undefined);
});
