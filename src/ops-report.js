/**
 * bootstrap, summaries, dashboard, cash close, audit screen, integrity check.
 * Everything here is a read: getDashboard no longer writes a shared sheet, so
 * two people looking at two periods cannot overwrite each other.
 */
import * as U from './util.js';
import { fail } from './util.js';
import { allProducts, publicProduct, loadLists, stockStatus, photoUrl } from './ops-core.js';

const CREDIT = 'آجل';
const COD = 'دفع عند الاستلام';

async function bootstrap(ctx, a) {
  const { cfg, user } = ctx;
  const rows = await allProducts(ctx);
  const total = rows.length;
  const limit = a && a.productsLimit ? Math.min(2000, Math.max(1, U.numOr(a.productsLimit, total))) : total;
  const from = a && a.productsAfter ? U.codeKey(a.productsAfter) : '';
  const page = rows.filter((p) => !from || p.code_key > from).slice(0, limit);
  let out = 0; let low = 0;
  for (const p of rows) {
    const st = stockStatus(p.available, p.threshold);
    if (st === 'نفد') out++; else if (st === 'قارب على النفاد') low++;
  }
  const customers = [];
  if (user.role !== 'cashier') {
    const cs = await ctx.q(
      `SELECT b.customer_name AS name, b.customer_phone AS phone,
              SUM(b.net_cents - b.returns_cents - b.paid_cents) AS rem
       FROM v_invoice_balance b
       WHERE b.store_id = ? AND b.status = 'open' AND b.customer_name IS NOT NULL AND b.customer_name <> ''
       GROUP BY b.customer_name, b.customer_phone
       HAVING rem > 0 ORDER BY rem DESC LIMIT 2000`, ctx.storeId);
    for (const c of cs) customers.push({ name: c.name, phone: c.phone || '' });
  }
  const since = U.addDays(ctx.today, -30);
  const top = (await ctx.q(
    `SELECT p.model AS model, SUM(il.qty) AS q FROM invoice_lines il
     JOIN products p ON p.id = il.product_id
     JOIN invoices i ON i.id = il.invoice_id
     WHERE i.store_id = ? AND il.occurred_on >= ? AND il.qty > 0 AND il.is_reversal = 0
     GROUP BY p.model HAVING q > 0 ORDER BY q DESC LIMIT 8`, ctx.storeId, since)).map((r) => r.model);

  return {
    version: '5.0',
    api: { money: 'piasters', version: 5 },
    user: { name: user.name, role: user.role },
    store: ctx.store.name,
    storeInfo: { name: ctx.store.name, phone: ctx.store.phone || '', address: ctx.store.address || '' },
    brand: { color: ctx.store.brand_color || '', logo: ctx.store.brand_logo || '' },
    products: page.map((p) => publicProduct(p, user)),
    productsTotal: total,
    productsTruncated: page.length < total,
    top,
    customers,
    lists: await loadLists(ctx, true),
    defaultThreshold: ctx.store.low_stock_default,
    cashName: ctx.cashName,
    idleMin: cfg.idle_minutes,
    flags: {
      cashierReturn: cfg.cashier_return === 1,
      cashierEditDisc: cfg.cashier_edit_disc === 1,
      cashierQuickAdd: cfg.cashier_quick_add === 1,
      mgrDiscPct: cfg.mgr_discount_pct,
      undoMin: cfg.undo_minutes,
    },
    alerts: { out, low },
    capacityWarnings: [],
  };
}

async function lowStock(ctx, limit = 40) {
  const rows = await ctx.q(
    `SELECT * FROM v_stock WHERE store_id = ? AND available <= threshold ORDER BY available LIMIT ?`,
    ctx.storeId, limit);
  return rows.map((r) => ({ name: U.itemName(r), avail: r.available, status: stockStatus(r.available, r.threshold) }));
}

