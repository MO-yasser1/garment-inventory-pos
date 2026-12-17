/** (b) money: integer piasters, no drift, no client-chosen money it should not choose. */
import { test, shop, assert, eq } from './lib.mjs';

export default async function suiteB() {
  await test('B1', 'الفلوس أعداد صحيحة بالقروش، والكسر بيترفض', async () => {
    const s = await shop();
    const boot = await s.ok('bootstrap', {});
    eq(boot.api.money, 'piasters', 'العقد بيعلن الوحدة');
    const r = await s.call('submitSale', { channel: 'محل', payMethod: 'كاش', paid: 25000, lines: [{ code: 'TS100', qty: 1, price: 25000.5 }] });
    assert(!r.ok, 'سعر بكسر قرش لازم يترفض');
    eq(r.code, 'MONEY_INTEGER', 'كود واضح');
    let strict = false;
    try {
      await s.db.prepare("INSERT INTO products (store_id, code, code_key, model, cost_cents, price_cents) VALUES (1,'X','X','x',12.5,1)").run();
    } catch (e) { strict = /INTEGER|datatype|real/i.test(e.message); }
    assert(strict, 'STRICT على العمود لازم يمنع الكسر حتى مباشرة في القاعدة');
  });

  await test('B2', 'الحساب دقيق للقرش: 3 × 33.33 = 99.99 بالظبط', async () => {
    const s = await shop();
    const sale = await s.ok('submitSale', {
      channel: 'محل', payMethod: 'كاش', paid: 9999,
      lines: [{ code: 'TS100', qty: 3, price: 3333 }],
    });
    eq(sale.total, 9999);
    const b = await s.db.prepare('SELECT net_cents FROM v_invoice_balance WHERE number = ?').bind(sale.invoice).first();
    eq(b.net_cents, 9999, 'الإجمالي في القاعدة = الإجمالي اللي اتعرض');
    const d = await s.ok('getDashboard', { preset: 'today' });
    const rev = d.kpis.find((k) => k.label === 'إجمالي المبيعات');
    eq(rev.value, 9999, 'التقرير بنفس القرش');
  });

  await test('B3', 'الخصم والمدفوع متحكمين على السيرفر', async () => {
    const s = await shop();
    let r = await s.call('submitSale', { channel: 'محل', payMethod: 'كاش', paid: 25000, lines: [{ code: 'TS100', qty: 1, discount: 30000 }] });
    assert(!r.ok, 'خصم أكبر من السطر لازم يترفض');
    r = await s.call('submitSale', { channel: 'محل', payMethod: 'كاش', paid: 30000, lines: [{ code: 'TS100', qty: 1 }] });
    assert(!r.ok, 'مدفوع أكبر من الإجمالي لازم يترفض');
    // كاشير: الخصم مقفول في الإعدادات الافتراضية
    r = await s.call('submitSale', { channel: 'محل', payMethod: 'كاش', paid: 24000, lines: [{ code: 'TS100', qty: 1, discount: 1000 }] }, 'cashier');
    assert(!r.ok, 'الكاشير ممنوع يخصم');
    assert(/الخصم مش مسموح/.test(r.error), r.error);
  });

  await test('B4', 'السعر مش من إيد الكاشير', async () => {
    const s = await shop();
    const c = await s.ok('submitSale', { channel: 'محل', payMethod: 'كاش', paid: 25000, lines: [{ code: 'TS100', qty: 1, price: 1 }] }, 'cashier');
    eq(c.total, 25000, 'سعر القايمة بيتفرض على الكاشير');
    const o = await s.ok('submitSale', { channel: 'محل', payMethod: 'كاش', paid: 30000, lines: [{ code: 'TS100', qty: 1, price: 30000 }] });
    eq(o.total, 30000, 'المالك بيعدّل السعر');
  });

  await test('B5', 'مبيعات اليوم = التقارير = قفل الدرج، بنفس القرش', async () => {
    const s = await shop();
    await s.ok('submitSale', { channel: 'محل', payMethod: 'كاش', paid: 25000, lines: [{ code: 'TS100', qty: 1 }] });
    await s.ok('submitSale', { channel: 'محل', payMethod: 'كاش', paid: 0, lines: [{ code: 'PN200', qty: 1 }], customerName: 'سمير', phone: '01098765432', paid: 0 });
    const sum = await s.ok('getSummary', {}, 'manager');
    const dash = await s.ok('getDashboard', { preset: 'today' });
    const close = await s.ok('getCashClose', { opening: 0 });
    eq(sum.total, 80000, 'ملخص اليوم');
    eq(dash.kpis.find((k) => k.label === 'إجمالي المبيعات').value, 80000, 'لوحة التقارير');
    eq(close.cashSales, 25000, 'الكاش اللي في الدرج');
    eq(close.expected, 25000, 'المتوقع في الدرج');
  });
}
