/**
 * Demo shop used by the tests and by `node seed/demo.mjs` for a scratch DB.
 * Every user gets a real PBKDF2 hash: no plaintext PIN exists anywhere.
 */
import * as U from '../src/util.js';

export const PINS = { owner: '246810', manager: '135792', cashier: '246813' };

export const LISTS = [
  ['channel', ['محل', 'أونلاين'], ['محل', 'أونلاين']],
  ['pay_method', ['كاش', 'فودافون كاش', 'انستاباي', 'آجل', 'دفع عند الاستلام'], ['آجل', 'دفع عند الاستلام', 'كاش']],
  ['return_reason', ['مقاس غلط', 'عيب صناعة', 'غيّر رأيه'], []],
  ['return_type', ['استرجاع فلوس', 'استبدال'], ['استرجاع فلوس', 'استبدال']],
  ['product_type', ['تيشيرت', 'بنطلون', 'جاكيت'], []],
  ['expense_category', ['إيجار', 'كهربا', 'نت', 'بضاعة'], []],
  ['shipping_company', ['أرامكس', 'بوسطة'], []],
  ['online_status', ['جديد', 'اتشحن', 'اتسلم', 'مرتجع', 'ملغي'], ['جديد', 'اتشحن', 'اتسلم', 'مرتجع', 'ملغي']],
  ['adjustment_reason', ['فرق جرد', 'تالف', 'فقد'], []],
];

export const PRODUCTS = [
  ['TS100', 'تيشيرت قطن', 'تيشيرت', 'أسود', 'M', 12000, 25000, 20],
  ['TS101', 'تيشيرت قطن', 'تيشيرت', 'أسود', 'L', 12000, 25000, 15],
  ['TS102', 'تيشيرت قطن', 'تيشيرت', 'أبيض', 'M', 12000, 25000, 10],
  ['PN200', 'بنطلون جينز', 'بنطلون', 'أزرق', '32', 30000, 55000, 8],
  ['JK300', 'جاكيت شتوي', 'جاكيت', 'بني', 'L', 65000, 110000, 3],
];

export async function seedDemo(db, { pbkdf2Iter = 1000, storeName = 'محل محمد' } = {}) {
  const now = new Date().toISOString();
  await db.prepare(`INSERT INTO stores (id, name, phone, address, timezone, cash_method, low_stock_default)
                    VALUES (1,?,?,?,'Africa/Cairo','كاش',3)`)
    .bind(storeName, '01000000000', 'المحلة الكبرى').run();
  await db.prepare('INSERT INTO settings (store_id) VALUES (1)').run();
  await db.prepare('INSERT INTO counters (store_id, last_invoice) VALUES (1, 0)').run();

  const users = [
    ['محمد', 'owner', PINS.owner],
    ['سارة', 'manager', PINS.manager],
    ['أحمد', 'cashier', PINS.cashier],
  ];
  for (const [name, role, pin] of users) {
    const salt = U.randomHex(16);
    const hash = await U.hashPin(pin, salt, pbkdf2Iter);
    await db.prepare(`INSERT INTO users (store_id, name, name_key, role, active, pin_hash, pin_salt,
        pin_iter, pin_updated_at, must_change_pin) VALUES (1,?,?,?,1,?,?,?,?,0)`)
      .bind(name, U.nameKey(name), role, hash, salt, pbkdf2Iter, now).run();
  }
  for (const [kind, values, locked] of LISTS) {
    let i = 0;
    for (const v of values) {
      await db.prepare('INSERT INTO lists (store_id, kind, value, sort, locked) VALUES (1,?,?,?,?)')
        .bind(kind, v, i++, locked.includes(v) ? 1 : 0).run();
    }
  }
  for (const [code, model, type, color, size, cost, price, opening] of PRODUCTS) {
    await db.prepare(`INSERT INTO products (store_id, code, code_key, model, type, color, size,
        cost_cents, price_cents, opening_qty) VALUES (1,?,?,?,?,?,?,?,?,?)`)
      .bind(code, U.codeKey(code), model, type, color, size, cost, price, opening).run();
  }
  return { storeId: 1 };
}
