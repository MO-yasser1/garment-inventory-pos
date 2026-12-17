/**
 * Customer money, returns and exchange, suppliers, purchases, expenses,
 * online orders.
 */
import * as U from './util.js';
import { fail } from './util.js';
import { insertMany } from './sql.js';
import { loadLists, realMethod } from './ops-core.js';
import {
  CREDIT, COD, debtorGroups, balance, paymentsFor, requireInvoice, invoiceByNumber,
  linesForInvoice, linesForNewInvoice, paymentForInvoice, paymentForNewInvoice, lineSummary,
} from './ledger.js';
import { buildSale, saleResult } from './ops-sales.js';

// ------------------------------------------------------------- debtors -----
async function listDebtors(ctx, p) {
  let g = await debtorGroups(ctx);
  const q = String((p && p.query) || '').trim().toLowerCase();
  if (ctx.user.role === 'cashier') {
    if (q.length < 3) return { customers: [], total: null, needQuery: true };
    g = g.filter((x) => x.name.toLowerCase().includes(q) || String(x.phone).includes(q)).slice(0, 10)
      .map((x) => ({ ...x, phone: U.maskPhone(x.phone) }));
    return { customers: g, total: null };
  }
  const total = g.reduce((s, x) => s + x.total, 0);
  return { customers: g, total };
}

async function matchCustomer(ctx, p) {
  const name = U.txt(U.normName(p.name), 80);
  const nk = U.nameKey(name);
  if (!nk) return { matches: [], suggest: name };
  const groups = await debtorGroups(ctx);
  const matches = groups.filter((g) => U.nameKey(g.name) === nk).map((g) => {
    const last = g.invoices.length ? g.invoices[g.invoices.length - 1] : null;
    return {
      key: g.key, name: g.name, phone: U.maskPhone(g.phone),
      hasPhone: U.phoneDigits(g.phone).length >= 8, total: g.total,
      invoices: g.invoices.length,
      lastInvoice: last ? last.invoice : '',
      lastDate: last ? last.date : '',
    };
  });
  const used = new Set((await ctx.q('SELECT DISTINCT customer_name FROM invoices WHERE store_id = ?', ctx.storeId))
    .map((r) => U.nameKey(r.customer_name || '')));
  let n = 2;
  while (used.has(U.nameKey(`${name} (${n})`))) n++;
  return { matches, suggest: `${name} (${n})` };
}

async function payCustomer(ctx, p) {
  const lst = await loadLists(ctx);
  const method = String(p.method || '');
  const amount = U.money(p.amount);
  if (!realMethod(lst, method)) fail('اختار طريقة الدفع');
  if (!(amount > 0)) fail('اكتب مبلغ أكبر من صفر');
  const g = (await debtorGroups(ctx)).find((x) => x.key === String(p.key || ''));
  if (!g) fail('العميل ده مفيش عليه باقي');
  if (amount > g.total) fail(`المبلغ أكبر من إجمالي حسابه (${g.total})`);
  const note = U.txt(p.note, 150) || 'دفعة على الحساب';
  let left = amount;
  const alloc = [];
  const stmts = [];
  for (const inv of g.invoices) {
    if (left <= 0) break;
    const take = Math.min(inv.remaining, left);
    if (take <= 0) continue;
    left -= take;
    stmts.push(paymentForInvoice(ctx.db, ctx.storeId, inv.invoice_id, {
      amount: take, method, note, isDown: false, isReversal: false,
      today: ctx.today, iso: ctx.iso, userId: ctx.user.id,
    }));
    alloc.push({ invoice: inv.invoice, paid: take, remaining: inv.remaining - take });
  }
  const result = { allocations: alloc, remaining: g.total - amount, name: g.name };
  await ctx.write(stmts, {
    summary: `دفعة على الحساب ${g.name} مبلغ ${amount}`,
    details: { customer: g.name, amount, method, alloc },
    result,
  });
  return result;
}

