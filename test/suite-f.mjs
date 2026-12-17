/** (f) pressure: volume, concurrent cashiers, replay, interruption mid-flight. */
import { test, shop, assert, eq, rid } from './lib.mjs';

export default async function suiteF() {
  await test('F1', '300 فاتورة ورا بعض: أرقام متسلسلة من غير فجوات والإجمالي مظبوط', async () => {
    const s = await shop();
    await s.ok('addProduct', { code: 'BULK', model: 'صنف بالجملة', price: 1000, cost: 600, opening: 5000 });
    let sum = 0;
    for (let i = 0; i < 300; i++) {
      const r = await s.ok('submitSale', {
        channel: 'محل', payMethod: 'كاش', paid: 2000, lines: [{ code: 'BULK', qty: 2 }],
      }, 'cashier');
      eq(r.invoice, i + 1, `رقم الفاتورة ${i + 1}`);
      sum += r.total;
    }
    const n = await s.db.prepare('SELECT COUNT(DISTINCT number) AS n, MAX(number) AS m FROM invoices').first();
    eq(n.n, 300);
    eq(n.m, 300);
    const close = await s.ok('getCashClose', { opening: 0 });
    eq(close.cashSales, sum, 'الدرج = مجموع الفواتير');
    eq(close.invoiceCount, 300);
    const st = await s.db.prepare("SELECT available FROM v_stock WHERE code='BULK'").first();
    eq(st.available, 4400);
  });

  await test('F2', 'كذا كاشير في نفس اللحظة: كل فاتورة برقمها ومفيش تكرار', async () => {
    const s = await shop({ interleave: true });
    await s.ok('addProduct', { code: 'BULK', model: 'صنف بالجملة', price: 1000, cost: 600, opening: 5000 });
    const jobs = [];
    const who = ['owner', 'manager', 'cashier'];
    for (let i = 0; i < 12; i++) {
      jobs.push(s.call('submitSale', {
        channel: 'محل', payMethod: 'كاش', paid: 1000, lines: [{ code: 'BULK', qty: 1 }],
      }, who[i % 3]));
    }
    const out = await Promise.all(jobs);
    const failed = out.filter((r) => !r.ok);
    eq(failed.length, 0, 'كله نجح: ' + JSON.stringify(failed.slice(0, 2)));
    const numbers = out.map((r) => r.data.invoice).sort((a, b) => a - b);
    eq(new Set(numbers).size, 12, '12 رقم مختلف');
    eq(numbers[0], 1);
    eq(numbers[11], 12);
    const close = await s.ok('getCashClose', { opening: 0 });
    eq(close.cashSales, 12000);
    const st = await s.db.prepare("SELECT available FROM v_stock WHERE code='BULK'").first();
    eq(st.available, 4988, '12 قطعة بس');
  });

  await test('F3', 'نفس الطلب مرتين: فاتورة واحدة', async () => {
    const s = await shop();
    const id = rid('replay');
    const a = await s.call('submitSale', { reqId: id, channel: 'محل', payMethod: 'كاش', paid: 25000, lines: [{ code: 'TS100', qty: 1 }] });
    const b = await s.call('submitSale', { reqId: id, channel: 'محل', payMethod: 'كاش', paid: 25000, lines: [{ code: 'TS100', qty: 1 }] });
    assert(a.ok && b.ok, 'الاتنين بيرجعوا نفس الرد');
    eq(b.data.duplicate, true);
    eq(a.data.invoice, b.data.invoice);
    const n = await s.db.prepare('SELECT COUNT(*) AS n FROM invoices').first();
    eq(n.n, 1, 'فاتورة واحدة');
    const st = await s.db.prepare("SELECT available FROM v_stock WHERE code='TS100'").first();
    eq(st.available, 19, 'خصم مرة واحدة');
  });

  await test('F4', 'طلب اتقطع في النص: مفيش أي أثر، وإعادة المحاولة بتنجح مرة واحدة', async () => {
    const s = await shop();
    const realPrepare = s.db.prepare.bind(s.db);
    let killed = false;
    s.db.prepare = (sql) => {
      const st = realPrepare(sql);
      if (!killed && /INSERT INTO invoice_lines/.test(sql)) {
        killed = true;
        st._runSync = () => { throw new Error('network drop mid-flight'); };
      }
      return st;
    };
    const id = rid('cut');
    const first = await s.call('submitSale', { reqId: id, channel: 'محل', payMethod: 'كاش', paid: 25000, lines: [{ code: 'TS100', qty: 1 }] });
    s.db.prepare = realPrepare;
    assert(!first.ok, 'الطلب فشل زي ما الشبكة قطعت');
    eq((await s.db.prepare('SELECT COUNT(*) AS n FROM invoices').first()).n, 0, 'مفيش فاتورة نصف محفوظة');
    eq((await s.db.prepare('SELECT COUNT(*) AS n FROM audit_log WHERE operation = ?').bind('submitSale').first()).n, 0, 'مفيش سطر تدقيق');
    eq((await s.db.prepare("SELECT available FROM v_stock WHERE code='TS100'").first()).available, 20, 'المخزون زي ما هو');
    const again = await s.ok('submitSale', { reqId: id, channel: 'محل', payMethod: 'كاش', paid: 25000, lines: [{ code: 'TS100', qty: 1 }] });
    eq(again.invoice, 1);
    eq((await s.db.prepare('SELECT COUNT(*) AS n FROM invoices').first()).n, 1);
  });
}
