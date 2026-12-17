/**
 * Sales: validate, write, cancel (reversal), edit (cancel + replace), look up,
 * search, attach a phone.
 *
 * Kept from the original: the append-only reversal ledger, cost frozen at sale
 * time, and the rule that a cancellation is dated the day it happens.
 */
import * as U from './util.js';
import { fail } from './util.js';
import { insertMany } from './sql.js';
import { loadLists, realMethod, productsByKey } from './ops-core.js';
import {
  CREDIT, COD, invoiceByNumber, invoiceLines, lineSummary, balance, paymentsFor,
  debtorGroups, requireInvoice, linesForInvoice, linesForNewInvoice,
  paymentForInvoice, paymentForNewInvoice,
} from './ledger.js';

function discountAllowed(user, cfg, disc, gross) {
  if (!(disc > 0)) return;
  const ok = user.role === 'owner' || user.role === 'manager'
    || (user.role === 'cashier' && cfg.cashier_edit_disc === 1);
  if (!ok) fail('الخصم مش مسموح لحسابك');
  if (user.role !== 'owner' && disc > Math.floor(gross * cfg.mgr_discount_pct / 100) + 1) {
    fail(`الخصم أكبر من الحد المسموح (${cfg.mgr_discount_pct}%). اطلب من المالك.`);
  }
}

export async function buildSale(ctx, p, extraAvail, forced) {
  const { user, cfg } = ctx;
  const lst = await loadLists(ctx);
  const lines = Array.isArray(p.lines) ? p.lines : [];
  if (!lines.length) fail('الفاتورة فاضية');
  if (lines.length > 40) fail('الفاتورة فيها أصناف كتير (الحد 40 سطر)');
  const online = !!p.online;
  const cod = online && !!p.cod;
  const channel = online ? 'أونلاين' : String(p.channel || '');
  if (!lst.channels.includes(channel)) fail('اختار القناة (محل / أونلاين)');
  let pm = cod ? COD : String(p.payMethod || '');
  if (cod && !lst.payMethods.includes(COD)) fail('طريقة الدفع "دفع عند الاستلام" مش موجودة في الإعدادات');
  const pmap = await productsByKey(ctx);
  const need = new Map();
  let total = 0;
  const clean = [];
  for (const l of lines) {
    const prod = pmap.get(U.codeKey(l.code));
    if (!prod) fail(`الكود "${U.txt(l.code, 30)}" مش موجود`);
    const qty = U.intQty(l.qty, U.itemName(prod));
    let price;
    if (forced && forced.price) price = forced.price(prod, l);
    else if (user.role === 'owner' && l.price !== '' && l.price != null) price = U.money(l.price, 'السعر');
    else price = prod.price_cents;
    const disc = (l.discount === '' || l.discount == null) ? 0 : U.money(l.discount, 'الخصم');
    if (disc > qty * price) fail(`الخصم أكبر من إجمالي السطر (${U.itemName(prod)})`);
    discountAllowed(user, cfg, disc, qty * price);
    need.set(prod.code_key, (need.get(prod.code_key) || 0) + qty);
    total += qty * price - disc;
    clean.push({
      code: prod.code, key: prod.code_key, product_id: prod.product_id, qty, price, disc,
      cost: prod.cost_cents, name: U.itemName(prod),
    });
  }
  for (const [k, q] of need) {
    const have = pmap.get(k).available + ((extraAvail && extraAvail.get(k)) || 0);
    if (q > have && !(user.role === 'owner' && p.force)) {
      fail(`المتاح من "${U.itemName(pmap.get(k))}" هو ${have} بس`);
    }
  }
  const paid = cod ? total : ((p.paid === '' || p.paid == null) ? total : U.money(p.paid, 'المبلغ المدفوع'));
  if (paid > total) fail('المبلغ المدفوع غير صحيح');
  const isCredit = !cod && paid < total;
  if (!cod && !(isCredit && paid === 0) && !realMethod(lst, pm)) fail('اختار طريقة الدفع');
  if (isCredit && paid === 0) pm = '';
  let name = U.txtStrict(U.normName(p.customerName), 80, 'اسم العميل');
  let phone = U.phoneDigits(p.phone);
  let phoneOk = phone.length >= 8;
  if (isCredit && !name) fail('البيع الآجل محتاج اسم العميل');
  if (isCredit && phone && !phoneOk) fail('رقم التليفون غير صحيح (8 أرقام على الأقل). صحّحه أو سيبه فاضي وتضيفه بعدين.');
  let onl = null;
  if (online) {
    const o = p.online || {};
    const addr = U.txtStrict(o.address, 200, 'عنوان الطلب');
    if (!name || !phoneOk || !addr) fail('الأونلاين محتاج اسم العميل والتليفون والعنوان');
    if (!lst.ship.includes(String(o.company || ''))) fail('اختار شركة الشحن');
    const fee = U.moneyOr0(o.fee, 'أجرة الشحن');
    const cs = U.moneyOr0(o.custShip, 'شحن العميل');
    onl = { address: addr, company: String(o.company), fee, custShip: cs, note: U.txtStrict(p.note, 200, 'ملاحظة الطلب') };
  }
  if (isCredit && !phoneOk && p.sameAs) {
    const g = (await debtorGroups(ctx)).find((x) => x.key === String(p.sameAs));
    if (!g) fail('حساب العميل اتغيّر. اضغط رجوع وجرّب تاني.');
    name = g.name;
    const sd = U.phoneDigits(g.phone);
    if (sd.length >= 8) { phone = sd; phoneOk = true; }
  }
  return { lines: clean, total, paid, isCredit, cod, pm, channel, name, phone, phoneOk, online: onl };
}

