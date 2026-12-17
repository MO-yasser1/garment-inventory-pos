/** (m) harder concurrency: the same row, the same money, at the same moment. */
import { test, shop, assert, eq } from './lib.mjs';

export default async function suiteM() {
  await test('M1', '40 بيع متزامن على 50 قطعة: 25 بس بينجحوا والمخزون بيقف على صفر', async () => {
    const s = await shop({ interleave: true });
    await s.ok('addProduct', { code: 'RACE', model: 'صنف', price: 1000, cost: 500, opening: 50 });
    const jobs = [];
    for (let i = 0; i < 40; i++) {
      jobs.push(s.call('submitSale', { channel: 'محل', payMethod: 'كاش', paid: 2000, lines: [{ code: 'RACE', qty: 2 }] }));
    }
    const out = await Promise.all(jobs);
    const okCount = out.filter((r) => r.ok).length;
    eq(okCount, 25, 'اللي نجح');
    const st = await s.db.prepare("SELECT available FROM v_stock WHERE code='RACE'").first();
    eq(st.available, 0, 'المخزون وقف على صفر مش سالب');
    const nums = out.filter((r) => r.ok).map((r) => r.data.invoice);
    eq(new Set(nums).size, 25, 'كل فاتورة برقم مختلف');
    const close = await s.ok('getCashClose', { opening: 0 });
    eq(close.cashSales, 25 * 2000, 'الدرج = 25 فاتورة بس');
  });

  await test('M2', '8 مرتجعات متزامنة على 5 قطع متبقية: الإجمالي مابيعديش 5', async () => {
    const s = await shop({ interleave: true });
    const sale = await s.ok('submitSale', { channel: 'محل', payMethod: 'كاش', paid: 125000, lines: [{ code: 'TS100', qty: 5 }] });
    const jobs = [];
    for (let i = 0; i < 8; i++) {
      jobs.push(s.call('submitReturn', {
        invoice: sale.invoice, type: 'استرجاع فلوس', reason: 'مقاس غلط',
        items: [{ code: 'TS100', qty: 1 }], refundMethod: 'كاش',
      }, 'manager'));
    }
    const out = await Promise.all(jobs);
    const okCount = out.filter((r) => r.ok).length;
    const inv = await s.ok('lookupInvoice', { invoice: sale.invoice });
    const returned = inv.lines[0].returned;
    assert(returned <= 5, 'المرتجع الكلي ' + returned + ' أكبر من 5');
    eq(okCount, returned, 'عدد الناجح = عدد القطع المرتجعة');
    const b = await s.db.prepare('SELECT COALESCE(SUM(value_cents),0) AS v FROM returns').first();
    eq(b.v, returned * 25000, 'قيمة المرتجعات مطابقة للقطع');
  });

  await test('M3', '6 دفعات متزامنة على فاتورة واحدة: الإجمالي مابيعديش المتبقي', async () => {
    const s = await shop({ interleave: true });
    const sale = await s.ok('submitSale', {
      channel: 'محل', payMethod: 'كاش', paid: 0, customerName: 'متزامن', phone: '01000000009',
      lines: [{ code: 'TS100', qty: 1 }],
    });
    eq(sale.remaining, 25000);
    const jobs = [];
    for (let i = 0; i < 6; i++) {
      jobs.push(s.call('addPayment', { invoice: sale.invoice, amount: 10000, method: 'كاش' }, 'manager'));
    }
    const out = await Promise.all(jobs);
    const paid = out.filter((r) => r.ok).length;
    eq(paid, 2, '500 جنيه بس بتتغطى بـ 100 × 2... يعني 2 دفعات من 100');
    const b = await s.db.prepare('SELECT COALESCE(SUM(amount_cents),0) AS v FROM customer_payments WHERE is_down_payment = 0').first();
    eq(b.v, 20000, 'المسجل 200 مش أكتر');
  });

  await test('M4', 'تعديلين متزامنين على نفس الفاتورة: واحد بس بينجح', async () => {
    const s = await shop({ interleave: true });
    const sale = await s.ok('submitSale', { channel: 'محل', payMethod: 'كاش', paid: 25000, lines: [{ code: 'TS100', qty: 1 }] });
    const a = s.call('editInvoice', { invoice: sale.invoice, lines: [{ code: 'TS100', qty: 2 }] }, 'manager');
    const b = s.call('editInvoice', { invoice: sale.invoice, lines: [{ code: 'TS100', qty: 3 }] }, 'manager');
    const [ra, rb] = await Promise.all([a, b]);
    eq((ra.ok ? 1 : 0) + (rb.ok ? 1 : 0), 1, 'واحد بس');
    const inv = await s.db.prepare('SELECT status, replaced_by_id FROM invoices WHERE number = ?').bind(sale.invoice).first();
    eq(inv.status, 'replaced');
    assert(inv.replaced_by_id, 'الربط بالبديلة');
    const opens = await s.db.prepare("SELECT COUNT(*) AS n FROM invoices WHERE status = 'open'").first();
    eq(opens.n, 1, 'فاتورة مفتوحة واحدة');
  });

  await test('M5', 'جردين متزامنين لنفس الصنف: النتيجة واحدة من القيمتين مش مجموعهم', async () => {
    const s = await shop({ interleave: true });
    const a = s.call('submitCount', { reason: 'فرق جرد', items: [{ code: 'TS100', counted: 10 }] }, 'manager');
    const b = s.call('submitCount', { reason: 'فرق جرد', items: [{ code: 'TS100', counted: 15 }] }, 'manager');
    const [ra, rb] = await Promise.all([a, b]);
    assert(ra.ok || rb.ok, 'واحد على الأقل ينجح');
    const st = await s.db.prepare("SELECT available FROM v_stock WHERE code='TS100'").first();
    assert([10, 15].includes(st.available), 'المخزون ' + st.available + ' مش من القيمتين');
    const adj = await s.db.prepare('SELECT COALESCE(SUM(qty_diff),0) AS d FROM stock_adjustments').first();
    eq(adj.d, st.available - 20, 'الفرق المسجل مطابق للمخزون');
  });

  await test('M6', '100 عملية مختلطة في نفس اللحظة: مفيش فاتورة ناقصة ولا رقم مكرر', async () => {
    const s = await shop({ interleave: true });
    await s.ok('addProduct', { code: 'MIX', model: 'صنف', price: 1000, cost: 500, opening: 400 });
    const jobs = [];
    for (let i = 0; i < 100; i++) {
      const who = ['owner', 'manager', 'cashier'][i % 3];
      jobs.push(s.call('submitSale', { channel: 'محل', payMethod: 'كاش', paid: 1000, lines: [{ code: 'MIX', qty: 1 }] }, who));
    }
    const out = await Promise.all(jobs);
    const okCount = out.filter((r) => r.ok).length;
    eq(okCount, 100, 'كلهم نجحوا: ' + JSON.stringify(out.filter((r) => !r.ok).slice(0, 2)));
    const nums = out.map((r) => r.data.invoice).sort((a, b) => a - b);
    eq(new Set(nums).size, 100, '100 رقم مختلف');
    eq(nums[99], 100, 'آخر رقم 100');
    const st = await s.db.prepare("SELECT available FROM v_stock WHERE code='MIX'").first();
    eq(st.available, 300);
    const lines = await s.db.prepare('SELECT COUNT(*) AS n FROM invoice_lines').first();
    eq(lines.n, 100, 'سطر واحد لكل فاتورة');
  });
}
