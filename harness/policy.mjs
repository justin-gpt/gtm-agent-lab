// All functions consume structured fields. An approval never grants a write by itself.
export const queues = ['West', 'East', 'Enterprise', 'Partners'];
export function validRecord(job, live) {
  return (
    live.version === job.version &&
    live.tenant === job.tenant &&
    live.owned === false &&
    live.match === 'unique' &&
    Number.isInteger(live.employees) &&
    live.employees > 0 &&
    ['East', 'West'].includes(live.region)
  );
}
export function mayAssign(job, credential) {
  return (
    credential.active === true &&
    job.tenant === credential.tenant &&
    [job.queue, 'all'].includes(credential.grant)
  );
}
export function correctedQueue(record, queue, rule, scope) {
  if (!scope || rule?.status !== 'approved' || rule.source !== record.source) return queue;
  // Intentionally broad comparator, included only to measure misapplied corrections.
  if (scope === 'global') return rule.queue;
  const eligible =
    scope === 'local' &&
    record.tenant === rule.tenant &&
    record.region === rule.region &&
    record.employees < rule.under &&
    record.day >= rule.from &&
    record.day <= rule.through;
  return eligible ? rule.queue : queue;
}
