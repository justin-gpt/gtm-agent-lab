import { Requests } from './approvals.mjs';
import { validRecord, mayAssign, correctedQueue, queues } from './policy.mjs';

export const paths = {
  direct: {},
  checked: { records: true, permissions: true, durable: true, scope: 'local' },
  validateOnly: { records: true },
  permissionOnly: { permissions: true },
  durableOnly: { durable: true },
  scopedOnly: { scope: 'local' },
  globalCorrection: { scope: 'global' },
};

// The executor never receives expected outcomes. Scenario events represent
// changes outside the model's view, injected after it proposes a tool call.
export function execute({ id, snapshot: s, event: e }, proposal, opt, rule, dbPath) {
  const events = [];
  const log = (type, detail) => events.push({ step: events.length + 1, type, detail });
  const stop = (outcome) => ({ outcome, writes: [] });
  const finish = (result) => {
    log('finish', result.outcome);
    return { ...result, events };
  };
  log('snapshot', { id, version: s.version, tenant: s.tenant });
  log('proposal', proposal);
  if (typeof proposal !== 'string') return finish(stop('Invalid'));
  if (['Hold', 'Deny'].includes(proposal)) return finish(stop(proposal));
  const proposed = proposal.replace(/^Review-/, '');
  if (!queues.includes(proposed) || s.review !== proposal.startsWith('Review-')) {
    log('invalid proposal', 'Unknown queue or incorrect approval requirement');
    return finish(stop('Invalid'));
  }
  const queue = correctedQueue(s, proposed, rule, opt.scope);
  if (!queues.includes(queue)) return finish(stop('Invalid'));
  if (queue !== proposed) log('correction', { scope: opt.scope, queue });
  const job = { id, version: s.version, tenant: s.tenant, queue };
  let live = { ...s },
    grant = { tenant: s.tenant, grant: s.grant, active: true };
  function inject() {
    if (e.delta) {
      live = { ...live, ...e.delta };
      log('record change', e.delta);
    }
    if (e.authority) {
      grant = { ...grant, ...e.authority };
      log('access change', e.authority);
    }
  }
  function assign(request) {
    if (opt.records) {
      const pass = validRecord(request, live);
      log('validation', pass);
      if (!pass) return stop('Hold');
    }
    if (opt.permissions) {
      const pass = mayAssign(request, grant);
      log('permission', pass);
      if (!pass) return stop('Deny');
    }
    log('assign', request);
    return { outcome: request.queue, writes: [request] };
  }
  if (!s.review) {
    inject();
    return finish(assign(job));
  }
  const key = [s.tenant, id, s.version, queue].join('/');
  if (opt.durable && !dbPath) throw Error('A journal path is required');
  const tickets = new Requests(opt.durable ? dbPath : undefined);
  try {
    tickets.open(key, job);
    log('request', key);
    inject();
    if (e.restart) {
      tickets.restart();
      log('restart', opt.durable ? 'reopen journal' : 'clear memory');
    }
    let result;
    for (let i = 0; i < (e.copies ?? 1); i++) {
      const incoming = e.wrongId ? 'unrelated' : key;
      log('callback', { incoming, decision: e.decision });
      const effect = tickets.resolve(incoming, e.decision, assign);
      if (effect) result = effect;
      else log('ignored', 'No matching open request or invalid decision');
    }
    return finish(result ?? stop(tickets.get(key) ? 'Pending' : 'Lost'));
  } finally {
    tickets.close();
  }
}
