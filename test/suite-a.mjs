/** (a) work-stoppers: the things that stopped the shop or corrupted stock. */
import { test, shop, assert, eq, rid } from './lib.mjs';

export default async function suiteA() {
  await test('A1', 'حد المخزون بقى شرط SQL، والبيع الأخير مابيتكررش', async () => {
    const s = await shop();
    const first = await s.ok('submitSale', { channel: 'محل', payMethod: 'كاش', paid: 330000, lines: [{ code: 'JK300', qty: 3 }] });
    eq(first.total, 330000, 'total');
    const second = await s.call('submitSale', { channel: 'محل', payMethod: 'كاش', paid: 110000, lines: [{ code: 'JK300', qty: 1 }] });
    assert(!second.ok, 'بيع تاني من صنف خلص لازم يفشل');
    assert(/المتاح من/.test(second.error), 'رسالة عربية واضحة، مش نص استثناء: ' + second.error);
    // الحارس على مستوى قاعدة البيانات نفسه: إدخال سطر مباشر بيتصد
    let blocked = false;
    try {
      await s.db.prepare(`INSERT INTO invoice_lines (invoice_id, line_no, product_id, code_snapshot, qty,
        unit_price_cents, discount_cents, unit_cost_cents, occurred_on, is_reversal, created_at)
        VALUES (1, 9, (SELECT id FROM products WHERE code='JK300'), 'JK300', 5, 1, 0, 1, '2026-12-13', 0, 'x')`).run();
    } catch (e) { blocked = /STOCK/.test(e.message); }
    assert(blocked, 'trigger المخزون لازم يمنع حتى الكتابة المباشرة');
  });

  await test('A1b', 'كاشيرين بيبيعوا آخر قطعة في نفس اللحظة: واحدة بس بتنجح', async () => {
    const s = await shop({ interleave: true });
    const a = s.call('submitSale', { channel: 'محل', payMethod: 'كاش', paid: 330000, lines: [{ code: 'JK300', qty: 3 }] });
    const b = s.call('submitSale', { channel: 'محل', payMethod: 'كاش', paid: 330000, lines: [{ code: 'JK300', qty: 3 }] });
    const [ra, rb] = await Promise.all([a, b]);
    const okCount = (ra.ok ? 1 : 0) + (rb.ok ? 1 : 0);
    eq(okCount, 1, 'لازم واحدة تنجح وواحدة ترفض');
    const st = await s.db.prepare("SELECT available FROM v_stock WHERE code='JK300'").first();
    eq(st.available, 0, 'المخزون مابيبقاش سالب');
  });

  await test('A2', 'صف مخزون مكسور مابيقفلش البيع (المتاح = الرصيد الافتتاحي + الحركة)', async () => {
    const s = await shop();
    await s.ok('addProduct', { code: 'NEW9', model: 'كاب', price: 15000, cost: 9000, opening: 4 });
    const r = await s.ok('submitSale', { channel: 'محل', payMethod: 'كاش', paid: 15000, lines: [{ code: 'NEW9', qty: 1 }] });
    eq(r.total, 15000);
    const st = await s.db.prepare("SELECT available FROM v_stock WHERE code='NEW9'").first();
    eq(st.available, 3);
  });

  await test('A3', 'كود مكرر في طلب جرد واحد = تسوية واحدة', async () => {
    const s = await shop();
    await s.ok('submitCount', { reason: 'فرق جرد', items: [{ code: 'TS100', counted: 18 }, { code: 'TS100', counted: 18 }] });
    const n = await s.db.prepare('SELECT COUNT(*) AS n FROM stock_adjustments').first();
    eq(n.n, 1, 'تسوية واحدة مش اتنين');
    const st = await s.db.prepare("SELECT available FROM v_stock WHERE code='TS100'").first();
    eq(st.available, 18, 'الفرق اتطبق مرة واحدة');
  });

  await test('A4', 'تعديل طلب أونلاين مابيسيبش طلب ملغي شبح', async () => {
    const s = await shop();
    const sale = await s.ok('submitSale', {
      channel: 'محل', payMethod: 'دفع عند الاستلام', paid: '', cod: true,
      customerName: 'هالة', phone: '01001234567',
      online: { address: 'شارع ١', company: 'أرامكس', fee: 3000, custShip: 2000 },
      lines: [{ code: 'TS100', qty: 2 }],
    });
    eq(sale.total, 50000);
    const edit = await s.ok('editInvoice', { invoice: sale.invoice, lines: [{ code: 'TS100', qty: 3 }] });
    assert(edit.invoice !== sale.invoice, 'فاتورة جديدة');
    const orders = await s.db.prepare('SELECT invoice_id, status FROM online_orders ORDER BY id').all();
    eq(orders.results.length, 2, 'صف لكل فاتورة، مفيش تكرار');
    const live = await s.ok('listOnline', { filter: 'all' });
    eq(live.items.filter((o) => o.status !== 'ملغي').length, 1, 'طلب مفتوح واحد بس');
  });

  await test('A5', 'مفيش معادلات: المخزون بيتحدّث في نفس المعاملة', async () => {
    const s = await shop();
    await s.ok('submitSale', { channel: 'محل', payMethod: 'كاش', paid: 50000, lines: [{ code: 'TS100', qty: 2 }] });
    const inv = await s.ok('listInventory', {});
    const p = inv.items.find((x) => x.code === 'TS100');
    eq(p.avail, 18, 'المتاح فورًا بعد البيع');
  });
}