async function byCashierFor(ctx, from, to) {
  const rows = await ctx.q(
    `SELECT u.name AS name, COALESCE(SUM(il.qty * il.unit_price_cents - il.discount_cents), 0) AS sales,
            COUNT(DISTINCT i.id) AS invoices
     FROM invoice_lines il JOIN invoices i ON i.id = il.invoice_id JOIN users u ON u.id = i.user_id
     WHERE i.store_id = ? AND il.occurred_on BETWEEN ? AND ?
     GROUP BY u.name ORDER BY sales DESC`, ctx.storeId, from, to);
  return rows.map((r) => ({ name: r.name, sales: r.sales, invoices: r.invoices }));
}

async function getSummary(ctx) {
  const t = ctx.today;
  const rev = await ctx.q1(
    `SELECT COALESCE(SUM(il.qty * il.unit_price_cents - il.discount_cents), 0) AS v
     FROM invoice_lines il JOIN invoices i ON i.id = il.invoice_id
     WHERE i.store_id = ? AND il.occurred_on = ?`, ctx.storeId, t);
  const inv = await ctx.q1(
    `SELECT COUNT(*) AS n FROM invoices WHERE store_id = ? AND sold_on = ? AND status = 'open'`, ctx.storeId, t);
  const ret = await ctx.q1(
    `SELECT COUNT(*) AS n FROM returns WHERE store_id = ? AND occurred_on = ?`, ctx.storeId, t);
  return {
    total: rev ? rev.v : 0,
    invoices: inv ? inv.n : 0,
    returnsCount: ret ? ret.n : 0,
    byCashier: await byCashierFor(ctx, t, t),
    low: await lowStock(ctx),
  };
}

function periodFor(ctx, p) {
  const today = U.parseYmd(ctx.today);
  const day = 86400000;
  const pre = String((p && p.preset) || '');
  let from; let to = today;
  if (pre === 'today') from = today;
  else if (pre === 'week') from = new Date(today.getTime() - 6 * day);
  else if (pre === 'month') from = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
  else if (pre === 'lastmonth') {
    from = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, 1));
    to = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 0));
  } else if (pre === 'year') from = new Date(Date.UTC(today.getUTCFullYear(), 0, 1));
  else if (p && p.from && p.to) {
    from = U.parseYmd(p.from);
    to = U.parseYmd(p.to);
  } else {
    // No period at all means today, so an empty request still answers instead
    // of failing on the screen that calls it.
    from = today;
  }
  if (from.getTime() > to.getTime()) fail('تاريخ البداية لازم يكون قبل تاريخ النهاية');
  return { from: U.ymd(from), to: U.ymd(to) };
}