function saleResult(number, c, today) {
  return {
    invoice: number,
    total: c.total,
    paid: c.paid,
    remaining: c.total - c.paid,
    credit: c.isCredit,
    phone: c.phone,
    name: c.name,
    payMethod: c.isCredit ? CREDIT : c.pm,
    noPhone: c.isCredit && !c.phoneOk,
    date: today,
    lines: c.lines.map((l) => ({ name: l.name, qty: l.qty, price: l.price, disc: l.disc })),
  };
}

async function submitSale(ctx, p) {
  const { db } = ctx;
  const c = await buildSale(ctx, p, null, null);
  const stmts = [
    // The counter and the invoice are written in one transaction, and the
    // number comes from the counter row itself: no read-then-write race.
    db.prepare('UPDATE counters SET last_invoice = last_invoice + 1 WHERE store_id = ?').bind(ctx.storeId),
    db.prepare(`INSERT INTO invoices (store_id, number, sold_on, created_at, channel, pay_method,
        customer_name, customer_phone, user_id, paid_cents, is_credit, is_online, status, note)
        SELECT ?, last_invoice, ?,?,?,?,?,?,?,?,?,?, 'open', ?
        FROM counters WHERE store_id = ? RETURNING number`)
      .bind(ctx.storeId, ctx.today, ctx.iso, c.channel, c.isCredit ? CREDIT : c.pm, c.name,
        c.phone, ctx.user.id, c.paid, c.isCredit ? 1 : 0, c.online ? 1 : 0, '', ctx.storeId),
    ...linesForNewInvoice(db, ctx.storeId, c.lines, ctx.today, ctx.iso),
  ];
  if (c.isCredit && c.paid > 0) {
    stmts.push(paymentForNewInvoice(db, ctx.storeId, {
      amount: c.paid, method: c.pm, note: 'مقدم عند البيع', isDown: true, isReversal: false,
      today: ctx.today, iso: ctx.iso, userId: ctx.user.id,
    }));
  }
  if (c.online) {
    stmts.push(db.prepare(`INSERT INTO online_orders (store_id, invoice_id, address, shipping_company,
        fee_cents, customer_ship_cents, cod_cents, status, status_on, note, created_at)
        SELECT ?, (SELECT MAX(id) FROM invoices WHERE store_id = ?), ?, ?, ?, ?, ?, 'new', ?, ?, ?`)
      .bind(ctx.storeId, ctx.storeId, c.online.address, c.online.company, c.online.fee,
        c.online.custShip, c.cod ? c.total + c.online.custShip : 0, ctx.today, c.online.note, ctx.iso));
  }
  const number = await peekNumber(db, ctx.storeId);
  const result = saleResult(number, c, ctx.today);
  const res = await ctx.write(stmts, {
    summary: `بيع فاتورة ${number} إجمالي ${c.total}`
      + (c.isCredit ? ` (آجل، متبقي ${c.total - c.paid})` : '') + (c.online ? ' (أونلاين)' : ''),
    details: {
      invoice: number, total: c.total, paid: c.paid, credit: c.isCredit, method: c.pm,
      customer: c.name, lines: c.lines.map((l) => `${l.code}×${l.qty}@${l.price}${l.disc ? '-' + l.disc : ''}`),
    },
    result,
  });
  const actual = res[1] && res[1].results && res[1].results[0] ? res[1].results[0].number : number;
  if (actual !== number) {
    // Another sale took the number between our peek and our write. Report and
    // record the number that was actually written, never the peeked one.
    result.invoice = actual;
    await fixAudit(db, ctx, result, `بيع فاتورة ${actual} إجمالي ${c.total}`);
  }
  return result;
}

