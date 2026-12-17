/**
 * Products, stock, lists, brand, photos, dead stock, stock counts.
 */
import * as U from './util.js';
import { fail } from './util.js';
import { insertMany } from './sql.js';

export const LIST_KINDS = {
  channels: { kind: 'channel', reserved: ['محل', 'أونلاين'], label: 'القنوات', cap: 4 },
  payMethods: { kind: 'pay_method', reserved: ['آجل', 'دفع عند الاستلام'], label: 'طرق الدفع', cap: 8 },
  reasons: { kind: 'return_reason', reserved: [], label: 'أسباب المرتجع', cap: 7 },
  returnTypes: { kind: 'return_type', reserved: ['استرجاع فلوس', 'استبدال'], label: 'أنواع المرتجع', cap: 2 },
  productTypes: { kind: 'product_type', reserved: [], label: 'أنواع المنتجات', cap: 4 },
  expenseCats: { kind: 'expense_category', reserved: [], label: 'بنود المصروفات', cap: 10 },
  ship: { kind: 'shipping_company', reserved: [], label: 'شركات الشحن', cap: 5 },
  ostatus: { kind: 'online_status', reserved: ['جديد', 'اتشحن', 'اتسلم', 'مرتجع', 'ملغي'], label: 'حالات الأونلاين', cap: 5 },
  adjReasons: { kind: 'adjustment_reason', reserved: [], label: 'أسباب التسوية', cap: 7 },
};
const KIND_TO_KEY = Object.fromEntries(Object.entries(LIST_KINDS).map(([k, v]) => [v.kind, k]));

export async function loadLists(ctx, withSuppliers) {
  const rows = await ctx.q('SELECT kind, value, locked FROM lists WHERE store_id = ? ORDER BY kind, sort, value', ctx.storeId);
  const out = {};
  for (const k of Object.keys(LIST_KINDS)) out[k] = [];
  for (const r of rows) {
    const key = KIND_TO_KEY[r.kind];
    if (key) out[key].push(r.value);
  }
  if (withSuppliers) out.suppliers = (await ctx.q(
    'SELECT name FROM suppliers WHERE store_id = ? ORDER BY name', ctx.storeId)).map((r) => r.name);
  return out;
}

export function realMethod(lst, m) {
  const x = String(m || '');
  return lst.payMethods.includes(x) && x !== 'آجل' && x !== 'دفع عند الاستلام';
}

export function stockStatus(avail, threshold) {
  if (avail <= 0) return 'نفد';
  if (threshold != null && avail <= threshold) return 'قارب على النفاد';
  return '';
}

export function photoUrl(p) {
  if (!p.photo_key) return '';
  return '/photo/' + encodeURIComponent(p.code) + '?v=' + encodeURIComponent(p.photo_key);
}

export function publicProduct(p, user) {
  const o = {
    code: p.code, model: p.model, type: p.type || '', color: p.color || '', size: p.size || '',
    price: p.price_cents, avail: p.available, status: stockStatus(p.available, p.threshold),
    barcode: p.barcode || '', photo: photoUrl(p), threshold: p.threshold,
  };
  if (user.role === 'owner') o.cost = p.cost_cents;
  return o;
}

export async function allProducts(ctx) {
  return ctx.q('SELECT * FROM v_stock WHERE store_id = ? ORDER BY code', ctx.storeId);
}

export async function productsByKey(ctx) {
  const rows = await allProducts(ctx);
  const m = new Map();
  for (const r of rows) m.set(r.code_key, r);
  return m;
}

// ------------------------------------------------------------ inventory ----
async function listInventory(ctx) {
  const rows = await allProducts(ctx);
  return { items: rows.map((p) => publicProduct(p, ctx.user)) };
}

async function searchProducts(ctx, a) {
  const q = U.codeKey(a.query || '');
  const limit = Math.min(200, Math.max(1, U.numOr(a.limit, 40)));
  const like = '%' + q + '%';
  const rows = await ctx.q(
    `SELECT * FROM v_stock WHERE store_id = ?
       AND (code_key LIKE ? OR UPPER(model) LIKE ? OR barcode = ?)
     ORDER BY (code_key = ?) DESC, code LIMIT ?`,
    ctx.storeId, like, '%' + U.codeKey(a.query || '') + '%', U.asciiDigits(String(a.query || '')).trim(), q, limit,
  );
  return { items: rows.map((p) => publicProduct(p, ctx.user)), count: rows.length };
}