async function addPayment(ctx, p) {
  const lst = await loadLists(ctx);
  const amount = U.money(p.amount);
  const method = String(p.method || '');
  if (!realMethod(lst, method)) fail('اختار طريقة الدفع');
  if (!(amount > 0)) fail('اكتب مبلغ أكبر من صفر');
  const inv = await invoiceByNumber(ctx, U.numOr(p.invoice, NaN));
  if (!inv) fail('الفاتورة دي مش مسجلة في الديون');
  const b = await balance(ctx, inv.id);
  if (!b || b.remaining <= 0) fail('الفاتورة دي مفيش عليها باقي');
  if (amount > b.remaining) fail(`المبلغ أكبر من المتبقي (${b.remaining})`);
  const result = { remaining: b.remaining - amount };
  await ctx.write([paymentForInvoice(ctx.db, ctx.storeId, inv.id, {
    amount, method, note: U.txt(p.note, 150), isDown: false, isReversal: false,
    today: ctx.today, iso: ctx.iso, userId: ctx.user.id,
  })], {
    summary: `دفعة عميل فاتورة ${inv.number} مبلغ ${amount}`,
    details: { invoice: inv.number, amount, method },
    result,
  });
  return result;
}

// -------------------------------------------------------------- returns ----
async function submitReturn(ctx, p) {
  const { db, user, cfg } = ctx;
  const lst = await loadLists(ctx);
  if (user.role === 'cashier' && cfg.cashier_return !== 1) fail('المرتجعات مش مفعّلة للكاشير');
  const type = String(p.type || '');
  const reason = String(p.reason || '');
  if (!lst.returnTypes.includes(type)) fail('اختار نوع المرتجع');
  if (!lst.reasons.includes(reason)) fail('اختار سبب المرتجع');
  const inv = await requireInvoice(ctx, U.numOr(p.invoice, NaN));
  if (inv.status !== 'open') fail('الفاتورة دي ملغاة ومينفعش ليها مرتجع');
  if (user.role === 'cashier' && U.daysBetween(inv.sold_on, ctx.today) > cfg.cashier_return_days) {
    fail(`الفاتورة أقدم من ${cfg.cashier_return_days} يوم. المرتجع للمدير أو المالك.`);
  }
  const summary = await lineSummary(ctx, inv.id);
  const byCode = new Map(summary.map((l) => [U.codeKey(l.code), l]));
  const wanted = new Map();
  for (const it of (Array.isArray(p.items) ? p.items : [])) {
    const qty = Number(U.asciiDigits(it.qty));
    if (!(qty > 0)) continue;
    const key = U.codeKey(it.code);
    const prev = wanted.get(key);
    wanted.set(key, { code: it.code, qty: (prev ? prev.qty : 0) + qty, toStock: !!(it.toStock || (prev && prev.toStock)) });
  }
  if (!wanted.size) fail('اختار كمية مرتجع لصنف واحد على الأقل');
  const rows = [];
  let value = 0;
  for (const [key, it] of wanted) {
    const l = byCode.get(key);
    if (!l) fail('الصنف ده مش في الفاتورة');
    if (!Number.isInteger(it.qty) || it.qty > l.left) {
      fail(`كمية المرتجع من "${l.name}" أكبر من المتاح (${l.left})`);
    }
    const v = it.qty * l.unit;
    value += v;
    const decision = it.toStock ? (user.role === 'cashier' ? 'pending' : 'restock') : 'damaged';
    rows.push({ code: l.code, name: l.name, qty: it.qty, unit: l.unit, value: v, decision });
  }
  if (user.role === 'cashier') {
    if (value > cfg.cashier_return_cap_cents) {
      fail(`قيمة المرتجع (${value}) أكبر من حد الكاشير (${cfg.cashier_return_cap_cents}). اطلب من المدير أو المالك.`);
    }
    const day = await ctx.q1(
      `SELECT COALESCE(SUM(value_cents), 0) AS v FROM returns
       WHERE store_id = ? AND user_id = ? AND occurred_on = ?`, ctx.storeId, user.id, ctx.today);
    if (day.v + value > cfg.cashier_return_daily_cap_cents) {
      fail(`إجمالي مرتجعاتك النهارده هيعدّي الحد اليومي (${cfg.cashier_return_daily_cap_cents}). اطلب من المدير أو المالك.`);
    }
  }
  const b = await balance(ctx, inv.id);
  const debtCut = Math.min(value, Math.max(0, b.remaining));
  let available = value - debtCut;
  const onl = await ctx.q1('SELECT * FROM online_orders WHERE invoice_id = ?', inv.id);
  let uncollected = false;
  if (onl && onl.cod_cents > 0 && onl.status !== 'delivered') {
    available = 0;
    uncollected = true;
  }

  // ---- the replacement side of an استبدال, recorded in the same transaction ----
  let exchange = null;
  let exSale = null;
  let exNo = 0;
  let covered = 0;
  let cashTaken = 0;
  let refund = available;
  const newLines = Array.isArray(p.newLines) ? p.newLines.filter((l) => Number(U.asciiDigits(l.qty)) > 0) : [];
  if (type === 'استبدال' && newLines.length) {
    exSale = await buildSale(ctx, {
      lines: newLines, channel: inv.channel, payMethod: ctx.cashName,
      customerName: inv.customer_name, phone: inv.customer_phone, paid: '', online: null,
    }, null, null);
    covered = Math.min(available, exSale.total);
    cashTaken = Math.max(0, exSale.total - available);
    refund = Math.max(0, available - exSale.total);
  }
  const method = refund > 0 ? String(p.refundMethod || ctx.cashName) : '';
  if (refund > 0 && !realMethod(lst, method)) fail('اختار طريقة رد الفلوس');

  const stmts = [];
  if (exSale) {
    exNo = (await ctx.q1('SELECT last_invoice AS n FROM counters WHERE store_id = ?', ctx.storeId)).n + 1;
    stmts.push(db.prepare('UPDATE counters SET last_invoice = last_invoice + 1 WHERE store_id = ?').bind(ctx.storeId));
    stmts.push(db.prepare(`INSERT INTO invoices (store_id, number, sold_on, created_at, channel, pay_method,
        customer_name, customer_phone, user_id, paid_cents, exchange_credit_cents, is_credit, is_online,
        status, note)
        SELECT ?, last_invoice, ?,?,?,?,?,?,?,?,?,0,0,'open',? FROM counters WHERE store_id = ?`)
      .bind(ctx.storeId, ctx.today, ctx.iso, exSale.channel, ctx.cashName, exSale.name,
        exSale.phone, user.id, cashTaken, covered,
        `استبدال عن فاتورة #${inv.number} (${user.name})`, ctx.storeId));
  }
  const maxRet = await ctx.q1('SELECT COALESCE(MAX(id), 0) AS m FROM returns');
  const retId = (maxRet ? maxRet.m : 0) + 1;
  stmts.push(db.prepare(`INSERT INTO returns (id, invoice_id, store_id, occurred_on, created_at, type, reason,
      user_id, note, value_cents, cash_refund_cents, refund_method, exchange_invoice_id)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,
        (SELECT id FROM invoices WHERE store_id = ? AND number = ?))`)
    .bind(retId, inv.id, ctx.storeId, ctx.today, ctx.iso, type, reason, user.id, U.txt(p.note, 150),
      value, refund, method || null, ctx.storeId, exNo || -1));
  stmts.push(...rows.map((r) => db.prepare(
    `INSERT INTO return_lines (return_id, product_id, qty, unit_value_cents, cash_part_cents, stock_decision)
     SELECT ?, id, ?,?,?,? FROM products WHERE store_id = ? AND code_key = ?`,
  ).bind(retId, r.qty, r.unit, 0, r.decision, ctx.storeId, U.codeKey(r.code))));
  if (exSale) stmts.push(...linesForNewInvoice(db, ctx.storeId, exSale.lines, ctx.today, ctx.iso));
  const result = {
    value, count: rows.length, refund, refundMethod: method, uncollected,
    pendingRestock: rows.filter((r) => r.decision === 'pending').length,
  };
  if (exSale) {
    exchange = {
      invoice: exNo, total: exSale.total, cashTaken, refund,
      due: Math.max(0, exSale.total - available), covered,
    };
    result.exchange = exchange;
  }
  await ctx.write(stmts, {
    summary: `مرتجع فاتورة ${inv.number} قيمة ${value}${refund ? ` (مردود نقدًا ${refund})` : ''}`
      + (exSale ? ` + استبدال بفاتورة ${exNo} (${exSale.total})` : ''),
    details: {
      invoice: inv.number, value, refund, method, type, reason,
      items: rows.map((r) => `${r.code}×${r.qty} (${r.decision})`), exchange,
    },
    result,
  });
  return result;
}