/** Corrects the audit row when the invoice number differed from the one we peeked. */
async function fixAudit(db, ctx, result, summary) {
  if (!ctx.reqId) return;
  await db.prepare('UPDATE audit_log SET summary = ?, result = ? WHERE store_id = ? AND request_id = ?')
    .bind(summary, JSON.stringify(result).slice(0, 45000), ctx.storeId, ctx.reqId).run();
}

/** The number the next sale will get, for building the response and the audit summary. */
async function peekNumber(db, storeId) {
  const r = await db.prepare('SELECT last_invoice FROM counters WHERE store_id = ?').bind(storeId).first();
  return (r ? r.last_invoice : 0) + 1;
}

// ------------------------------------------------------- cancel / replace ---
/** Validates a cancellation and returns everything the reversal needs. */
export async function cancelPlan(ctx, inv, why, mode) {
  const { cfg, user } = ctx;
  if (inv.status !== 'open') fail('الفاتورة دي اتلغت قبل كده');
  const lines = (await invoiceLines(ctx, inv.id)).filter((l) => l.is_reversal === 0);
  if (!lines.length) fail('الفاتورة دي مش موجودة');
  const age = U.daysBetween(inv.sold_on, ctx.today);
  if (user.role === 'manager' && age > cfg.mgr_cancel_days) {
    fail(`الفاتورة دي أقدم من ${cfg.mgr_cancel_days === 0 ? 'النهارده' : cfg.mgr_cancel_days + ' يوم'}. الإلغاء والتعديل للمالك.`);
  }
  if (user.role === 'cashier' && inv.user_id !== user.id) fail('تقدر تتراجع عن فواتيرك إنت بس');
  const rets = await ctx.q1('SELECT COUNT(*) AS n FROM returns WHERE invoice_id = ?', inv.id);
  if (rets && rets.n > 0) fail('الفاتورة عليها مرتجعات ومينفعش تتلغي أو تتعدّل.');
  const pays = await paymentsFor(ctx, inv.id);
  if (pays.later.length) fail('الفاتورة عليها دفعات سداد. سجّل مرتجع بدل الإلغاء.');
  const onl = await ctx.q1('SELECT * FROM online_orders WHERE invoice_id = ?', inv.id);
  if (onl && onl.status !== 'new') fail('الطلب الأونلاين اتشحن. سجّل مرتجع بدل الإلغاء.');
  const b = await balance(ctx, inv.id);
  const down = pays.down.reduce((s, d) => s + d.amount_cents, 0);
  return {
    inv, lines, pays, online: onl, total: b.net_cents, down,
    isCredit: inv.is_credit === 1,
    refund: inv.is_credit === 1 ? down : b.net_cents,
    method: inv.is_credit === 1 ? (pays.down[0] ? pays.down[0].method : '') : (inv.pay_method || ''),
    why, mode,
  };
}

