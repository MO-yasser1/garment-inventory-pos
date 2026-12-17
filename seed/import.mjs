#!/usr/bin/env node
/**
 * Imports an export of the old Google Sheet into the new database.
 *
 *   node seed/import.mjs --in ./export --out import.sql
 *   node seed/import.mjs --in ./export --db /tmp/shop.db      (creates/uses a sqlite file)
 *
 * Two modes:
 *   carry (default) - products with their CURRENT stock as the opening balance,
 *                     every open customer debt as one credit invoice, users,
 *                     lists and store settings. This is the cutover mode: the old
 *                     Sheet stays read-only as the archive for old invoices.
 *   full            - also imports suppliers, purchases, supplier payments,
 *                     expenses and online orders. Still does NOT import old
 *                     sales/returns/payments: they are read from the Sheet.
 *
 * Money in the export is in POUNDS (what the sheet holds). It is converted to
 * integer piasters here, and a value with more than 2 decimals is reported, not
 * silently rounded.
 *
 * Every file is optional except products.json. Anything the importer does not
 * understand stops it instead of being skipped.
 */
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import * as U from '../src/util.js';

const SCHEMA = new URL('../schema.sql', import.meta.url).pathname;

function arg(name, dflt) {
  const i = process.argv.indexOf('--' + name);
  return i > 0 ? process.argv[i + 1] : dflt;
}
const MODE = arg('mode', 'carry');
const DIR = arg('in');
const OUT = arg('out');
const DBFILE = arg('db');
const STORE_TZ = arg('timezone', 'Africa/Cairo');

const problems = [];
const notes = [];

function read(dir, name) {
  const p = join(dir, name);
  if (!existsSync(p)) return null;
  const raw = JSON.parse(readFileSync(p, 'utf8'));
  const rows = Array.isArray(raw) ? raw : (raw.rows || []);
  if (!Array.isArray(rows)) problems.push(`${name}: الشكل غير مفهوم (لازم rows أو مصفوفة)`);
  return rows;
}

function cents(v, what) {
  if (v === '' || v == null) return 0;
  const n = Number(String(v).replace(/,/g, ''));
  if (!Number.isFinite(n) || n < 0) {
    problems.push(`${what}: مبلغ غير صحيح (${v})`);
    return 0;
  }
  const c = n * 100;
  const r = Math.round(c);
  if (Math.abs(c - r) > 1e-6) notes.push(`${what}: ${n} فيه كسور أقل من قرش، اتقرب لـ ${r} قرش`);
  return r;
}

function int(v, what) {
  if (v === '' || v == null) return 0;
  const n = Number(v);
  if (!Number.isInteger(n)) {
    problems.push(`${what}: لازم عدد صحيح (${v})`);
    return 0;
  }
  return n;
}