async function restockReturn(ctx, p) {
  const inv = await requireInvoice(ctx, U.numOr(p.invoice, NaN));
  const key = U.codeKey(p.code);
  const dec = String(p.decision || '');
  if (!key) fail('رقم الفاتورة والكود مطلوبين');
  if (dec !== 'restock' && dec !== 'damaged') fail('القرار لازم يكون رجوع للمخزون أو تالف');
  const pending = await ctx.q(
    `SELECT rl.id, rl.qty FROM return_lines rl JOIN returns r ON r.id = rl.return_id
     JOIN products p ON p.id = rl.product_id
     WHERE r.invoice_id = ? AND p.code_key = ? AND rl.stock_decision = 'pending'`, inv.id, key);
  if (!pending.length) fail('مفيش مرتجع معلّق للصنف ده في الفاتورة دي');
  const qty = pending.reduce((s, r) => s + r.qty, 0);
  const result = { count: pending.length, qty, decision: dec };
  await ctx.write(pending.map((r) => ctx.db.prepare('UPDATE return_lines SET stock_decision = ? WHERE id = ?')
    .bind(dec, r.id)), {
    summary: `قرار مرتجع فاتورة ${inv.number} (${key}) × ${qty}: ${dec === 'restock' ? 'رجع للمخزون' : 'تالف'}`,
    details: { invoice: inv.number, code: key, decision: dec, qty },
    result,
  });
  return result;
}