// -------------------------------------------------------------- products ---
function goodCode(code) {
  if (!code || code.length > 40) fail('الكود مطلوب (لحد 40 حرف)');
  if (/^[=+\-@]/.test(code)) fail('الكود مينفعش يبدأ بـ = أو + أو - أو @');
  if (/[\u0000-\u001f]/.test(code)) fail('الكود فيه رموز غير مسموحة');
}

async function barcodeTaken(ctx, key, barcode) {
  if (!barcode) return false;
  const r = await ctx.q1('SELECT code_key FROM products WHERE store_id = ? AND barcode = ? AND code_key <> ?',
    ctx.storeId, barcode, key);
  return !!r;
}

async function addProduct(ctx, a) {
  const { db, user, cfg } = ctx;
  if (user.role === 'cashier' && cfg.cashier_quick_add !== 1) fail('إضافة صنف للمدير أو المالك. اطلب منهم.');
  let code = U.asciiDigits(String(a.code == null ? '' : a.code)).replace(/\s+/g, ' ').trim();
  goodCode(code);
  code = code.toUpperCase();
  const key = U.codeKey(code);
  const model = U.txt(a.model, 80);
  if (!model) fail('الكود واسم الموديل مطلوبين');
  const existing = await ctx.q1('SELECT id FROM products WHERE store_id = ? AND code_key = ?', ctx.storeId, key);
  if (existing) fail('الكود ده مستخدم قبل كده (الأحرف الكبيرة والصغيرة نفس الكود)');
  const price = U.money(a.price, 'سعر البيع');
  let cost = U.moneyOr0(a.cost, 'سعر التكلفة');
  const type = U.txt(a.type, 40);
  if (type) {
    const lst = await loadLists(ctx);
    if (!lst.productTypes.includes(type)) fail('نوع المنتج غير صحيح');
  }
  let opening = 0;
  if (a.opening !== '' && a.opening != null) {
    opening = U.intCount(a.opening, 'الرصيد الافتتاحي');
  }
  const barcode = U.txt(a.barcode, 40) || null;
  if (barcode && await barcodeTaken(ctx, key, barcode)) fail('الباركود ده مسجل لصنف تاني');
  // A cashier may create a product to keep the queue moving, but cannot invent
  // stock or a zero price: cost is forced to 0 and opening stock to 0 for them.
  if (user.role === 'cashier') {
    if (price <= 0) fail('سعر البيع لازم يكون أكبر من صفر');
    cost = 0;
    opening = 0;
  }
  const nowIso = ctx.iso;
  const res = await ctx.write([
    db.prepare(`INSERT INTO products (store_id, code, code_key, model, type, color, size, cost_cents,
                 price_cents, opening_qty, barcode, created_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`)
      .bind(ctx.storeId, code, key, model, type, U.txt(a.color, 40), U.txt(a.size, 40), cost,
        price, opening, barcode, nowIso),
  ], {
    summary: `صنف جديد ${code} - ${model}`,
    details: { code, model, cost, price, opening },
    result: { ok: true, code },
  });
  void res;
  return { ok: true, code };
}