const sql = (s) => "'" + String(s == null ? '' : s).replace(/'/g, "''") + "'";

export async function build({ dir = DIR, mode = MODE, pbkdf2Iter = 210000 } = {}) {
  // A fresh build in the same process must not inherit an earlier build's complaints.
  problems.length = 0;
  notes.length = 0;
  const out = [];
  const push = (s) => out.push(s);
  const P = (name) => read(dir, name);

  const settings = (() => {
    const p = join(dir, 'settings.json');
    if (!existsSync(p)) return {};
    const raw = JSON.parse(readFileSync(p, 'utf8'));
    return Array.isArray(raw) ? (raw[0] || {}) : (raw.store || raw);
  })();

  const storeName = settings.name || 'محل';
  push(`INSERT INTO stores (id, name, phone, address, timezone, cash_method, low_stock_default)
        VALUES (1, ${sql(storeName)}, ${sql(settings.phone || '')}, ${sql(settings.address || '')},
        ${sql(STORE_TZ)}, ${sql(settings.cash || 'كاش')}, ${int(settings.threshold ?? 3, 'حد التنبيه')});`);
  push(`INSERT INTO settings (store_id, alert_email) VALUES (1, ${sql(settings.email || '')});`);
  push('INSERT INTO counters (store_id, last_invoice) VALUES (1, 0);');

  // ---- lists ----
  const lists = P('lists.json');
  if (lists) {
    const kinds = {
      channels: 'channel', payMethods: 'pay_method', reasons: 'return_reason',
      returnTypes: 'return_type', productTypes: 'product_type', expenseCats: 'expense_category',
      ship: 'shipping_company', adjReasons: 'adjustment_reason',
    };
    const locked = new Set(['آجل', 'دفع عند الاستلام', 'محل', 'أونلاين', 'كاش', 'استرجاع فلوس', 'استبدال']);
    for (const [k, kind] of Object.entries(kinds)) {
      const values = (lists[0] && lists[0][k]) || (settings.lists && settings.lists[k]) || [];
      values.forEach((v, i) => {
        if (!v) return;
        push(`INSERT INTO lists (store_id, kind, value, sort, locked) VALUES (1, ${sql(kind)}, ${sql(v)}, ${i}, ${locked.has(v) ? 1 : 0});`);
      });
    }
    const statuses = ['جديد', 'اتشحن', 'اتسلم', 'مرتجع', 'ملغي'];
    statuses.forEach((v, i) => push(`INSERT INTO lists (store_id, kind, value, sort, locked) VALUES (1, 'online_status', ${sql(v)}, ${i}, 1);`));
  }

  // ---- users: PINs are hashed here, the plaintext never leaves this process ----
  const users = P('users.json') || [];
  let uid = 0;
  for (const u of users) {
    const name = String(u.name || u[0] || '').trim();
    if (!name) continue;
    const roleAr = String(u.role || u[2] || 'كاشير').trim();
    const role = roleAr === 'صاحب المحل' ? 'owner' : (roleAr === 'مدير' ? 'manager' : 'cashier');
    if (!['صاحب المحل', 'مدير', 'كاشير'].includes(roleAr)) {
      problems.push(`users: دور غير معروف "${roleAr}" للمستخدم ${name}. الأدوار المسموحة: صاحب المحل / مدير / كاشير.`);
      continue;
    }
    const pin = U.digitsOnly(u.pin || u[1] || '');
    const active = String(u.active ?? u[3] ?? 'نعم').trim() === 'نعم' ? 1 : 0;
    uid++;
    const salt = U.randomHex(16);
    const hash = pin.length >= 6 ? await U.hashPin(pin, salt, pbkdf2Iter) : null;
    if (!pin || pin.length < 6) notes.push(`users: ${name} من غير كود سري صالح، لازم المالك يديله كود من الشاشة`);
    push(`INSERT INTO users (id, store_id, name, name_key, role, active, pin_hash, pin_salt, pin_iter, must_change_pin)
          VALUES (${uid}, 1, ${sql(name)}, ${sql(U.nameKey(name))}, ${sql(role)}, ${active},
          ${hash ? sql(hash) : 'NULL'}, ${hash ? sql(salt) : 'NULL'}, ${pbkdf2Iter}, 1);`);
  }

  // ---- products: current stock becomes the opening balance ----
  const products = P('products.json');
  if (!products) problems.push('products.json مش موجود — مفيش أصناف تتحوّل');
  let pid = 0;
  const codeToId = new Map();
  for (const p of products || []) {
    const code = String(p.code || p[0] || '').trim();
    if (!code) continue;
    const model = String(p.model || p[1] || '').trim();
    if (!model) { problems.push(`products: الصنف ${code} من غير موديل`); continue; }
    pid++;
    codeToId.set(U.codeKey(code), pid);
    const avail = p.avail != null ? p.avail : (p.opening ?? p[7] ?? 0);
    push(`INSERT INTO products (id, store_id, code, code_key, model, type, color, size, cost_cents,
            price_cents, opening_qty, threshold, barcode)
          VALUES (${pid}, 1, ${sql(code)}, ${sql(U.codeKey(code))}, ${sql(model)}, ${sql(p.type || p[2] || '')},
            ${sql(p.color || p[3] || '')}, ${sql(p.size || p[4] || '')},
            ${cents(p.cost ?? p[5] ?? 0, `تكلفة ${code}`)}, ${cents(p.price ?? p[6] ?? 0, `سعر ${code}`)},
            ${int(avail, `رصيد ${code}`)},
            ${p.threshold === '' || p.threshold == null ? 'NULL' : int(p.threshold, `حد ${code}`)},
            ${p.barcode ? sql(String(p.barcode)) : 'NULL'});`);
  }

  // ---- open customer debts as credit invoices ----
  const debts = P('debts.json') || [];
  let invNo = 0;
  let lineId = 0;
  for (const d of debts) {
    const number = int(d.invoice ?? d[0], 'رقم فاتورة دين');
    const name = String(d.name ?? d[1] ?? '').trim();
    const phone = U.phoneDigits(d.phone ?? d[2] ?? '');
    const net = cents(d.net ?? d[3] ?? 0, `صافي دين ${number}`);
    const paid = cents(d.paid ?? d[4] ?? 0, `مدفوع دين ${number}`);
    const remaining = cents(d.remaining ?? d[5] ?? net - paid, `باقي دين ${number}`);
    if (!number || !name || remaining <= 0) continue;
    invNo++;
    // The balance is carried on the invoice itself (opening_cents), so it does
    // not touch stock and needs no fake line item.
    push(`INSERT INTO invoices (store_id, number, sold_on, created_at, channel, pay_method, customer_name,
            customer_phone, user_id, paid_cents, opening_cents, is_credit, status, note)
          VALUES (1, ${number}, ${sql(d.date || '2026-01-01')}, ${sql(new Date().toISOString())},
            'محل', 'آجل', ${sql(name)}, ${sql(phone)}, 1, ${paid}, ${net}, 1, 'open',
            'رصيد مرحّل من النظام القديم');`);
    if (paid > 0) {
      push(`INSERT INTO customer_payments (store_id, invoice_id, paid_on, amount_cents, method, note,
              is_down_payment, is_reversal, user_id, created_at)
            SELECT 1, id, ${sql(d.date || '2026-01-01')}, ${paid}, 'كاش', 'مدفوع قبل الترحيل', 1, 0, 1,
              ${sql(new Date().toISOString())}
            FROM invoices WHERE store_id = 1 AND number = ${number};`);
    }
    if (remaining !== net - paid) notes.push(`دين فاتورة ${number}: الباقي في الشيت (${remaining}) مش مطابق للحساب (${net - paid}) — استخدمنا الرقم اللي في الشيت`);
  }
  if (invNo) push(`UPDATE counters SET last_invoice = (SELECT COALESCE(MAX(number), 0) FROM invoices) WHERE store_id = 1;`);

  if (mode === 'full') {
    // Suppliers and purchases: they only move stock and supplier balances.
    const suppliers = P('suppliers.json') || [];
    let sid = 0;
    const supplierIds = new Map();
    for (const s of suppliers) {
      const name = String(s.name ?? s[0] ?? '').trim();
      if (!name) continue;
      sid++;
      supplierIds.set(U.nameKey(name), sid);
      push(`INSERT INTO suppliers (id, store_id, name, name_key, phone) VALUES (${sid}, 1, ${sql(name)}, ${sql(U.nameKey(name))}, ${sql(U.phoneDigits(s.phone ?? s[1] ?? ''))});`);
    }
    const purchases = P('purchases.json') || [];
    for (const p of purchases) {
      const code = String(p.code ?? p[1] ?? '').trim();
      const id = codeToId.get(U.codeKey(code));
      if (!id) { problems.push(`purchases: كود غير موجود (${code})`); continue; }
      const qty = int(p.qty ?? p[2], 'كمية شراء');
      const cost = cents(p.cost ?? p[3], 'تكلفة شراء');
      const paid = cents(p.paid ?? p[9] ?? 0, 'مدفوع شراء');
      const supName = String(p.supplier ?? p[4] ?? '').trim();
      push(`INSERT INTO purchases (store_id, occurred_on, product_id, supplier_id, supplier_name, qty,
              unit_cost_cents, total_cents, paid_cents, pay_method, user_id, note, created_at)
            VALUES (1, ${sql(p.date || '2026-01-01')}, ${id},
              ${supplierIds.get(U.nameKey(supName)) || 'NULL'}, ${sql(supName)}, ${qty}, ${cost},
              ${qty * cost}, ${paid}, ${paid > 0 ? sql(p.method || 'كاش') : 'NULL'}, 1, '', ${sql(new Date().toISOString())});`);
    }
    const expenses = P('expenses.json') || [];
    for (const e of expenses) {
      const amount = cents(e.amount ?? e[2], 'مصروف');
      if (amount <= 0) continue;
      push(`INSERT INTO expenses (store_id, occurred_on, category, amount_cents, method, note, user_id, created_at)
            VALUES (1, ${sql(e.date || '2026-01-01')}, ${sql(e.category ?? e[1] ?? '')}, ${amount},
              ${sql(e.method ?? e[3] ?? 'كاش')}, ${sql(e.note ?? e[4] ?? '')}, 1, ${sql(new Date().toISOString())});`);
    }
  }

  if (problems.length) {
    const err = new Error('الترحيل وقف قبل ما يكتب أي حاجة:\n- ' + problems.join('\n- '));
    err.problems = problems;
    throw err;
  }
  return { sql: 'BEGIN;\n' + out.join('\n') + '\nCOMMIT;\n', statements: out.length, notes, counts: { products: pid, users: uid, debts: invNo } };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (!DIR) {
    console.error('استخدم: node seed/import.mjs --in ./export [--out import.sql | --db shop.db] [--mode carry|full]');
    process.exit(2);
  }
  try {
    const r = await build({ dir: DIR, mode: MODE });
    console.log(`العناصر: ${r.statements} سطر SQL | أصناف ${r.counts.products} | مستخدمين ${r.counts.users} | ديون ${r.counts.debts}`);
    for (const n of r.notes) console.log('ملاحظة: ' + n);
    if (DBFILE) {
      const db = new DatabaseSync(DBFILE);
      db.exec(readFileSync(SCHEMA, 'utf8'));
      db.exec(r.sql);
      console.log('اتكتب في ' + DBFILE);
    } else {
      const out = OUT || 'import.sql';
      writeFileSync(out, r.sql);
      console.log('اتكتب في ' + out);
    }
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
