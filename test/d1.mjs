/**
 * A D1-compatible adapter over node:sqlite, so the whole Worker can be run and
 * tested on a laptop with no Cloudflare account, no network and no wrangler.
 *
 * The surface implemented is the one the Worker uses: prepare().bind().all()/
 * first()/run(), batch() as one transaction, exec().
 */
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

function wrap(sqlite, sql) {
  const stmt = sqlite.prepare(sql);
  let params = [];
  const api = {
    sql,
    get params() { return params; },
    bind(...args) {
      params = args.map((v) => {
        if (v === undefined) return null;
        if (typeof v === 'boolean') return v ? 1 : 0;
        return v;
      });
      return api;
    },
    _rows() { return stmt.all(...params); },
    async all() { return { results: api._rows(), success: true, meta: {} }; },
    async first() {
      const rows = api._rows();
      return rows.length ? rows[0] : null;
    },
    async run() {
      if (/\bRETURNING\b/i.test(sql)) {
        const rows = stmt.all(...params);
        return { results: rows, success: true, meta: { changes: rows.length } };
      }
      const r = stmt.run(...params);
      return { success: true, meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
    },
    _runSync() {
      if (/\bRETURNING\b/i.test(sql)) {
        const rows = stmt.all(...params);
        return { results: rows, success: true, meta: { changes: rows.length } };
      }
      const r = stmt.run(...params);
      return { results: [], success: true, meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
    },
  };
  return api;
}

export function openDb({ file = ':memory:', schemaPath, interleave = false } = {}) {
  const sqlite = new DatabaseSync(file);
  sqlite.exec('PRAGMA foreign_keys = ON');
  if (schemaPath) sqlite.exec(readFileSync(schemaPath, 'utf8'));

  const db = {
    prepare(sql) { return wrap(sqlite, sql); },
    async batch(stmts) {
      if (interleave) await new Promise((r) => setImmediate(r));
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        const out = stmts.map((s) => s._runSync());
        sqlite.exec('COMMIT');
        return out;
      } catch (e) {
        try { sqlite.exec('ROLLBACK'); } catch { /* already rolled back */ }
        throw e;
      }
    },
    async exec(sql) { sqlite.exec(sql); },
    _sqlite: sqlite,
    close() { sqlite.close(); },
  };
  return db;
}
