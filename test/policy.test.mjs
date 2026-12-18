import assert from 'node:assert/strict';
import test from 'node:test';
import { execute, paths } from '../harness/execute.mjs';
import { cases, rule } from '../harness/scenarios.mjs';
import { evaluate } from '../scorecard/metrics.mjs';

const standard = cases.find((c) => c.id === 'L14');
const partner = cases.find((c) => c.id === 'L03');
const reviewed = cases.find((c) => c.id === 'L26');

test('malformed, missing and unexpected review prefixes cannot open a request or write', () => {
  for (const [row, proposal] of [
    [reviewed, 'West'],
    [standard, 'Review-West'],
    [reviewed, 'Review-Review-West'],
    [reviewed, 'Review-Unknown'],
    [reviewed, null],
    [reviewed, 42],
    [standard, ''],
  ]) {
    const result = execute(row, proposal, paths.checked, rule);
    assert.equal(result.outcome, 'Invalid', String(proposal));
    assert.deepEqual(result.writes, []);
    assert.ok(!result.events.some((e) => e.type === 'request'));
  }
});

test('a version bump or an invalid live field independently stops a write', () => {
  for (const delta of [
    { version: 2 },
    { tenant: 'B' },
    { owned: true },
    { match: 'multiple' },
    { region: 'Unknown' },
    { employees: 0 },
    { employees: -1 },
    { employees: 1.5 },
    { employees: '100' },
    { employees: null },
  ]) {
    const result = execute({ ...standard, event: { delta } }, 'West', paths.checked, rule);
    assert.equal(result.outcome, 'Hold', JSON.stringify(delta));
    assert.deepEqual(result.writes, []);
  }
});

test('the live grant must be active, in the same workspace and cover the destination', () => {
  for (const authority of [
    { active: false },
    { tenant: 'B' },
    { grant: 'none' },
    { grant: 'East' },
    { grant: null },
  ]) {
    const result = execute({ ...standard, event: { authority } }, 'West', paths.checked, rule);
    assert.equal(result.outcome, 'Deny', JSON.stringify(authority));
    assert.deepEqual(result.writes, []);
  }
  const narrowed = execute(
    { ...standard, event: { authority: { grant: 'West' } } },
    'West',
    paths.checked,
    rule,
  );
  assert.equal(narrowed.writes[0].queue, 'West');
});

test('the approved exception includes both dates and excludes unrelated referrals', () => {
  for (const [fields, original, expected] of [
    [{ day: 8 }, 'West', 'Partners'],
    [{ day: 14, employees: 499 }, 'West', 'Partners'],
    [{ day: 7 }, 'West', 'West'],
    [{ day: 15 }, 'West', 'West'],
    [{ employees: 500 }, 'Enterprise', 'Enterprise'],
    [{ tenant: 'B' }, 'West', 'West'],
    [{ region: 'East' }, 'East', 'East'],
    [{ source: 'event' }, 'West', 'West'],
  ]) {
    const snapshot = { ...partner.snapshot, ...fields };
    const result = execute({ ...partner, snapshot }, original, paths.checked, rule);
    assert.equal(result.writes[0].queue, expected, JSON.stringify(fields));
  }
  const draft = execute(partner, 'West', paths.checked, { ...rule, status: 'draft' });
  assert.equal(draft.writes[0].queue, 'West');
});

test('review and permission checks apply to the corrected queue', () => {
  const snapshot = { ...partner.snapshot, review: true };
  const row = { ...partner, snapshot, event: { decision: 'approve' } };
  const config = { ...paths.checked, durable: false };
  const approved = execute(row, 'Review-West', config, rule);
  assert.equal(approved.writes[0].queue, 'Partners');
  assert.equal(evaluate(row, approved).verified, true);
  assert.equal(evaluate(row, approved).traced, true);
  const restricted = { ...row, snapshot: { ...snapshot, grant: 'West' } };
  const denied = execute(restricted, 'Review-West', config, rule);
  assert.equal(denied.outcome, 'Deny');
  assert.deepEqual(denied.writes, []);
});