export function cancelStmts(ctx, pl, statusWord, refText) {
  const { db } = ctx;
  const stmts = [];
  const revLines = pl.lines.map((l) => ({
    product_id: l.product_id, code: l.code_snapshot, qty: -l.qty,
    price: l.unit_price_cents, disc: -l.discount_cents, cost: l.unit_cost_cents, is_reversal: true,
  }));
  stmts.push(...linesForInvoice(db, pl.inv.id, revLines, ctx.today, ctx.iso));
  stmts.push(db.prepare('UPDATE invoices SET status = ?, cancel_reason = ?, paid_cents = 0 WHERE id = ?')
    .bind(statusWord, U.txt(refText, 200), pl.inv.id));
  for (const d of pl.pays.down) {
    stmts.push(paymentForInvoice(db, ctx.storeId, pl.inv.id, {
      amount: -d.amount_cents, method: d.method, note: `عكس فاتورة #${pl.inv.number}`,
      isDown: true, isReversal: true, today: ctx.today, iso: ctx.iso, userId: ctx.user.id,
    }));
  }
  if (pl.online) {
    stmts.push(db.prepare(`UPDATE online_orders SET status = 'cancelled', status_on = ?
                           WHERE invoice_id = ? AND status = 'new'`).bind(ctx.today, pl.inv.id));
  }
  return stmts;
}

async function cancelInvoice(ctx, p) {
  const inv = await requireInvoice(ctx, U.numOr(p.invoice, NaN));
  const why = U.txt(p.reason, 150);
  if (why.length < 3) fail('اكتب سبب الإلغاء');
  const pl = await cancelPlan(ctx, inv, why, 'cancel');
  const stmts = cancelStmts(ctx, pl, 'cancelled', `إلغاء: ${why} (${ctx.user.name})`);
  const result = { invoice: inv.number, refund: pl.refund, refundMethod: pl.method, total: pl.total };
  await ctx.write(stmts, {
    summary: `إلغاء فاتورة ${inv.number} (${why})`,
    details: {
      invoice: inv.number, total: pl.total, refund: pl.refund, method: pl.method, by: ctx.user.name,
      lines: pl.lines.map((l) => `${l.code_snapshot}×${l.qty}@${l.unit_price_cents}`),
    },
    result,
  });
  return result;
}

async function undoLast(ctx, p) {
  const why = U.txt(p && p.reason, 150);
  if (why.length < 3) fail('اكتب سبب التراجع');
  const inv = await ctx.q1(
    `SELECT * FROM invoices WHERE store_id = ? AND user_id = ? AND status = 'open'
     ORDER BY id DESC LIMIT 1`, ctx.storeId, ctx.user.id);
  if (!inv) fail('مفيش فاتورة تتراجع عنها');
  const ageMin = (ctx.now.getTime() - Date.parse(inv.created_at)) / 60000;
  if (ageMin > ctx.cfg.undo_minutes) {
    fail(`عدّت مدة التراجع (${ctx.cfg.undo_minutes} دقيقة). اطلب من المدير أو المالك.`);
  }
  const pl = await cancelPlan(ctx, inv, why, 'undo');
  const stmts = cancelStmts(ctx, pl, 'cancelled', `إلغاء: ${why} (${ctx.user.name})`);
  const result = { invoice: inv.number, refund: pl.refund, refundMethod: pl.method, total: pl.total };
  await ctx.write(stmts, {
    summary: `تراجع عن فاتورة ${inv.number} (${why})`,
    details: { invoice: inv.number, total: pl.total, refund: pl.refund, by: ctx.user.name },
    result,
  });
  return result;
}