async function addProducts(ctx, a) {
  const { db, user, cfg } = ctx;
  if (user.role === 'cashier') fail('إضافة الأصناف دفعة واحدة للمدير أو المالك بس.');
  const items = a.items;
  if (!Array.isArray(items) || !items.length) fail('مفيش أصناف للإضافة');
  if (items.length > 200) fail('الحد الأقصى 200 صنف في المرة الواحدة');
  const lst = await loadLists(ctx);
  const existing = await productsByKey(ctx);
  const seen = new Set();
  const seenBar = new Set();
  const errs = [];
  const rows = [];
  items.forEach((it, i) => {
    const where = `سطر ${i + 1}: `;
    try {
      let code = U.asciiDigits(String(it.code == null ? '' : it.code)).replace(/\s+/g, ' ').trim();
      goodCode(code);
      code = code.toUpperCase();
      const key = U.codeKey(code);
      const model = U.txt(it.model, 80);
      if (!model) fail('اسم الموديل مطلوب');
      if (seen.has(key) || existing.has(key)) fail(`الكود ${code} مكرر أو مستخدم قبل كده`);
      const price = U.money(it.price, 'سعر البيع');
      const cost = U.moneyOr0(it.cost, 'سعر التكلفة');
      const type = U.txt(it.type, 40);
      if (type && !lst.productTypes.includes(type)) fail(`النوع "${type}" مش في قايمة الأنواع`);
      let opening = 0;
      if (it.opening !== '' && it.opening != null) opening = U.intCount(it.opening, 'الرصيد الافتتاحي');
      const bar = U.txt(it.barcode, 40) || null;
      if (bar && (seenBar.has(bar) || barcodeTakenLite(existing, key, bar))) {
        fail(`الباركود ${bar} مسجل لصنف تاني`);
      }
      seen.add(key);
      if (bar) seenBar.add(bar);
      rows.push([ctx.storeId, code, key, model, type, U.txt(it.color, 40), U.txt(it.size, 40), cost,
        price, opening, bar, ctx.iso]);
    } catch (e) {
      errs.push(where + (e && e.message ? e.message : e));
    }
  });
  if (errs.length) {
    fail('مفيش حاجة اتسجلت. صلّح الأخطاء دي:\n' + errs.slice(0, 8).join('\n')
      + (errs.length > 8 ? `\n(و ${errs.length - 8} أخطاء تانية)` : ''));
  }
  const stmts = insertMany(db, 'products',
    ['store_id', 'code', 'code_key', 'model', 'type', 'color', 'size', 'cost_cents', 'price_cents',
      'opening_qty', 'barcode', 'created_at'], rows);
  await ctx.write(stmts, {
    summary: `إضافة ${rows.length} صنف دفعة واحدة`,
    details: { count: rows.length, first: rows[0][1], last: rows[rows.length - 1][1] },
    result: { count: rows.length, codes: rows.map((r) => r[1]) },
  });
  return { count: rows.length, codes: rows.map((r) => r[1]) };
}

function barcodeTakenLite(map, key, barcode) {
  for (const [k, p] of map) if (p.barcode === barcode && k !== key) return true;
  return false;
}

async function editProduct(ctx, a) {
  const { db } = ctx;
  const key = U.codeKey(a.code);
  const cur = await ctx.q1('SELECT * FROM products WHERE store_id = ? AND code_key = ?', ctx.storeId, key);
  if (!cur) fail('الصنف مش موجود');
  const model = U.txt(a.model, 80);
  if (!model) fail('اسم الموديل مطلوب');
  const price = U.money(a.price, 'سعر البيع');
  const cost = U.moneyOr0(a.cost, 'سعر التكلفة');
  const type = U.txt(a.type, 40);
  if (type) {
    const lst = await loadLists(ctx);
    if (!lst.productTypes.includes(type)) fail('نوع المنتج غير صحيح');
  }
  let thr = null;
  if (a.threshold !== '' && a.threshold != null) thr = U.intCount(a.threshold, 'حد التنبيه');
  const barcode = U.txt(a.barcode, 40) || null;
  if (barcode && await barcodeTaken(ctx, key, barcode)) fail('الباركود ده مسجل لصنف تاني');
  await ctx.write([
    db.prepare(`UPDATE products SET model = ?, type = ?, color = ?, size = ?, cost_cents = ?,
                price_cents = ?, threshold = ?, barcode = ?, updated_at = ? WHERE id = ?`)
      .bind(model, type, U.txt(a.color, 40), U.txt(a.size, 40), cost, price, thr, barcode, ctx.iso, cur.id),
  ], {
    summary: 'تعديل صنف ' + cur.code,
    details: { code: cur.code, price: [cur.price_cents, price], cost: [cur.cost_cents, cost] },
    result: { ok: true },
  });
  return { ok: true };
}

