/**
 * Login, sessions and PINs.
 *
 * Fixes carried here (see fixes-log.md):
 *  - PBKDF2-HMAC-SHA256, 210k iterations, per-user salt, no plaintext anywhere.
 *  - One PIN rule (6..12 digits) for login, change and reset.
 *  - Lockout keyed (user, IP): a hostile client locks only itself out, never the cashier.
 *  - Per-IP throttle with a real cost, so names cannot be enumerated at speed.
 *  - changePin counts failures and revokes every other session of that user.
 *  - Unknown names still pay the KDF cost, so timing does not reveal who exists.
 */
import * as U from './util.js';
import { fail } from './util.js';

const SESSION_ABS_MS = 12 * 3600 * 1000;
const LOCK_WINDOW_MS = 10 * 60 * 1000;
const LOCK_AFTER = 6;
const IP_WINDOW_MS = 10 * 60 * 1000;
const IP_MAX_FAILS = 30;
const DUMMY_SALT = 'dummy-salt-for-unknown-users';

export async function loadCtxBase({ db, storeId, now }) {
  const id = storeId || 1;
  const store = await db.prepare('SELECT * FROM stores WHERE id = ?').bind(id).first();
  if (!store) fail('المحل مش متظبط. شغّل خطوة التهيئة الأول.', 'SETUP');
  const cfg = await db.prepare('SELECT * FROM settings WHERE store_id = ?').bind(id).first();
  if (!cfg) fail('إعدادات المحل ناقصة. شغّل خطوة التهيئة الأول.', 'SETUP');
  return { store, cfg, now };
}

export async function authenticate({ db, token, now }) {
  const t = String(token == null ? '' : token);
  if (t.length < 40) fail('سجّل دخولك من جديد', 'AUTH');
  const tokenHash = await U.sha256Hex(t);
  const s = await db.prepare('SELECT * FROM sessions WHERE token_hash = ?').bind(tokenHash).first();
  if (!s) fail('انتهت الجلسة. سجّل دخولك من جديد', 'AUTH');
  const user = await db.prepare('SELECT * FROM users WHERE id = ?').bind(s.user_id).first();
  if (!user || user.active !== 1) {
    await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
    fail('الحساب ده مش مفعّل', 'AUTH');
  }
  const cfg = await db.prepare('SELECT idle_minutes FROM settings WHERE store_id = ?').bind(user.store_id).first();
  const idleMs = (cfg ? cfg.idle_minutes : 30) * 60000;
  const nowMs = now.getTime();
  if (nowMs > Date.parse(s.expires_at)) {
    await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
    fail('انتهت الجلسة. سجّل دخولك من جديد', 'AUTH');
  }
  if (nowMs - Date.parse(s.last_seen_at) > idleMs) {
    await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
    fail('خرجت تلقائيًا بسبب عدم النشاط. سجّل دخولك من جديد', 'AUTH');
  }
  if (nowMs - Date.parse(s.last_seen_at) > 30000) {
    await db.prepare('UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?')
      .bind(now.toISOString(), tokenHash).run();
  }
  return {
    tokenHash,
    session: s,
    mustChange: s.must_change === 1 || user.must_change_pin === 1,
    user: { id: user.id, name: user.name, role: user.role, store_id: user.store_id },
  };
}

async function recentFails(db, ipKey, userKey, sinceIso) {
  const row = await db.prepare(`SELECT COUNT(*) AS n FROM login_attempts
    WHERE ip_key = ? AND user_key = ? AND ok = 0 AND at >= ?`).bind(ipKey, userKey, sinceIso).first();
  return row ? row.n : 0;
}

async function recordAttempt(db, { ipKey, userKey, at, ok }) {
  await db.prepare('INSERT INTO login_attempts (at, ip_key, user_key, ok) VALUES (?,?,?,?)')
    .bind(at, ipKey, userKey, ok ? 1 : 0).run();
}

