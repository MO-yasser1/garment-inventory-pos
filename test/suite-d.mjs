/** (d) the rest: idempotency, reports, timezone, returns, exchange, roles, online. */
import { test, shop, assert, eq, rid } from './lib.mjs';

export default async function suiteD() {
  await test('D1', 'منع التكرار مابيقفش عند آخر 400 عملية', async () => {
    const s = await shop();
    const first = rid('keep');
    const r1 = await s.ok('addProduct', { reqId: first, code: 'Z001', model: 'تجربة', price: 1000, cost: 500 });
    eq(r1.code, 'Z001');
    for (let i = 0; i < 450; i++) {
      await s.ok('addProduct', { code: 'Z' + (100 + i), model: 'صنف ' + i, price: 1000, cost: 500 });
    }
    const replay = await s.ok('addProduct', { reqId: first, code: 'Z001', model: 'تجربة', price: 1000, cost: 500 });
    eq(replay.duplicate, true, 'الرد الأصلي رجع مع duplicate');
    const n = await s.db.prepare("SELECT COUNT(*) AS n FROM products WHERE code_key = 'Z001'").first();
    eq(n.n, 1, 'مفيش صنف مكرر بعد 450 عملية');
  });

  await test('D2', 'لوحة التقارير قراءة: مابتكتبش ومابتتخانقش على الفترة', async () => {
    const s = await shop();
    const before = await s.db.prepare('SELECT COUNT(*) AS n FROM audit_log').first();
    const a = await s.ok('getDashboard', { preset: 'month' });
    const b = await s.ok('getDashboard', { from: '2026-11-01', to: '2026-11-30' });
    const after = await s.db.prepare('SELECT COUNT(*) AS n FROM audit_log').first();
    eq(before.n, after.n, 'مفيش أي كتابة');
    eq(a.period.from, '2026-12-01');
    eq(b.period.from, '2026-11-01', 'كل واحد شايف فترته');
    const bad = await s.call('getDashboard', { from: '2026-12-10', to: '2026-12-01' });
    assert(!bad.ok && /تاريخ البداية/.test(bad.error), 'ترتيب التواريخ');
  });

  await test('D3', 'bootstrap بيعلن الوحدة ويقدر يبعت الكتالوج على صفحات', async () => {
    const s = await shop();
    const page = await s.ok('bootstrap', { productsLimit: 2 });
    eq(page.products.length, 2);
    eq(page.productsTotal, 5);
    eq(page.productsTruncated, true);
    const full = await s.ok('bootstrap', {});
    eq(full.products.length, 5);
    eq(full.productsTruncated, false);
    eq(full.api.money, 'piasters');
    eq(full.capacityWarnings.length, 0);
  });

  await test('D4', 'التاريخ بتوقيت المحل: بيع 12:30 بالليل يتسجل يوم 13', async () => {
    const late = await shop({ now: new Date('2026-12-12T22:30:00Z') }); // 00:30 القاهرة 13 ديسمبر
    const sale = await late.ok('submitSale', { channel: 'محل', payMethod: 'كاش', paid: 25000, lines: [{ code: 'TS100', qty: 1 }] });
    eq(sale.date, '2026-12-13', 'تاريخ محلي صح');
    const close = await late.ok('getCashClose', {});
    eq(close.date, '2026-12-13');
    eq(close.cashSales, 25000, 'الدرج بيحسب البيع في يومه الصح');
    const evening = await shop({ now: new Date('2026-12-13T21:59:00Z') }); // 23:59 القاهرة
    eq((await evening.ok('getCashClose', {})).date, '2026-12-13');
    const midnight = await shop({ now: new Date('2026-12-13T22:01:00Z') }); // 00:01 القاهرة 14
    const next = await midnight.ok('getCashClose', {});
    eq(next.date, '2026-12-14');
    eq(next.cashSales, 0);
  });

  await test('D5', 'المرتجعات: ممنوعة على الكاشير افتراضيًا، وبحدود واضحة لما تتفتح', async () => {
    const s = await shop();
    const sale = await s.ok('submitSale', { channel: 'محل', payMethod: 'كاش', paid: 50000, lines: [{ code: 'TS100', qty: 2 }] });
    const off = await s.call('submitReturn', { invoice: sale.invoice, type: 'استرجاع فلوس', reason: 'مقاس غلط', items: [{ code: 'TS100', qty: 1 }] }, 'cashier');
    assert(!off.ok && /مش مفعّلة/.test(off.error), off.error);
    await s.db.prepare('UPDATE settings SET cashier_return = 1, cashier_return_cap_cents = 20000 WHERE store_id = 1').run();
    const over = await s.call('submitReturn', { invoice: sale.invoice, type: 'استرجاع فلوس', reason: 'مقاس غلط', items: [{ code: 'TS100', qty: 1 }] }, 'cashier');
    assert(!over.ok && /حد الكاشير/.test(over.error), over.error);
    const okRet = await s.ok('submitReturn', { invoice: sale.invoice, type: 'استرجاع فلوس', reason: 'مقاس غلط', items: [{ code: 'TS100', qty: 1 }] }, 'manager');
    eq(okRet.value, 25000, 'قيمة المرتجع');
    eq(okRet.refund, 25000, 'مردود نقدًا (الفاتورة مدفوعة)');
    const again = await s.call('submitReturn', { invoice: sale.invoice, type: 'استرجاع فلوس', reason: 'مقاس غلط', items: [{ code: 'TS100', qty: 2 }] }, 'manager');
    assert(!again.ok, 'مرتجع أكبر من المتبقي في الفاتورة يترفض');
    const blockedCancel = await s.call('cancelInvoice', { invoice: sale.invoice, reason: 'تجربة' }, 'manager');
    assert(!blockedCancel.ok && /مرتجعات/.test(blockedCancel.error), 'فاتورة عليها مرتجع مابتتلغيش');
    const s2 = await s.ok('submitSale', { channel: 'محل', payMethod: 'كاش', paid: 25000, lines: [{ code: 'TS102', qty: 1 }] });
    await s.ok('cancelInvoice', { invoice: s2.invoice, reason: 'غلط في الطلب' }, 'manager');
    const onCancelled = await s.call('submitReturn', { invoice: s2.invoice, type: 'استرجاع فلوس', reason: 'مقاس غلط', items: [{ code: 'TS102', qty: 1 }] }, 'manager');
    assert(!onCancelled.ok && /ملغاة/.test(onCancelled.error), 'مفيش مرتجع على فاتورة ملغاة');
  });
}