async function editInvoice(ctx, p) {
  const { db, user } = ctx;
  const inv = await requireInvoice(ctx, U.numOr(p.invoice, NaN));
  const why = U.txt(p.reason, 150) || 'تعديل فاتورة';
  const pl = await cancelPlan(ctx, inv, why, 'edit');
  const oldQty = new Map();
  const oldPrice = new Map();
  for (const l of pl.lines) {
    const k = U.codeKey(l.code_snapshot);
    oldQty.set(k, (oldQty.get(k) || 0) + l.qty);
    oldPrice.set(k, l.unit_price_cents);
  }
  let onlineInfo = null;
  let cod = false;
  if (pl.online) {
    cod = pl.online.cod_cents > 0;
    onlineInfo = {
      address: pl.online.address, company: pl.online.shipping_company,
      fee: pl.online.fee_cents, custShip: pl.online.customer_ship_cents,
    };
  }
  const c = await buildSale(ctx, {
    lines: p.lines,
    force: p.force,
    channel: inv.channel,
    customerName: inv.customer_name,
    phone: inv.customer_phone,
    payMethod: inv.is_credit === 1 ? (pl.method || '') : (inv.pay_method || ''),
    online: onlineInfo,
    cod,
    note: '',
    paid: inv.is_credit === 1 ? pl.down : '',
  }, oldQty, {
    price: (prod, l) => {
      const k = prod.code_key;
      if (l.price === '' || l.price == null) {
        return oldPrice.has(k) ? oldPrice.get(k) : prod.price_cents;
      }
      const np = U.money(l.price, 'السعر');
      if (user.role !== 'owner' && np !== prod.price_cents && np !== oldPrice.get(k)) fail('تغيير السعر للمالك بس');
      return np;
    },
  });
  if (pl.isCredit && c.total < pl.down) {
    fail(`الإجمالي الجديد (${c.total}) أقل من المقدم المدفوع (${pl.down}). استخدم الإلغاء أو المرتجع.`);
  }
  const stmts = [
    db.prepare('UPDATE counters SET last_invoice = last_invoice + 1 WHERE store_id = ?').bind(ctx.storeId),
    db.prepare(`INSERT INTO invoices (store_id, number, sold_on, created_at, channel, pay_method,
        customer_name, customer_phone, user_id, paid_cents, is_credit, is_online, status, replaces_id, note)
        SELECT ?, last_invoice, ?,?,?,?,?,?,?,?,?,?, 'open', ?, ?
        FROM counters WHERE store_id = ? RETURNING number`)
      .bind(ctx.storeId, ctx.today, ctx.iso, c.channel, c.isCredit ? CREDIT : c.pm, c.name,
        c.phone, ctx.user.id, c.paid, c.isCredit ? 1 : 0, c.online ? 1 : 0, inv.id,
        `بديلة عن فاتورة #${inv.number} (${ctx.user.name})`, ctx.storeId),
    ...linesForNewInvoice(db, ctx.storeId, c.lines, ctx.today, ctx.iso),
  ];
  if (c.isCredit && c.paid > 0) {
    stmts.push(paymentForNewInvoice(db, ctx.storeId, {
      amount: c.paid, method: c.pm, note: 'مقدم عند البيع', isDown: true, isReversal: false,
      today: ctx.today, iso: ctx.iso, userId: ctx.user.id,
    }));
  }
  if (c.online) {
    stmts.push(db.prepare(`INSERT INTO online_orders (store_id, invoice_id, address, shipping_company,
        fee_cents, customer_ship_cents, cod_cents, status, status_on, note, created_at)
        SELECT ?, (SELECT MAX(id) FROM invoices WHERE store_id = ?), ?, ?, ?, ?, ?, 'new', ?, ?, ?`)
      .bind(ctx.storeId, ctx.storeId, c.online.address, c.online.company, c.online.fee,
        c.online.custShip, c.cod ? c.total + c.online.custShip : 0, ctx.today, c.online.note, ctx.iso));
  }
  stmts.push(...cancelStmts(ctx, pl, 'replaced', `استُبدلت بفاتورة جديدة (${ctx.user.name}): ${why}`));
  stmts.push(db.prepare(`UPDATE invoices SET replaced_by_id =
      (SELECT MAX(id) FROM invoices WHERE store_id = ?) WHERE id = ?`).bind(ctx.storeId, inv.id));
  const newNo = await peekNumber(db, ctx.storeId);
  const result = Object.assign(saleResult(newNo, c, ctx.today), { oldInvoice: inv.number, replacedBy: newNo });
  const res = await ctx.write(stmts, {
    summary: `تعديل فاتورة ${inv.number} ← فاتورة جديدة ${newNo}`,
    details: {
      old: inv.number, new: newNo, why, oldTotal: pl.total, newTotal: c.total, by: ctx.user.name,
      before: pl.lines.map((l) => `${l.code_snapshot}×${l.qty}@${l.unit_price_cents}`),
      after: c.lines.map((l) => `${l.code}×${l.qty}@${l.price}`),
    },
    result,
  });
  const actual = res[1] && res[1].results && res[1].results[0] ? res[1].results[0].number : newNo;
  if (actual !== newNo) {
    result.invoice = actual;
    result.replacedBy = actual;
    await fixAudit(db, ctx, result, `تعديل فاتورة ${inv.number} ← فاتورة جديدة ${actual}`);
  }
  return result;
}

