/** (d) continued: exchange, cashier cancel policy, online settlement, purchases, audit. */
import { test, shop, assert, eq } from './lib.mjs';

export default async function suiteD2() {
  await test('D6', 'الاستبدال بيتسجل بالجهتين وصافي الفرق مرة واحدة', async () => {
    const s = await shop();
    const sale = await s.ok('submitSale', { channel: 'محل', payMethod: 'كاش', paid: 50000, lines: [{ code: 'TS100', qty: 2 }] });
    const ex = await s.ok('submitReturn', {
      invoice: sale.invoice, type: 'استبدال', reason: 'مقاس غلط',
      items: [{ code: 'TS100', qty: 1, toStock: true }],
      newLines: [{ code: 'PN200', qty: 1 }],
    }, 'manager');
    eq(ex.value, 25000, 'قيمة الراجع');
    assert(ex.exchange, 'الجهة التانية اتسجلت');
    eq(ex.exchange.total, 55000, 'قيمة الجديد');
    eq(ex.exchange.covered, 25000, 'المغطى بقيمة المرتجع');
    eq(ex.exchange.cashTaken, 30000, 'الكاش اللي دفعه العميل');
    eq(ex.refund, 0, 'مفيش فلوس راجعة للعميل');
    const inv = await s.db.prepare('SELECT * FROM invoices WHERE number = ?').bind(ex.exchange.invoice).first();
    eq(inv.paid_cents, 30000);
    eq(inv.exchange_credit_cents, 25000);
    const b = await s.db.prepare('SELECT net_cents, paid_cents, exchange_credit_cents FROM v_invoice_balance WHERE invoice_id = ?')
      .bind(inv.id).first();
    eq(b.net_cents - b.paid_cents - b.exchange_credit_cents, 0, 'مفيش دين وهمي على الاستبدال');
    const close = await s.ok('getCashClose', {});
    eq(close.cashSales, 80000, 'الدرج: 50,000 + فرق 30,000');
    eq(close.cashRefunds, 0);
    const st = await s.db.prepare("SELECT code, available FROM v_stock WHERE code IN ('TS100','PN200') ORDER BY code").all();
    eq(st.results[1].available, 19, 'القطعة رجعت للمخزون');
    eq(st.results[0].available, 7, 'البديل خرج من المخزون');
  });

  await test('D7', 'الإلغاء للمدير/المالك، والكاشير بيتراجع عن آخر فاتورة بس وفي الوقت', async () => {
    const s = await shop();
    const sale = await s.ok('submitSale', { channel: 'محل', payMethod: 'كاش', paid: 25000, lines: [{ code: 'TS100', qty: 1 }] }, 'cashier');
    const denied = await s.call('cancelInvoice', { invoice: sale.invoice, reason: 'عايز ألغي' }, 'cashier');
    assert(!denied.ok && denied.code === 'FORBIDDEN', 'الكاشير مابيلغيش فواتير');
    const undo = await s.ok('undoLast', { reason: 'غلط في الصنف' }, 'cashier');
    eq(undo.invoice, sale.invoice);
    const st = await s.db.prepare("SELECT available FROM v_stock WHERE code='TS100'").first();
    eq(st.available, 20, 'التراجع رجّع المخزون');
    const sale2 = await s.ok('submitSale', { channel: 'محل', payMethod: 'كاش', paid: 25000, lines: [{ code: 'TS100', qty: 1 }] }, 'cashier');
    s.advance(16 * 60000);
    const late = await s.call('undoLast', { reason: 'غلط' }, 'cashier');
    assert(!late.ok && /مدة التراجع/.test(late.error), late.error);
    const inv2 = await s.db.prepare('SELECT status FROM invoices WHERE number = ?').bind(sale2.invoice).first();
    eq(inv2.status, 'open', 'الفاتورة التانية فضلت مفتوحة');
  });

  await test('D8', 'الطلب الأونلاين: مسار الحالات والتحصيل من المندوب', async () => {
    const s = await shop();
    const sale = await s.ok('submitSale', {
      channel: 'محل', payMethod: 'دفع عند الاستلام', paid: '', cod: true,
      customerName: 'منى', phone: '01112223334',
      online: { address: 'شارع الجيش', company: 'أرامكس', fee: 2500, custShip: 1500 },
      lines: [{ code: 'PN200', qty: 1 }],
    });
    eq(sale.total, 55000);
    const list = await s.ok('listOnline', {});
    eq(list.items.length, 1);
    const order = list.items[0];
    eq(order.cod, 56500, 'المطلوب من العميل = 55,000 + 1,500 شحن');
    await s.ok('setOnlineStatus', { row: order.row, invoice: sale.invoice, status: 'اتشحن' });
    const skip = await s.call('setOnlineStatus', { row: order.row, invoice: sale.invoice, status: 'اتسلم' });
    assert(skip.ok, 'اتشحن ← اتسلم مسموح');
    const back = await s.call('setOnlineStatus', { row: order.row, invoice: sale.invoice, status: 'اتشحن' });
    assert(!back.ok, 'مفيش رجوع لورا في المسار');
    const over = await s.call('settleOnline', { items: [{ row: order.row, invoice: sale.invoice, received: 999999 }] });
    assert(!over.ok && /أكبر من المطلوب/.test(over.error), over.error);
    const settle = await s.ok('settleOnline', { items: [{ row: order.row, invoice: sale.invoice, received: 54000 }] });
    eq(settle.count, 1);
    const again = await s.call('settleOnline', { items: [{ row: order.row, invoice: sale.invoice }] });
    assert(!again.ok, 'التحصيل مابيتكررش');
    const after = await s.db.prepare('SELECT collected, collected_cents FROM online_orders WHERE id = ?').bind(order.row).first();
    eq(after.collected, 1);
    eq(after.collected_cents, 54000);
  });

  await test('D9', 'الشراء بيعدّل متوسط التكلفة، ودفعة المورد مابتتعداش المستحق', async () => {
    const s = await shop();
    const p = await s.ok('addPurchase', { code: 'TS100', qty: 10, cost: 20000, supplier: 'مورد النور', payMode: 'part', paidNow: 100000, method: 'كاش' });
    eq(p.total, 200000);
    eq(p.owedToSupplier, 100000);
    eq(p.newCost, 14667, 'متوسط مرجّح: (20×120 + 10×200)/30');
    eq(p.newSupplier, 'مورد النور');
    const sup = await s.ok('listSuppliers', {});
    eq(sup.items[0].owed, 100000);
    const over = await s.call('addSupplierPayment', { supplier: 'مورد النور', amount: 200000, method: 'كاش' });
    assert(!over.ok && /أكبر من المتبقي/.test(over.error), over.error);
    const pay = await s.ok('addSupplierPayment', { supplier: 'مورد النور', amount: 100000, method: 'كاش' });
    eq(pay.owed, 0);
    const close = await s.ok('getCashClose', {});
    eq(close.supplierCash, 200000, 'الدرج: 100,000 شراء + 100,000 دفعة مورد');
  });

  await test('D10', 'سجل العمليات بيرجّع اللي حصل فعلًا، وgrowSheet مابقاش له لازمة', async () => {
    const s = await shop();
    await s.ok('submitSale', { channel: 'محل', payMethod: 'كاش', paid: 25000, lines: [{ code: 'TS100', qty: 1 }] });
    const log = await s.ok('getLog', {});
    assert(log.items.length >= 1, 'فيه سطور');
    assert(log.items[0].action === 'submitSale', 'اسم العملية');
    assert(/بيع فاتورة/.test(log.items[0].details), 'ملخص مفهوم: ' + log.items[0].details);
    const grow = await s.ok('growSheet', {});
    eq(grow.ok, true);
    const check = await s.ok('integrityCheck', {});
    eq(check.ok, true, 'مفيش مشاكل تكامل: ' + JSON.stringify(check.issues));
  });
}