async function login(ctx, a) {
  const { db, now, ip } = ctx;
  const name = U.normName(a.user);
  const pin = U.digitsOnly(a.pin);
  if (!name || !pin) fail('اكتب اسم المستخدم والكود السري');
  const ipKey = ip ? await U.sha256Hex('ip|' + ip) : 'no-ip';
  const userKey = U.nameKey(name).slice(0, 60);
  const nowMs = now.getTime();
  const iso = now.toISOString();

  // Per-IP throttle: 30 failures in 10 minutes and the address waits.
  const ipFails = await db.prepare(`SELECT COUNT(*) AS n FROM login_attempts
    WHERE ip_key = ? AND ok = 0 AND at >= ?`).bind(ipKey, new Date(nowMs - IP_WINDOW_MS).toISOString()).first();
  if (ipFails && ipFails.n >= IP_MAX_FAILS) {
    fail('محاولات دخول كتير من الشبكة دي. استنى ١٠ دقايق وجرّب تاني.', 'RATE_LIMIT');
  }

  const user = await db.prepare('SELECT * FROM users WHERE store_id = ? AND name_key = ?')
    .bind(ctx.storeId, userKey).first();

  // Lockout is per (user, IP). Someone guessing a cashier's name from outside
  // can no longer lock her out of her own till.
  const fails = await recentFails(db, ipKey, userKey, new Date(nowMs - LOCK_WINDOW_MS).toISOString());
  if (fails >= LOCK_AFTER) {
    fail(`محاولات غلط كتير على الحساب ده من الشبكة دي. جرّب بعد ${Math.ceil(LOCK_WINDOW_MS / 60000)} دقيقة.`, 'RATE_LIMIT');
  }
  if (user && user.locked_until && Date.parse(user.locked_until) > nowMs) {
    const mins = Math.max(1, Math.ceil((Date.parse(user.locked_until) - nowMs) / 60000));
    fail(`الحساب مقفول مؤقتًا. جرّب بعد ${mins} دقيقة أو اطلب من المالك يفك القفل.`, 'LOCKED');
  }

  let ok = false;
  if (user && user.active === 1 && user.pin_hash && user.pin_salt) {
    const iter = Number(String(user.pin_hash).split('$')[1]) || ctx.pbkdf2Iter || U.PIN_ITERATIONS;
    const h = await U.hashPin(pin, user.pin_salt, iter);
    ok = U.safeEq(h, user.pin_hash);
  } else {
    // Pay the same cost so a name that does not exist is not faster than one that does.
    await U.hashPin(pin, DUMMY_SALT, ctx.pbkdf2Iter || U.PIN_ITERATIONS);
  }

  if (!ok) {
    await recordAttempt(db, { ipKey, userKey, at: iso, ok: false });
    if (user) {
      await db.prepare('UPDATE users SET failed_count = failed_count + 1 WHERE id = ?').bind(user.id).run();
    }
    fail('اسم المستخدم أو الكود السري غلط', 'BAD_CREDENTIALS');
  }

  await recordAttempt(db, { ipKey, userKey, at: iso, ok: true });
  await db.prepare('UPDATE users SET failed_count = 0, locked_until = NULL WHERE id = ?').bind(user.id).run();
  await db.prepare('DELETE FROM login_attempts WHERE at < ?')
    .bind(new Date(nowMs - 7 * 86400000).toISOString()).run();

  const mustChange = user.must_change_pin === 1 || U.pinWeak(pin) !== '';
  const token = U.randomHex(32);
  const tokenHash = await U.sha256Hex(token);
  await db.prepare(`INSERT INTO sessions (token_hash, user_id, created_at, last_seen_at, expires_at, must_change, ip_key)
                    VALUES (?,?,?,?,?,?,?)`)
    .bind(tokenHash, user.id, iso, iso, new Date(nowMs + SESSION_ABS_MS).toISOString(), mustChange ? 1 : 0, ipKey).run();
  await ctx.log('دخول', `تسجيل دخول ${user.name}`);
  return {
    token,
    user: { name: user.name, role: user.role },
    mustChange,
    idleMin: ctx.cfg.idle_minutes,
    pinRule: U.PIN_RULE,
    expiresAt: new Date(nowMs + SESSION_ABS_MS).toISOString(),
  };
}

async function changePin(ctx, a) {
  const { db, user, now } = ctx;
  const oldPin = U.digitsOnly(a.oldPin);
  const newPin = U.digitsOnly(a.newPin);
  const row = await db.prepare('SELECT * FROM users WHERE id = ?').bind(user.id).first();
  if (!row) fail('الحساب مش موجود');

  // A stolen session can no longer brute-force the old PIN at API speed.
  const ipKey = ctx.ip ? await U.sha256Hex('ip|' + ctx.ip) : 'no-ip';
  const userKey = row.name_key;
  const fails = await recentFails(db, ipKey, userKey, new Date(now.getTime() - LOCK_WINDOW_MS).toISOString());
  if (fails >= LOCK_AFTER) fail('محاولات غلط كتير. استنى ١٠ دقايق وجرّب تاني.', 'RATE_LIMIT');

  const iter = Number(String(row.pin_hash || '').split('$')[1]) || ctx.pbkdf2Iter;
  const h = await U.hashPin(oldPin, row.pin_salt, iter);
  if (!row.pin_hash || !U.safeEq(h, row.pin_hash)) {
    await recordAttempt(db, { ipKey, userKey, at: now.toISOString(), ok: false });
    fail('الكود الحالي غلط', 'BAD_CREDENTIALS');
  }
  const weak = U.pinWeak(newPin);
  if (weak) fail(weak);
  if (newPin === oldPin) fail('الكود الجديد لازم يختلف عن الحالي');

  const salt = U.randomHex(16);
  const hash = await U.hashPin(newPin, salt, ctx.pbkdf2Iter);
  await ctx.write([
    db.prepare(`UPDATE users SET pin_hash = ?, pin_salt = ?, pin_iter = ?, pin_updated_at = ?,
                must_change_pin = 0 WHERE id = ?`)
      .bind(hash, salt, ctx.pbkdf2Iter, now.toISOString(), row.id),
    // Every other live session for this user dies: a PIN change is a revocation.
    db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?')
      .bind(row.id, ctx.session ? ctx.session.token_hash : ''),
    db.prepare('UPDATE sessions SET must_change = 0 WHERE user_id = ?').bind(row.id),
  ], { summary: 'تغيير الكود السري', details: { user: row.name } });
  return { ok: true };
}

async function unlockUser(ctx, a) {
  const name = U.nameKey(U.normName(a.user));
  if (!name) fail('اكتب اسم المستخدم');
  const row = await ctx.q1('SELECT * FROM users WHERE store_id = ? AND name_key = ?', ctx.storeId, name);
  if (!row) fail('المستخدم مش موجود');
  await ctx.write([
    ctx.db.prepare('UPDATE users SET failed_count = 0, locked_until = NULL WHERE id = ?').bind(row.id),
    ctx.db.prepare(`DELETE FROM login_attempts WHERE user_key = ?`).bind(row.name_key),
  ], { summary: 'فك قفل حساب ' + row.name, details: { user: row.name } });
  return { ok: true, user: row.name };
}

export const authOps = { login, changePin, unlockUser };