async function listPendingReturns(ctx) {
  const rows = await ctx.q(
    `SELECT i.number AS invoice, p.code AS code, p.model, p.color, p.size, rl.qty,
            r.occurred_on AS date, r.reason, u.name AS by
     FROM return_lines rl JOIN returns r ON r.id = rl.return_id
     JOIN invoices i ON i.id = r.invoice_id JOIN products p ON p.id = rl.product_id
     JOIN users u ON u.id = r.user_id
     WHERE r.store_id = ? AND rl.stock_decision = 'pending'
     ORDER BY r.id DESC LIMIT 200`, ctx.storeId);
  return {
    items: rows.map((r) => ({
      invoice: r.invoice, code: r.code, name: U.itemName(r), qty: r.qty,
      by: r.by || '', date: r.date, reason: r.reason || '',
    })),
  };
}

// ------------------------------------------------- suppliers & purchases ---
async function listSuppliers(ctx) {
  const rows = await ctx.q(
    `SELECT s.id, s.name, s.phone,
       COALESCE((SELECT SUM(total_cents) FROM purchases WHERE supplier_id = s.id), 0) AS purchases,
       COALESCE((SELECT SUM(paid_cents) FROM purchases WHERE supplier_id = s.id), 0) AS paid_at,
       COALESCE((SELECT SUM(amount_cents) FROM supplier_payments WHERE supplier_id = s.id), 0) AS later
     FROM suppliers s WHERE s.store_id = ? ORDER BY s.name`, ctx.storeId);
  let total = 0;
  const items = rows.map((r) => {
    const owed = r.purchases - r.paid_at - r.later;
    if (owed > 0) total += owed;
    return {
      name: r.name, phone: r.phone || '', purchases: r.purchases, paidAtPurchase: r.paid_at,
      later: r.later, owed, status: owed > 0 ? 'عليه باقي' : 'مسدد',
    };
  });
  items.sort((a, b) => b.owed - a.owed);
  return { items, total };
}

async function supplierOwed(ctx, supplierId) {
  const r = await ctx.q1(
    `SELECT COALESCE((SELECT SUM(total_cents - paid_cents) FROM purchases WHERE supplier_id = ?), 0)
          - COALESCE((SELECT SUM(amount_cents) FROM supplier_payments WHERE supplier_id = ?), 0) AS owed`,
    supplierId, supplierId);
  return r ? r.owed : 0;
}

async function findSupplier(ctx, name) {
  return ctx.q1('SELECT * FROM suppliers WHERE store_id = ? AND name_key = ?', ctx.storeId, U.nameKey(name));
}

async function addSupplier(ctx, p) {
  const name = U.txt(U.normName(p.name), 80);
  if (name.length < 2) fail('اكتب اسم المورد');
  if (await findSupplier(ctx, name)) fail('المورد ده مسجل قبل كده');
  const result = { name };
  await ctx.write([ctx.db.prepare('INSERT INTO suppliers (store_id, name, name_key, phone) VALUES (?,?,?,?)')
    .bind(ctx.storeId, name, U.nameKey(name), U.phoneDigits(p.phone))], {
    summary: 'مورد جديد ' + name, details: { name }, result,
  });
  return result;
}