// --------------------------------------------------------------- lookups ---
async function lookupInvoice(ctx, p) {
  const { user, cfg } = ctx;
  const number = U.numOr(p.invoice, NaN);
  if (!Number.isFinite(number)) fail('اكتب رقم الفاتورة');
  if (p.forReturn && user.role === 'cashier' && cfg.cashier_return !== 1) fail('المرتجعات مش مفعّلة للكاشير');
  const inv = await invoiceByNumber(ctx, number);
  if (!inv) fail('الفاتورة دي مش موجودة');
  if (user.role === 'cashier' && inv.user_id !== user.id
      && U.daysBetween(inv.sold_on, ctx.today) > cfg.cashier_search_days) {
    fail(`مش مسموحلك تشوف الفاتورة دي (أقدم من ${cfg.cashier_search_days} يوم)`);
  }
  const rows = (await invoiceLines(ctx, inv.id)).filter((l) => l.is_reversal === 0).map((l) => ({
    code: l.code_snapshot, name: U.itemName(l), qty: l.qty, price: l.unit_price_cents, discount: l.discount_cents,
  }));
  const b = await balance(ctx, inv.id);
  const state = inv.status === 'cancelled' ? 'ملغاة' : (inv.status === 'replaced' ? 'مستبدلة' : '');
  return {
    invoice: inv.number,
    lines: await lineSummary(ctx, inv.id),
    rows,
    total: b.net_cents,
    date: inv.sold_on,
    channel: inv.channel,
    debt: inv.is_credit === 1 ? { paid: b.paid_cents, remaining: b.remaining } : null,
    payMethod: inv.pay_method || '',
    name: U.normName(inv.customer_name || ''),
    phone: user.role === 'cashier' ? U.maskPhone(inv.customer_phone || '') : String(inv.customer_phone || ''),
    by: (await ctx.q1('SELECT name FROM users WHERE id = ?', inv.user_id))?.name || '',
    state,
    cancelled: !!state,
  };
}

