#!/usr/bin/env node
/**
 * Creates the first shop + the owner account, as SQL you can hand to wrangler.
 *
 *   node seed/first-run.mjs --store "محل محمد" --owner "محمد" --pin 246810 --out first-run.sql
 *
 * Then:  npx wrangler d1 execute shop-pos --remote --file=first-run.sql
 *
 * The PIN is hashed here, with the same PBKDF2 settings the Worker uses, so no
 * plaintext PIN is ever written to a file, a log or the database.
 */
import { writeFileSync } from 'node:fs';
import * as U from '../src/util.js';

function arg(name, dflt) {
  const i = process.argv.indexOf('--' + name);
  return i > 0 ? process.argv[i + 1] : dflt;
}

const store = arg('store', 'محل');
const owner = arg('owner', 'المالك');
const pin = U.digitsOnly(arg('pin', ''));
const out = arg('out', 'first-run.sql');
const phone = arg('phone', '');
const address = arg('address', '');
const tz = arg('timezone', 'Africa/Cairo');
const iter = Number(arg('iter', U.PIN_ITERATIONS));

const weak = U.pinWeak(pin);
if (weak) {
  console.error('الكود السري مرفوض: ' + weak + '\nجرّب 6 أرقام مش متكررة ومش متتالية، مثال: 482615');
  process.exit(1);
}

const sql = (s) => "'" + String(s == null ? '' : s).replace(/'/g, "''") + "'";
const salt = U.randomHex(16);
const hash = await U.hashPin(pin, salt, iter);
const now = new Date().toISOString();

const lines = [
  'BEGIN;',
  `INSERT INTO stores (id, name, phone, address, timezone, cash_method, low_stock_default)
   VALUES (1, ${sql(store)}, ${sql(phone)}, ${sql(address)}, ${sql(tz)}, 'كاش', 3);`,
  'INSERT INTO settings (store_id) VALUES (1);',
  'INSERT INTO counters (store_id, last_invoice) VALUES (1, 0);',
  `INSERT INTO users (store_id, name, name_key, role, active, pin_hash, pin_salt, pin_iter,
     pin_updated_at, must_change_pin)
   VALUES (1, ${sql(owner)}, ${sql(U.nameKey(owner))}, 'owner', 1, ${sql(hash)}, ${sql(salt)},
     ${iter}, ${sql(now)}, 1);`,
  `INSERT INTO lists (store_id, kind, value, sort, locked) VALUES
     (1,'channel','محل',0,1),(1,'channel','أونلاين',1,1),
     (1,'pay_method','كاش',0,1),(1,'pay_method','آجل',1,1),(1,'pay_method','دفع عند الاستلام',2,1),
     (1,'return_type','استرجاع فلوس',0,1),(1,'return_type','استبدال',1,1),
     (1,'return_reason','مقاس غلط',0,0),(1,'return_reason','عيب صناعة',1,0),
     (1,'shipping_company','أرامكس',0,0),
     (1,'expense_category','إيجار',0,0),(1,'expense_category','كهربا',1,0),
     (1,'adjustment_reason','فرق جرد',0,0),
     (1,'online_status','جديد',0,1),(1,'online_status','اتشحن',1,1),(1,'online_status','اتسلم',2,1),
     (1,'online_status','مرتجع',3,1),(1,'online_status','ملغي',4,1);`,
  'COMMIT;',
];
writeFileSync(out, lines.join('\n') + '\n');
console.log('اتكتب في ' + out);
console.log('الخطوة اللي بعدها: npx wrangler d1 execute shop-pos --remote --file=' + out);
console.log('أول دخول: اسم المستخدم "' + owner + '" والكود اللي كتبته. البرنامج هيطلب منك تغييره.');
