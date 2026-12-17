/**
 * Shared ledger reads: one place that answers "what does this invoice look
 * like", "what does this customer owe", "how many are left to return".
 * Every money figure here is integer piasters and comes from SQL, never from a
 * spreadsheet formula.
 */
import * as U from './util.js';
import { fail } from './util.js';

export const CREDIT = 'آجل';
export const COD = 'دفع عند الاستلام';

export async function invoiceByNumber(ctx, number) {
  return ctx.q1('SELECT * FROM invoices WHERE store_id = ? AND number = ?', ctx.storeId, number);
}

export async function invoiceLines(ctx, invoiceId) {
  return ctx.q(
    `SELECT il.*, p.model, p.color, p.size FROM invoice_lines il
     JOIN products p ON p.id = il.product_id
     WHERE il.invoice_id = ? ORDER BY il.line_no, il.id`, invoiceId);
}

/** The old `invoiceLines_`: per code sold / returned / left / unit value. */
export async function lineSummary(ctx, invoiceId) {
  const rows = await ctx.q(
    `SELECT il.product_id, p.code AS code, p.model, p.color, p.size,
            SUM(il.qty) AS sold,
            SUM(il.qty * il.unit_price_cents - il.discount_cents) AS amount,
            (SELECT COALESCE(SUM(rl.qty), 0) FROM return_lines rl
               JOIN returns r ON r.id = rl.return_id
               WHERE r.invoice_id = ? AND rl.product_id = il.product_id) AS returned
     FROM invoice_lines il JOIN products p ON p.id = il.product_id
     WHERE il.invoice_id = ? AND il.is_reversal = 0
     GROUP BY il.product_id ORDER BY MIN(il.line_no)`, invoiceId, invoiceId);
  return rows.map((r) => ({
    code: r.code,
    name: U.itemName(r),
    sold: r.sold,
    returned: r.returned,
    left: r.sold - r.returned,
    unit: r.sold > 0 ? Math.round(r.amount / r.sold) : 0,
  }));
}

export async function balance(ctx, invoiceId) {
  const b = await ctx.q1('SELECT * FROM v_invoice_balance WHERE invoice_id = ?', invoiceId);
  if (!b) return null;
  // Only a credit invoice can owe money. A cash invoice is settled at the
  // counter, so a later return is a cash refund, never a negative debt.
  // Floored at zero: a return on an already-paid credit invoice gives cash back
  // and must not turn the customer's balance negative.
  const remaining = b.is_credit === 1
    ? Math.max(0, b.net_cents - b.returns_cents - b.paid_cents - b.exchange_credit_cents)
    : 0;
  return { ...b, remaining };
}

export async function paymentsFor(ctx, invoiceId) {
  const rows = await ctx.q(
    `SELECT amount_cents, method, is_down_payment FROM customer_payments
     WHERE invoice_id = ? AND is_reversal = 0 ORDER BY id`, invoiceId);
  const down = rows.filter((r) => r.is_down_payment === 1);
  const later = rows.filter((r) => r.is_down_payment === 0);
  return { down, later };
}

/**
 * Customers grouped the way the shop thinks of them: by phone when there is one
 * (last 10 digits), otherwise by name key. Key is a short hash so the client
 * cannot read a phone number out of it.
 */
export async function debtorGroups(ctx) {
  const rows = await ctx.q(
    `SELECT b.*, MAX(0, b.net_cents - b.returns_cents - b.paid_cents - b.exchange_credit_cents) AS rem
     FROM v_invoice_balance b
     WHERE b.store_id = ? AND b.status = 'open' AND b.is_credit = 1
       AND (b.net_cents - b.returns_cents - b.paid_cents - b.exchange_credit_cents) > 0
     ORDER BY b.number`, ctx.storeId);
  const groups = new Map();
  for (const r of rows) {
    const name = U.normName(r.customer_name || '');
    const digits = U.phoneDigits(r.customer_phone || '');
    const nk = U.nameKey(name);
    let key;
    if (digits.length >= 8) key = 'p:' + (await U.sha256Hex('ph|' + digits.slice(-10))).slice(0, 20);
    else if (nk) key = 'n:' + (await U.sha256Hex('nm|' + nk)).slice(0, 20);
    else key = 'i:' + r.number;
    if (!groups.has(key)) {
      groups.set(key, { key, name, phone: String(r.customer_phone || '').trim(), total: 0, invoices: [] });
    }
    const g = groups.get(key);
    g.total += r.rem;
    g.invoices.push({
      invoice: r.number, invoice_id: r.invoice_id, date: r.sold_on, net: r.net_cents,
      paid: r.paid_cents, remaining: r.rem, status: r.status,
    });
  }
  const out = [...groups.values()];
  for (const g of out) g.invoices.sort((a, b) => a.invoice - b.invoice);
  out.sort((a, b) => b.total - a.total);
  return out;
}

/** One customer's open invoices (oldest first) for allocation. */
export async function customerOpenInvoices(ctx, key) {
  const g = (await debtorGroups(ctx)).find((x) => x.key === key);
  return g || null;
}

export async function requireInvoice(ctx, number) {
  if (!Number.isFinite(Number(number))) fail('رقم الفاتورة غير صحيح');
  const inv = await invoiceByNumber(ctx, Number(number));
  if (!inv) fail('الفاتورة دي مش موجودة');
  return inv;
}

const LINE_COLS = `invoice_lines (invoice_id, line_no, product_id, code_snapshot, qty,
  unit_price_cents, discount_cents, unit_cost_cents, occurred_on, is_reversal, created_at)`;

/**
 * Invoice lines for an invoice that already exists.
 * The number is never guessed: a new invoice is referenced as "the row this
 * transaction just inserted", so two cashiers can never take the same number.
 */
export function linesForInvoice(db, invoiceId, lines, today, iso) {
  return lines.map((l, i) => db.prepare(
    `INSERT INTO ${LINE_COLS} VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
  ).bind(invoiceId, i + 1, l.product_id, l.code, l.qty, l.price, l.disc, l.cost, today,
    l.is_reversal ? 1 : 0, iso));
}

export function linesForNewInvoice(db, storeId, lines, today, iso) {
  return lines.map((l, i) => db.prepare(
    `INSERT INTO ${LINE_COLS}
     SELECT (SELECT MAX(id) FROM invoices WHERE store_id = ?), ?,?,?,?,?,?,?,?,?,?`,
  ).bind(storeId, i + 1, l.product_id, l.code, l.qty, l.price, l.disc, l.cost, today,
    l.is_reversal ? 1 : 0, iso));
}

const PAY_COLS = `customer_payments (store_id, invoice_id, paid_on, amount_cents, method, note,
  is_down_payment, is_reversal, user_id, created_at)`;

export function paymentForInvoice(db, storeId, invoiceId, p) {
  return db.prepare(`INSERT INTO ${PAY_COLS} VALUES (?,?,?,?,?,?,?,?,?,?)`)
    .bind(storeId, invoiceId, p.today, p.amount, p.method || '', p.note || null,
      p.isDown ? 1 : 0, p.isReversal ? 1 : 0, p.userId, p.iso);
}

export function paymentForNewInvoice(db, storeId, p) {
  return db.prepare(`INSERT INTO ${PAY_COLS}
     SELECT ?, (SELECT MAX(id) FROM invoices WHERE store_id = ?), ?,?,?,?,?,?,?,?`)
    .bind(storeId, storeId, p.today, p.amount, p.method || '', p.note || null,
      p.isDown ? 1 : 0, p.isReversal ? 1 : 0, p.userId, p.iso);
}