async function getDashboard(ctx, p) {
  const per = periodFor(ctx, p || { preset: 'today' });
  const rev = await ctx.q1(
    `SELECT COALESCE(SUM(il.qty * il.unit_price_cents - il.discount_cents), 0) AS revenue,
            COALESCE(SUM(il.qty * il.unit_cost_cents), 0) AS cost
     FROM invoice_lines il JOIN invoices i ON i.id = il.invoice_id
     WHERE i.store_id = ? AND il.occurred_on BETWEEN ? AND ?`, ctx.storeId, per.from, per.to);
  const cnt = await ctx.q1(
    `SELECT COUNT(*) AS n FROM invoices WHERE store_id = ? AND sold_on BETWEEN ? AND ? AND status = 'open'`,
    ctx.storeId, per.from, per.to);
  const cash = await ctx.q1(
    `SELECT COALESCE(SUM(net_cents - exchange_credit_cents), 0) AS v FROM v_invoice_balance
     WHERE store_id = ? AND status = 'open' AND is_credit = 0 AND pay_method = ?
       AND sold_on BETWEEN ? AND ?`, ctx.storeId, ctx.cashName, per.from, per.to);
  const credit = await ctx.q1(
    `SELECT COALESCE(SUM(net_cents), 0) AS v FROM v_invoice_balance
     WHERE store_id = ? AND status = 'open' AND is_credit = 1 AND sold_on BETWEEN ? AND ?`,
    ctx.storeId, per.from, per.to);
  const ret = await ctx.q1(
    `SELECT COALESCE(SUM(value_cents), 0) AS v, COUNT(*) AS n FROM returns
     WHERE store_id = ? AND occurred_on BETWEEN ? AND ?`, ctx.storeId, per.from, per.to);
  const exp = await ctx.q1(
    `SELECT COALESCE(SUM(amount_cents), 0) AS v FROM expenses
     WHERE store_id = ? AND occurred_on BETWEEN ? AND ?`, ctx.storeId, per.from, per.to);
  const ship = await ctx.q1(
    `SELECT COALESCE(SUM(o.fee_cents), 0) AS v FROM online_orders o JOIN invoices i ON i.id = o.invoice_id
     WHERE o.store_id = ? AND i.sold_on BETWEEN ? AND ? AND o.status <> 'cancelled'`,
    ctx.storeId, per.from, per.to);
  const debt = await ctx.q1(
    `SELECT COALESCE(SUM(MAX(0, net_cents - returns_cents - paid_cents - exchange_credit_cents)), 0) AS v
     FROM v_invoice_balance WHERE store_id = ? AND status = 'open' AND is_credit = 1`, ctx.storeId);
  const low = await lowStock(ctx);
  const revenue = rev ? rev.revenue : 0;
  const cost = rev ? rev.cost : 0;
  const invoices = cnt ? cnt.n : 0;
  // kind tells the client how to render the value: money = integer piasters,
  // count = a plain integer. Without it a count renders as 0.07 EGP.
  const kpis = [
    { label: 'إجمالي المبيعات', value: revenue, kind: 'money' },
    { label: 'عدد الفواتير', value: invoices, kind: 'count' },
    { label: 'متوسط الفاتورة', value: invoices ? Math.round(revenue / invoices) : 0, kind: 'money' },
    { label: 'إجمالي الربح', value: revenue - cost, kind: 'money' },
    { label: 'مبيعات كاش', value: cash ? cash.v : 0, kind: 'money' },
    { label: 'مبيعات آجل', value: credit ? credit.v : 0, kind: 'money' },
    { label: 'المرتجعات', value: ret ? ret.v : 0, kind: 'money' },
    { label: 'المصروفات', value: exp ? exp.v : 0, kind: 'money' },
    { label: 'مصروفات الشحن', value: ship ? ship.v : 0, kind: 'money' },
    { label: 'إجمالي ديون العملاء', value: debt ? debt.v : 0, kind: 'money' },
    { label: 'أصناف تحت الحد', value: low.length, kind: 'count' },
  ];
  const sum = await getSummary(ctx);
  return {
    kpis,
    low,
    byCashier: sum.byCashier,
    returnsToday: sum.returnsCount,
    period: per,
  };
}

async function getLog(ctx) {
  const rows = await ctx.q(
    `SELECT created_at, user_name, operation, summary, details FROM audit_log
     WHERE store_id = ? ORDER BY id DESC LIMIT 100`, ctx.storeId);
  return {
    items: rows.map((r) => ({
      time: r.created_at.replace('T', ' ').slice(0, 19),
      user: r.user_name,
      action: r.operation,
      details: r.summary,
      payload: r.details || '',
    })),
  };
}