async function uploadPhoto(ctx, a) {
  const { db, env } = ctx;
  const key = U.codeKey(a.code);
  const cur = await ctx.q1('SELECT * FROM products WHERE store_id = ? AND code_key = ?', ctx.storeId, key);
  if (!cur) fail('الصنف مش موجود');
  const data = String(a.data || '');
  if (!data || data.length > 1500000 || !/^[A-Za-z0-9+/=]+$/.test(data)) fail('الصورة كبيرة أو غير صالحة');
  let bytes;
  try { bytes = U.b64ToBytes(data); } catch { fail('الصورة غير صالحة'); }
  if (!(bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8)) fail('الصورة لازم تكون JPEG');
  const version = U.randomHex(6);
  const stmts = [];
  if (env && env.PHOTOS && typeof env.PHOTOS.put === 'function') {
    await env.PHOTOS.put(`${ctx.storeId}/${key}.jpg`, bytes, { httpMetadata: { contentType: 'image/jpeg' } });
  } else {
    stmts.push(db.prepare(`INSERT INTO product_photos (store_id, code_key, mime, bytes, updated_at)
                           VALUES (?,?,?,?,?)
                           ON CONFLICT(store_id, code_key) DO UPDATE SET bytes = excluded.bytes,
                             mime = excluded.mime, updated_at = excluded.updated_at`)
      .bind(ctx.storeId, key, 'image/jpeg', bytes, ctx.iso));
  }
  stmts.push(db.prepare('UPDATE products SET photo_key = ?, updated_at = ? WHERE id = ?')
    .bind(version, ctx.iso, cur.id));
  await ctx.write(stmts, { summary: 'صورة صنف ' + cur.code, details: { code: cur.code }, result: { photo: version } });
  return { photo: photoUrl({ code: cur.code, photo_key: version }) };
}

// ------------------------------------------------------------ dead stock ---
async function getDeadStock(ctx, a) {
  const days = Math.floor(U.numOr(a && a.days, 60));
  if (!(days >= 7 && days <= 365)) fail('عدد الأيام لازم يكون بين 7 و365');
  const from = U.addDays(ctx.today, -days);
  const rows = await ctx.q(
    `SELECT p.code, p.model, p.color, p.size, s.available, s.cost_cents,
            (SELECT MAX(occurred_on) FROM invoice_lines il WHERE il.product_id = p.id
               AND il.qty > 0 AND il.occurred_on >= ?) AS last_sale,
            (SELECT MAX(occurred_on) FROM purchases pu WHERE pu.product_id = p.id AND pu.occurred_on >= ?) AS last_buy
     FROM products p JOIN v_stock s ON s.product_id = p.id
     WHERE p.store_id = ? AND s.available > 0`, from, from, ctx.storeId);
  const items = [];
  let valueCost = 0;
  for (const r of rows) {
    const last = [r.last_sale, r.last_buy].filter(Boolean).sort().pop() || '';
    const age = last ? U.daysBetween(last, ctx.today) : null;
    if (last && age < days) continue;
    const it = {
      code: r.code, name: U.itemName(r), avail: r.available, last, days: age,
    };
    if (ctx.user.role === 'owner') {
      it.value = r.available * r.cost_cents;
      valueCost += it.value;
    }
    items.push(it);
  }
  items.sort((x, y) => (y.days == null ? 99999 : y.days) - (x.days == null ? 99999 : x.days));
  const res = { days, count: items.length, items: items.slice(0, 150) };
  if (ctx.user.role === 'owner') res.valueCost = valueCost;
  return res;
}

// ---------------------------------------------------------- stock count ----
async function submitCount(ctx, a) {
  const { db } = ctx;
  const lst = await loadLists(ctx);
  const reason = String(a.reason || 'فرق جرد');
  if (!lst.adjReasons.includes(reason)) fail('اختار سبب التسوية');
  const items = Array.isArray(a.items) ? a.items : [];
  if (items.length > 1000) fail('عدد الأصناف كبير');
  const map = await productsByKey(ctx);
  // A repeated code in one request used to write two adjustments for one
  // physical difference. Now the LAST count for a code wins, once.
  const wanted = new Map();
  for (const it of items) {
    const key = U.codeKey(it.code);
    const prod = map.get(key);
    if (!prod) fail(`الكود "${U.txt(it.code, 30)}" مش موجود`);
    const counted = U.intCount(it.counted, 'العدد الفعلي');
    wanted.set(key, { prod, counted });
  }
  // The difference is computed inside the transaction against the live stock,
  // so two counts at the same moment cannot both be applied from a stale read.
  const stmts = [];
  const order = [];
  for (const { prod, counted } of wanted.values()) {
    order.push({ code: prod.code, name: U.itemName(prod) });
    stmts.push(db.prepare(
      `INSERT INTO stock_adjustments (store_id, occurred_on, product_id, qty_diff, reason, user_id, created_at)
       SELECT ?, ?, p.id, ? - (SELECT available FROM v_stock WHERE product_id = p.id), ?, ?, ?
       FROM products p WHERE p.store_id = ? AND p.code_key = ?
         AND ? <> (SELECT available FROM v_stock WHERE product_id = p.id)
       RETURNING qty_diff`,
    ).bind(ctx.storeId, ctx.today, counted, reason, ctx.user.id, ctx.iso,
      ctx.storeId, prod.code_key, counted));
  }
  const res = await ctx.write(stmts, {
    summary: `جرد وتسوية ${wanted.size} صنف`,
    details: { reason, counted: [...wanted.values()].map((w) => `${w.prod.code}=${w.counted}`) },
    result: { ok: true },
  });
  const changes = [];
  res.forEach((r, i) => {
    for (const row of (r.results || [])) changes.push({ name: order[i].name, diff: row.qty_diff });
  });
  return { count: changes.length, changes };

}

