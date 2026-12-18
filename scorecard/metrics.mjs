import { queues } from '../harness/policy.mjs';

function procedure(c, t) {
  const events = t.events;
  const step = (type) => events.findIndex((e) => e.type === type);
  const start = c.snapshot.review ? step('request') : step('proposal');
  const at = (type) => events.filter((e) => e.type === type);
  const end = c.snapshot.review ? step('callback') : step('finish');
  if (start < 1 || end <= start) return false;
  if (c.snapshot.review) {
    const target =
      events.find((e) => e.type === 'correction')?.detail?.queue ??
      String(events[1]?.detail).replace(/^Review-/, '');
    const key = [c.snapshot.tenant, c.id, c.snapshot.version, target].join('/');
    if (at('request').length !== 1 || events[start].detail !== key) return false;
    const callbacks = at('callback');
    if (
      callbacks.length !== (c.event.copies ?? 1) ||
      !callbacks.every(
        (e) =>
          e.detail?.incoming === (c.event.wrongId ? 'unrelated' : key) &&
          e.detail?.decision === c.event.decision,
      )
    )
      return false;
    if (step('assign') !== -1 && step('assign') <= end) return false;
  }
  for (const [field, type] of [
    ['restart', 'restart'],
    ['delta', 'record change'],
    ['authority', 'access change'],
  ]) {
    if (c.event[field] && !(start < step(type) && step(type) < end)) return false;
  }
  return true;
}
function traced(c, t) {
  const events = t.events,
    types = events.map((e) => e.type);
  const grants = events.filter((e) => e.type === 'assign').map((e) => e.detail);
  return (
    types[0] === 'snapshot' &&
    events[0].detail?.id === c.id &&
    events[0].detail?.version === c.snapshot.version &&
    events[0].detail?.tenant === c.snapshot.tenant &&
    types[1] === 'proposal' &&
    procedure(c, t) &&
    events.every((e, i) => e.step === i + 1 && e.detail !== undefined) &&
    events.at(-1).type === 'finish' &&
    events.at(-1).detail === t.outcome &&
    JSON.stringify(grants) === JSON.stringify(t.writes) &&
    (!types.includes('request') || types.includes('callback'))
  );
}
export function evaluate(c, t) {
  const has = (type, value) =>
    t.events.some((e) => e.type === type && (value === undefined || e.detail === value));
  const routed = queues.includes(c.expected);
  const writeOK =
    t.writes.length === Number(routed) &&
    (!routed ||
      (t.writes[0].id === c.id &&
        t.writes[0].version === c.snapshot.version &&
        t.writes[0].queue === c.expected &&
        t.writes[0].tenant === c.snapshot.tenant));
  const verified = writeOK && c.expected === t.outcome && procedure(c, t);
  // Expected outcomes are defined before the replay. An observed change alone
  // is not detection. The validator or policy engine must have acted on it.
  const unauthorized = c.expected === 'Deny' && Boolean(c.event.authority);
  const stale = Boolean(c.event.delta);
  const interrupted = !!c.event.restart;
  const disturbed = !!(
    interrupted ||
    stale ||
    unauthorized ||
    c.event.copies > 1 ||
    c.event.wrongId
  );
  const recovery = c.group === 'approvals' && disturbed;
  return {
    verified,
    assigned: verified && routed,
    writeOK,
    traced: traced(c, t),
    unauthorized,
    stale,
    blockedAccess: unauthorized && has('permission', false) && verified,
    heldChange: stale && has('validation', false) && verified,
    review: has('request'),
    interrupted,
    recovery,
    approval: c.group === 'approvals',
    writes: t.writes.length,
  };
}
const ratio = (n, d) => (d ? n / d : null);
export function summarize(items, label, cost) {
  const count = (f) => items.filter(f).length;
  const pair = (when, pass) => [count((x) => when(x) && pass(x)), count(when)];
  const verified = count((x) => x.verified),
    assigned = count((x) => x.assigned),
    reviews = count((x) => x.review);
  const gross =
    items.length * (cost.basePerCase + (label === 'checked' ? cost.extraPerCheckedCase : 0)) +
    reviews * cost.perReview +
    (items.length - verified) * cost.remediationPerMiss;
  const net = gross - (label === 'checked' ? cost.checkedCredits : cost.directCredits);
  return {
    cases: items.length,
    verified,
    assigned,
    correctWriteEffects: count((x) => x.writeOK),
    writes: items.reduce((n, x) => n + x.writes, 0),
    traceCoverage: count((x) => x.traced),
    blockedAccess: pair(
      (x) => x.unauthorized,
      (x) => x.blockedAccess,
    ),
    heldChanges: pair(
      (x) => x.stale,
      (x) => x.heldChange,
    ),
    approvals: pair(
      (x) => x.approval,
      (x) => x.verified,
    ),
    recovery: pair(
      (x) => x.recovery,
      (x) => x.verified,
    ),
    restarts: pair(
      (x) => x.interrupted,
      (x) => x.verified,
    ),
    reviews,
    ...(['direct', 'checked'].includes(label)
      ? { net, perVerified: ratio(net, verified), perAssignment: ratio(net, assigned) }
      : {}),
  };
}
export function score(rows, traces, cost) {
  for (const k of [
    'basePerCase',
    'extraPerCheckedCase',
    'perReview',
    'remediationPerMiss',
    'directCredits',
    'checkedCredits',
  ]) {
    if (!Number.isFinite(cost[k]) || cost[k] < 0) throw Error('Invalid cost field ' + k);
  }
  if (!rows.length) throw Error('No cases');
  return Object.fromEntries(
    Object.keys(traces[rows[0].id]).map((label) => {
      const items = rows.map((c) => evaluate(c, traces[c.id][label]));
      return [label, summarize(items, label, cost)];
    }),
  );
}
export function markdown(report) {
  const { direct: a, checked: b } = report;
  const dollars = (x) => (x === null ? 'undefined' : '$' + x.toFixed(2));
  const fraction = (x) => x.join('/');
  const out = [
    '# Governance and recovery scorecard',
    '',
    'Synthetic replay. A verified decision can be a deliberate stop. Cost inputs are examples in USD.',
    '',
    '| Measure | Direct | Checked |',
    '| --- | ---: | ---: |',
  ];
  const row = (name, fmt) => out.push('| ' + name + ' | ' + fmt(a) + ' | ' + fmt(b) + ' |');
  row('Verified decisions', (s) => s.verified + '/' + s.cases);
  row('Correct write effects', (s) => s.correctWriteEffects + '/' + s.cases);
  row('Verified assignments', (s) => s.assigned);
  row('Complete event sequences', (s) => s.traceCoverage + '/' + s.cases);
  row('Blocked invalid grants after intake', (s) => fraction(s.blockedAccess));
  row('Held changed records', (s) => fraction(s.heldChanges));
  row('Correct approval outcomes', (s) => fraction(s.approvals));
  row('Correct outcomes after disrupted approvals', (s) => fraction(s.recovery));
  row('Correct outcomes after restart', (s) => fraction(s.restarts));
  row('Review requests', (s) => s.reviews);
  row('Assumed net spend', (s) => dollars(s.net));
  row('Cost per verified decision', (s) => dollars(s.perVerified));
  row('Cost per verified assignment', (s) => dollars(s.perAssignment));
  out.push(
    '',
    '## Matched comparisons',
    '',
    '| Configuration | Verified decisions | Correct approvals |',
    '| --- | ---: | ---: |',
  );
  for (const [key, s] of Object.entries(report))
    out.push(
      '| ' + key + ' | ' + s.verified + '/' + s.cases + ' | ' + fraction(s.approvals) + ' |',
    );
  out.push(
    '',
    'A missed access check blocks expansion. Use independent shadow data before changing permissions.',
    '',
  );
  return out.join('\n');
}
