/**
 * Small SQL builders. D1 allows at most 100 bound parameters per statement and
 * a batch is one transaction, so bulk inserts are grouped into as few
 * statements as the parameter budget allows and still run atomically.
 */

export const PARAM_BUDGET = 90;

/** Build the INSERT statements for many rows, honouring the per-statement parameter budget. */
export function insertMany(db, table, cols, rows) {
  if (!rows.length) return [];
  const per = Math.max(1, Math.floor(PARAM_BUDGET / cols.length));
  const stmts = [];
  for (let i = 0; i < rows.length; i += per) {
    const chunk = rows.slice(i, i + per);
    const values = chunk.map(() => '(' + cols.map(() => '?').join(',') + ')').join(',');
    const flat = [];
    for (const r of chunk) {
      if (r.length !== cols.length) throw new Error(`insertMany: row width ${r.length} != ${cols.length} for ${table}`);
      flat.push(...r);
    }
    stmts.push(db.prepare(`INSERT INTO ${table} (${cols.join(',')}) VALUES ${values}`).bind(...flat));
  }
  return stmts;
}

export function placeholders(n) {
  return new Array(n).fill('?').join(',');
}