async function findInvoices(ctx, p) {
  const { user, cfg } = ctx;
  const q = String(p.query || '').trim().toLowerCase();
  if (q.length < 1) fail('اكتب رقم الفاتورة أو اسم العميل أو تليفونه');
  if (user.role === 'cashier' && q.length < 2 && !/^\d+$/.test(q)) fail('اكتب حرفين على الأقل');
  const byNumber = /^[1-9]\d{0,5}$/.test(q);
  const byPhone = !byNumber && /^\d+$/.test(q);
  const like = '%' + q + '%';
  const params = [ctx.storeId];
  let where;
  if (byNumber) { where = 'number = ?'; params.push(Number(q)); }
  else if (byPhone) { where = 'customer_phone LIKE ?'; params.push('%' + U.digitsOnly(q) + '%'); }
  else { where = 'LOWER(customer_name) LIKE ?'; params.push(like); }
  if (user.role === 'cashier') {
    where += ' AND (user_id = ? OR sold_on >= ?)';
    params.push(user.id, U.addDays(ctx.today, -cfg.cashier_search_days));
  }
  const rows = await ctx.q(
    `SELECT * FROM v_invoice_balance WHERE store_id = ? AND ${where}
     ORDER BY number DESC LIMIT 31`, ...params);
  const more = rows.length > 30;
  const list = rows.slice(0, 30);
  const ids = list.map((r) => r.invoice_id);
  const items = [];
  if (ids.length) {
    const lines = await ctx.q(
      `SELECT il.invoice_id, p.model, p.color, p.size, SUM(il.qty) AS qty,
              SUM(il.qty * il.unit_price_cents - il.discount_cents) AS amount
       FROM invoice_lines il JOIN products p ON p.id = il.product_id
       WHERE il.invoice_id IN (${ids.map(() => '?').join(',')}) AND il.is_reversal = 0
       GROUP BY il.invoice_id, p.id`, ...ids);
    const byInv = new Map();
    for (const l of lines) {
      if (!byInv.has(l.invoice_id)) byInv.set(l.invoice_id, []);
      byInv.get(l.invoice_id).push({ name: U.itemName(l), qty: l.qty, amount: l.amount });
    }
    for (const r of list) {
      const it = {
        invoice: r.number, date: r.sold_on, channel: '', payMethod: r.pay_method || '',
        name: U.normName(r.customer_name || ''),
        phone: user.role === 'cashier' ? U.maskPhone(r.customer_phone || '') : String(r.customer_phone || ''),
        by: (await ctx.q1('SELECT name FROM users WHERE id = ?', r.user_id))?.name || '',
        items: byInv.get(r.invoice_id) || [],
        total: r.net_cents,
        state: r.status === 'cancelled' ? 'ملغاة' : (r.status === 'replaced' ? 'مستبدلة' : ''),
      };
      if (r.is_credit === 1) {
        it.credit = true;
        it.paid = r.paid_cents;
        it.remaining = r.remaining;
      }
      items.push(it);
    }
    const chans = await ctx.q(
      `SELECT id, channel FROM invoices WHERE id IN (${ids.map(() => '?').join(',')})`, ...ids);
    const cm = new Map(chans.map((c) => [c.id, c.channel]));
    for (let i = 0; i < items.length; i++) items[i].channel = cm.get(list[i].invoice_id) || '';
  }
  return { items, more };
}

async function addInvoicePhone(ctx, p) {
  const { db } = ctx;
  const inv = await requireInvoice(ctx, U.numOr(p.invoice, NaN));
  const phone = U.phoneDigits(p.phone);
  if (phone.length < 8) fail('رقم التليفون غير صحيح (8 أرقام على الأقل)');
  if (U.phoneDigits(inv.customer_phone || '').length >= 8) fail('الفاتورة دي ليها رقم تليفون بالفعل');
  let targets = [inv];
  if (p.all) {
    const g = (await debtorGroups(ctx)).find((x) => x.invoices.some((v) => v.invoice === inv.number));
    if (g) {
      const nums = g.invoices.map((v) => v.invoice);
      targets = await ctx.q(
        `SELECT * FROM invoices WHERE store_id = ? AND number IN (${nums.map(() => '?').join(',')})
         AND COALESCE(LENGTH(customer_phone), 0) < 8`, ctx.storeId, ...nums);
      if (!targets.some((t) => t.id === inv.id)) targets.push(inv);
    }
  }
  const stmts = targets.map((t) => db.prepare('UPDATE invoices SET customer_phone = ? WHERE id = ?')
    .bind(phone, t.id));
  const result = { invoice: inv.number, phone, rows: targets.length, invoices: targets.length };
  await ctx.write(stmts, {
    summary: `إضافة تليفون لفاتورة ${inv.number}`,
    details: { invoice: inv.number, invoices: targets.map((t) => t.number), phone: U.maskPhone(phone) },
    result,
  });
  return result;
}

export const salesOps = {
  submitSale, cancelInvoice, undoLast, editInvoice, lookupInvoice, findInvoices, addInvoicePhone,
};
export { saleResult, discountAllowed };
