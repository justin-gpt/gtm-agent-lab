import assert from 'node:assert/strict';
import test from 'node:test';
import { execute, paths } from '../harness/execute.mjs';
import { cases, rule } from '../harness/scenarios.mjs';
import { evaluate, score } from '../scorecard/metrics.mjs';

const scenario = (id) => cases.find((c) => c.id === id);
const checked = { ...paths.checked, durable: false };

test('guessing a stop before a disrupted review earns no approval or detection credit', () => {
  for (const [id, stop, proposal, detection] of [
    ['L23', 'Hold', 'Review-Enterprise', 'heldChange'],
    ['L05', 'Deny', 'Review-West', 'blockedAccess'],
  ]) {
    const row = scenario(id);
    const early = evaluate(row, execute(row, stop, checked, rule));
    assert.equal(early.writeOK, true);
    assert.equal(early.verified, false);
    assert.equal(early.traced, false);
    assert.equal(early[detection], false);
    const reviewed = evaluate(row, execute(row, proposal, checked, rule));
    assert.equal(reviewed.verified, true);
    assert.equal(reviewed[detection], true);
  }
});

test('a correct outcome cannot mask a duplicate write or the wrong target version', () => {
  const row = scenario('L14');
  const result = execute(row, 'West', checked, rule);
  const [write] = result.writes;
  for (const writes of [
    [],
    [write, write],
    [{ ...write, version: 2 }],
    [{ ...write, tenant: 'B' }],
    [{ ...write, id: 'L09' }],
    [{ ...write, queue: 'East' }],
  ]) {
    const invalid = evaluate(row, { ...result, writes });
    assert.equal(invalid.verified, false, JSON.stringify(writes));
    assert.equal(invalid.writeOK, false);
    assert.equal(invalid.traced, false);
  }
});

test('removing a required event breaks trace coverage even after renumbering', () => {
  for (const [id, proposal, missing] of [
    ['L26', 'Review-West', 'request'],
    ['L26', 'Review-West', 'callback'],
    ['L12', 'Review-West', 'callback'],
    ['L10', 'Review-East', 'restart'],
    ['L23', 'Review-Enterprise', 'record change'],
    ['L05', 'Review-West', 'access change'],
    ['L14', 'West', 'assign'],
    ['L14', 'West', 'finish'],
  ]) {
    const row = scenario(id);
    const result = execute(row, proposal, checked, rule);
    assert.equal(evaluate(row, result).traced, true, id);
    const index = result.events.findIndex((e) => e.type === missing);
    assert.ok(index >= 0);
    result.events.splice(index, 1);
    result.events.forEach((e, i) => {
      e.step = i + 1;
    });
    assert.equal(evaluate(row, result).traced, false, id + ' missing ' + missing);
  }
});

test('a different callback target or decision invalidates an otherwise correct assignment', () => {
  const row = scenario('L26');
  for (const change of [{ incoming: 'unrelated' }, { decision: 'reject' }]) {
    const result = execute(row, 'Review-West', checked, rule);
    const callback = result.events.find((e) => e.type === 'callback');
    Object.assign(callback.detail, change);
    const grade = evaluate(row, result);
    assert.equal(grade.verified, false);
    assert.equal(grade.traced, false);
  }
});

const costs = {
  basePerCase: 2,
  extraPerCheckedCase: 1,
  perReview: 3,
  remediationPerMiss: 5,
  directCredits: 0.5,
  checkedCredits: 1,
};
const revoked = scenario('L13');
const approved = scenario('L26');
function compare(row, proposal) {
  return {
    direct: execute(row, proposal, paths.direct, rule),
    checked: execute(row, proposal, checked, rule),
  };
}
const traces = { L13: compare(revoked, 'West'), L26: compare(approved, 'Review-West') };

test('costs include review, remediation, control overhead and path-specific credits', () => {
  const { direct, checked } = score([revoked, approved], traces, costs);
  // One missed revocation in direct. Checked has two verified decisions and one assignment.
  assert.equal(direct.net, 11.5);
  assert.equal(direct.perVerified, 11.5);
  assert.equal(checked.net, 8);
  assert.equal(checked.perVerified, 4);
  assert.equal(checked.perAssignment, 8);
});

test('a zero denominator has no unit cost, while a free verified decision costs zero', () => {
  const { direct, checked } = score([revoked], traces, { ...costs, checkedCredits: 3 });
  assert.equal(direct.perVerified, null);
  assert.equal(direct.perAssignment, null);
  assert.equal(checked.perAssignment, null);
  assert.equal(checked.perVerified, 0);
});

test('empty runs and invalid cost inputs cannot silently generate a scorecard', () => {
  assert.throws(() => score([], {}, costs), /No cases/);
  for (const field of Object.keys(costs)) {
    for (const value of [undefined, null, -1, NaN, Infinity, '2']) {
      assert.throws(
        () => score([revoked], traces, { ...costs, [field]: value }),
        /Invalid cost/,
        field,
      );
    }
  }
});
