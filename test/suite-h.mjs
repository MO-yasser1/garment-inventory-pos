/** (h) the importer: an exported Sheet becomes a working shop. */
import { test, assert, eq } from './lib.mjs';
import { openDb } from './d1.mjs';
import { build } from '../seed/import.mjs';
import { createApp } from '../src/app.js';

const SCHEMA = new URL('../schema.sql', import.meta.url).pathname;
const FIX = new URL('./fixtures/export', import.meta.url).pathname;

export default async function suiteH() {
  await test('H1', 'ترحيل شيت قديم: الأصناف والديون والمستخدمين بيشتغلوا على طول', async () => {
    const r = await build({ dir: FIX, mode: 'carry', pbkdf2Iter: 1000 });
    eq(r.counts.products, 2);
    eq(r.counts.debts, 2);
    const db = openDb({ schemaPath: SCHEMA });
    db._sqlite.exec(r.sql);
    const app = createApp({ db, pbkdf2Iter: 1000, now: () => new Date('2026-12-13T09:00:00Z') });

    // الرصيد الحالي بقى الرصيد الافتتاحي
    const st = await db.prepare("SELECT code, available, price_cents FROM v_stock ORDER BY code").all();
    eq(st.results[0].available, 3, 'بنطلون');
    eq(st.results[1].available, 7, 'تيشيرت');
    eq(st.results[1].price_cents, 25000, 'السعر بالقروش');

    // الديون المرحّلة
    const login = await app.api('login', null, { user: 'محمد', pin: '123456' }, { ip: '1.1.1.1' });
    assert(login.ok, login.error);
    eq(login.data.mustChange, true, 'لازم يغيّر الكود بعد الترحيل');
    const blocked = await app.api('listDebtors', login.data.token, {}, { ip: '1.1.1.1' });
    eq(blocked.code, 'MUSTCHANGE');
    const changed = await app.api('changePin', login.data.token, { oldPin: '123456', newPin: '482615' }, { ip: '1.1.1.1' });
    assert(changed.ok, changed.error);
    const debtors = await app.api('listDebtors', login.data.token, {}, { ip: '1.1.1.1' });
    assert(debtors.ok, debtors.error);
    eq(debtors.data.total, 65000, '400 + 250 = 650 ج');
    eq(debtors.data.customers.length, 2);

    // بيع على الأساس المرحّل
    const sale = await app.api('submitSale', login.data.token, {
      reqId: 'imp-sale-0001', channel: 'محل', payMethod: 'كاش', paid: 25000,
      lines: [{ code: 'TS100', qty: 1 }],
    }, { ip: '1.1.1.1' });
    assert(sale.ok, sale.error);
    eq(sale.data.invoice, 43, 'الترقيم بيكمل بعد آخر فاتورة قديمة (42)');
    const after = await db.prepare("SELECT available FROM v_stock WHERE code='TS100'").first();
    eq(after.available, 6);
  });

  await test('H2', 'الترحيل بيوقف لو فيه بيانات مش مفهومة بدل ما يكتب نص بيانات', async () => {
    let err = null;
    try {
      await build({ dir: new URL('./fixtures/bad', import.meta.url).pathname, mode: 'carry', pbkdf2Iter: 1000 });
    } catch (e) { err = e; }
    assert(err && /الدوار|دور غير معروف|غير معروف/.test(err.message), err ? err.message : 'مافيش خطأ');
  });
}
