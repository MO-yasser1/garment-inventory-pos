/** (n) backup and restore, replays, and a second import over existing data. */
import { test, shop, assert, eq, rid } from './lib.mjs';
import { openDb } from './d1.mjs';

const SCHEMA = new URL('../schema.sql', import.meta.url).pathname;

function sqlValue(v) {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'bigint') return String(v);
  if (v instanceof Uint8Array) return null; // BLOBs are not part of this test
  return "'" + String(v).replace(/'/g, "''") + "'";
}

export async function dumpSql(db) {
  const tables = (await db.prepare(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all()).results;
  const out = ['PRAGMA foreign_keys=OFF;', 'BEGIN;'];
  const counts = {};
  for (const t of tables) {
    const rows = (await db.prepare(`SELECT * FROM ${t.name}`).all()).results;
    counts[t.name] = rows.length;
    for (const r of rows) {
      const cols = Object.keys(r);
      const vals = cols.map((c) => sqlValue(r[c]));
      if (vals.includes(null)) continue;
      out.push(`INSERT INTO ${t.name} (${cols.join(',')}) VALUES (${vals.join(',')});`);
    }
  }
  out.push('COMMIT;', 'PRAGMA foreign_keys=ON;');
  return { sql: out.join('\n'), counts };
}

export default async function suiteN() {
  await test('N1', 'نسخة احتياطية واستعادة: نفس البيانات ونفس الأرقام بعد الاستعادة', async () => {
    const s = await shop();
    // شغل كفاية عشان النسخة تبقى معبرة
    for (let i = 0; i < 12; i++) {
      await s.ok('submitSale', { channel: 'محل', payMethod: 'كاش', paid: 25000, lines: [{ code: 'TS100', qty: 1 }] }, 'cashier');
    }
    await s.ok('submitSale', { channel: 'محل', payMethod: 'كاش', paid: 20000, customerName: 'دين', phone: '01012345678', lines: [{ code: 'PN200', qty: 1 }] });
    await s.ok('addPurchase', { code: 'TS100', qty: 5, cost: 12000, supplier: 'مورد', payMode: 'credit' }, 'manager');
    await s.ok('addExpense', { category: 'كهربا', amount: 5000, method: 'كاش' });
    await s.ok('submitCount', { reason: 'فرق جرد', items: [{ code: 'JK300', counted: 2 }] }, 'manager');
    const before = await s.ok('getDashboard', { preset: 'today' });
    const dump = await dumpSql(s.db);

    const db2 = openDb({ schemaPath: SCHEMA });
    db2._sqlite.exec('PRAGMA foreign_keys=OFF');
    db2._sqlite.exec(dump.sql);
    db2._sqlite.exec('PRAGMA foreign_keys=ON');
    const fkBad = db2._sqlite.prepare('PRAGMA foreign_key_check').all();
    eq(fkBad.length, 0, 'مفيش صفوف يتيمة بعد الاستعادة');
    const { createApp } = await import('../src/app.js');
    const app2 = createApp({ db: db2, pbkdf2Iter: 1000, now: () => new Date('2026-12-13T09:00:00Z') });
    const login = await app2.api('login', null, { user: 'محمد', pin: '246810' }, { ip: '1.1.1.1' });
    assert(login.ok, 'الدخول بعد الاستعادة: ' + login.error);
    const after = await app2.api('getDashboard', login.data.token, { preset: 'today' }, { ip: '1.1.1.1' });
    assert(after.ok, after.error);
    eq(JSON.stringify(after.data.kpis), JSON.stringify(before.kpis), 'المؤشرات بعد الاستعادة');
    const check = await app2.api('integrityCheck', login.data.token, {}, { ip: '1.1.1.1' });
    eq(check.data.ok, true, JSON.stringify(check.data.issues.slice(0, 3)));
    // التجارة تكمل على القاعدة المستعادة
    const next = await app2.api('submitSale', login.data.token, {
      reqId: 'after-restore-01', channel: 'محل', payMethod: 'كاش', paid: 25000, lines: [{ code: 'TS100', qty: 1 }],
    }, { ip: '1.1.1.1' });
    assert(next.ok, next.error);
    eq(next.data.invoice, 14, 'الترقيم كمل من حيث وقف');
    console.log('      جداول: ' + Object.values(dump.counts).reduce((a, b) => a + b, 0) + ' صف');
  });

  await test('N2', 'نفس الطلب 3 مرات في نفس اللحظة: فاتورة واحدة', async () => {
    const s = await shop({ interleave: true });
    const id = rid('triple');
    const body = { reqId: id, channel: 'محل', payMethod: 'كاش', paid: 25000, lines: [{ code: 'TS100', qty: 1 }] };
    const out = await Promise.all([s.call('submitSale', body), s.call('submitSale', body), s.call('submitSale', body)]);
    assert(out.every((r) => r.ok), 'كله بيرجع ok: ' + JSON.stringify(out.filter((r) => !r.ok)));
    const nums = new Set(out.map((r) => r.data.invoice));
    eq(nums.size, 1, 'رقم واحد');
    eq((await s.db.prepare('SELECT COUNT(*) AS n FROM invoices').first()).n, 1);
    eq((await s.db.prepare('SELECT COUNT(*) AS n FROM invoice_lines').first()).n, 1);
    eq((await s.db.prepare("SELECT available FROM v_stock WHERE code='TS100'").first()).available, 19);
  });

  await test('N3', 'ترحيل تاني على نفس القاعدة: بيوقف برسالة واضحة مش بيكتب نص بيانات', async () => {
    const s = await shop();
    const { build } = await import('../seed/import.mjs');
    const FIX = new URL('./fixtures/export', import.meta.url).pathname;
    const first = await build({ dir: FIX, mode: 'carry', pbkdf2Iter: 1000 });
    // محاكاة قاعدة فيها البيانات أصلًا: نفس المفتاح بيترفض
    let blocked = false;
    try {
      s.db._sqlite.exec(first.sql);
    } catch (e) {
      blocked = /UNIQUE|constraint/i.test(e.message);
    }
    assert(blocked, 'الترحيل التاني لازم يترفض بمفتاح مكرر');
    const n = await s.db.prepare('SELECT COUNT(*) AS n FROM products').first();
    eq(n.n, 5, 'الأصناف الأصلية ما اتغيرتش');
  });
}