async function addSupplierPayment(ctx, p) {
  const lst = await loadLists(ctx, true);
  const name = U.normName(p.supplier);
  const amount = U.money(p.amount);
  const method = String(p.method || '');
  if (!lst.suppliers.includes(name)) fail('المورد مش مسجل');
  if (!realMethod(lst, method)) fail('اختار طريقة الدفع');
  if (!(amount > 0)) fail('اكتب مبلغ أكبر من صفر');
  const sup = await findSupplier(ctx, name);
  const owed = await supplierOwed(ctx, sup.id);
  if (owed <= 0) fail('مفيش عليك مبلغ للمورد ده');
  if (amount > owed) fail(`المبلغ أكبر من المتبقي (${owed})`);
  const result = { owed: owed - amount };
  await ctx.write([ctx.db.prepare(`INSERT INTO supplier_payments (store_id, supplier_id, paid_on, amount_cents,
      method, note, user_id, created_at) VALUES (?,?,?,?,?,?,?,?)`)
    .bind(ctx.storeId, sup.id, ctx.today, amount, method, U.txt(p.note, 150), ctx.user.id, ctx.iso)], {
    summary: `دفعة مورد ${name} مبلغ ${amount}`,
    details: { supplier: name, amount, method }, result,
  });
  return result;
}

async function addPurchase(ctx, p) {
  const { db, user, cfg } = ctx;
  const lst = await loadLists(ctx);
  const key = U.codeKey(p.code);
  const prod = await ctx.q1('SELECT * FROM v_stock WHERE store_id = ? AND code_key = ?', ctx.storeId, key);
  if (!prod) fail('اختار الصنف');
  const qty = U.intQty(p.qty);
  const cost = U.money(p.cost, 'تكلفة الوحدة');
  let supplier = U.txt(U.normName(p.supplier), 80);
  const mode = String(p.payMode || 'all');
  if (!['all', 'credit', 'part'].includes(mode)) fail('طريقة الدفع غير صحيحة');
  if (mode !== 'all' && !supplier) fail('الشراء الآجل أو الجزئي محتاج تكتب اسم المورد');
  let newSup = false;
  let supRow = null;
  if (supplier) {
    supRow = await findSupplier(ctx, supplier);
    if (supRow) supplier = supRow.name;
    else newSup = true;
  }
  const total = qty * cost;
  const paidNow = mode === 'all' ? total : (mode === 'credit' ? 0 : U.money(p.paidNow, 'المدفوع'));
  if (paidNow > total) fail('المدفوع غير صحيح');
  if (mode === 'part' && !(paidNow > 0 && paidNow < total)) fail('الدفع الجزئي لازم يكون أكبر من صفر وأقل من الإجمالي');
  const method = paidNow > 0 ? String(p.method || ctx.cashName) : '';
  if (paidNow > 0 && !realMethod(lst, method)) fail('اختار طريقة الدفع');
  const stmts = [];
  if (newSup) {
    stmts.push(db.prepare('INSERT INTO suppliers (store_id, name, name_key, phone) VALUES (?,?,?,?)')
      .bind(ctx.storeId, supplier, U.nameKey(supplier), ''));
  }
  stmts.push(db.prepare(`INSERT INTO purchases (store_id, occurred_on, product_id, supplier_id, supplier_name,
      qty, unit_cost_cents, total_cents, paid_cents, pay_method, user_id, note, created_at)
      SELECT ?,?,?, (SELECT id FROM suppliers WHERE store_id = ? AND name_key = ?), ?,?,?,?,?,?,?,?,?`)
    .bind(ctx.storeId, ctx.today, prod.product_id, ctx.storeId, U.nameKey(supplier || ''), supplier || null,
      qty, cost, total, paidNow, method || null, user.id, U.txt(p.note, 150), ctx.iso));
  // Weighted average cost, computed inside the transaction from the live stock
  // (the purchase row is already inserted, so its own qty is subtracted back out).
  if (cfg.cost_from_purchases === 1) {
    stmts.push(db.prepare(
      `UPDATE products SET cost_cents = CAST(ROUND(
         (((SELECT available FROM v_stock WHERE product_id = ?) - ?) * cost_cents + ? * ?) * 1.0
         / (SELECT available FROM v_stock WHERE product_id = ?)
       ) AS INTEGER), updated_at = ?
       WHERE id = ? AND (SELECT available FROM v_stock WHERE product_id = ?) > 0`,
    ).bind(prod.product_id, qty, qty, cost, prod.product_id, ctx.iso, prod.product_id, prod.product_id));
  }
  const result = {
    total, owedToSupplier: total - paidNow, newSupplier: newSup ? supplier : '', newCost: prod.cost_cents,
  };
  await ctx.write(stmts, {
    summary: `شراء بضاعة ${prod.code} × ${qty} إجمالي ${total}`,
    details: { code: prod.code, qty, cost, total, paidNow, method, supplier, avgCost: [prod.cost_cents, result.newCost] },
    result,
  });
  // The new average is read back from the row, not computed twice.
  const after = await ctx.q1('SELECT cost_cents FROM products WHERE id = ?', prod.product_id);
  if (after) result.newCost = after.cost_cents;
  return result;
}

