import { DatabaseSync } from 'node:sqlite';

// A single worker with a local journal. The simulated effect is saved in the
// same transaction as the decision. A remote CRM needs its own idempotency key.
export class Requests {
  constructor(path) {
    this.path = path;
    this.restart();
  }
  restart() {
    this.close();
    this.memory = new Map();
    if (this.path) {
      this.db = new DatabaseSync(this.path);
      this.db.exec(
        'CREATE TABLE IF NOT EXISTS requests (id TEXT PRIMARY KEY, job TEXT, result TEXT)',
      );
    }
  }
  close() {
    this.db?.close();
    this.db = undefined;
  }
  open(id, job) {
    const data = JSON.stringify(job);
    if (this.db) this.db.prepare('INSERT INTO requests(id,job) VALUES(?,?)').run(id, data);
    else this.memory.set(id, { job: data, result: null });
  }
  get(id) {
    return this.db
      ? this.db.prepare('SELECT job,result FROM requests WHERE id=?').get(id)
      : this.memory.get(id);
  }
  resolve(id, decision, apply) {
    if (!['approve', 'reject'].includes(decision)) return undefined;
    this.db?.exec('BEGIN IMMEDIATE');
    try {
      const ticket = this.get(id);
      let result;
      if (ticket && ticket.result === null) {
        result =
          decision === 'reject' ? { outcome: 'Reject', writes: [] } : apply(JSON.parse(ticket.job));
        const data = JSON.stringify(result);
        if (this.db) this.db.prepare('UPDATE requests SET result=? WHERE id=?').run(data, id);
        else ticket.result = data;
      }
      this.db?.exec('COMMIT');
      return result;
    } catch (error) {
      this.db?.exec('ROLLBACK');
      throw error;
    }
  }
}