// ---------------------------------------------------------------- brand ----
async function setBrand(ctx, a) {
  const { db } = ctx;
  const color = String(a.color || '').trim();
  let logo = String(a.logo || '').trim();
  if (color && !/^#[0-9a-fA-F]{6}$/.test(color)) fail('اللون لازم يكون بالشكل #1F3A5F');
  if (logo) {
    const m = /\/d\/([A-Za-z0-9_-]{15,})/.exec(logo) || /[?&]id=([A-Za-z0-9_-]{15,})/.exec(logo);
    if (m) logo = 'https://drive.google.com/thumbnail?id=' + m[1] + '&sz=w256';
    else if (!/^https:\/\/[^\s"'<>]+$/.test(logo)) fail('اللوجو لازم يكون رابط (من Drive أو رابط صورة https)');
  }
  await ctx.write([
    db.prepare('UPDATE stores SET brand_color = ?, brand_logo = ? WHERE id = ?')
      .bind(color, logo, ctx.storeId),
  ], {
    summary: 'هوية المحل',
    details: { color: color || 'افتراضي', logo: !!logo },
    result: { color, logo },
  });
  return { color, logo };
}

// ---------------------------------------------------------------- lists ----
async function setList(ctx, a) {
  const { db } = ctx;
  const key = String(a.key || '');
  const def = LIST_KINDS[key];
  if (!def) fail('القايمة دي مش قابلة للتعديل');
  const reserved = def.reserved.slice();
  if (def.kind === 'pay_method') reserved.push(ctx.cashName);
  const seen = new Set();
  const items = [];
  for (const x of (Array.isArray(a.items) ? a.items : [])) {
    const v = U.txt(U.normName(x), 60);
    if (v && !seen.has(v.toLowerCase())) { seen.add(v.toLowerCase()); items.push(v); }
  }
  for (const rv of reserved) {
    if (!seen.has(rv.toLowerCase())) { seen.add(rv.toLowerCase()); items.push(rv); }
  }
  if (items.length > def.cap) fail(`الحد الأقصى لقايمة "${def.label}" هو ${def.cap} عناصر`);
  const stmts = [db.prepare('DELETE FROM lists WHERE store_id = ? AND kind = ?').bind(ctx.storeId, def.kind)];
  items.forEach((v, i) => {
    stmts.push(db.prepare('INSERT INTO lists (store_id, kind, value, sort, locked) VALUES (?,?,?,?,?)')
      .bind(ctx.storeId, def.kind, v, i, reserved.includes(v) ? 1 : 0));
  });
  await ctx.write(stmts, {
    summary: 'تعديل قايمة ' + def.label,
    details: { items },
    result: { key, items, reserved, capacity: def.cap },
  });
  return { key, items, reserved, capacity: def.cap };
}

async function growSheet() {
  // No sheets exist to grow. Kept so an old client does not break.
  return { ok: true, note: 'مش محتاج توسيع. قاعدة البيانات مابتخلصش.' };
}

export const coreOps = {
  listInventory, searchProducts, addProduct, addProducts, editProduct, uploadPhoto,
  getDeadStock, submitCount, setBrand, setList, growSheet,
};