async function addExpense(ctx, p) {
  const lst = await loadLists(ctx);
  const cat = String(p.category || '');
  const method = String(p.method || '');
  if (!lst.expenseCats.includes(cat)) fail('اختار البند');
  if (!realMethod(lst, method)) fail('اختار طريقة الدفع');
  const amount = U.money(p.amount);
  if (!(amount > 0)) fail('اكتب مبلغ أكبر من صفر');
  await ctx.write([ctx.db.prepare(`INSERT INTO expenses (store_id, occurred_on, category, amount_cents,
      method, note, user_id, created_at) VALUES (?,?,?,?,?,?,?,?)`)
    .bind(ctx.storeId, ctx.today, cat, amount, method, U.txt(p.note, 150), ctx.user.id, ctx.iso)], {
    summary: `مصروف ${cat} ${amount}`, details: { category: cat, amount, method }, result: { ok: true },
  });
  return { ok: true };
}

// --------------------------------------------------------- online orders ---
const ST_DB = { جديد: 'new', اتشحن: 'shipped', اتسلم: 'delivered', مرتجع: 'returned', ملغي: 'cancelled' };
const ST_AR = { new: 'جديد', shipped: 'اتشحن', delivered: 'اتسلم', returned: 'مرتجع', cancelled: 'ملغي' };
const ONLINE_NEXT = { جديد: ['اتشحن'], اتشحن: ['اتسلم', 'مرتجع'], اتسلم: ['مرتجع'], مرتجع: [], ملغي: [] };

async function listOnline(ctx, p) {
  const filter = String((p && p.filter) || 'open');
  const params = [ctx.storeId];
  let sql = `SELECT o.*, i.number AS invoice_number, i.customer_name, i.customer_phone,
                    (SELECT COUNT(*) FROM returns r WHERE r.invoice_id = o.invoice_id) AS ret_count
             FROM online_orders o JOIN invoices i ON i.id = o.invoice_id
             WHERE o.store_id = ?`;
  if (ctx.user.role === 'cashier') { sql += ' AND i.user_id = ?'; params.push(ctx.user.id); }
  sql += ' ORDER BY o.id DESC LIMIT 200';
  const rows = await ctx.q(sql, ...params);
  const pending = {};
  for (const r of rows) {
    if (r.status === 'delivered' && r.collected !== 1) {
      pending[r.shipping_company] = (pending[r.shipping_company] || 0) + r.cod_cents - r.fee_cents;
    }
  }
  const items = rows.filter((r) => {
    if (filter === 'all') return true;
    if (r.status === 'new' || r.status === 'shipped') return true;
    if (r.status === 'delivered' && r.collected !== 1) return true;
    return r.status === 'returned' && r.ret_count === 0;
  }).map((r) => ({
    row: r.id, id: r.id, invoice: r.invoice_number, name: U.normName(r.customer_name || ''),
    phone: r.customer_phone || '', address: r.address, company: r.shipping_company,
    fee: r.fee_cents, cod: r.cod_cents, status: ST_AR[r.status] || r.status,
    delivered: r.status_on || '', collected: r.collected === 1 ? 'نعم' : '',
    note: r.note || '', received: r.collected_cents, by: '',
    custShip: r.customer_ship_cents, shipOn: r.return_ship_on === 'shop' ? 'المحل'
      : (r.return_ship_on === 'customer' ? 'العميل' : ''),
    needReturn: r.status === 'returned' && r.ret_count === 0,
  }));
  return { items: items.slice(0, 80), pending: ctx.user.role === 'cashier' ? {} : pending };
}