/** Expected cash in the drawer for one day. Every number is a SQL fact. */
async function getCashClose(ctx, a) {
  const date = U.isYmd(a && a.date) ? a.date : ctx.today;
  const opening = U.moneyOr0(a && a.opening, 'الرصيد الافتتاحي');
  const cash = ctx.cashName;
  const sales = await ctx.q1(
    `SELECT COALESCE(SUM(net_cents - exchange_credit_cents), 0) AS v FROM v_invoice_balance
     WHERE store_id = ? AND status = 'open' AND is_credit = 0 AND pay_method = ? AND sold_on = ?`,
    ctx.storeId, cash, date);
  const pays = await ctx.q1(
    `SELECT COALESCE(SUM(amount_cents), 0) AS v FROM customer_payments
     WHERE store_id = ? AND method = ? AND paid_on = ?`, ctx.storeId, cash, date);
  const refunds = await ctx.q1(
    `SELECT COALESCE(SUM(cash_refund_cents), 0) AS v FROM returns
     WHERE store_id = ? AND refund_method = ? AND occurred_on = ?`, ctx.storeId, cash, date);
  const exps = await ctx.q1(
    `SELECT COALESCE(SUM(amount_cents), 0) AS v FROM expenses
     WHERE store_id = ? AND method = ? AND occurred_on = ?`, ctx.storeId, cash, date);
  const purch = await ctx.q1(
    `SELECT COALESCE(SUM(paid_cents), 0) AS v FROM purchases
     WHERE store_id = ? AND pay_method = ? AND occurred_on = ?`, ctx.storeId, cash, date);
  const spay = await ctx.q1(
    `SELECT COALESCE(SUM(amount_cents), 0) AS v FROM supplier_payments
     WHERE store_id = ? AND method = ? AND paid_on = ?`, ctx.storeId, cash, date);
  const cnt = await ctx.q1(
    `SELECT COUNT(*) AS n FROM invoices WHERE store_id = ? AND sold_on = ? AND status = 'open'`, ctx.storeId, date);
  const out = {
    date,
    opening,
    cashSales: sales.v,
    cashPayments: pays.v,
    cashRefunds: refunds.v,
    cashExpenses: exps.v,
    supplierCash: purch.v + spay.v,
    invoiceCount: cnt.n,
  };
  out.expected = out.opening + out.cashSales + out.cashPayments - out.cashRefunds
    - out.cashExpenses - out.supplierCash;
  return out;
}

/** One query per class of data problem. Replaces the sheet's integrityCheck. */
async function integrityCheck(ctx) {
  const issues = [];
  const neg = await ctx.q(
    `SELECT code, model, available FROM v_stock WHERE store_id = ? AND available < 0`, ctx.storeId);
  for (const r of neg) issues.push({ kind: 'stock_negative', detail: `${r.code} ${r.model}: ${r.available}` });
  const noLines = await ctx.q(
    `SELECT i.number FROM invoices i WHERE i.store_id = ?
       AND NOT EXISTS (SELECT 1 FROM invoice_lines il WHERE il.invoice_id = i.id)`, ctx.storeId);
  for (const r of noLines) issues.push({ kind: 'invoice_without_lines', detail: `فاتورة ${r.number}` });
  const over = await ctx.q(
    `SELECT number, net_cents, returns_cents, paid_cents FROM v_invoice_balance
     WHERE store_id = ? AND is_credit = 1 AND paid_cents > net_cents`, ctx.storeId);
  for (const r of over) {
    issues.push({ kind: 'overpaid', detail: `فاتورة ${r.number}: صافي ${r.net_cents} مدفوع ${r.paid_cents} مرتجع ${r.returns_cents}` });
  }
  const dupCodes = await ctx.q(
    `SELECT code_key, COUNT(*) AS n FROM products WHERE store_id = ? GROUP BY code_key HAVING n > 1`, ctx.storeId);
  for (const r of dupCodes) issues.push({ kind: 'duplicate_code', detail: r.code_key });
  const orphanOnline = await ctx.q(
    `SELECT o.id FROM online_orders o WHERE o.store_id = ?
       AND NOT EXISTS (SELECT 1 FROM invoices i WHERE i.id = o.invoice_id)`, ctx.storeId);
  for (const r of orphanOnline) issues.push({ kind: 'orphan_online_order', detail: String(r.id) });
  const badDebt = await ctx.q(
    `SELECT i.number FROM invoices i JOIN v_invoice_balance b ON b.invoice_id = i.id
     WHERE i.store_id = ? AND i.is_credit = 1 AND i.status = 'open' AND b.net_cents <= 0`, ctx.storeId);
  for (const r of badDebt) issues.push({ kind: 'credit_invoice_zero', detail: `فاتورة ${r.number}` });
  return { ok: issues.length === 0, count: issues.length, issues };
}

export const reportOps = {
  bootstrap, getSummary, getDashboard, getLog, getCashClose, integrityCheck,
};
export { periodFor, lowStock };
export const __unused = { CREDIT, COD, photoUrl };
