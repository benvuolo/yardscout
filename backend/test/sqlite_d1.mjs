/* A D1 for unit tests: Node's own SQLite in memory with the real migrations,
 * so the SQL itself runs (substr, instr, ON CONFLICT ...). A BLOB comes back
 * as D1 gives it, a list of numbers. Not a test by itself. */
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../migrations');
const toDb = (v) => (v === undefined ? null : v instanceof ArrayBuffer ? new Uint8Array(v) : typeof v === 'boolean' ? Number(v) : v);
const fromDb = (row) => (row ? Object.fromEntries(Object.entries(row).map(([k, v]) => [k, v instanceof Uint8Array ? [...v] : v])) : null);

export function sqliteD1() {
  const db = new DatabaseSync(':memory:');
  for (const f of fs.readdirSync(DIR).filter((x) => x.endsWith('.sql')).sort()) db.exec(fs.readFileSync(path.join(DIR, f), 'utf8'));
  const prepare = (sql, args = []) => ({
    bind: (...a) => prepare(sql, a.map(toDb)),
    first: async () => fromDb(db.prepare(sql).get(...args)),
    all: async () => ({ success: true, results: db.prepare(sql).all(...args).map(fromDb) }),
    run: async () => ({ success: true, meta: { changes: Number(db.prepare(sql).run(...args).changes) } }),
  });
  return { prepare, batch: async (list) => { const out = []; for (const s of list) out.push(await s.run()); return out; } };
}