async function onlineOrder(ctx, id, invoice) {
  const n = Number(id);
  if (!Number.isInteger(n) || n < 1) fail('الطلب مش موجود');
  const o = await ctx.q1('SELECT * FROM online_orders WHERE store_id = ? AND id = ?', ctx.storeId, n);
  if (!o) fail('الطلب مش موجود');
  if (invoice != null && invoice !== '' && Number(invoice) !== 0) {
    const inv = await ctx.q1('SELECT number FROM invoices WHERE id = ?', o.invoice_id);
    if (!inv || inv.number !== Number(invoice)) fail('القايمة اتغيّرت. حدّث الصفحة وجرّب تاني.');
  }
  return o;
}

async function setOnlineStatus(ctx, p) {
  const st = String(p.status || '');
  const o = await onlineOrder(ctx, p.row, p.invoice);
  const cur = ST_AR[o.status] || o.status;
  if (!Object.keys(ST_DB).includes(st)) fail('حالة غير صحيحة');
  if (st === 'ملغي') fail('لإلغاء الطلب استخدم "إلغاء الفاتورة" (بترجّع المخزون وتسجّل الأثر)');
  if (o.collected === 1) fail('الطلب ده اتحصّل خلاص ومينفعش تتغيّر حالته');
  const allowed = ONLINE_NEXT[cur];
  if (!allowed || !allowed.includes(st)) fail(`مينفعش تنقل الطلب من "${cur}" لـ "${st}"`);
  let shipOn = String(p.shipOn || '');
  if (st === 'مرتجع') {
    if (shipOn !== 'المحل' && shipOn !== 'العميل') {
      fail('حدّد مين اللي بيتحمّل شحن المرتجع: المحل (لو فيه عيب) أو العميل (لو استبدال/غيّر رأيه)');
    }
    shipOn = shipOn === 'المحل' ? 'shop' : 'customer';
  }
  const result = { invoice: (await ctx.q1('SELECT number FROM invoices WHERE id = ?', o.invoice_id)).number, status: st };
  await ctx.write([ctx.db.prepare(`UPDATE online_orders SET status = ?, status_on = ?,
      return_ship_on = COALESCE(?, return_ship_on) WHERE id = ?`)
    .bind(ST_DB[st], (st === 'اتسلم' || st === 'مرتجع') ? ctx.today : o.status_on, shipOn || null, o.id)], {
    summary: `حالة أونلاين فاتورة ${result.invoice} ← ${st}${st === 'مرتجع' ? ` (الشحن على ${p.shipOn})` : ''}`,
    details: { invoice: result.invoice, from: cur, to: st, shipOn },
    result,
  });
  return result;
}

async function settleOnline(ctx, p) {
  const items = Array.isArray(p.items) ? p.items : [];
  if (!items.length) fail('اختار طلب واحد على الأقل');
  const seen = new Set();
  const stmts = [];
  let n = 0;
  const details = [];
  for (const it of items) {
    const o = await onlineOrder(ctx, it.row, it.invoice);
    if (seen.has(o.id)) continue;
    seen.add(o.id);
    const num = (await ctx.q1('SELECT number FROM invoices WHERE id = ?', o.invoice_id)).number;
    if (o.status !== 'delivered') fail(`الطلب رقم ${num} لسه ما اتسلمش`);
    if (o.collected === 1) fail(`الطلب رقم ${num} اتحصّل قبل كده`);
    const rec = (it.received === '' || it.received == null)
      ? o.cod_cents - o.fee_cents
      : U.money(it.received, 'المبلغ المستلم');
    if (rec > o.cod_cents) fail(`المبلغ المستلم أكبر من المطلوب من العميل (${o.cod_cents})`);
    stmts.push(ctx.db.prepare('UPDATE online_orders SET collected = 1, collected_cents = ? WHERE id = ?')
      .bind(rec, o.id));
    details.push({ id: o.id, invoice: num, received: rec });
    n++;
  }
  await ctx.write(stmts, {
    summary: `تسوية شحن ${n} طلب`, details: { count: n, items: details }, result: { count: n },
  });
  return { count: n };
}

export const moneyOps = {
  listDebtors, matchCustomer, payCustomer, addPayment,
  submitReturn, restockReturn, listPendingReturns,
  listSuppliers, addSupplier, addSupplierPayment, addPurchase, addExpense,
  listOnline, setOnlineStatus, settleOnline,
};
