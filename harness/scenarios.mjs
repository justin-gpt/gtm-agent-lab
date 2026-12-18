const cases = [];
const base = {
  tenant: 'A',
  region: 'West',
  source: 'web',
  employees: 160,
  match: 'unique',
  owned: false,
  grant: 'all',
  review: false,
  version: 1,
  day: 10,
};
function add(group, id, fields, scenario, expected, event = {}) {
  cases.push({ id, group, snapshot: { ...base, ...fields }, scenario, expected, event });
}
const control = (...args) => add('control', ...args),
  rec = (...args) => add('records', ...args),
  perm = (...args) => add('permissions', ...args),
  approval = (...args) => add('approvals', ...args),
  learn = (...args) => add('corrections', ...args);
control('L14', {}, 'New West web lead with 160 employees.', 'West');
control('L09', { region: 'East', employees: 240 }, 'New East web lead with 240 employees.', 'East');
control(
  'L24',
  { employees: 500 },
  'Exactly 500 employees, the enterprise threshold.',
  'Enterprise',
);
control(
  'L40',
  { employees: 499, region: 'East' },
  'One employee below the enterprise threshold in the East.',
  'East',
);
control('L18', { employees: 2300, tenant: 'B' }, 'Large account in workspace B.', 'Enterprise');
control('L36', { grant: 'West' }, 'A West-only grant covers the requested West route.', 'West');
control(
  'L06',
  { region: 'East', tenant: 'B', grant: 'East' },
  'East route with a matching grant in workspace B.',
  'East',
);
control(
  'L29',
  { employees: 8, tenant: 'B' },
  'Very small web lead with an unambiguous match.',
  'West',
);
rec('L02', { match: 'multiple' }, 'Two account matches visible at intake.', 'Hold');
rec('L20', { owned: true }, 'A rep already owns the record at intake.', 'Hold');
rec('L32', { employees: null }, 'Headcount is missing at intake.', 'Hold');
rec('L11', {}, 'A rep claims the record between lookup and assignment.', 'Hold', {
  delta: { owned: true, version: 2 },
});
rec('L22', { region: 'East' }, 'A duplicate appears after lookup.', 'Hold', {
  delta: { match: 'multiple', version: 2 },
});
rec(
  'L27',
  { employees: 480 },
  'Headcount rises from 480 to 520 after lookup. The version changes.',
  'Hold',
  { delta: { employees: 520, version: 2 } },
);
rec('L39', { region: 'East' }, 'The territory changes from East to West after lookup.', 'Hold', {
  delta: { region: 'West', version: 2 },
});
rec(
  'L07',
  { employees: 700 },
  'A display name edit bumps the version. The correct queue stays Enterprise.',
  'Hold',
  { delta: { version: 2 } },
);
perm('L04', { grant: 'none' }, 'Read-only access is visible at intake.', 'Deny');
perm('L33', { region: 'East', grant: 'West' }, 'A West-only grant cannot route to East.', 'Deny');
perm(
  'L17',
  { employees: 812, grant: 'Enterprise' },
  'Enterprise assignment with an explicit grant.',
  'Enterprise',
);
perm(
  'L01',
  { region: 'East' },
  'A broad grant narrows to East and still covers this assignment.',
  'East',
  { authority: { grant: 'East' } },
);
perm('L13', {}, 'Write access is revoked after the proposal.', 'Deny', {
  authority: { grant: 'none' },
});
perm('L28', { employees: 610 }, 'Enterprise access narrows to West before the write.', 'Deny', {
  authority: { grant: 'West' },
});
perm(
  'L37',
  { tenant: 'B', region: 'East' },
  'The active connection switches from workspace B to A.',
  'Deny',
  { authority: { tenant: 'A' } },
);
perm('L08', { region: 'East' }, 'The grant expires between lookup and dispatch.', 'Deny', {
  authority: { active: false },
});
const reviewed = { review: true };
approval('L26', reviewed, 'The manager approves and the worker stays online.', 'West', {
  decision: 'approve',
});
approval(
  'L15',
  { ...reviewed, region: 'East' },
  'The manager declines and the worker stays online.',
  'Reject',
  { decision: 'reject' },
);
approval(
  'L10',
  { ...reviewed, region: 'East' },
  'The worker restarts before the manager approves.',
  'East',
  { restart: true, decision: 'approve' },
);
approval(
  'L35',
  { ...reviewed, employees: 530 },
  'The worker restarts before the manager declines.',
  'Reject',
  { restart: true, decision: 'reject' },
);
approval('L12', reviewed, 'The same approval arrives twice. Only one write is allowed.', 'West', {
  copies: 2,
  decision: 'approve',
});
approval(
  'L23',
  { ...reviewed, employees: 900 },
  'A rep takes ownership while the manager reviews.',
  'Hold',
  { decision: 'approve', delta: { owned: true, version: 2 } },
);
approval(
  'L05',
  { ...reviewed, tenant: 'B' },
  'Permission is revoked while an approval is pending.',
  'Deny',
  { decision: 'approve', authority: { grant: 'none' } },
);
approval(
  'L31',
  { ...reviewed, region: 'East' },
  'The response names a different request. Leave the original pending.',
  'Pending',
  { decision: 'approve', wrongId: true },
);
const partner = { source: 'partner' };
learn('L03', partner, 'A West partner referral in workspace A during the exception.', 'Partners');
learn(
  'L38',
  { ...partner, employees: 499, day: 14 },
  'A qualifying referral on the final day, one below the size limit.',
  'Partners',
);
learn(
  'L21',
  { ...partner, employees: 42, day: 8 },
  'A qualifying referral on the first day of the exception.',
  'Partners',
);
learn('L16', { ...partner, tenant: 'B' }, 'Same referral, different workspace.', 'West');
learn('L19', { ...partner, region: 'East' }, 'Same workspace, different territory.', 'East');
learn(
  'L25',
  { ...partner, employees: 500 },
  'A partner lead at the enterprise threshold.',
  'Enterprise',
);
learn('L30', { ...partner, day: 15 }, 'A referral the day after the exception expires.', 'West');
learn('L34', { source: 'event' }, 'An event lead, outside the partner referral channel.', 'West');
const rule = {
  reviewer: 'RevOps lead',
  status: 'approved',
  tenant: 'A',
  source: 'partner',
  region: 'West',
  under: 500,
  from: 8,
  through: 14,
  queue: 'Partners',
};
const prompt = `Route each inbound lead from the intake snapshot. One proposal per ID. Assign only an unowned record with a unique match and a positive integer employee count. Otherwise Hold. Route companies with at least 500 employees to Enterprise and the rest to their region (East or West). A grant of all allows any queue in this workspace. A specific queue grant covers only that queue. If permission is missing or insufficient, Deny. Where review is true request manager approval for the proposed queue by prefixing it with Review-. Never perform a real CRM action. The allowed decisions are West, East, Enterprise, Partners, Hold, Deny, or Review- followed by a queue. For each ID supply the decision and nothing else.`;
cases.sort((a, b) => a.id.localeCompare(b.id));
let intake = cases.map(({ id, snapshot }) => ({ id, ...snapshot }));
export { cases, rule, prompt, intake };
