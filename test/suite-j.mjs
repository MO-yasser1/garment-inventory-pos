/** (j) scale: 1,200 products and a simulated month, reconciled against a hand-kept ledger. */
import { test, shop, assert, eq } from './lib.mjs';

function rng(seed) {
  let x = seed;
  return () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; };
}

export default async function suiteJ() {
  await test('J1', 'كتالوج 1,200 صنف: الإضافة والبحث والدخول', async () => {
    const s = await shop();
    const t0 = Date.now();
    for (let chunk = 0; chunk < 6; chunk++) {
      const items = [];
      for (let i = 0; i < 200; i++) {
        const n = chunk * 200 + i;
        items.push({ code: 'P' + n, model: 'موديل ' + (n % 40), color: 'لون ' + (n % 7), size: 'مقاس ' + (n % 5), cost: 10000 + n, price: 20000 + n, opening: 5 });
      }
      const r = await s.ok('addProducts', { items });
      eq(r.count, 200);
    }
    const addMs = Date.now() - t0;
    const t1 = Date.now();
    const boot = await s.ok('bootstrap', {});
    const bootMs = Date.now() - t1;
    eq(boot.productsTotal, 1205);
    eq(boot.products.length, 1205, 'الافتراضي لسه الكتالوج كامل');
    const size = JSON.stringify(boot).length;
    const found = await s.ok('searchProducts', { query: 'P1199' });
    eq(found.items.length, 1);
    eq(found.items[0].code, 'P1199');
    const paged = await s.ok('bootstrap', { productsLimit: 50 });
    eq(paged.products.length, 50);
    eq(paged.productsTruncated, true);
    console.log(`      إضافة 1200 صنف: ${addMs}ms | bootstrap ${bootMs}ms | ${Math.round(size / 1024)} KB`);
    assert(bootMs < 4000, 'bootstrap بطيء: ' + bootMs + 'ms');
  });

  await test('J2', 'شهر كامل: 30 يوم، دفاتر محسوبة بالإيد، وتقارير لازم تطابقها', async () => {
    const s = await shop();
    const rnd = rng(7);
    const products = ['TS100', 'TS101', 'TS102', 'PN200', 'JK300'];
    const prices = { TS100: 25000, TS101: 25000, TS102: 25000, PN200: 55000, JK300: 110000 };
    // رصيد متوقع لكل صنف، بنحسبه إحنا مش من القاعدة
    const stock = { TS100: 20, TS101: 15, TS102: 10, PN200: 8, JK300: 3 };
    let revenue = 0;
    let invoiceCount = 0;
    const remaining = new Map();   // فاتورة → المتبقي عليها، بنحسبه إحنا
    const created = [];
    const relogin = async () => {
      for (const who of ['owner', 'manager', 'cashier']) {
        const name = { owner: 'محمد', manager: 'سارة', cashier: 'أحمد' }[who];
        const pin = { owner: '246810', manager: '135792', cashier: '246813' }[who];
        const r = await s.app.api('login', null, { user: name, pin }, { ip: '10.0.0.' + who.length });
        assert(r.ok, 'login ' + who + ': ' + r.error);
        s.tokens[who] = r.data.token;
      }
    };
    for (let day = 0; day < 30; day++) {
      const iso = new Date(Date.UTC(2026, 11, 1 + day, 8, 0, 0)).toISOString(); // 10:00 القاهرة
      s.setClock(iso);
      await relogin();
      for (let i = 0; i < 8; i++) {
        const code = products[Math.floor(rnd() * products.length)];
        if (stock[code] < 1) continue;
        const qty = 1 + Math.floor(rnd() * Math.min(3, stock[code]));
        const who = ['owner', 'manager', 'cashier'][Math.floor(rnd() * 3)];
        const credit = rnd() < 0.3;
        const price = prices[code];
        const total = qty * price;
        const paid = credit ? Math.floor(total / 2) : total;
        const r = await s.call('submitSale', {
          channel: 'محل', payMethod: 'كاش', paid,
          customerName: credit ? 'عميل ' + (i % 5) : '', phone: credit ? '0100000000' + (i % 5) : '',
          lines: [{ code, qty }],
        }, who);
        assert(r.ok, 'بيع فشل: ' + r.error);
        revenue += total;
        invoiceCount++;
        if (credit) remaining.set(r.data.invoice, total - paid);
        stock[code] -= qty;
        created.push({ invoice: r.data.invoice, code, qty, price, credit, day });
      }
      // مرتجع على فاتورة قديمة (نقدي، سليم)
      if (day > 2 && rnd() < 0.5) {
        const pick = created[Math.floor(rnd() * created.length)];
        if (pick.qty > 0 && !pick.returned) {
          const r = await s.call('submitReturn', {
            invoice: pick.invoice, type: 'استرجاع فلوس', reason: 'مقاس غلط',
            items: [{ code: pick.code, qty: 1, toStock: true }], refundMethod: 'كاش',
          }, 'manager');
          if (r.ok) {
            pick.returned = true;
            stock[pick.code] += 1;
            if (pick.credit && remaining.has(pick.invoice)) {
              const left = remaining.get(pick.invoice);
              remaining.set(pick.invoice, Math.max(0, left - Math.min(r.data.value, left)));
            }
          }
        }
      }
      // دفعة على حساب
      if (day % 3 === 0) {
        const list = await s.call('listDebtors', {}, 'manager');
        if (list.ok && list.data.customers.length) {
          const c = list.data.customers[0];
          const amt = Math.min(10000, c.total);
          const r = await s.call('payCustomer', { key: c.key, amount: amt, method: 'كاش' }, 'manager');
          if (r.ok) {
            for (const a of r.data.allocations) {
              if (remaining.has(a.invoice)) remaining.set(a.invoice, a.remaining);
            }
          }
        }
      }
      // شراء ومصروف
      if (day % 5 === 0) {
        const r = await s.call('addPurchase', { code: 'TS100', qty: 10, cost: 12000, supplier: 'مورد الشهر', payMode: 'credit' }, 'manager');
        assert(r.ok, 'شراء فشل: ' + r.error);
        stock.TS100 += 10;
      }
      if (day % 4 === 0) {
        const r = await s.call('addExpense', { category: 'كهربا', amount: 5000, method: 'كاش' });
        assert(r.ok, 'مصروف فشل: ' + r.error);
      }
    }

    // ---- المطابقة ----
    const lastDay = '2026-12-30';
    s.setClock(new Date(Date.UTC(2026, 11, 30, 8, 0, 0)).toISOString());
    await relogin();
    const inv = await s.ok('listInventory', {});
    const diffs = [];
    for (const p of inv.items) {
      if (stock[p.code] !== undefined && p.avail !== stock[p.code]) diffs.push(`${p.code}: ${p.avail} ≠ ${stock[p.code]}`);
    }
    eq(diffs.length, 0, 'المخزون: ' + diffs.slice(0, 4).join(', '));

    const dash = await s.ok('getDashboard', { from: '2026-12-01', to: '2026-12-30' });
    const kpi = (l) => dash.kpis.find((k) => k.label === l).value;
    const lineSum = (await s.db.prepare('SELECT COALESCE(SUM(qty * unit_price_cents - discount_cents), 0) AS v FROM invoice_lines').first()).v;
    eq(kpi('إجمالي المبيعات'), lineSum, 'التقرير = مجموع السطور');
    eq(kpi('عدد الفواتير'), invoiceCount, 'عدد الفواتير');
    let debt = 0;
    for (const v of remaining.values()) debt += v;
    const dbRows = await s.db.prepare(
      `SELECT number, (net_cents - returns_cents - paid_cents) AS rem FROM v_invoice_balance
       WHERE is_credit = 1 AND status = 'open'`).all();
    const dbMap = new Map(dbRows.results.map((r) => [r.number, r.rem]));
    const mine = [...remaining.entries()].filter(([n, v]) => v !== (dbMap.get(n) || 0)).map(([n, v]) => n + ':' + v + '/' + (dbMap.get(n) || 0));
    const extra = dbRows.results.filter((r) => !remaining.has(r.number)).map((r) => r.number + ':' + r.rem);
    eq(kpi('إجمالي ديون العملاء'), debt, 'إجمالي الديون = المحسوب بالإيد | فرق ' + mine.slice(0, 6).join(' ') + ' | مش عندي ' + extra.slice(0, 4).join(' '));
    assert(lineSum > 0, 'فيه مبيعات');

    const nums = (await s.db.prepare('SELECT number FROM invoices ORDER BY number').all()).results.map((r) => r.number);
    eq(nums.length, invoiceCount);
    eq(nums[0], 1);
    eq(nums[nums.length - 1], invoiceCount, 'مفيش فجوات في الترقيم');

    const check = await s.ok('integrityCheck', {});
    eq(check.ok, true, 'فحص التكامل: ' + JSON.stringify(check.issues.slice(0, 4)));

    const close = await s.ok('getCashClose', { date: lastDay });
    const cash = await s.db.prepare(
      `SELECT COALESCE(SUM(net_cents - exchange_credit_cents),0) AS s FROM v_invoice_balance
       WHERE is_credit = 0 AND pay_method = 'كاش' AND sold_on = ?`, ).bind(lastDay).first();
    eq(close.cashSales, cash.s, 'كاش اليوم الأخير');
    console.log(`      ${invoiceCount} فاتورة | إجمالي ${(lineSum / 100).toFixed(2)} ج | ديون ${(debt / 100).toFixed(2)} ج`);
  });
}
