// src/util.js
var AppError = class extends Error {
  constructor(message, code = "VALIDATION", extra) {
    super(message);
    this.code = code;
    if (extra) Object.assign(this, extra);
  }
};
function fail(message, code, extra) {
  throw new AppError(message, code, extra);
}
var AR_DIGITS = /[\u0660-\u0669\u06F0-\u06F9]/g;
function asciiDigits(s) {
  return String(s == null ? "" : s).replace(AR_DIGITS, (d) => {
    const c = d.charCodeAt(0);
    return String(c >= 1776 ? c - 1776 : c - 1632);
  });
}
function digitsOnly(v) {
  return asciiDigits(v).replace(/\D/g, "");
}
function numOr(v, d) {
  if (v === "" || v == null) return d;
  const n = Number(asciiDigits(v));
  return Number.isFinite(n) ? n : d;
}
function money(v, what = "\u0627\u0644\u0645\u0628\u0644\u063A") {
  if (v === "" || v == null) fail(`${what} \u0645\u0637\u0644\u0648\u0628`);
  const n = Number(asciiDigits(v));
  if (!Number.isFinite(n) || n < 0 || n > 1e11) fail(`${what} \u063A\u064A\u0631 \u0635\u062D\u064A\u062D`, "VALIDATION");
  if (!Number.isInteger(n)) fail(`${what} \u0644\u0627\u0632\u0645 \u064A\u0643\u0648\u0646 \u0639\u062F\u062F \u0635\u062D\u064A\u062D \u0628\u0627\u0644\u0642\u0631\u0648\u0634 (\u0645\u0646 \u063A\u064A\u0631 \u0643\u0633\u0648\u0631)`, "MONEY_INTEGER");
  return n;
}
function moneyOr0(v, what = "\u0627\u0644\u0645\u0628\u0644\u063A") {
  if (v === "" || v == null) return 0;
  return money(v, what);
}
function intQty(v, what) {
  const n = Number(asciiDigits(v));
  if (!Number.isInteger(n) || n < 1 || n > 1e5) {
    fail("\u0627\u0644\u0643\u0645\u064A\u0629 \u0644\u0627\u0632\u0645 \u062A\u0643\u0648\u0646 \u0639\u062F\u062F \u0635\u062D\u064A\u062D 1 \u0623\u0648 \u0623\u0643\u062A\u0631" + (what ? ` (${what})` : ""));
  }
  return n;
}
function intCount(v, what) {
  const n = Number(asciiDigits(v));
  if (!Number.isInteger(n) || n < 0 || n > 1e5) {
    fail((what || "\u0627\u0644\u0639\u062F\u062F") + " \u0644\u0627\u0632\u0645 \u064A\u0643\u0648\u0646 \u0639\u062F\u062F \u0635\u062D\u064A\u062D \u0635\u0641\u0631 \u0623\u0648 \u0623\u0643\u062A\u0631");
  }
  return n;
}
var CTRL = /[\u0000-\u001f\u007f\u0080-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g;
function txt(v, max) {
  let s = String(v == null ? "" : v).replace(CTRL, " ").replace(/\s+/g, " ").trim();
  if (max && s.length > max) s = s.slice(0, max);
  if (/^[=+\-@]/.test(s)) s = "\u200E" + s;
  return s;
}
function txtStrict(v, max, what) {
  const raw = String(v == null ? "" : v).replace(CTRL, " ").replace(/\s+/g, " ").trim();
  if (raw.length > max) fail(`${what || "\u0627\u0644\u0646\u0635"} \u0637\u0648\u064A\u0644 \u0623\u0648\u064A (\u0627\u0644\u062D\u062F ${max} \u062D\u0631\u0641)`, "VALIDATION");
  return txt(raw, max);
}
function clean(x) {
  return String(x == null ? "" : x).replace(/^\u200e/, "");
}
function normName(x) {
  return clean(x).replace(/\s+/g, " ").trim();
}
function nameKey(x) {
  return normName(x).toLowerCase().replace(/[\u064b-\u065f\u0670\u0640]/g, "").replace(/[أإآٱ]/g, "\u0627").replace(/ى/g, "\u064A").replace(/ة/g, "\u0647");
}
function phoneDigits(v) {
  return digitsOnly(v).slice(0, 15);
}
function codeKey(c) {
  return asciiDigits(String(c == null ? "" : c)).trim().toUpperCase();
}
function itemName(p) {
  return [p.model, p.color, p.size].filter((x) => String(x == null ? "" : x).trim() !== "").join(" - ");
}
function maskPhone(p) {
  const s = String(p || "");
  return s.length >= 8 ? s.slice(0, 3) + "****" + s.slice(-3) : s;
}
function localDate(now, timeZone) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(now);
  const g = (t) => parts.find((p) => p.type === t).value;
  return `${g("year")}-${g("month")}-${g("day")}`;
}
function isYmd(t) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(t || ""));
}
function parseYmd(t) {
  if (!isYmd(t)) fail("\u0627\u0644\u062A\u0627\u0631\u064A\u062E \u0644\u0627\u0632\u0645 \u064A\u0643\u0648\u0646 \u0628\u0627\u0644\u0634\u0643\u0644 2026-10-31");
  const [y, m, d] = t.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) fail("\u0627\u0644\u062A\u0627\u0631\u064A\u062E \u063A\u064A\u0631 \u0635\u062D\u064A\u062D");
  return dt;
}
function ymd(d) {
  return d.toISOString().slice(0, 10);
}
function addDays(t, n) {
  return ymd(new Date(parseYmd(t).getTime() + n * 864e5));
}
function daysBetween(fromYmd, toYmd) {
  return Math.round((parseYmd(toYmd).getTime() - parseYmd(fromYmd).getTime()) / 864e5);
}
function bytesToB64(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}
function b64ToBytes(b64) {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
async function sha256Hex(s) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(s)));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function randomHex(bytes = 16) {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}
var PIN_RULE = "\u0623\u0631\u0642\u0627\u0645 \u0641\u0642\u0637 \u0645\u0646 6 \u0644\u0640 12 \u0631\u0642\u0645";
var PIN_ITERATIONS = 21e4;
async function hashPin(pin, salt, iterations = PIN_ITERATIONS) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(String(pin)), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: enc.encode(String(salt)), iterations, hash: "SHA-256" },
    key,
    256
  );
  return "pbkdf2$" + iterations + "$" + bytesToB64(new Uint8Array(bits));
}
function safeEq(a, b) {
  const x = String(a);
  const y = String(b);
  if (x.length !== y.length) return false;
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return d === 0;
}
var WEAK_PINS = /* @__PURE__ */ new Set([
  "121212",
  "123123",
  "112233",
  "102030",
  "159753",
  "147258",
  "123456",
  "654321",
  "000000",
  "111111",
  "222222",
  "333333",
  "444444",
  "555555",
  "666666",
  "777777",
  "888888",
  "999999",
  "123654",
  "789456",
  "qwerty"
]);
function pinWeak(p) {
  const s = digitsOnly(p);
  if (!/^\d{6,12}$/.test(s)) return PIN_RULE;
  if (/^(\d)\1+$/.test(s)) return "\u0627\u0644\u0643\u0648\u062F \u0627\u0644\u0633\u0631\u064A \u0636\u0639\u064A\u0641 (\u0631\u0642\u0645 \u0645\u0643\u0631\u0631)";
  let asc = true;
  let desc = true;
  for (let i = 1; i < s.length; i++) {
    if (+s[i] !== +s[i - 1] + 1) asc = false;
    if (+s[i] !== +s[i - 1] - 1) desc = false;
  }
  if (asc || desc) return "\u0627\u0644\u0643\u0648\u062F \u0627\u0644\u0633\u0631\u064A \u0636\u0639\u064A\u0641 (\u0623\u0631\u0642\u0627\u0645 \u0645\u062A\u062A\u0627\u0644\u064A\u0629)";
  if (WEAK_PINS.has(s)) return "\u0627\u0644\u0643\u0648\u062F \u0627\u0644\u0633\u0631\u064A \u0633\u0647\u0644 \u0627\u0644\u062A\u062E\u0645\u064A\u0646";
  if (/^(\d\d)\1+$/.test(s)) return "\u0627\u0644\u0643\u0648\u062F \u0627\u0644\u0633\u0631\u064A \u0636\u0639\u064A\u0641 (\u0646\u0645\u0637 \u0645\u0643\u0631\u0631)";
  return "";
}
function validReqId(r) {
  const s = String(r == null ? "" : r);
  return /^[A-Za-z0-9_\-]{8,64}$/.test(s) ? s : "";
}

// src/auth.js
var SESSION_ABS_MS = 12 * 3600 * 1e3;
var LOCK_WINDOW_MS = 10 * 60 * 1e3;
var LOCK_AFTER = 6;
var IP_WINDOW_MS = 10 * 60 * 1e3;
var IP_MAX_FAILS = 30;
var DUMMY_SALT = "dummy-salt-for-unknown-users";
async function loadCtxBase({ db, storeId, now }) {
  const id = storeId || 1;
  const store = await db.prepare("SELECT * FROM stores WHERE id = ?").bind(id).first();
  if (!store) fail("\u0627\u0644\u0645\u062D\u0644 \u0645\u0634 \u0645\u062A\u0638\u0628\u0637. \u0634\u063A\u0651\u0644 \u062E\u0637\u0648\u0629 \u0627\u0644\u062A\u0647\u064A\u0626\u0629 \u0627\u0644\u0623\u0648\u0644.", "SETUP");
  const cfg = await db.prepare("SELECT * FROM settings WHERE store_id = ?").bind(id).first();
  if (!cfg) fail("\u0625\u0639\u062F\u0627\u062F\u0627\u062A \u0627\u0644\u0645\u062D\u0644 \u0646\u0627\u0642\u0635\u0629. \u0634\u063A\u0651\u0644 \u062E\u0637\u0648\u0629 \u0627\u0644\u062A\u0647\u064A\u0626\u0629 \u0627\u0644\u0623\u0648\u0644.", "SETUP");
  return { store, cfg, now };
}
async function authenticate({ db, token, now }) {
  const t = String(token == null ? "" : token);
  if (t.length < 40) fail("\u0633\u062C\u0651\u0644 \u062F\u062E\u0648\u0644\u0643 \u0645\u0646 \u062C\u062F\u064A\u062F", "AUTH");
  const tokenHash = await sha256Hex(t);
  const s = await db.prepare("SELECT * FROM sessions WHERE token_hash = ?").bind(tokenHash).first();
  if (!s) fail("\u0627\u0646\u062A\u0647\u062A \u0627\u0644\u062C\u0644\u0633\u0629. \u0633\u062C\u0651\u0644 \u062F\u062E\u0648\u0644\u0643 \u0645\u0646 \u062C\u062F\u064A\u062F", "AUTH");
  const user = await db.prepare("SELECT * FROM users WHERE id = ?").bind(s.user_id).first();
  if (!user || user.active !== 1) {
    await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
    fail("\u0627\u0644\u062D\u0633\u0627\u0628 \u062F\u0647 \u0645\u0634 \u0645\u0641\u0639\u0651\u0644", "AUTH");
  }
  const cfg = await db.prepare("SELECT idle_minutes FROM settings WHERE store_id = ?").bind(user.store_id).first();
  const idleMs = (cfg ? cfg.idle_minutes : 30) * 6e4;
  const nowMs = now.getTime();
  if (nowMs > Date.parse(s.expires_at)) {
    await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
    fail("\u0627\u0646\u062A\u0647\u062A \u0627\u0644\u062C\u0644\u0633\u0629. \u0633\u062C\u0651\u0644 \u062F\u062E\u0648\u0644\u0643 \u0645\u0646 \u062C\u062F\u064A\u062F", "AUTH");
  }
  if (nowMs - Date.parse(s.last_seen_at) > idleMs) {
    await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
    fail("\u062E\u0631\u062C\u062A \u062A\u0644\u0642\u0627\u0626\u064A\u064B\u0627 \u0628\u0633\u0628\u0628 \u0639\u062F\u0645 \u0627\u0644\u0646\u0634\u0627\u0637. \u0633\u062C\u0651\u0644 \u062F\u062E\u0648\u0644\u0643 \u0645\u0646 \u062C\u062F\u064A\u062F", "AUTH");
  }
  if (nowMs - Date.parse(s.last_seen_at) > 3e4) {
    await db.prepare("UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?").bind(now.toISOString(), tokenHash).run();
  }
  return {
    tokenHash,
    session: s,
    mustChange: s.must_change === 1 || user.must_change_pin === 1,
    user: { id: user.id, name: user.name, role: user.role, store_id: user.store_id }
  };
}
async function recentFails(db, ipKey, userKey, sinceIso) {
  const row = await db.prepare(`SELECT COUNT(*) AS n FROM login_attempts
    WHERE ip_key = ? AND user_key = ? AND ok = 0 AND at >= ?`).bind(ipKey, userKey, sinceIso).first();
  return row ? row.n : 0;
}
async function recordAttempt(db, { ipKey, userKey, at, ok }) {
  await db.prepare("INSERT INTO login_attempts (at, ip_key, user_key, ok) VALUES (?,?,?,?)").bind(at, ipKey, userKey, ok ? 1 : 0).run();
}
async function login(ctx, a) {
  const { db, now, ip } = ctx;
  const name = normName(a.user);
  const pin = digitsOnly(a.pin);
  if (!name || !pin) fail("\u0627\u0643\u062A\u0628 \u0627\u0633\u0645 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u0648\u0627\u0644\u0643\u0648\u062F \u0627\u0644\u0633\u0631\u064A");
  const ipKey = ip ? await sha256Hex("ip|" + ip) : "no-ip";
  const userKey = nameKey(name).slice(0, 60);
  const nowMs = now.getTime();
  const iso = now.toISOString();
  const ipFails = await db.prepare(`SELECT COUNT(*) AS n FROM login_attempts
    WHERE ip_key = ? AND ok = 0 AND at >= ?`).bind(ipKey, new Date(nowMs - IP_WINDOW_MS).toISOString()).first();
  if (ipFails && ipFails.n >= IP_MAX_FAILS) {
    fail("\u0645\u062D\u0627\u0648\u0644\u0627\u062A \u062F\u062E\u0648\u0644 \u0643\u062A\u064A\u0631 \u0645\u0646 \u0627\u0644\u0634\u0628\u0643\u0629 \u062F\u064A. \u0627\u0633\u062A\u0646\u0649 \u0661\u0660 \u062F\u0642\u0627\u064A\u0642 \u0648\u062C\u0631\u0651\u0628 \u062A\u0627\u0646\u064A.", "RATE_LIMIT");
  }
  const user = await db.prepare("SELECT * FROM users WHERE store_id = ? AND name_key = ?").bind(ctx.storeId, userKey).first();
  const fails = await recentFails(db, ipKey, userKey, new Date(nowMs - LOCK_WINDOW_MS).toISOString());
  if (fails >= LOCK_AFTER) {
    fail(`\u0645\u062D\u0627\u0648\u0644\u0627\u062A \u063A\u0644\u0637 \u0643\u062A\u064A\u0631 \u0639\u0644\u0649 \u0627\u0644\u062D\u0633\u0627\u0628 \u062F\u0647 \u0645\u0646 \u0627\u0644\u0634\u0628\u0643\u0629 \u062F\u064A. \u062C\u0631\u0651\u0628 \u0628\u0639\u062F ${Math.ceil(LOCK_WINDOW_MS / 6e4)} \u062F\u0642\u064A\u0642\u0629.`, "RATE_LIMIT");
  }
  if (user && user.locked_until && Date.parse(user.locked_until) > nowMs) {
    const mins = Math.max(1, Math.ceil((Date.parse(user.locked_until) - nowMs) / 6e4));
    fail(`\u0627\u0644\u062D\u0633\u0627\u0628 \u0645\u0642\u0641\u0648\u0644 \u0645\u0624\u0642\u062A\u064B\u0627. \u062C\u0631\u0651\u0628 \u0628\u0639\u062F ${mins} \u062F\u0642\u064A\u0642\u0629 \u0623\u0648 \u0627\u0637\u0644\u0628 \u0645\u0646 \u0627\u0644\u0645\u0627\u0644\u0643 \u064A\u0641\u0643 \u0627\u0644\u0642\u0641\u0644.`, "LOCKED");
  }
  let ok = false;
  if (user && user.active === 1 && user.pin_hash && user.pin_salt) {
    const iter = Number(String(user.pin_hash).split("$")[1]) || ctx.pbkdf2Iter || PIN_ITERATIONS;
    const h = await hashPin(pin, user.pin_salt, iter);
    ok = safeEq(h, user.pin_hash);
  } else {
    await hashPin(pin, DUMMY_SALT, ctx.pbkdf2Iter || PIN_ITERATIONS);
  }
  if (!ok) {
    await recordAttempt(db, { ipKey, userKey, at: iso, ok: false });
    if (user) {
      await db.prepare("UPDATE users SET failed_count = failed_count + 1 WHERE id = ?").bind(user.id).run();
    }
    fail("\u0627\u0633\u0645 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u0623\u0648 \u0627\u0644\u0643\u0648\u062F \u0627\u0644\u0633\u0631\u064A \u063A\u0644\u0637", "BAD_CREDENTIALS");
  }
  await recordAttempt(db, { ipKey, userKey, at: iso, ok: true });
  await db.prepare("UPDATE users SET failed_count = 0, locked_until = NULL WHERE id = ?").bind(user.id).run();
  await db.prepare("DELETE FROM login_attempts WHERE at < ?").bind(new Date(nowMs - 7 * 864e5).toISOString()).run();
  const mustChange = user.must_change_pin === 1 || pinWeak(pin) !== "";
  const token = randomHex(32);
  const tokenHash = await sha256Hex(token);
  await db.prepare(`INSERT INTO sessions (token_hash, user_id, created_at, last_seen_at, expires_at, must_change, ip_key)
                    VALUES (?,?,?,?,?,?,?)`).bind(tokenHash, user.id, iso, iso, new Date(nowMs + SESSION_ABS_MS).toISOString(), mustChange ? 1 : 0, ipKey).run();
  await ctx.log("\u062F\u062E\u0648\u0644", `\u062A\u0633\u062C\u064A\u0644 \u062F\u062E\u0648\u0644 ${user.name}`);
  return {
    token,
    user: { name: user.name, role: user.role },
    mustChange,
    idleMin: ctx.cfg.idle_minutes,
    pinRule: PIN_RULE,
    expiresAt: new Date(nowMs + SESSION_ABS_MS).toISOString()
  };
}
async function changePin(ctx, a) {
  const { db, user, now } = ctx;
  const oldPin = digitsOnly(a.oldPin);
  const newPin = digitsOnly(a.newPin);
  const row = await db.prepare("SELECT * FROM users WHERE id = ?").bind(user.id).first();
  if (!row) fail("\u0627\u0644\u062D\u0633\u0627\u0628 \u0645\u0634 \u0645\u0648\u062C\u0648\u062F");
  const ipKey = ctx.ip ? await sha256Hex("ip|" + ctx.ip) : "no-ip";
  const userKey = row.name_key;
  const fails = await recentFails(db, ipKey, userKey, new Date(now.getTime() - LOCK_WINDOW_MS).toISOString());
  if (fails >= LOCK_AFTER) fail("\u0645\u062D\u0627\u0648\u0644\u0627\u062A \u063A\u0644\u0637 \u0643\u062A\u064A\u0631. \u0627\u0633\u062A\u0646\u0649 \u0661\u0660 \u062F\u0642\u0627\u064A\u0642 \u0648\u062C\u0631\u0651\u0628 \u062A\u0627\u0646\u064A.", "RATE_LIMIT");
  const iter = Number(String(row.pin_hash || "").split("$")[1]) || ctx.pbkdf2Iter;
  const h = await hashPin(oldPin, row.pin_salt, iter);
  if (!row.pin_hash || !safeEq(h, row.pin_hash)) {
    await recordAttempt(db, { ipKey, userKey, at: now.toISOString(), ok: false });
    fail("\u0627\u0644\u0643\u0648\u062F \u0627\u0644\u062D\u0627\u0644\u064A \u063A\u0644\u0637", "BAD_CREDENTIALS");
  }
  const weak = pinWeak(newPin);
  if (weak) fail(weak);
  if (newPin === oldPin) fail("\u0627\u0644\u0643\u0648\u062F \u0627\u0644\u062C\u062F\u064A\u062F \u0644\u0627\u0632\u0645 \u064A\u062E\u062A\u0644\u0641 \u0639\u0646 \u0627\u0644\u062D\u0627\u0644\u064A");
  const salt = randomHex(16);
  const hash = await hashPin(newPin, salt, ctx.pbkdf2Iter);
  await ctx.write([
    db.prepare(`UPDATE users SET pin_hash = ?, pin_salt = ?, pin_iter = ?, pin_updated_at = ?,
                must_change_pin = 0 WHERE id = ?`).bind(hash, salt, ctx.pbkdf2Iter, now.toISOString(), row.id),
    // Every other live session for this user dies: a PIN change is a revocation.
    db.prepare("DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?").bind(row.id, ctx.session ? ctx.session.token_hash : ""),
    db.prepare("UPDATE sessions SET must_change = 0 WHERE user_id = ?").bind(row.id)
  ], { summary: "\u062A\u063A\u064A\u064A\u0631 \u0627\u0644\u0643\u0648\u062F \u0627\u0644\u0633\u0631\u064A", details: { user: row.name } });
  return { ok: true };
}
async function unlockUser(ctx, a) {
  const name = nameKey(normName(a.user));
  if (!name) fail("\u0627\u0643\u062A\u0628 \u0627\u0633\u0645 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645");
  const row = await ctx.q1("SELECT * FROM users WHERE store_id = ? AND name_key = ?", ctx.storeId, name);
  if (!row) fail("\u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u0645\u0634 \u0645\u0648\u062C\u0648\u062F");
  await ctx.write([
    ctx.db.prepare("UPDATE users SET failed_count = 0, locked_until = NULL WHERE id = ?").bind(row.id),
    ctx.db.prepare(`DELETE FROM login_attempts WHERE user_key = ?`).bind(row.name_key)
  ], { summary: "\u0641\u0643 \u0642\u0641\u0644 \u062D\u0633\u0627\u0628 " + row.name, details: { user: row.name } });
  return { ok: true, user: row.name };
}
var authOps = { login, changePin, unlockUser };

// src/sql.js
var PARAM_BUDGET = 90;
function insertMany(db, table, cols, rows) {
  if (!rows.length) return [];
  const per = Math.max(1, Math.floor(PARAM_BUDGET / cols.length));
  const stmts = [];
  for (let i = 0; i < rows.length; i += per) {
    const chunk = rows.slice(i, i + per);
    const values = chunk.map(() => "(" + cols.map(() => "?").join(",") + ")").join(",");
    const flat = [];
    for (const r of chunk) {
      if (r.length !== cols.length) throw new Error(`insertMany: row width ${r.length} != ${cols.length} for ${table}`);
      flat.push(...r);
    }
    stmts.push(db.prepare(`INSERT INTO ${table} (${cols.join(",")}) VALUES ${values}`).bind(...flat));
  }
  return stmts;
}

// src/ops-core.js
var LIST_KINDS = {
  channels: { kind: "channel", reserved: ["\u0645\u062D\u0644", "\u0623\u0648\u0646\u0644\u0627\u064A\u0646"], label: "\u0627\u0644\u0642\u0646\u0648\u0627\u062A", cap: 4 },
  payMethods: { kind: "pay_method", reserved: ["\u0622\u062C\u0644", "\u062F\u0641\u0639 \u0639\u0646\u062F \u0627\u0644\u0627\u0633\u062A\u0644\u0627\u0645"], label: "\u0637\u0631\u0642 \u0627\u0644\u062F\u0641\u0639", cap: 8 },
  reasons: { kind: "return_reason", reserved: [], label: "\u0623\u0633\u0628\u0627\u0628 \u0627\u0644\u0645\u0631\u062A\u062C\u0639", cap: 7 },
  returnTypes: { kind: "return_type", reserved: ["\u0627\u0633\u062A\u0631\u062C\u0627\u0639 \u0641\u0644\u0648\u0633", "\u0627\u0633\u062A\u0628\u062F\u0627\u0644"], label: "\u0623\u0646\u0648\u0627\u0639 \u0627\u0644\u0645\u0631\u062A\u062C\u0639", cap: 2 },
  productTypes: { kind: "product_type", reserved: [], label: "\u0623\u0646\u0648\u0627\u0639 \u0627\u0644\u0645\u0646\u062A\u062C\u0627\u062A", cap: 4 },
  expenseCats: { kind: "expense_category", reserved: [], label: "\u0628\u0646\u0648\u062F \u0627\u0644\u0645\u0635\u0631\u0648\u0641\u0627\u062A", cap: 10 },
  ship: { kind: "shipping_company", reserved: [], label: "\u0634\u0631\u0643\u0627\u062A \u0627\u0644\u0634\u062D\u0646", cap: 5 },
  ostatus: { kind: "online_status", reserved: ["\u062C\u062F\u064A\u062F", "\u0627\u062A\u0634\u062D\u0646", "\u0627\u062A\u0633\u0644\u0645", "\u0645\u0631\u062A\u062C\u0639", "\u0645\u0644\u063A\u064A"], label: "\u062D\u0627\u0644\u0627\u062A \u0627\u0644\u0623\u0648\u0646\u0644\u0627\u064A\u0646", cap: 5 },
  adjReasons: { kind: "adjustment_reason", reserved: [], label: "\u0623\u0633\u0628\u0627\u0628 \u0627\u0644\u062A\u0633\u0648\u064A\u0629", cap: 7 }
};
var KIND_TO_KEY = Object.fromEntries(Object.entries(LIST_KINDS).map(([k, v]) => [v.kind, k]));
async function loadLists(ctx, withSuppliers) {
  const rows = await ctx.q("SELECT kind, value, locked FROM lists WHERE store_id = ? ORDER BY kind, sort, value", ctx.storeId);
  const out = {};
  for (const k of Object.keys(LIST_KINDS)) out[k] = [];
  for (const r of rows) {
    const key = KIND_TO_KEY[r.kind];
    if (key) out[key].push(r.value);
  }
  if (withSuppliers) out.suppliers = (await ctx.q(
    "SELECT name FROM suppliers WHERE store_id = ? ORDER BY name",
    ctx.storeId
  )).map((r) => r.name);
  return out;
}
function realMethod(lst, m) {
  const x = String(m || "");
  return lst.payMethods.includes(x) && x !== "\u0622\u062C\u0644" && x !== "\u062F\u0641\u0639 \u0639\u0646\u062F \u0627\u0644\u0627\u0633\u062A\u0644\u0627\u0645";
}
function stockStatus(avail, threshold) {
  if (avail <= 0) return "\u0646\u0641\u062F";
  if (threshold != null && avail <= threshold) return "\u0642\u0627\u0631\u0628 \u0639\u0644\u0649 \u0627\u0644\u0646\u0641\u0627\u062F";
  return "";
}
function photoUrl(p) {
  if (!p.photo_key) return "";
  return "/photo/" + encodeURIComponent(p.code) + "?v=" + encodeURIComponent(p.photo_key);
}
function publicProduct(p, user) {
  const o = {
    code: p.code,
    model: p.model,
    type: p.type || "",
    color: p.color || "",
    size: p.size || "",
    price: p.price_cents,
    avail: p.available,
    status: stockStatus(p.available, p.threshold),
    barcode: p.barcode || "",
    photo: photoUrl(p),
    threshold: p.threshold
  };
  if (user.role === "owner") o.cost = p.cost_cents;
  return o;
}
async function allProducts(ctx) {
  return ctx.q("SELECT * FROM v_stock WHERE store_id = ? ORDER BY code", ctx.storeId);
}
async function productsByKey(ctx) {
  const rows = await allProducts(ctx);
  const m = /* @__PURE__ */ new Map();
  for (const r of rows) m.set(r.code_key, r);
  return m;
}
async function listInventory(ctx) {
  const rows = await allProducts(ctx);
  return { items: rows.map((p) => publicProduct(p, ctx.user)) };
}
async function searchProducts(ctx, a) {
  const q = codeKey(a.query || "");
  const limit = Math.min(200, Math.max(1, numOr(a.limit, 40)));
  const like = "%" + q + "%";
  const rows = await ctx.q(
    `SELECT * FROM v_stock WHERE store_id = ?
       AND (code_key LIKE ? OR UPPER(model) LIKE ? OR barcode = ?)
     ORDER BY (code_key = ?) DESC, code LIMIT ?`,
    ctx.storeId,
    like,
    "%" + codeKey(a.query || "") + "%",
    asciiDigits(String(a.query || "")).trim(),
    q,
    limit
  );
  return { items: rows.map((p) => publicProduct(p, ctx.user)), count: rows.length };
}
function goodCode(code) {
  if (!code || code.length > 40) fail("\u0627\u0644\u0643\u0648\u062F \u0645\u0637\u0644\u0648\u0628 (\u0644\u062D\u062F 40 \u062D\u0631\u0641)");
  if (/^[=+\-@]/.test(code)) fail("\u0627\u0644\u0643\u0648\u062F \u0645\u064A\u0646\u0641\u0639\u0634 \u064A\u0628\u062F\u0623 \u0628\u0640 = \u0623\u0648 + \u0623\u0648 - \u0623\u0648 @");
  if (/[\u0000-\u001f]/.test(code)) fail("\u0627\u0644\u0643\u0648\u062F \u0641\u064A\u0647 \u0631\u0645\u0648\u0632 \u063A\u064A\u0631 \u0645\u0633\u0645\u0648\u062D\u0629");
}
async function barcodeTaken(ctx, key, barcode) {
  if (!barcode) return false;
  const r = await ctx.q1(
    "SELECT code_key FROM products WHERE store_id = ? AND barcode = ? AND code_key <> ?",
    ctx.storeId,
    barcode,
    key
  );
  return !!r;
}
async function addProduct(ctx, a) {
  const { db, user, cfg } = ctx;
  if (user.role === "cashier" && cfg.cashier_quick_add !== 1) fail("\u0625\u0636\u0627\u0641\u0629 \u0635\u0646\u0641 \u0644\u0644\u0645\u062F\u064A\u0631 \u0623\u0648 \u0627\u0644\u0645\u0627\u0644\u0643. \u0627\u0637\u0644\u0628 \u0645\u0646\u0647\u0645.");
  let code = asciiDigits(String(a.code == null ? "" : a.code)).replace(/\s+/g, " ").trim();
  goodCode(code);
  code = code.toUpperCase();
  const key = codeKey(code);
  const model = txt(a.model, 80);
  if (!model) fail("\u0627\u0644\u0643\u0648\u062F \u0648\u0627\u0633\u0645 \u0627\u0644\u0645\u0648\u062F\u064A\u0644 \u0645\u0637\u0644\u0648\u0628\u064A\u0646");
  const existing = await ctx.q1("SELECT id FROM products WHERE store_id = ? AND code_key = ?", ctx.storeId, key);
  if (existing) fail("\u0627\u0644\u0643\u0648\u062F \u062F\u0647 \u0645\u0633\u062A\u062E\u062F\u0645 \u0642\u0628\u0644 \u0643\u062F\u0647 (\u0627\u0644\u0623\u062D\u0631\u0641 \u0627\u0644\u0643\u0628\u064A\u0631\u0629 \u0648\u0627\u0644\u0635\u063A\u064A\u0631\u0629 \u0646\u0641\u0633 \u0627\u0644\u0643\u0648\u062F)");
  const price = money(a.price, "\u0633\u0639\u0631 \u0627\u0644\u0628\u064A\u0639");
  let cost = moneyOr0(a.cost, "\u0633\u0639\u0631 \u0627\u0644\u062A\u0643\u0644\u0641\u0629");
  const type = txt(a.type, 40);
  if (type) {
    const lst = await loadLists(ctx);
    if (!lst.productTypes.includes(type)) fail("\u0646\u0648\u0639 \u0627\u0644\u0645\u0646\u062A\u062C \u063A\u064A\u0631 \u0635\u062D\u064A\u062D");
  }
  let opening = 0;
  if (a.opening !== "" && a.opening != null) {
    opening = intCount(a.opening, "\u0627\u0644\u0631\u0635\u064A\u062F \u0627\u0644\u0627\u0641\u062A\u062A\u0627\u062D\u064A");
  }
  const barcode = txt(a.barcode, 40) || null;
  if (barcode && await barcodeTaken(ctx, key, barcode)) fail("\u0627\u0644\u0628\u0627\u0631\u0643\u0648\u062F \u062F\u0647 \u0645\u0633\u062C\u0644 \u0644\u0635\u0646\u0641 \u062A\u0627\u0646\u064A");
  if (user.role === "cashier") {
    if (price <= 0) fail("\u0633\u0639\u0631 \u0627\u0644\u0628\u064A\u0639 \u0644\u0627\u0632\u0645 \u064A\u0643\u0648\u0646 \u0623\u0643\u0628\u0631 \u0645\u0646 \u0635\u0641\u0631");
    cost = 0;
    opening = 0;
  }
  const nowIso = ctx.iso;
  const res = await ctx.write([
    db.prepare(`INSERT INTO products (store_id, code, code_key, model, type, color, size, cost_cents,
                 price_cents, opening_qty, barcode, created_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`).bind(
      ctx.storeId,
      code,
      key,
      model,
      type,
      txt(a.color, 40),
      txt(a.size, 40),
      cost,
      price,
      opening,
      barcode,
      nowIso
    )
  ], {
    summary: `\u0635\u0646\u0641 \u062C\u062F\u064A\u062F ${code} - ${model}`,
    details: { code, model, cost, price, opening },
    result: { ok: true, code }
  });
  void res;
  return { ok: true, code };
}
async function addProducts(ctx, a) {
  const { db, user, cfg } = ctx;
  if (user.role === "cashier") fail("\u0625\u0636\u0627\u0641\u0629 \u0627\u0644\u0623\u0635\u0646\u0627\u0641 \u062F\u0641\u0639\u0629 \u0648\u0627\u062D\u062F\u0629 \u0644\u0644\u0645\u062F\u064A\u0631 \u0623\u0648 \u0627\u0644\u0645\u0627\u0644\u0643 \u0628\u0633.");
  const items = a.items;
  if (!Array.isArray(items) || !items.length) fail("\u0645\u0641\u064A\u0634 \u0623\u0635\u0646\u0627\u0641 \u0644\u0644\u0625\u0636\u0627\u0641\u0629");
  if (items.length > 200) fail("\u0627\u0644\u062D\u062F \u0627\u0644\u0623\u0642\u0635\u0649 200 \u0635\u0646\u0641 \u0641\u064A \u0627\u0644\u0645\u0631\u0629 \u0627\u0644\u0648\u0627\u062D\u062F\u0629");
  const lst = await loadLists(ctx);
  const existing = await productsByKey(ctx);
  const seen = /* @__PURE__ */ new Set();
  const seenBar = /* @__PURE__ */ new Set();
  const errs = [];
  const rows = [];
  items.forEach((it, i) => {
    const where = `\u0633\u0637\u0631 ${i + 1}: `;
    try {
      let code = asciiDigits(String(it.code == null ? "" : it.code)).replace(/\s+/g, " ").trim();
      goodCode(code);
      code = code.toUpperCase();
      const key = codeKey(code);
      const model = txt(it.model, 80);
      if (!model) fail("\u0627\u0633\u0645 \u0627\u0644\u0645\u0648\u062F\u064A\u0644 \u0645\u0637\u0644\u0648\u0628");
      if (seen.has(key) || existing.has(key)) fail(`\u0627\u0644\u0643\u0648\u062F ${code} \u0645\u0643\u0631\u0631 \u0623\u0648 \u0645\u0633\u062A\u062E\u062F\u0645 \u0642\u0628\u0644 \u0643\u062F\u0647`);
      const price = money(it.price, "\u0633\u0639\u0631 \u0627\u0644\u0628\u064A\u0639");
      const cost = moneyOr0(it.cost, "\u0633\u0639\u0631 \u0627\u0644\u062A\u0643\u0644\u0641\u0629");
      const type = txt(it.type, 40);
      if (type && !lst.productTypes.includes(type)) fail(`\u0627\u0644\u0646\u0648\u0639 "${type}" \u0645\u0634 \u0641\u064A \u0642\u0627\u064A\u0645\u0629 \u0627\u0644\u0623\u0646\u0648\u0627\u0639`);
      let opening = 0;
      if (it.opening !== "" && it.opening != null) opening = intCount(it.opening, "\u0627\u0644\u0631\u0635\u064A\u062F \u0627\u0644\u0627\u0641\u062A\u062A\u0627\u062D\u064A");
      const bar = txt(it.barcode, 40) || null;
      if (bar && (seenBar.has(bar) || barcodeTakenLite(existing, key, bar))) {
        fail(`\u0627\u0644\u0628\u0627\u0631\u0643\u0648\u062F ${bar} \u0645\u0633\u062C\u0644 \u0644\u0635\u0646\u0641 \u062A\u0627\u0646\u064A`);
      }
      seen.add(key);
      if (bar) seenBar.add(bar);
      rows.push([
        ctx.storeId,
        code,
        key,
        model,
        type,
        txt(it.color, 40),
        txt(it.size, 40),
        cost,
        price,
        opening,
        bar,
        ctx.iso
      ]);
    } catch (e) {
      errs.push(where + (e && e.message ? e.message : e));
    }
  });
  if (errs.length) {
    fail("\u0645\u0641\u064A\u0634 \u062D\u0627\u062C\u0629 \u0627\u062A\u0633\u062C\u0644\u062A. \u0635\u0644\u0651\u062D \u0627\u0644\u0623\u062E\u0637\u0627\u0621 \u062F\u064A:\n" + errs.slice(0, 8).join("\n") + (errs.length > 8 ? `
(\u0648 ${errs.length - 8} \u0623\u062E\u0637\u0627\u0621 \u062A\u0627\u0646\u064A\u0629)` : ""));
  }
  const stmts = insertMany(
    db,
    "products",
    [
      "store_id",
      "code",
      "code_key",
      "model",
      "type",
      "color",
      "size",
      "cost_cents",
      "price_cents",
      "opening_qty",
      "barcode",
      "created_at"
    ],
    rows
  );
  await ctx.write(stmts, {
    summary: `\u0625\u0636\u0627\u0641\u0629 ${rows.length} \u0635\u0646\u0641 \u062F\u0641\u0639\u0629 \u0648\u0627\u062D\u062F\u0629`,
    details: { count: rows.length, first: rows[0][1], last: rows[rows.length - 1][1] },
    result: { count: rows.length, codes: rows.map((r) => r[1]) }
  });
  return { count: rows.length, codes: rows.map((r) => r[1]) };
}
function barcodeTakenLite(map, key, barcode) {
  for (const [k, p] of map) if (p.barcode === barcode && k !== key) return true;
  return false;
}
async function editProduct(ctx, a) {
  const { db } = ctx;
  const key = codeKey(a.code);
  const cur = await ctx.q1("SELECT * FROM products WHERE store_id = ? AND code_key = ?", ctx.storeId, key);
  if (!cur) fail("\u0627\u0644\u0635\u0646\u0641 \u0645\u0634 \u0645\u0648\u062C\u0648\u062F");
  const model = txt(a.model, 80);
  if (!model) fail("\u0627\u0633\u0645 \u0627\u0644\u0645\u0648\u062F\u064A\u0644 \u0645\u0637\u0644\u0648\u0628");
  const price = money(a.price, "\u0633\u0639\u0631 \u0627\u0644\u0628\u064A\u0639");
  const cost = moneyOr0(a.cost, "\u0633\u0639\u0631 \u0627\u0644\u062A\u0643\u0644\u0641\u0629");
  const type = txt(a.type, 40);
  if (type) {
    const lst = await loadLists(ctx);
    if (!lst.productTypes.includes(type)) fail("\u0646\u0648\u0639 \u0627\u0644\u0645\u0646\u062A\u062C \u063A\u064A\u0631 \u0635\u062D\u064A\u062D");
  }
  let thr = null;
  if (a.threshold !== "" && a.threshold != null) thr = intCount(a.threshold, "\u062D\u062F \u0627\u0644\u062A\u0646\u0628\u064A\u0647");
  const barcode = txt(a.barcode, 40) || null;
  if (barcode && await barcodeTaken(ctx, key, barcode)) fail("\u0627\u0644\u0628\u0627\u0631\u0643\u0648\u062F \u062F\u0647 \u0645\u0633\u062C\u0644 \u0644\u0635\u0646\u0641 \u062A\u0627\u0646\u064A");
  await ctx.write([
    db.prepare(`UPDATE products SET model = ?, type = ?, color = ?, size = ?, cost_cents = ?,
                price_cents = ?, threshold = ?, barcode = ?, updated_at = ? WHERE id = ?`).bind(model, type, txt(a.color, 40), txt(a.size, 40), cost, price, thr, barcode, ctx.iso, cur.id)
  ], {
    summary: "\u062A\u0639\u062F\u064A\u0644 \u0635\u0646\u0641 " + cur.code,
    details: { code: cur.code, price: [cur.price_cents, price], cost: [cur.cost_cents, cost] },
    result: { ok: true }
  });
  return { ok: true };
}
async function uploadPhoto(ctx, a) {
  const { db, env } = ctx;
  const key = codeKey(a.code);
  const cur = await ctx.q1("SELECT * FROM products WHERE store_id = ? AND code_key = ?", ctx.storeId, key);
  if (!cur) fail("\u0627\u0644\u0635\u0646\u0641 \u0645\u0634 \u0645\u0648\u062C\u0648\u062F");
  const data = String(a.data || "");
  if (!data || data.length > 15e5 || !/^[A-Za-z0-9+/=]+$/.test(data)) fail("\u0627\u0644\u0635\u0648\u0631\u0629 \u0643\u0628\u064A\u0631\u0629 \u0623\u0648 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629");
  let bytes;
  try {
    bytes = b64ToBytes(data);
  } catch {
    fail("\u0627\u0644\u0635\u0648\u0631\u0629 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629");
  }
  if (!(bytes.length > 4 && bytes[0] === 255 && bytes[1] === 216)) fail("\u0627\u0644\u0635\u0648\u0631\u0629 \u0644\u0627\u0632\u0645 \u062A\u0643\u0648\u0646 JPEG");
  const version = randomHex(6);
  const stmts = [];
  if (env && env.PHOTOS && typeof env.PHOTOS.put === "function") {
    await env.PHOTOS.put(`${ctx.storeId}/${key}.jpg`, bytes, { httpMetadata: { contentType: "image/jpeg" } });
  } else {
    stmts.push(db.prepare(`INSERT INTO product_photos (store_id, code_key, mime, bytes, updated_at)
                           VALUES (?,?,?,?,?)
                           ON CONFLICT(store_id, code_key) DO UPDATE SET bytes = excluded.bytes,
                             mime = excluded.mime, updated_at = excluded.updated_at`).bind(ctx.storeId, key, "image/jpeg", bytes, ctx.iso));
  }
  stmts.push(db.prepare("UPDATE products SET photo_key = ?, updated_at = ? WHERE id = ?").bind(version, ctx.iso, cur.id));
  await ctx.write(stmts, { summary: "\u0635\u0648\u0631\u0629 \u0635\u0646\u0641 " + cur.code, details: { code: cur.code }, result: { photo: version } });
  return { photo: photoUrl({ code: cur.code, photo_key: version }) };
}
async function getDeadStock(ctx, a) {
  const days = Math.floor(numOr(a && a.days, 60));
  if (!(days >= 7 && days <= 365)) fail("\u0639\u062F\u062F \u0627\u0644\u0623\u064A\u0627\u0645 \u0644\u0627\u0632\u0645 \u064A\u0643\u0648\u0646 \u0628\u064A\u0646 7 \u0648365");
  const from = addDays(ctx.today, -days);
  const rows = await ctx.q(
    `SELECT p.code, p.model, p.color, p.size, s.available, s.cost_cents,
            (SELECT MAX(occurred_on) FROM invoice_lines il WHERE il.product_id = p.id
               AND il.qty > 0 AND il.occurred_on >= ?) AS last_sale,
            (SELECT MAX(occurred_on) FROM purchases pu WHERE pu.product_id = p.id AND pu.occurred_on >= ?) AS last_buy
     FROM products p JOIN v_stock s ON s.product_id = p.id
     WHERE p.store_id = ? AND s.available > 0`,
    from,
    from,
    ctx.storeId
  );
  const items = [];
  let valueCost = 0;
  for (const r of rows) {
    const last = [r.last_sale, r.last_buy].filter(Boolean).sort().pop() || "";
    const age = last ? daysBetween(last, ctx.today) : null;
    if (last && age < days) continue;
    const it = {
      code: r.code,
      name: itemName(r),
      avail: r.available,
      last,
      days: age
    };
    if (ctx.user.role === "owner") {
      it.value = r.available * r.cost_cents;
      valueCost += it.value;
    }
    items.push(it);
  }
  items.sort((x, y) => (y.days == null ? 99999 : y.days) - (x.days == null ? 99999 : x.days));
  const res = { days, count: items.length, items: items.slice(0, 150) };
  if (ctx.user.role === "owner") res.valueCost = valueCost;
  return res;
}
async function submitCount(ctx, a) {
  const { db } = ctx;
  const lst = await loadLists(ctx);
  const reason = String(a.reason || "\u0641\u0631\u0642 \u062C\u0631\u062F");
  if (!lst.adjReasons.includes(reason)) fail("\u0627\u062E\u062A\u0627\u0631 \u0633\u0628\u0628 \u0627\u0644\u062A\u0633\u0648\u064A\u0629");
  const items = Array.isArray(a.items) ? a.items : [];
  if (items.length > 1e3) fail("\u0639\u062F\u062F \u0627\u0644\u0623\u0635\u0646\u0627\u0641 \u0643\u0628\u064A\u0631");
  const map = await productsByKey(ctx);
  const wanted = /* @__PURE__ */ new Map();
  for (const it of items) {
    const key = codeKey(it.code);
    const prod = map.get(key);
    if (!prod) fail(`\u0627\u0644\u0643\u0648\u062F "${txt(it.code, 30)}" \u0645\u0634 \u0645\u0648\u062C\u0648\u062F`);
    const counted = intCount(it.counted, "\u0627\u0644\u0639\u062F\u062F \u0627\u0644\u0641\u0639\u0644\u064A");
    wanted.set(key, { prod, counted });
  }
  const stmts = [];
  const order = [];
  for (const { prod, counted } of wanted.values()) {
    order.push({ code: prod.code, name: itemName(prod) });
    stmts.push(db.prepare(
      `INSERT INTO stock_adjustments (store_id, occurred_on, product_id, qty_diff, reason, user_id, created_at)
       SELECT ?, ?, p.id, ? - (SELECT available FROM v_stock WHERE product_id = p.id), ?, ?, ?
       FROM products p WHERE p.store_id = ? AND p.code_key = ?
         AND ? <> (SELECT available FROM v_stock WHERE product_id = p.id)
       RETURNING qty_diff`
    ).bind(
      ctx.storeId,
      ctx.today,
      counted,
      reason,
      ctx.user.id,
      ctx.iso,
      ctx.storeId,
      prod.code_key,
      counted
    ));
  }
  const res = await ctx.write(stmts, {
    summary: `\u062C\u0631\u062F \u0648\u062A\u0633\u0648\u064A\u0629 ${wanted.size} \u0635\u0646\u0641`,
    details: { reason, counted: [...wanted.values()].map((w) => `${w.prod.code}=${w.counted}`) },
    result: { ok: true }
  });
  const changes = [];
  res.forEach((r, i) => {
    for (const row of r.results || []) changes.push({ name: order[i].name, diff: row.qty_diff });
  });
  return { count: changes.length, changes };
}
async function setBrand(ctx, a) {
  const { db } = ctx;
  const color = String(a.color || "").trim();
  let logo = String(a.logo || "").trim();
  if (color && !/^#[0-9a-fA-F]{6}$/.test(color)) fail("\u0627\u0644\u0644\u0648\u0646 \u0644\u0627\u0632\u0645 \u064A\u0643\u0648\u0646 \u0628\u0627\u0644\u0634\u0643\u0644 #1F3A5F");
  if (logo) {
    const m = /\/d\/([A-Za-z0-9_-]{15,})/.exec(logo) || /[?&]id=([A-Za-z0-9_-]{15,})/.exec(logo);
    if (m) logo = "https://drive.google.com/thumbnail?id=" + m[1] + "&sz=w256";
    else if (!/^https:\/\/[^\s"'<>]+$/.test(logo)) fail("\u0627\u0644\u0644\u0648\u062C\u0648 \u0644\u0627\u0632\u0645 \u064A\u0643\u0648\u0646 \u0631\u0627\u0628\u0637 (\u0645\u0646 Drive \u0623\u0648 \u0631\u0627\u0628\u0637 \u0635\u0648\u0631\u0629 https)");
  }
  await ctx.write([
    db.prepare("UPDATE stores SET brand_color = ?, brand_logo = ? WHERE id = ?").bind(color, logo, ctx.storeId)
  ], {
    summary: "\u0647\u0648\u064A\u0629 \u0627\u0644\u0645\u062D\u0644",
    details: { color: color || "\u0627\u0641\u062A\u0631\u0627\u0636\u064A", logo: !!logo },
    result: { color, logo }
  });
  return { color, logo };
}
async function setList(ctx, a) {
  const { db } = ctx;
  const key = String(a.key || "");
  const def = LIST_KINDS[key];
  if (!def) fail("\u0627\u0644\u0642\u0627\u064A\u0645\u0629 \u062F\u064A \u0645\u0634 \u0642\u0627\u0628\u0644\u0629 \u0644\u0644\u062A\u0639\u062F\u064A\u0644");
  const reserved = def.reserved.slice();
  if (def.kind === "pay_method") reserved.push(ctx.cashName);
  const seen = /* @__PURE__ */ new Set();
  const items = [];
  for (const x of Array.isArray(a.items) ? a.items : []) {
    const v = txt(normName(x), 60);
    if (v && !seen.has(v.toLowerCase())) {
      seen.add(v.toLowerCase());
      items.push(v);
    }
  }
  for (const rv of reserved) {
    if (!seen.has(rv.toLowerCase())) {
      seen.add(rv.toLowerCase());
      items.push(rv);
    }
  }
  if (items.length > def.cap) fail(`\u0627\u0644\u062D\u062F \u0627\u0644\u0623\u0642\u0635\u0649 \u0644\u0642\u0627\u064A\u0645\u0629 "${def.label}" \u0647\u0648 ${def.cap} \u0639\u0646\u0627\u0635\u0631`);
  const stmts = [db.prepare("DELETE FROM lists WHERE store_id = ? AND kind = ?").bind(ctx.storeId, def.kind)];
  items.forEach((v, i) => {
    stmts.push(db.prepare("INSERT INTO lists (store_id, kind, value, sort, locked) VALUES (?,?,?,?,?)").bind(ctx.storeId, def.kind, v, i, reserved.includes(v) ? 1 : 0));
  });
  await ctx.write(stmts, {
    summary: "\u062A\u0639\u062F\u064A\u0644 \u0642\u0627\u064A\u0645\u0629 " + def.label,
    details: { items },
    result: { key, items, reserved, capacity: def.cap }
  });
  return { key, items, reserved, capacity: def.cap };
}
async function growSheet() {
  return { ok: true, note: "\u0645\u0634 \u0645\u062D\u062A\u0627\u062C \u062A\u0648\u0633\u064A\u0639. \u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0645\u0627\u0628\u062A\u062E\u0644\u0635\u0634." };
}
var coreOps = {
  listInventory,
  searchProducts,
  addProduct,
  addProducts,
  editProduct,
  uploadPhoto,
  getDeadStock,
  submitCount,
  setBrand,
  setList,
  growSheet
};

// src/ops-report.js
async function bootstrap(ctx, a) {
  const { cfg, user } = ctx;
  const rows = await allProducts(ctx);
  const total = rows.length;
  const limit = a && a.productsLimit ? Math.min(2e3, Math.max(1, numOr(a.productsLimit, total))) : total;
  const from = a && a.productsAfter ? codeKey(a.productsAfter) : "";
  const page = rows.filter((p) => !from || p.code_key > from).slice(0, limit);
  let out = 0;
  let low = 0;
  for (const p of rows) {
    const st = stockStatus(p.available, p.threshold);
    if (st === "\u0646\u0641\u062F") out++;
    else if (st === "\u0642\u0627\u0631\u0628 \u0639\u0644\u0649 \u0627\u0644\u0646\u0641\u0627\u062F") low++;
  }
  const customers = [];
  if (user.role !== "cashier") {
    const cs = await ctx.q(
      `SELECT b.customer_name AS name, b.customer_phone AS phone,
              SUM(b.net_cents - b.returns_cents - b.paid_cents) AS rem
       FROM v_invoice_balance b
       WHERE b.store_id = ? AND b.status = 'open' AND b.customer_name IS NOT NULL AND b.customer_name <> ''
       GROUP BY b.customer_name, b.customer_phone
       HAVING rem > 0 ORDER BY rem DESC LIMIT 2000`,
      ctx.storeId
    );
    for (const c of cs) customers.push({ name: c.name, phone: c.phone || "" });
  }
  const since = addDays(ctx.today, -30);
  const top = (await ctx.q(
    `SELECT p.model AS model, SUM(il.qty) AS q FROM invoice_lines il
     JOIN products p ON p.id = il.product_id
     JOIN invoices i ON i.id = il.invoice_id
     WHERE i.store_id = ? AND il.occurred_on >= ? AND il.qty > 0 AND il.is_reversal = 0
     GROUP BY p.model HAVING q > 0 ORDER BY q DESC LIMIT 8`,
    ctx.storeId,
    since
  )).map((r) => r.model);
  return {
    version: "5.0",
    api: { money: "piasters", version: 5 },
    user: { name: user.name, role: user.role },
    store: ctx.store.name,
    storeInfo: { name: ctx.store.name, phone: ctx.store.phone || "", address: ctx.store.address || "" },
    brand: { color: ctx.store.brand_color || "", logo: ctx.store.brand_logo || "" },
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
      undoMin: cfg.undo_minutes
    },
    alerts: { out, low },
    capacityWarnings: []
  };
}
async function lowStock(ctx, limit = 40) {
  const rows = await ctx.q(
    `SELECT * FROM v_stock WHERE store_id = ? AND available <= threshold ORDER BY available LIMIT ?`,
    ctx.storeId,
    limit
  );
  return rows.map((r) => ({ name: itemName(r), avail: r.available, status: stockStatus(r.available, r.threshold) }));
}
async function byCashierFor(ctx, from, to) {
  const rows = await ctx.q(
    `SELECT u.name AS name, COALESCE(SUM(il.qty * il.unit_price_cents - il.discount_cents), 0) AS sales,
            COUNT(DISTINCT i.id) AS invoices
     FROM invoice_lines il JOIN invoices i ON i.id = il.invoice_id JOIN users u ON u.id = i.user_id
     WHERE i.store_id = ? AND il.occurred_on BETWEEN ? AND ?
     GROUP BY u.name ORDER BY sales DESC`,
    ctx.storeId,
    from,
    to
  );
  return rows.map((r) => ({ name: r.name, sales: r.sales, invoices: r.invoices }));
}
async function getSummary(ctx) {
  const t = ctx.today;
  const rev = await ctx.q1(
    `SELECT COALESCE(SUM(il.qty * il.unit_price_cents - il.discount_cents), 0) AS v
     FROM invoice_lines il JOIN invoices i ON i.id = il.invoice_id
     WHERE i.store_id = ? AND il.occurred_on = ?`,
    ctx.storeId,
    t
  );
  const inv = await ctx.q1(
    `SELECT COUNT(*) AS n FROM invoices WHERE store_id = ? AND sold_on = ? AND status = 'open'`,
    ctx.storeId,
    t
  );
  const ret = await ctx.q1(
    `SELECT COUNT(*) AS n FROM returns WHERE store_id = ? AND occurred_on = ?`,
    ctx.storeId,
    t
  );
  return {
    total: rev ? rev.v : 0,
    invoices: inv ? inv.n : 0,
    returnsCount: ret ? ret.n : 0,
    byCashier: await byCashierFor(ctx, t, t),
    low: await lowStock(ctx)
  };
}
function periodFor(ctx, p) {
  const today = parseYmd(ctx.today);
  const day = 864e5;
  const pre = String(p && p.preset || "");
  let from;
  let to = today;
  if (pre === "today") from = today;
  else if (pre === "week") from = new Date(today.getTime() - 6 * day);
  else if (pre === "month") from = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
  else if (pre === "lastmonth") {
    from = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, 1));
    to = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 0));
  } else if (pre === "year") from = new Date(Date.UTC(today.getUTCFullYear(), 0, 1));
  else if (p && p.from && p.to) {
    from = parseYmd(p.from);
    to = parseYmd(p.to);
  } else {
    from = today;
  }
  if (from.getTime() > to.getTime()) fail("\u062A\u0627\u0631\u064A\u062E \u0627\u0644\u0628\u062F\u0627\u064A\u0629 \u0644\u0627\u0632\u0645 \u064A\u0643\u0648\u0646 \u0642\u0628\u0644 \u062A\u0627\u0631\u064A\u062E \u0627\u0644\u0646\u0647\u0627\u064A\u0629");
  return { from: ymd(from), to: ymd(to) };
}
async function getDashboard(ctx, p) {
  const per = periodFor(ctx, p || { preset: "today" });
  const rev = await ctx.q1(
    `SELECT COALESCE(SUM(il.qty * il.unit_price_cents - il.discount_cents), 0) AS revenue,
            COALESCE(SUM(il.qty * il.unit_cost_cents), 0) AS cost
     FROM invoice_lines il JOIN invoices i ON i.id = il.invoice_id
     WHERE i.store_id = ? AND il.occurred_on BETWEEN ? AND ?`,
    ctx.storeId,
    per.from,
    per.to
  );
  const cnt = await ctx.q1(
    `SELECT COUNT(*) AS n FROM invoices WHERE store_id = ? AND sold_on BETWEEN ? AND ? AND status = 'open'`,
    ctx.storeId,
    per.from,
    per.to
  );
  const cash = await ctx.q1(
    `SELECT COALESCE(SUM(net_cents - exchange_credit_cents), 0) AS v FROM v_invoice_balance
     WHERE store_id = ? AND status = 'open' AND is_credit = 0 AND pay_method = ?
       AND sold_on BETWEEN ? AND ?`,
    ctx.storeId,
    ctx.cashName,
    per.from,
    per.to
  );
  const credit = await ctx.q1(
    `SELECT COALESCE(SUM(net_cents), 0) AS v FROM v_invoice_balance
     WHERE store_id = ? AND status = 'open' AND is_credit = 1 AND sold_on BETWEEN ? AND ?`,
    ctx.storeId,
    per.from,
    per.to
  );
  const ret = await ctx.q1(
    `SELECT COALESCE(SUM(value_cents), 0) AS v, COUNT(*) AS n FROM returns
     WHERE store_id = ? AND occurred_on BETWEEN ? AND ?`,
    ctx.storeId,
    per.from,
    per.to
  );
  const exp = await ctx.q1(
    `SELECT COALESCE(SUM(amount_cents), 0) AS v FROM expenses
     WHERE store_id = ? AND occurred_on BETWEEN ? AND ?`,
    ctx.storeId,
    per.from,
    per.to
  );
  const ship = await ctx.q1(
    `SELECT COALESCE(SUM(o.fee_cents), 0) AS v FROM online_orders o JOIN invoices i ON i.id = o.invoice_id
     WHERE o.store_id = ? AND i.sold_on BETWEEN ? AND ? AND o.status <> 'cancelled'`,
    ctx.storeId,
    per.from,
    per.to
  );
  const debt = await ctx.q1(
    `SELECT COALESCE(SUM(MAX(0, net_cents - returns_cents - paid_cents - exchange_credit_cents)), 0) AS v
     FROM v_invoice_balance WHERE store_id = ? AND status = 'open' AND is_credit = 1`,
    ctx.storeId
  );
  const low = await lowStock(ctx);
  const revenue = rev ? rev.revenue : 0;
  const cost = rev ? rev.cost : 0;
  const invoices = cnt ? cnt.n : 0;
  const kpis = [
    { label: "\u0625\u062C\u0645\u0627\u0644\u064A \u0627\u0644\u0645\u0628\u064A\u0639\u0627\u062A", value: revenue, kind: "money" },
    { label: "\u0639\u062F\u062F \u0627\u0644\u0641\u0648\u0627\u062A\u064A\u0631", value: invoices, kind: "count" },
    { label: "\u0645\u062A\u0648\u0633\u0637 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629", value: invoices ? Math.round(revenue / invoices) : 0, kind: "money" },
    { label: "\u0625\u062C\u0645\u0627\u0644\u064A \u0627\u0644\u0631\u0628\u062D", value: revenue - cost, kind: "money" },
    { label: "\u0645\u0628\u064A\u0639\u0627\u062A \u0643\u0627\u0634", value: cash ? cash.v : 0, kind: "money" },
    { label: "\u0645\u0628\u064A\u0639\u0627\u062A \u0622\u062C\u0644", value: credit ? credit.v : 0, kind: "money" },
    { label: "\u0627\u0644\u0645\u0631\u062A\u062C\u0639\u0627\u062A", value: ret ? ret.v : 0, kind: "money" },
    { label: "\u0627\u0644\u0645\u0635\u0631\u0648\u0641\u0627\u062A", value: exp ? exp.v : 0, kind: "money" },
    { label: "\u0645\u0635\u0631\u0648\u0641\u0627\u062A \u0627\u0644\u0634\u062D\u0646", value: ship ? ship.v : 0, kind: "money" },
    { label: "\u0625\u062C\u0645\u0627\u0644\u064A \u062F\u064A\u0648\u0646 \u0627\u0644\u0639\u0645\u0644\u0627\u0621", value: debt ? debt.v : 0, kind: "money" },
    { label: "\u0623\u0635\u0646\u0627\u0641 \u062A\u062D\u062A \u0627\u0644\u062D\u062F", value: low.length, kind: "count" }
  ];
  const sum = await getSummary(ctx);
  return {
    kpis,
    low,
    byCashier: sum.byCashier,
    returnsToday: sum.returnsCount,
    period: per
  };
}
async function getLog(ctx) {
  const rows = await ctx.q(
    `SELECT created_at, user_name, operation, summary, details FROM audit_log
     WHERE store_id = ? ORDER BY id DESC LIMIT 100`,
    ctx.storeId
  );
  return {
    items: rows.map((r) => ({
      time: r.created_at.replace("T", " ").slice(0, 19),
      user: r.user_name,
      action: r.operation,
      details: r.summary,
      payload: r.details || ""
    }))
  };
}
async function getCashClose(ctx, a) {
  const date = isYmd(a && a.date) ? a.date : ctx.today;
  const opening = moneyOr0(a && a.opening, "\u0627\u0644\u0631\u0635\u064A\u062F \u0627\u0644\u0627\u0641\u062A\u062A\u0627\u062D\u064A");
  const cash = ctx.cashName;
  const sales = await ctx.q1(
    `SELECT COALESCE(SUM(net_cents - exchange_credit_cents), 0) AS v FROM v_invoice_balance
     WHERE store_id = ? AND status = 'open' AND is_credit = 0 AND pay_method = ? AND sold_on = ?`,
    ctx.storeId,
    cash,
    date
  );
  const pays = await ctx.q1(
    `SELECT COALESCE(SUM(amount_cents), 0) AS v FROM customer_payments
     WHERE store_id = ? AND method = ? AND paid_on = ?`,
    ctx.storeId,
    cash,
    date
  );
  const refunds = await ctx.q1(
    `SELECT COALESCE(SUM(cash_refund_cents), 0) AS v FROM returns
     WHERE store_id = ? AND refund_method = ? AND occurred_on = ?`,
    ctx.storeId,
    cash,
    date
  );
  const exps = await ctx.q1(
    `SELECT COALESCE(SUM(amount_cents), 0) AS v FROM expenses
     WHERE store_id = ? AND method = ? AND occurred_on = ?`,
    ctx.storeId,
    cash,
    date
  );
  const purch = await ctx.q1(
    `SELECT COALESCE(SUM(paid_cents), 0) AS v FROM purchases
     WHERE store_id = ? AND pay_method = ? AND occurred_on = ?`,
    ctx.storeId,
    cash,
    date
  );
  const spay = await ctx.q1(
    `SELECT COALESCE(SUM(amount_cents), 0) AS v FROM supplier_payments
     WHERE store_id = ? AND method = ? AND paid_on = ?`,
    ctx.storeId,
    cash,
    date
  );
  const cnt = await ctx.q1(
    `SELECT COUNT(*) AS n FROM invoices WHERE store_id = ? AND sold_on = ? AND status = 'open'`,
    ctx.storeId,
    date
  );
  const out = {
    date,
    opening,
    cashSales: sales.v,
    cashPayments: pays.v,
    cashRefunds: refunds.v,
    cashExpenses: exps.v,
    supplierCash: purch.v + spay.v,
    invoiceCount: cnt.n
  };
  out.expected = out.opening + out.cashSales + out.cashPayments - out.cashRefunds - out.cashExpenses - out.supplierCash;
  return out;
}
async function integrityCheck(ctx) {
  const issues = [];
  const neg = await ctx.q(
    `SELECT code, model, available FROM v_stock WHERE store_id = ? AND available < 0`,
    ctx.storeId
  );
  for (const r of neg) issues.push({ kind: "stock_negative", detail: `${r.code} ${r.model}: ${r.available}` });
  const noLines = await ctx.q(
    `SELECT i.number FROM invoices i WHERE i.store_id = ?
       AND NOT EXISTS (SELECT 1 FROM invoice_lines il WHERE il.invoice_id = i.id)`,
    ctx.storeId
  );
  for (const r of noLines) issues.push({ kind: "invoice_without_lines", detail: `\u0641\u0627\u062A\u0648\u0631\u0629 ${r.number}` });
  const over = await ctx.q(
    `SELECT number, net_cents, returns_cents, paid_cents FROM v_invoice_balance
     WHERE store_id = ? AND is_credit = 1 AND paid_cents > net_cents`,
    ctx.storeId
  );
  for (const r of over) {
    issues.push({ kind: "overpaid", detail: `\u0641\u0627\u062A\u0648\u0631\u0629 ${r.number}: \u0635\u0627\u0641\u064A ${r.net_cents} \u0645\u062F\u0641\u0648\u0639 ${r.paid_cents} \u0645\u0631\u062A\u062C\u0639 ${r.returns_cents}` });
  }
  const dupCodes = await ctx.q(
    `SELECT code_key, COUNT(*) AS n FROM products WHERE store_id = ? GROUP BY code_key HAVING n > 1`,
    ctx.storeId
  );
  for (const r of dupCodes) issues.push({ kind: "duplicate_code", detail: r.code_key });
  const orphanOnline = await ctx.q(
    `SELECT o.id FROM online_orders o WHERE o.store_id = ?
       AND NOT EXISTS (SELECT 1 FROM invoices i WHERE i.id = o.invoice_id)`,
    ctx.storeId
  );
  for (const r of orphanOnline) issues.push({ kind: "orphan_online_order", detail: String(r.id) });
  const badDebt = await ctx.q(
    `SELECT i.number FROM invoices i JOIN v_invoice_balance b ON b.invoice_id = i.id
     WHERE i.store_id = ? AND i.is_credit = 1 AND i.status = 'open' AND b.net_cents <= 0`,
    ctx.storeId
  );
  for (const r of badDebt) issues.push({ kind: "credit_invoice_zero", detail: `\u0641\u0627\u062A\u0648\u0631\u0629 ${r.number}` });
  return { ok: issues.length === 0, count: issues.length, issues };
}
var reportOps = {
  bootstrap,
  getSummary,
  getDashboard,
  getLog,
  getCashClose,
  integrityCheck
};

// src/ledger.js
var CREDIT = "\u0622\u062C\u0644";
var COD = "\u062F\u0641\u0639 \u0639\u0646\u062F \u0627\u0644\u0627\u0633\u062A\u0644\u0627\u0645";
async function invoiceByNumber(ctx, number) {
  return ctx.q1("SELECT * FROM invoices WHERE store_id = ? AND number = ?", ctx.storeId, number);
}
async function invoiceLines(ctx, invoiceId) {
  return ctx.q(
    `SELECT il.*, p.model, p.color, p.size FROM invoice_lines il
     JOIN products p ON p.id = il.product_id
     WHERE il.invoice_id = ? ORDER BY il.line_no, il.id`,
    invoiceId
  );
}
async function lineSummary(ctx, invoiceId) {
  const rows = await ctx.q(
    `SELECT il.product_id, p.code AS code, p.model, p.color, p.size,
            SUM(il.qty) AS sold,
            SUM(il.qty * il.unit_price_cents - il.discount_cents) AS amount,
            (SELECT COALESCE(SUM(rl.qty), 0) FROM return_lines rl
               JOIN returns r ON r.id = rl.return_id
               WHERE r.invoice_id = ? AND rl.product_id = il.product_id) AS returned
     FROM invoice_lines il JOIN products p ON p.id = il.product_id
     WHERE il.invoice_id = ? AND il.is_reversal = 0
     GROUP BY il.product_id ORDER BY MIN(il.line_no)`,
    invoiceId,
    invoiceId
  );
  return rows.map((r) => ({
    code: r.code,
    name: itemName(r),
    sold: r.sold,
    returned: r.returned,
    left: r.sold - r.returned,
    unit: r.sold > 0 ? Math.round(r.amount / r.sold) : 0
  }));
}
async function balance(ctx, invoiceId) {
  const b = await ctx.q1("SELECT * FROM v_invoice_balance WHERE invoice_id = ?", invoiceId);
  if (!b) return null;
  const remaining = b.is_credit === 1 ? Math.max(0, b.net_cents - b.returns_cents - b.paid_cents - b.exchange_credit_cents) : 0;
  return { ...b, remaining };
}
async function paymentsFor(ctx, invoiceId) {
  const rows = await ctx.q(
    `SELECT amount_cents, method, is_down_payment FROM customer_payments
     WHERE invoice_id = ? AND is_reversal = 0 ORDER BY id`,
    invoiceId
  );
  const down = rows.filter((r) => r.is_down_payment === 1);
  const later = rows.filter((r) => r.is_down_payment === 0);
  return { down, later };
}
async function debtorGroups(ctx) {
  const rows = await ctx.q(
    `SELECT b.*, MAX(0, b.net_cents - b.returns_cents - b.paid_cents - b.exchange_credit_cents) AS rem
     FROM v_invoice_balance b
     WHERE b.store_id = ? AND b.status = 'open' AND b.is_credit = 1
       AND (b.net_cents - b.returns_cents - b.paid_cents - b.exchange_credit_cents) > 0
     ORDER BY b.number`,
    ctx.storeId
  );
  const groups = /* @__PURE__ */ new Map();
  for (const r of rows) {
    const name = normName(r.customer_name || "");
    const digits = phoneDigits(r.customer_phone || "");
    const nk = nameKey(name);
    let key;
    if (digits.length >= 8) key = "p:" + (await sha256Hex("ph|" + digits.slice(-10))).slice(0, 20);
    else if (nk) key = "n:" + (await sha256Hex("nm|" + nk)).slice(0, 20);
    else key = "i:" + r.number;
    if (!groups.has(key)) {
      groups.set(key, { key, name, phone: String(r.customer_phone || "").trim(), total: 0, invoices: [] });
    }
    const g = groups.get(key);
    g.total += r.rem;
    g.invoices.push({
      invoice: r.number,
      invoice_id: r.invoice_id,
      date: r.sold_on,
      net: r.net_cents,
      paid: r.paid_cents,
      remaining: r.rem,
      status: r.status
    });
  }
  const out = [...groups.values()];
  for (const g of out) g.invoices.sort((a, b) => a.invoice - b.invoice);
  out.sort((a, b) => b.total - a.total);
  return out;
}
async function requireInvoice(ctx, number) {
  if (!Number.isFinite(Number(number))) fail("\u0631\u0642\u0645 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D");
  const inv = await invoiceByNumber(ctx, Number(number));
  if (!inv) fail("\u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u062F\u064A \u0645\u0634 \u0645\u0648\u062C\u0648\u062F\u0629");
  return inv;
}
var LINE_COLS = `invoice_lines (invoice_id, line_no, product_id, code_snapshot, qty,
  unit_price_cents, discount_cents, unit_cost_cents, occurred_on, is_reversal, created_at)`;
function linesForInvoice(db, invoiceId, lines, today, iso) {
  return lines.map((l, i) => db.prepare(
    `INSERT INTO ${LINE_COLS} VALUES (?,?,?,?,?,?,?,?,?,?,?)`
  ).bind(
    invoiceId,
    i + 1,
    l.product_id,
    l.code,
    l.qty,
    l.price,
    l.disc,
    l.cost,
    today,
    l.is_reversal ? 1 : 0,
    iso
  ));
}
function linesForNewInvoice(db, storeId, lines, today, iso) {
  return lines.map((l, i) => db.prepare(
    `INSERT INTO ${LINE_COLS}
     SELECT (SELECT MAX(id) FROM invoices WHERE store_id = ?), ?,?,?,?,?,?,?,?,?,?`
  ).bind(
    storeId,
    i + 1,
    l.product_id,
    l.code,
    l.qty,
    l.price,
    l.disc,
    l.cost,
    today,
    l.is_reversal ? 1 : 0,
    iso
  ));
}
var PAY_COLS = `customer_payments (store_id, invoice_id, paid_on, amount_cents, method, note,
  is_down_payment, is_reversal, user_id, created_at)`;
function paymentForInvoice(db, storeId, invoiceId, p) {
  return db.prepare(`INSERT INTO ${PAY_COLS} VALUES (?,?,?,?,?,?,?,?,?,?)`).bind(
    storeId,
    invoiceId,
    p.today,
    p.amount,
    p.method || "",
    p.note || null,
    p.isDown ? 1 : 0,
    p.isReversal ? 1 : 0,
    p.userId,
    p.iso
  );
}
function paymentForNewInvoice(db, storeId, p) {
  return db.prepare(`INSERT INTO ${PAY_COLS}
     SELECT ?, (SELECT MAX(id) FROM invoices WHERE store_id = ?), ?,?,?,?,?,?,?,?`).bind(
    storeId,
    storeId,
    p.today,
    p.amount,
    p.method || "",
    p.note || null,
    p.isDown ? 1 : 0,
    p.isReversal ? 1 : 0,
    p.userId,
    p.iso
  );
}

// src/ops-sales.js
function discountAllowed(user, cfg, disc, gross) {
  if (!(disc > 0)) return;
  const ok = user.role === "owner" || user.role === "manager" || user.role === "cashier" && cfg.cashier_edit_disc === 1;
  if (!ok) fail("\u0627\u0644\u062E\u0635\u0645 \u0645\u0634 \u0645\u0633\u0645\u0648\u062D \u0644\u062D\u0633\u0627\u0628\u0643");
  if (user.role !== "owner" && disc > Math.floor(gross * cfg.mgr_discount_pct / 100) + 1) {
    fail(`\u0627\u0644\u062E\u0635\u0645 \u0623\u0643\u0628\u0631 \u0645\u0646 \u0627\u0644\u062D\u062F \u0627\u0644\u0645\u0633\u0645\u0648\u062D (${cfg.mgr_discount_pct}%). \u0627\u0637\u0644\u0628 \u0645\u0646 \u0627\u0644\u0645\u0627\u0644\u0643.`);
  }
}
async function buildSale(ctx, p, extraAvail, forced) {
  const { user, cfg } = ctx;
  const lst = await loadLists(ctx);
  const lines = Array.isArray(p.lines) ? p.lines : [];
  if (!lines.length) fail("\u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0641\u0627\u0636\u064A\u0629");
  if (lines.length > 40) fail("\u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0641\u064A\u0647\u0627 \u0623\u0635\u0646\u0627\u0641 \u0643\u062A\u064A\u0631 (\u0627\u0644\u062D\u062F 40 \u0633\u0637\u0631)");
  const online = !!p.online;
  const cod = online && !!p.cod;
  const channel = online ? "\u0623\u0648\u0646\u0644\u0627\u064A\u0646" : String(p.channel || "");
  if (!lst.channels.includes(channel)) fail("\u0627\u062E\u062A\u0627\u0631 \u0627\u0644\u0642\u0646\u0627\u0629 (\u0645\u062D\u0644 / \u0623\u0648\u0646\u0644\u0627\u064A\u0646)");
  let pm = cod ? COD : String(p.payMethod || "");
  if (cod && !lst.payMethods.includes(COD)) fail('\u0637\u0631\u064A\u0642\u0629 \u0627\u0644\u062F\u0641\u0639 "\u062F\u0641\u0639 \u0639\u0646\u062F \u0627\u0644\u0627\u0633\u062A\u0644\u0627\u0645" \u0645\u0634 \u0645\u0648\u062C\u0648\u062F\u0629 \u0641\u064A \u0627\u0644\u0625\u0639\u062F\u0627\u062F\u0627\u062A');
  const pmap = await productsByKey(ctx);
  const need = /* @__PURE__ */ new Map();
  let total = 0;
  const clean2 = [];
  for (const l of lines) {
    const prod = pmap.get(codeKey(l.code));
    if (!prod) fail(`\u0627\u0644\u0643\u0648\u062F "${txt(l.code, 30)}" \u0645\u0634 \u0645\u0648\u062C\u0648\u062F`);
    const qty = intQty(l.qty, itemName(prod));
    let price;
    if (forced && forced.price) price = forced.price(prod, l);
    else if (user.role === "owner" && l.price !== "" && l.price != null) price = money(l.price, "\u0627\u0644\u0633\u0639\u0631");
    else price = prod.price_cents;
    const disc = l.discount === "" || l.discount == null ? 0 : money(l.discount, "\u0627\u0644\u062E\u0635\u0645");
    if (disc > qty * price) fail(`\u0627\u0644\u062E\u0635\u0645 \u0623\u0643\u0628\u0631 \u0645\u0646 \u0625\u062C\u0645\u0627\u0644\u064A \u0627\u0644\u0633\u0637\u0631 (${itemName(prod)})`);
    discountAllowed(user, cfg, disc, qty * price);
    need.set(prod.code_key, (need.get(prod.code_key) || 0) + qty);
    total += qty * price - disc;
    clean2.push({
      code: prod.code,
      key: prod.code_key,
      product_id: prod.product_id,
      qty,
      price,
      disc,
      cost: prod.cost_cents,
      name: itemName(prod)
    });
  }
  for (const [k, q] of need) {
    const have = pmap.get(k).available + (extraAvail && extraAvail.get(k) || 0);
    if (q > have && !(user.role === "owner" && p.force)) {
      fail(`\u0627\u0644\u0645\u062A\u0627\u062D \u0645\u0646 "${itemName(pmap.get(k))}" \u0647\u0648 ${have} \u0628\u0633`);
    }
  }
  const paid = cod ? total : p.paid === "" || p.paid == null ? total : money(p.paid, "\u0627\u0644\u0645\u0628\u0644\u063A \u0627\u0644\u0645\u062F\u0641\u0648\u0639");
  if (paid > total) fail("\u0627\u0644\u0645\u0628\u0644\u063A \u0627\u0644\u0645\u062F\u0641\u0648\u0639 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D");
  const isCredit = !cod && paid < total;
  if (!cod && !(isCredit && paid === 0) && !realMethod(lst, pm)) fail("\u0627\u062E\u062A\u0627\u0631 \u0637\u0631\u064A\u0642\u0629 \u0627\u0644\u062F\u0641\u0639");
  if (isCredit && paid === 0) pm = "";
  let name = txtStrict(normName(p.customerName), 80, "\u0627\u0633\u0645 \u0627\u0644\u0639\u0645\u064A\u0644");
  let phone = phoneDigits(p.phone);
  let phoneOk = phone.length >= 8;
  if (isCredit && !name) fail("\u0627\u0644\u0628\u064A\u0639 \u0627\u0644\u0622\u062C\u0644 \u0645\u062D\u062A\u0627\u062C \u0627\u0633\u0645 \u0627\u0644\u0639\u0645\u064A\u0644");
  if (isCredit && phone && !phoneOk) fail("\u0631\u0642\u0645 \u0627\u0644\u062A\u0644\u064A\u0641\u0648\u0646 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D (8 \u0623\u0631\u0642\u0627\u0645 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644). \u0635\u062D\u0651\u062D\u0647 \u0623\u0648 \u0633\u064A\u0628\u0647 \u0641\u0627\u0636\u064A \u0648\u062A\u0636\u064A\u0641\u0647 \u0628\u0639\u062F\u064A\u0646.");
  let onl = null;
  if (online) {
    const o = p.online || {};
    const addr = txtStrict(o.address, 200, "\u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u0637\u0644\u0628");
    if (!name || !phoneOk || !addr) fail("\u0627\u0644\u0623\u0648\u0646\u0644\u0627\u064A\u0646 \u0645\u062D\u062A\u0627\u062C \u0627\u0633\u0645 \u0627\u0644\u0639\u0645\u064A\u0644 \u0648\u0627\u0644\u062A\u0644\u064A\u0641\u0648\u0646 \u0648\u0627\u0644\u0639\u0646\u0648\u0627\u0646");
    if (!lst.ship.includes(String(o.company || ""))) fail("\u0627\u062E\u062A\u0627\u0631 \u0634\u0631\u0643\u0629 \u0627\u0644\u0634\u062D\u0646");
    const fee = moneyOr0(o.fee, "\u0623\u062C\u0631\u0629 \u0627\u0644\u0634\u062D\u0646");
    const cs = moneyOr0(o.custShip, "\u0634\u062D\u0646 \u0627\u0644\u0639\u0645\u064A\u0644");
    onl = { address: addr, company: String(o.company), fee, custShip: cs, note: txtStrict(p.note, 200, "\u0645\u0644\u0627\u062D\u0638\u0629 \u0627\u0644\u0637\u0644\u0628") };
  }
  if (isCredit && !phoneOk && p.sameAs) {
    const g = (await debtorGroups(ctx)).find((x) => x.key === String(p.sameAs));
    if (!g) fail("\u062D\u0633\u0627\u0628 \u0627\u0644\u0639\u0645\u064A\u0644 \u0627\u062A\u063A\u064A\u0651\u0631. \u0627\u0636\u063A\u0637 \u0631\u062C\u0648\u0639 \u0648\u062C\u0631\u0651\u0628 \u062A\u0627\u0646\u064A.");
    name = g.name;
    const sd = phoneDigits(g.phone);
    if (sd.length >= 8) {
      phone = sd;
      phoneOk = true;
    }
  }
  return { lines: clean2, total, paid, isCredit, cod, pm, channel, name, phone, phoneOk, online: onl };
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
    lines: c.lines.map((l) => ({ name: l.name, qty: l.qty, price: l.price, disc: l.disc }))
  };
}
async function submitSale(ctx, p) {
  const { db } = ctx;
  const c = await buildSale(ctx, p, null, null);
  const stmts = [
    // The counter and the invoice are written in one transaction, and the
    // number comes from the counter row itself: no read-then-write race.
    db.prepare("UPDATE counters SET last_invoice = last_invoice + 1 WHERE store_id = ?").bind(ctx.storeId),
    db.prepare(`INSERT INTO invoices (store_id, number, sold_on, created_at, channel, pay_method,
        customer_name, customer_phone, user_id, paid_cents, is_credit, is_online, status, note)
        SELECT ?, last_invoice, ?,?,?,?,?,?,?,?,?,?, 'open', ?
        FROM counters WHERE store_id = ? RETURNING number`).bind(
      ctx.storeId,
      ctx.today,
      ctx.iso,
      c.channel,
      c.isCredit ? CREDIT : c.pm,
      c.name,
      c.phone,
      ctx.user.id,
      c.paid,
      c.isCredit ? 1 : 0,
      c.online ? 1 : 0,
      "",
      ctx.storeId
    ),
    ...linesForNewInvoice(db, ctx.storeId, c.lines, ctx.today, ctx.iso)
  ];
  if (c.isCredit && c.paid > 0) {
    stmts.push(paymentForNewInvoice(db, ctx.storeId, {
      amount: c.paid,
      method: c.pm,
      note: "\u0645\u0642\u062F\u0645 \u0639\u0646\u062F \u0627\u0644\u0628\u064A\u0639",
      isDown: true,
      isReversal: false,
      today: ctx.today,
      iso: ctx.iso,
      userId: ctx.user.id
    }));
  }
  if (c.online) {
    stmts.push(db.prepare(`INSERT INTO online_orders (store_id, invoice_id, address, shipping_company,
        fee_cents, customer_ship_cents, cod_cents, status, status_on, note, created_at)
        SELECT ?, (SELECT MAX(id) FROM invoices WHERE store_id = ?), ?, ?, ?, ?, ?, 'new', ?, ?, ?`).bind(
      ctx.storeId,
      ctx.storeId,
      c.online.address,
      c.online.company,
      c.online.fee,
      c.online.custShip,
      c.cod ? c.total + c.online.custShip : 0,
      ctx.today,
      c.online.note,
      ctx.iso
    ));
  }
  const number = await peekNumber(db, ctx.storeId);
  const result = saleResult(number, c, ctx.today);
  const res = await ctx.write(stmts, {
    summary: `\u0628\u064A\u0639 \u0641\u0627\u062A\u0648\u0631\u0629 ${number} \u0625\u062C\u0645\u0627\u0644\u064A ${c.total}` + (c.isCredit ? ` (\u0622\u062C\u0644\u060C \u0645\u062A\u0628\u0642\u064A ${c.total - c.paid})` : "") + (c.online ? " (\u0623\u0648\u0646\u0644\u0627\u064A\u0646)" : ""),
    details: {
      invoice: number,
      total: c.total,
      paid: c.paid,
      credit: c.isCredit,
      method: c.pm,
      customer: c.name,
      lines: c.lines.map((l) => `${l.code}\xD7${l.qty}@${l.price}${l.disc ? "-" + l.disc : ""}`)
    },
    result
  });
  const actual = res[1] && res[1].results && res[1].results[0] ? res[1].results[0].number : number;
  if (actual !== number) {
    result.invoice = actual;
    await fixAudit(db, ctx, result, `\u0628\u064A\u0639 \u0641\u0627\u062A\u0648\u0631\u0629 ${actual} \u0625\u062C\u0645\u0627\u0644\u064A ${c.total}`);
  }
  return result;
}
async function fixAudit(db, ctx, result, summary) {
  if (!ctx.reqId) return;
  await db.prepare("UPDATE audit_log SET summary = ?, result = ? WHERE store_id = ? AND request_id = ?").bind(summary, JSON.stringify(result).slice(0, 45e3), ctx.storeId, ctx.reqId).run();
}
async function peekNumber(db, storeId) {
  const r = await db.prepare("SELECT last_invoice FROM counters WHERE store_id = ?").bind(storeId).first();
  return (r ? r.last_invoice : 0) + 1;
}
async function cancelPlan(ctx, inv, why, mode) {
  const { cfg, user } = ctx;
  if (inv.status !== "open") fail("\u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u062F\u064A \u0627\u062A\u0644\u063A\u062A \u0642\u0628\u0644 \u0643\u062F\u0647");
  const lines = (await invoiceLines(ctx, inv.id)).filter((l) => l.is_reversal === 0);
  if (!lines.length) fail("\u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u062F\u064A \u0645\u0634 \u0645\u0648\u062C\u0648\u062F\u0629");
  const age = daysBetween(inv.sold_on, ctx.today);
  if (user.role === "manager" && age > cfg.mgr_cancel_days) {
    fail(`\u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u062F\u064A \u0623\u0642\u062F\u0645 \u0645\u0646 ${cfg.mgr_cancel_days === 0 ? "\u0627\u0644\u0646\u0647\u0627\u0631\u062F\u0647" : cfg.mgr_cancel_days + " \u064A\u0648\u0645"}. \u0627\u0644\u0625\u0644\u063A\u0627\u0621 \u0648\u0627\u0644\u062A\u0639\u062F\u064A\u0644 \u0644\u0644\u0645\u0627\u0644\u0643.`);
  }
  if (user.role === "cashier" && inv.user_id !== user.id) fail("\u062A\u0642\u062F\u0631 \u062A\u062A\u0631\u0627\u062C\u0639 \u0639\u0646 \u0641\u0648\u0627\u062A\u064A\u0631\u0643 \u0625\u0646\u062A \u0628\u0633");
  const rets = await ctx.q1("SELECT COUNT(*) AS n FROM returns WHERE invoice_id = ?", inv.id);
  if (rets && rets.n > 0) fail("\u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0639\u0644\u064A\u0647\u0627 \u0645\u0631\u062A\u062C\u0639\u0627\u062A \u0648\u0645\u064A\u0646\u0641\u0639\u0634 \u062A\u062A\u0644\u063A\u064A \u0623\u0648 \u062A\u062A\u0639\u062F\u0651\u0644.");
  const pays = await paymentsFor(ctx, inv.id);
  if (pays.later.length) fail("\u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0639\u0644\u064A\u0647\u0627 \u062F\u0641\u0639\u0627\u062A \u0633\u062F\u0627\u062F. \u0633\u062C\u0651\u0644 \u0645\u0631\u062A\u062C\u0639 \u0628\u062F\u0644 \u0627\u0644\u0625\u0644\u063A\u0627\u0621.");
  const onl = await ctx.q1("SELECT * FROM online_orders WHERE invoice_id = ?", inv.id);
  if (onl && onl.status !== "new") fail("\u0627\u0644\u0637\u0644\u0628 \u0627\u0644\u0623\u0648\u0646\u0644\u0627\u064A\u0646 \u0627\u062A\u0634\u062D\u0646. \u0633\u062C\u0651\u0644 \u0645\u0631\u062A\u062C\u0639 \u0628\u062F\u0644 \u0627\u0644\u0625\u0644\u063A\u0627\u0621.");
  const b = await balance(ctx, inv.id);
  const down = pays.down.reduce((s, d) => s + d.amount_cents, 0);
  return {
    inv,
    lines,
    pays,
    online: onl,
    total: b.net_cents,
    down,
    isCredit: inv.is_credit === 1,
    refund: inv.is_credit === 1 ? down : b.net_cents,
    method: inv.is_credit === 1 ? pays.down[0] ? pays.down[0].method : "" : inv.pay_method || "",
    why,
    mode
  };
}
function cancelStmts(ctx, pl, statusWord, refText) {
  const { db } = ctx;
  const stmts = [];
  const revLines = pl.lines.map((l) => ({
    product_id: l.product_id,
    code: l.code_snapshot,
    qty: -l.qty,
    price: l.unit_price_cents,
    disc: -l.discount_cents,
    cost: l.unit_cost_cents,
    is_reversal: true
  }));
  stmts.push(...linesForInvoice(db, pl.inv.id, revLines, ctx.today, ctx.iso));
  stmts.push(db.prepare("UPDATE invoices SET status = ?, cancel_reason = ?, paid_cents = 0 WHERE id = ?").bind(statusWord, txt(refText, 200), pl.inv.id));
  for (const d of pl.pays.down) {
    stmts.push(paymentForInvoice(db, ctx.storeId, pl.inv.id, {
      amount: -d.amount_cents,
      method: d.method,
      note: `\u0639\u0643\u0633 \u0641\u0627\u062A\u0648\u0631\u0629 #${pl.inv.number}`,
      isDown: true,
      isReversal: true,
      today: ctx.today,
      iso: ctx.iso,
      userId: ctx.user.id
    }));
  }
  if (pl.online) {
    stmts.push(db.prepare(`UPDATE online_orders SET status = 'cancelled', status_on = ?
                           WHERE invoice_id = ? AND status = 'new'`).bind(ctx.today, pl.inv.id));
  }
  return stmts;
}
async function cancelInvoice(ctx, p) {
  const inv = await requireInvoice(ctx, numOr(p.invoice, NaN));
  const why = txt(p.reason, 150);
  if (why.length < 3) fail("\u0627\u0643\u062A\u0628 \u0633\u0628\u0628 \u0627\u0644\u0625\u0644\u063A\u0627\u0621");
  const pl = await cancelPlan(ctx, inv, why, "cancel");
  const stmts = cancelStmts(ctx, pl, "cancelled", `\u0625\u0644\u063A\u0627\u0621: ${why} (${ctx.user.name})`);
  const result = { invoice: inv.number, refund: pl.refund, refundMethod: pl.method, total: pl.total };
  await ctx.write(stmts, {
    summary: `\u0625\u0644\u063A\u0627\u0621 \u0641\u0627\u062A\u0648\u0631\u0629 ${inv.number} (${why})`,
    details: {
      invoice: inv.number,
      total: pl.total,
      refund: pl.refund,
      method: pl.method,
      by: ctx.user.name,
      lines: pl.lines.map((l) => `${l.code_snapshot}\xD7${l.qty}@${l.unit_price_cents}`)
    },
    result
  });
  return result;
}
async function undoLast(ctx, p) {
  const why = txt(p && p.reason, 150);
  if (why.length < 3) fail("\u0627\u0643\u062A\u0628 \u0633\u0628\u0628 \u0627\u0644\u062A\u0631\u0627\u062C\u0639");
  const inv = await ctx.q1(
    `SELECT * FROM invoices WHERE store_id = ? AND user_id = ? AND status = 'open'
     ORDER BY id DESC LIMIT 1`,
    ctx.storeId,
    ctx.user.id
  );
  if (!inv) fail("\u0645\u0641\u064A\u0634 \u0641\u0627\u062A\u0648\u0631\u0629 \u062A\u062A\u0631\u0627\u062C\u0639 \u0639\u0646\u0647\u0627");
  const ageMin = (ctx.now.getTime() - Date.parse(inv.created_at)) / 6e4;
  if (ageMin > ctx.cfg.undo_minutes) {
    fail(`\u0639\u062F\u0651\u062A \u0645\u062F\u0629 \u0627\u0644\u062A\u0631\u0627\u062C\u0639 (${ctx.cfg.undo_minutes} \u062F\u0642\u064A\u0642\u0629). \u0627\u0637\u0644\u0628 \u0645\u0646 \u0627\u0644\u0645\u062F\u064A\u0631 \u0623\u0648 \u0627\u0644\u0645\u0627\u0644\u0643.`);
  }
  const pl = await cancelPlan(ctx, inv, why, "undo");
  const stmts = cancelStmts(ctx, pl, "cancelled", `\u0625\u0644\u063A\u0627\u0621: ${why} (${ctx.user.name})`);
  const result = { invoice: inv.number, refund: pl.refund, refundMethod: pl.method, total: pl.total };
  await ctx.write(stmts, {
    summary: `\u062A\u0631\u0627\u062C\u0639 \u0639\u0646 \u0641\u0627\u062A\u0648\u0631\u0629 ${inv.number} (${why})`,
    details: { invoice: inv.number, total: pl.total, refund: pl.refund, by: ctx.user.name },
    result
  });
  return result;
}
async function editInvoice(ctx, p) {
  const { db, user } = ctx;
  const inv = await requireInvoice(ctx, numOr(p.invoice, NaN));
  const why = txt(p.reason, 150) || "\u062A\u0639\u062F\u064A\u0644 \u0641\u0627\u062A\u0648\u0631\u0629";
  const pl = await cancelPlan(ctx, inv, why, "edit");
  const oldQty = /* @__PURE__ */ new Map();
  const oldPrice = /* @__PURE__ */ new Map();
  for (const l of pl.lines) {
    const k = codeKey(l.code_snapshot);
    oldQty.set(k, (oldQty.get(k) || 0) + l.qty);
    oldPrice.set(k, l.unit_price_cents);
  }
  let onlineInfo = null;
  let cod = false;
  if (pl.online) {
    cod = pl.online.cod_cents > 0;
    onlineInfo = {
      address: pl.online.address,
      company: pl.online.shipping_company,
      fee: pl.online.fee_cents,
      custShip: pl.online.customer_ship_cents
    };
  }
  const c = await buildSale(ctx, {
    lines: p.lines,
    force: p.force,
    channel: inv.channel,
    customerName: inv.customer_name,
    phone: inv.customer_phone,
    payMethod: inv.is_credit === 1 ? pl.method || "" : inv.pay_method || "",
    online: onlineInfo,
    cod,
    note: "",
    paid: inv.is_credit === 1 ? pl.down : ""
  }, oldQty, {
    price: (prod, l) => {
      const k = prod.code_key;
      if (l.price === "" || l.price == null) {
        return oldPrice.has(k) ? oldPrice.get(k) : prod.price_cents;
      }
      const np = money(l.price, "\u0627\u0644\u0633\u0639\u0631");
      if (user.role !== "owner" && np !== prod.price_cents && np !== oldPrice.get(k)) fail("\u062A\u063A\u064A\u064A\u0631 \u0627\u0644\u0633\u0639\u0631 \u0644\u0644\u0645\u0627\u0644\u0643 \u0628\u0633");
      return np;
    }
  });
  if (pl.isCredit && c.total < pl.down) {
    fail(`\u0627\u0644\u0625\u062C\u0645\u0627\u0644\u064A \u0627\u0644\u062C\u062F\u064A\u062F (${c.total}) \u0623\u0642\u0644 \u0645\u0646 \u0627\u0644\u0645\u0642\u062F\u0645 \u0627\u0644\u0645\u062F\u0641\u0648\u0639 (${pl.down}). \u0627\u0633\u062A\u062E\u062F\u0645 \u0627\u0644\u0625\u0644\u063A\u0627\u0621 \u0623\u0648 \u0627\u0644\u0645\u0631\u062A\u062C\u0639.`);
  }
  const stmts = [
    db.prepare("UPDATE counters SET last_invoice = last_invoice + 1 WHERE store_id = ?").bind(ctx.storeId),
    db.prepare(`INSERT INTO invoices (store_id, number, sold_on, created_at, channel, pay_method,
        customer_name, customer_phone, user_id, paid_cents, is_credit, is_online, status, replaces_id, note)
        SELECT ?, last_invoice, ?,?,?,?,?,?,?,?,?,?, 'open', ?, ?
        FROM counters WHERE store_id = ? RETURNING number`).bind(
      ctx.storeId,
      ctx.today,
      ctx.iso,
      c.channel,
      c.isCredit ? CREDIT : c.pm,
      c.name,
      c.phone,
      ctx.user.id,
      c.paid,
      c.isCredit ? 1 : 0,
      c.online ? 1 : 0,
      inv.id,
      `\u0628\u062F\u064A\u0644\u0629 \u0639\u0646 \u0641\u0627\u062A\u0648\u0631\u0629 #${inv.number} (${ctx.user.name})`,
      ctx.storeId
    ),
    ...linesForNewInvoice(db, ctx.storeId, c.lines, ctx.today, ctx.iso)
  ];
  if (c.isCredit && c.paid > 0) {
    stmts.push(paymentForNewInvoice(db, ctx.storeId, {
      amount: c.paid,
      method: c.pm,
      note: "\u0645\u0642\u062F\u0645 \u0639\u0646\u062F \u0627\u0644\u0628\u064A\u0639",
      isDown: true,
      isReversal: false,
      today: ctx.today,
      iso: ctx.iso,
      userId: ctx.user.id
    }));
  }
  if (c.online) {
    stmts.push(db.prepare(`INSERT INTO online_orders (store_id, invoice_id, address, shipping_company,
        fee_cents, customer_ship_cents, cod_cents, status, status_on, note, created_at)
        SELECT ?, (SELECT MAX(id) FROM invoices WHERE store_id = ?), ?, ?, ?, ?, ?, 'new', ?, ?, ?`).bind(
      ctx.storeId,
      ctx.storeId,
      c.online.address,
      c.online.company,
      c.online.fee,
      c.online.custShip,
      c.cod ? c.total + c.online.custShip : 0,
      ctx.today,
      c.online.note,
      ctx.iso
    ));
  }
  stmts.push(...cancelStmts(ctx, pl, "replaced", `\u0627\u0633\u062A\u064F\u0628\u062F\u0644\u062A \u0628\u0641\u0627\u062A\u0648\u0631\u0629 \u062C\u062F\u064A\u062F\u0629 (${ctx.user.name}): ${why}`));
  stmts.push(db.prepare(`UPDATE invoices SET replaced_by_id =
      (SELECT MAX(id) FROM invoices WHERE store_id = ?) WHERE id = ?`).bind(ctx.storeId, inv.id));
  const newNo = await peekNumber(db, ctx.storeId);
  const result = Object.assign(saleResult(newNo, c, ctx.today), { oldInvoice: inv.number, replacedBy: newNo });
  const res = await ctx.write(stmts, {
    summary: `\u062A\u0639\u062F\u064A\u0644 \u0641\u0627\u062A\u0648\u0631\u0629 ${inv.number} \u2190 \u0641\u0627\u062A\u0648\u0631\u0629 \u062C\u062F\u064A\u062F\u0629 ${newNo}`,
    details: {
      old: inv.number,
      new: newNo,
      why,
      oldTotal: pl.total,
      newTotal: c.total,
      by: ctx.user.name,
      before: pl.lines.map((l) => `${l.code_snapshot}\xD7${l.qty}@${l.unit_price_cents}`),
      after: c.lines.map((l) => `${l.code}\xD7${l.qty}@${l.price}`)
    },
    result
  });
  const actual = res[1] && res[1].results && res[1].results[0] ? res[1].results[0].number : newNo;
  if (actual !== newNo) {
    result.invoice = actual;
    result.replacedBy = actual;
    await fixAudit(db, ctx, result, `\u062A\u0639\u062F\u064A\u0644 \u0641\u0627\u062A\u0648\u0631\u0629 ${inv.number} \u2190 \u0641\u0627\u062A\u0648\u0631\u0629 \u062C\u062F\u064A\u062F\u0629 ${actual}`);
  }
  return result;
}
async function lookupInvoice(ctx, p) {
  const { user, cfg } = ctx;
  const number = numOr(p.invoice, NaN);
  if (!Number.isFinite(number)) fail("\u0627\u0643\u062A\u0628 \u0631\u0642\u0645 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629");
  if (p.forReturn && user.role === "cashier" && cfg.cashier_return !== 1) fail("\u0627\u0644\u0645\u0631\u062A\u062C\u0639\u0627\u062A \u0645\u0634 \u0645\u0641\u0639\u0651\u0644\u0629 \u0644\u0644\u0643\u0627\u0634\u064A\u0631");
  const inv = await invoiceByNumber(ctx, number);
  if (!inv) fail("\u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u062F\u064A \u0645\u0634 \u0645\u0648\u062C\u0648\u062F\u0629");
  if (user.role === "cashier" && inv.user_id !== user.id && daysBetween(inv.sold_on, ctx.today) > cfg.cashier_search_days) {
    fail(`\u0645\u0634 \u0645\u0633\u0645\u0648\u062D\u0644\u0643 \u062A\u0634\u0648\u0641 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u062F\u064A (\u0623\u0642\u062F\u0645 \u0645\u0646 ${cfg.cashier_search_days} \u064A\u0648\u0645)`);
  }
  const rows = (await invoiceLines(ctx, inv.id)).filter((l) => l.is_reversal === 0).map((l) => ({
    code: l.code_snapshot,
    name: itemName(l),
    qty: l.qty,
    price: l.unit_price_cents,
    discount: l.discount_cents
  }));
  const b = await balance(ctx, inv.id);
  const state = inv.status === "cancelled" ? "\u0645\u0644\u063A\u0627\u0629" : inv.status === "replaced" ? "\u0645\u0633\u062A\u0628\u062F\u0644\u0629" : "";
  return {
    invoice: inv.number,
    lines: await lineSummary(ctx, inv.id),
    rows,
    total: b.net_cents,
    date: inv.sold_on,
    channel: inv.channel,
    debt: inv.is_credit === 1 ? { paid: b.paid_cents, remaining: b.remaining } : null,
    payMethod: inv.pay_method || "",
    name: normName(inv.customer_name || ""),
    phone: user.role === "cashier" ? maskPhone(inv.customer_phone || "") : String(inv.customer_phone || ""),
    by: (await ctx.q1("SELECT name FROM users WHERE id = ?", inv.user_id))?.name || "",
    state,
    cancelled: !!state
  };
}
async function findInvoices(ctx, p) {
  const { user, cfg } = ctx;
  const q = String(p.query || "").trim().toLowerCase();
  if (q.length < 1) fail("\u0627\u0643\u062A\u0628 \u0631\u0642\u0645 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0623\u0648 \u0627\u0633\u0645 \u0627\u0644\u0639\u0645\u064A\u0644 \u0623\u0648 \u062A\u0644\u064A\u0641\u0648\u0646\u0647");
  if (user.role === "cashier" && q.length < 2 && !/^\d+$/.test(q)) fail("\u0627\u0643\u062A\u0628 \u062D\u0631\u0641\u064A\u0646 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644");
  const byNumber = /^[1-9]\d{0,5}$/.test(q);
  const byPhone = !byNumber && /^\d+$/.test(q);
  const like = "%" + q + "%";
  const params = [ctx.storeId];
  let where;
  if (byNumber) {
    where = "number = ?";
    params.push(Number(q));
  } else if (byPhone) {
    where = "customer_phone LIKE ?";
    params.push("%" + digitsOnly(q) + "%");
  } else {
    where = "LOWER(customer_name) LIKE ?";
    params.push(like);
  }
  if (user.role === "cashier") {
    where += " AND (user_id = ? OR sold_on >= ?)";
    params.push(user.id, addDays(ctx.today, -cfg.cashier_search_days));
  }
  const rows = await ctx.q(
    `SELECT * FROM v_invoice_balance WHERE store_id = ? AND ${where}
     ORDER BY number DESC LIMIT 31`,
    ...params
  );
  const more = rows.length > 30;
  const list = rows.slice(0, 30);
  const ids = list.map((r) => r.invoice_id);
  const items = [];
  if (ids.length) {
    const lines = await ctx.q(
      `SELECT il.invoice_id, p.model, p.color, p.size, SUM(il.qty) AS qty,
              SUM(il.qty * il.unit_price_cents - il.discount_cents) AS amount
       FROM invoice_lines il JOIN products p ON p.id = il.product_id
       WHERE il.invoice_id IN (${ids.map(() => "?").join(",")}) AND il.is_reversal = 0
       GROUP BY il.invoice_id, p.id`,
      ...ids
    );
    const byInv = /* @__PURE__ */ new Map();
    for (const l of lines) {
      if (!byInv.has(l.invoice_id)) byInv.set(l.invoice_id, []);
      byInv.get(l.invoice_id).push({ name: itemName(l), qty: l.qty, amount: l.amount });
    }
    for (const r of list) {
      const it = {
        invoice: r.number,
        date: r.sold_on,
        channel: "",
        payMethod: r.pay_method || "",
        name: normName(r.customer_name || ""),
        phone: user.role === "cashier" ? maskPhone(r.customer_phone || "") : String(r.customer_phone || ""),
        by: (await ctx.q1("SELECT name FROM users WHERE id = ?", r.user_id))?.name || "",
        items: byInv.get(r.invoice_id) || [],
        total: r.net_cents,
        state: r.status === "cancelled" ? "\u0645\u0644\u063A\u0627\u0629" : r.status === "replaced" ? "\u0645\u0633\u062A\u0628\u062F\u0644\u0629" : ""
      };
      if (r.is_credit === 1) {
        it.credit = true;
        it.paid = r.paid_cents;
        it.remaining = r.remaining;
      }
      items.push(it);
    }
    const chans = await ctx.q(
      `SELECT id, channel FROM invoices WHERE id IN (${ids.map(() => "?").join(",")})`,
      ...ids
    );
    const cm = new Map(chans.map((c) => [c.id, c.channel]));
    for (let i = 0; i < items.length; i++) items[i].channel = cm.get(list[i].invoice_id) || "";
  }
  return { items, more };
}
async function addInvoicePhone(ctx, p) {
  const { db } = ctx;
  const inv = await requireInvoice(ctx, numOr(p.invoice, NaN));
  const phone = phoneDigits(p.phone);
  if (phone.length < 8) fail("\u0631\u0642\u0645 \u0627\u0644\u062A\u0644\u064A\u0641\u0648\u0646 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D (8 \u0623\u0631\u0642\u0627\u0645 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644)");
  if (phoneDigits(inv.customer_phone || "").length >= 8) fail("\u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u062F\u064A \u0644\u064A\u0647\u0627 \u0631\u0642\u0645 \u062A\u0644\u064A\u0641\u0648\u0646 \u0628\u0627\u0644\u0641\u0639\u0644");
  let targets = [inv];
  if (p.all) {
    const g = (await debtorGroups(ctx)).find((x) => x.invoices.some((v) => v.invoice === inv.number));
    if (g) {
      const nums = g.invoices.map((v) => v.invoice);
      targets = await ctx.q(
        `SELECT * FROM invoices WHERE store_id = ? AND number IN (${nums.map(() => "?").join(",")})
         AND COALESCE(LENGTH(customer_phone), 0) < 8`,
        ctx.storeId,
        ...nums
      );
      if (!targets.some((t) => t.id === inv.id)) targets.push(inv);
    }
  }
  const stmts = targets.map((t) => db.prepare("UPDATE invoices SET customer_phone = ? WHERE id = ?").bind(phone, t.id));
  const result = { invoice: inv.number, phone, rows: targets.length, invoices: targets.length };
  await ctx.write(stmts, {
    summary: `\u0625\u0636\u0627\u0641\u0629 \u062A\u0644\u064A\u0641\u0648\u0646 \u0644\u0641\u0627\u062A\u0648\u0631\u0629 ${inv.number}`,
    details: { invoice: inv.number, invoices: targets.map((t) => t.number), phone: maskPhone(phone) },
    result
  });
  return result;
}
var salesOps = {
  submitSale,
  cancelInvoice,
  undoLast,
  editInvoice,
  lookupInvoice,
  findInvoices,
  addInvoicePhone
};

// src/ops-money.js
async function listDebtors(ctx, p) {
  let g = await debtorGroups(ctx);
  const q = String(p && p.query || "").trim().toLowerCase();
  if (ctx.user.role === "cashier") {
    if (q.length < 3) return { customers: [], total: null, needQuery: true };
    g = g.filter((x) => x.name.toLowerCase().includes(q) || String(x.phone).includes(q)).slice(0, 10).map((x) => ({ ...x, phone: maskPhone(x.phone) }));
    return { customers: g, total: null };
  }
  const total = g.reduce((s, x) => s + x.total, 0);
  return { customers: g, total };
}
async function matchCustomer(ctx, p) {
  const name = txt(normName(p.name), 80);
  const nk = nameKey(name);
  if (!nk) return { matches: [], suggest: name };
  const groups = await debtorGroups(ctx);
  const matches = groups.filter((g) => nameKey(g.name) === nk).map((g) => {
    const last = g.invoices.length ? g.invoices[g.invoices.length - 1] : null;
    return {
      key: g.key,
      name: g.name,
      phone: maskPhone(g.phone),
      hasPhone: phoneDigits(g.phone).length >= 8,
      total: g.total,
      invoices: g.invoices.length,
      lastInvoice: last ? last.invoice : "",
      lastDate: last ? last.date : ""
    };
  });
  const used = new Set((await ctx.q("SELECT DISTINCT customer_name FROM invoices WHERE store_id = ?", ctx.storeId)).map((r) => nameKey(r.customer_name || "")));
  let n = 2;
  while (used.has(nameKey(`${name} (${n})`))) n++;
  return { matches, suggest: `${name} (${n})` };
}
async function payCustomer(ctx, p) {
  const lst = await loadLists(ctx);
  const method = String(p.method || "");
  const amount = money(p.amount);
  if (!realMethod(lst, method)) fail("\u0627\u062E\u062A\u0627\u0631 \u0637\u0631\u064A\u0642\u0629 \u0627\u0644\u062F\u0641\u0639");
  if (!(amount > 0)) fail("\u0627\u0643\u062A\u0628 \u0645\u0628\u0644\u063A \u0623\u0643\u0628\u0631 \u0645\u0646 \u0635\u0641\u0631");
  const g = (await debtorGroups(ctx)).find((x) => x.key === String(p.key || ""));
  if (!g) fail("\u0627\u0644\u0639\u0645\u064A\u0644 \u062F\u0647 \u0645\u0641\u064A\u0634 \u0639\u0644\u064A\u0647 \u0628\u0627\u0642\u064A");
  if (amount > g.total) fail(`\u0627\u0644\u0645\u0628\u0644\u063A \u0623\u0643\u0628\u0631 \u0645\u0646 \u0625\u062C\u0645\u0627\u0644\u064A \u062D\u0633\u0627\u0628\u0647 (${g.total})`);
  const note = txt(p.note, 150) || "\u062F\u0641\u0639\u0629 \u0639\u0644\u0649 \u0627\u0644\u062D\u0633\u0627\u0628";
  let left = amount;
  const alloc = [];
  const stmts = [];
  for (const inv of g.invoices) {
    if (left <= 0) break;
    const take = Math.min(inv.remaining, left);
    if (take <= 0) continue;
    left -= take;
    stmts.push(paymentForInvoice(ctx.db, ctx.storeId, inv.invoice_id, {
      amount: take,
      method,
      note,
      isDown: false,
      isReversal: false,
      today: ctx.today,
      iso: ctx.iso,
      userId: ctx.user.id
    }));
    alloc.push({ invoice: inv.invoice, paid: take, remaining: inv.remaining - take });
  }
  const result = { allocations: alloc, remaining: g.total - amount, name: g.name };
  await ctx.write(stmts, {
    summary: `\u062F\u0641\u0639\u0629 \u0639\u0644\u0649 \u0627\u0644\u062D\u0633\u0627\u0628 ${g.name} \u0645\u0628\u0644\u063A ${amount}`,
    details: { customer: g.name, amount, method, alloc },
    result
  });
  return result;
}
async function addPayment(ctx, p) {
  const lst = await loadLists(ctx);
  const amount = money(p.amount);
  const method = String(p.method || "");
  if (!realMethod(lst, method)) fail("\u0627\u062E\u062A\u0627\u0631 \u0637\u0631\u064A\u0642\u0629 \u0627\u0644\u062F\u0641\u0639");
  if (!(amount > 0)) fail("\u0627\u0643\u062A\u0628 \u0645\u0628\u0644\u063A \u0623\u0643\u0628\u0631 \u0645\u0646 \u0635\u0641\u0631");
  const inv = await invoiceByNumber(ctx, numOr(p.invoice, NaN));
  if (!inv) fail("\u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u062F\u064A \u0645\u0634 \u0645\u0633\u062C\u0644\u0629 \u0641\u064A \u0627\u0644\u062F\u064A\u0648\u0646");
  const b = await balance(ctx, inv.id);
  if (!b || b.remaining <= 0) fail("\u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u062F\u064A \u0645\u0641\u064A\u0634 \u0639\u0644\u064A\u0647\u0627 \u0628\u0627\u0642\u064A");
  if (amount > b.remaining) fail(`\u0627\u0644\u0645\u0628\u0644\u063A \u0623\u0643\u0628\u0631 \u0645\u0646 \u0627\u0644\u0645\u062A\u0628\u0642\u064A (${b.remaining})`);
  const result = { remaining: b.remaining - amount };
  await ctx.write([paymentForInvoice(ctx.db, ctx.storeId, inv.id, {
    amount,
    method,
    note: txt(p.note, 150),
    isDown: false,
    isReversal: false,
    today: ctx.today,
    iso: ctx.iso,
    userId: ctx.user.id
  })], {
    summary: `\u062F\u0641\u0639\u0629 \u0639\u0645\u064A\u0644 \u0641\u0627\u062A\u0648\u0631\u0629 ${inv.number} \u0645\u0628\u0644\u063A ${amount}`,
    details: { invoice: inv.number, amount, method },
    result
  });
  return result;
}
async function submitReturn(ctx, p) {
  const { db, user, cfg } = ctx;
  const lst = await loadLists(ctx);
  if (user.role === "cashier" && cfg.cashier_return !== 1) fail("\u0627\u0644\u0645\u0631\u062A\u062C\u0639\u0627\u062A \u0645\u0634 \u0645\u0641\u0639\u0651\u0644\u0629 \u0644\u0644\u0643\u0627\u0634\u064A\u0631");
  const type = String(p.type || "");
  const reason = String(p.reason || "");
  if (!lst.returnTypes.includes(type)) fail("\u0627\u062E\u062A\u0627\u0631 \u0646\u0648\u0639 \u0627\u0644\u0645\u0631\u062A\u062C\u0639");
  if (!lst.reasons.includes(reason)) fail("\u0627\u062E\u062A\u0627\u0631 \u0633\u0628\u0628 \u0627\u0644\u0645\u0631\u062A\u062C\u0639");
  const inv = await requireInvoice(ctx, numOr(p.invoice, NaN));
  if (inv.status !== "open") fail("\u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u062F\u064A \u0645\u0644\u063A\u0627\u0629 \u0648\u0645\u064A\u0646\u0641\u0639\u0634 \u0644\u064A\u0647\u0627 \u0645\u0631\u062A\u062C\u0639");
  if (user.role === "cashier" && daysBetween(inv.sold_on, ctx.today) > cfg.cashier_return_days) {
    fail(`\u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0623\u0642\u062F\u0645 \u0645\u0646 ${cfg.cashier_return_days} \u064A\u0648\u0645. \u0627\u0644\u0645\u0631\u062A\u062C\u0639 \u0644\u0644\u0645\u062F\u064A\u0631 \u0623\u0648 \u0627\u0644\u0645\u0627\u0644\u0643.`);
  }
  const summary = await lineSummary(ctx, inv.id);
  const byCode = new Map(summary.map((l) => [codeKey(l.code), l]));
  const wanted = /* @__PURE__ */ new Map();
  for (const it of Array.isArray(p.items) ? p.items : []) {
    const qty = Number(asciiDigits(it.qty));
    if (!(qty > 0)) continue;
    const key = codeKey(it.code);
    const prev = wanted.get(key);
    wanted.set(key, { code: it.code, qty: (prev ? prev.qty : 0) + qty, toStock: !!(it.toStock || prev && prev.toStock) });
  }
  if (!wanted.size) fail("\u0627\u062E\u062A\u0627\u0631 \u0643\u0645\u064A\u0629 \u0645\u0631\u062A\u062C\u0639 \u0644\u0635\u0646\u0641 \u0648\u0627\u062D\u062F \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644");
  const rows = [];
  let value = 0;
  for (const [key, it] of wanted) {
    const l = byCode.get(key);
    if (!l) fail("\u0627\u0644\u0635\u0646\u0641 \u062F\u0647 \u0645\u0634 \u0641\u064A \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629");
    if (!Number.isInteger(it.qty) || it.qty > l.left) {
      fail(`\u0643\u0645\u064A\u0629 \u0627\u0644\u0645\u0631\u062A\u062C\u0639 \u0645\u0646 "${l.name}" \u0623\u0643\u0628\u0631 \u0645\u0646 \u0627\u0644\u0645\u062A\u0627\u062D (${l.left})`);
    }
    const v = it.qty * l.unit;
    value += v;
    const decision = it.toStock ? user.role === "cashier" ? "pending" : "restock" : "damaged";
    rows.push({ code: l.code, name: l.name, qty: it.qty, unit: l.unit, value: v, decision });
  }
  if (user.role === "cashier") {
    if (value > cfg.cashier_return_cap_cents) {
      fail(`\u0642\u064A\u0645\u0629 \u0627\u0644\u0645\u0631\u062A\u062C\u0639 (${value}) \u0623\u0643\u0628\u0631 \u0645\u0646 \u062D\u062F \u0627\u0644\u0643\u0627\u0634\u064A\u0631 (${cfg.cashier_return_cap_cents}). \u0627\u0637\u0644\u0628 \u0645\u0646 \u0627\u0644\u0645\u062F\u064A\u0631 \u0623\u0648 \u0627\u0644\u0645\u0627\u0644\u0643.`);
    }
    const day = await ctx.q1(
      `SELECT COALESCE(SUM(value_cents), 0) AS v FROM returns
       WHERE store_id = ? AND user_id = ? AND occurred_on = ?`,
      ctx.storeId,
      user.id,
      ctx.today
    );
    if (day.v + value > cfg.cashier_return_daily_cap_cents) {
      fail(`\u0625\u062C\u0645\u0627\u0644\u064A \u0645\u0631\u062A\u062C\u0639\u0627\u062A\u0643 \u0627\u0644\u0646\u0647\u0627\u0631\u062F\u0647 \u0647\u064A\u0639\u062F\u0651\u064A \u0627\u0644\u062D\u062F \u0627\u0644\u064A\u0648\u0645\u064A (${cfg.cashier_return_daily_cap_cents}). \u0627\u0637\u0644\u0628 \u0645\u0646 \u0627\u0644\u0645\u062F\u064A\u0631 \u0623\u0648 \u0627\u0644\u0645\u0627\u0644\u0643.`);
    }
  }
  const b = await balance(ctx, inv.id);
  const debtCut = Math.min(value, Math.max(0, b.remaining));
  let available = value - debtCut;
  const onl = await ctx.q1("SELECT * FROM online_orders WHERE invoice_id = ?", inv.id);
  let uncollected = false;
  if (onl && onl.cod_cents > 0 && onl.status !== "delivered") {
    available = 0;
    uncollected = true;
  }
  let exchange = null;
  let exSale = null;
  let exNo = 0;
  let covered = 0;
  let cashTaken = 0;
  let refund = available;
  const newLines = Array.isArray(p.newLines) ? p.newLines.filter((l) => Number(asciiDigits(l.qty)) > 0) : [];
  if (type === "\u0627\u0633\u062A\u0628\u062F\u0627\u0644" && newLines.length) {
    exSale = await buildSale(ctx, {
      lines: newLines,
      channel: inv.channel,
      payMethod: ctx.cashName,
      customerName: inv.customer_name,
      phone: inv.customer_phone,
      paid: "",
      online: null
    }, null, null);
    covered = Math.min(available, exSale.total);
    cashTaken = Math.max(0, exSale.total - available);
    refund = Math.max(0, available - exSale.total);
  }
  const method = refund > 0 ? String(p.refundMethod || ctx.cashName) : "";
  if (refund > 0 && !realMethod(lst, method)) fail("\u0627\u062E\u062A\u0627\u0631 \u0637\u0631\u064A\u0642\u0629 \u0631\u062F \u0627\u0644\u0641\u0644\u0648\u0633");
  const stmts = [];
  if (exSale) {
    exNo = (await ctx.q1("SELECT last_invoice AS n FROM counters WHERE store_id = ?", ctx.storeId)).n + 1;
    stmts.push(db.prepare("UPDATE counters SET last_invoice = last_invoice + 1 WHERE store_id = ?").bind(ctx.storeId));
    stmts.push(db.prepare(`INSERT INTO invoices (store_id, number, sold_on, created_at, channel, pay_method,
        customer_name, customer_phone, user_id, paid_cents, exchange_credit_cents, is_credit, is_online,
        status, note)
        SELECT ?, last_invoice, ?,?,?,?,?,?,?,?,?,0,0,'open',? FROM counters WHERE store_id = ?`).bind(
      ctx.storeId,
      ctx.today,
      ctx.iso,
      exSale.channel,
      ctx.cashName,
      exSale.name,
      exSale.phone,
      user.id,
      cashTaken,
      covered,
      `\u0627\u0633\u062A\u0628\u062F\u0627\u0644 \u0639\u0646 \u0641\u0627\u062A\u0648\u0631\u0629 #${inv.number} (${user.name})`,
      ctx.storeId
    ));
  }
  const maxRet = await ctx.q1("SELECT COALESCE(MAX(id), 0) AS m FROM returns");
  const retId = (maxRet ? maxRet.m : 0) + 1;
  stmts.push(db.prepare(`INSERT INTO returns (id, invoice_id, store_id, occurred_on, created_at, type, reason,
      user_id, note, value_cents, cash_refund_cents, refund_method, exchange_invoice_id)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,
        (SELECT id FROM invoices WHERE store_id = ? AND number = ?))`).bind(
    retId,
    inv.id,
    ctx.storeId,
    ctx.today,
    ctx.iso,
    type,
    reason,
    user.id,
    txt(p.note, 150),
    value,
    refund,
    method || null,
    ctx.storeId,
    exNo || -1
  ));
  stmts.push(...rows.map((r) => db.prepare(
    `INSERT INTO return_lines (return_id, product_id, qty, unit_value_cents, cash_part_cents, stock_decision)
     SELECT ?, id, ?,?,?,? FROM products WHERE store_id = ? AND code_key = ?`
  ).bind(retId, r.qty, r.unit, 0, r.decision, ctx.storeId, codeKey(r.code))));
  if (exSale) stmts.push(...linesForNewInvoice(db, ctx.storeId, exSale.lines, ctx.today, ctx.iso));
  const result = {
    value,
    count: rows.length,
    refund,
    refundMethod: method,
    uncollected,
    pendingRestock: rows.filter((r) => r.decision === "pending").length
  };
  if (exSale) {
    exchange = {
      invoice: exNo,
      total: exSale.total,
      cashTaken,
      refund,
      due: Math.max(0, exSale.total - available),
      covered
    };
    result.exchange = exchange;
  }
  await ctx.write(stmts, {
    summary: `\u0645\u0631\u062A\u062C\u0639 \u0641\u0627\u062A\u0648\u0631\u0629 ${inv.number} \u0642\u064A\u0645\u0629 ${value}${refund ? ` (\u0645\u0631\u062F\u0648\u062F \u0646\u0642\u062F\u064B\u0627 ${refund})` : ""}` + (exSale ? ` + \u0627\u0633\u062A\u0628\u062F\u0627\u0644 \u0628\u0641\u0627\u062A\u0648\u0631\u0629 ${exNo} (${exSale.total})` : ""),
    details: {
      invoice: inv.number,
      value,
      refund,
      method,
      type,
      reason,
      items: rows.map((r) => `${r.code}\xD7${r.qty} (${r.decision})`),
      exchange
    },
    result
  });
  return result;
}
async function restockReturn(ctx, p) {
  const inv = await requireInvoice(ctx, numOr(p.invoice, NaN));
  const key = codeKey(p.code);
  const dec = String(p.decision || "");
  if (!key) fail("\u0631\u0642\u0645 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0648\u0627\u0644\u0643\u0648\u062F \u0645\u0637\u0644\u0648\u0628\u064A\u0646");
  if (dec !== "restock" && dec !== "damaged") fail("\u0627\u0644\u0642\u0631\u0627\u0631 \u0644\u0627\u0632\u0645 \u064A\u0643\u0648\u0646 \u0631\u062C\u0648\u0639 \u0644\u0644\u0645\u062E\u0632\u0648\u0646 \u0623\u0648 \u062A\u0627\u0644\u0641");
  const pending = await ctx.q(
    `SELECT rl.id, rl.qty FROM return_lines rl JOIN returns r ON r.id = rl.return_id
     JOIN products p ON p.id = rl.product_id
     WHERE r.invoice_id = ? AND p.code_key = ? AND rl.stock_decision = 'pending'`,
    inv.id,
    key
  );
  if (!pending.length) fail("\u0645\u0641\u064A\u0634 \u0645\u0631\u062A\u062C\u0639 \u0645\u0639\u0644\u0651\u0642 \u0644\u0644\u0635\u0646\u0641 \u062F\u0647 \u0641\u064A \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u062F\u064A");
  const qty = pending.reduce((s, r) => s + r.qty, 0);
  const result = { count: pending.length, qty, decision: dec };
  await ctx.write(pending.map((r) => ctx.db.prepare("UPDATE return_lines SET stock_decision = ? WHERE id = ?").bind(dec, r.id)), {
    summary: `\u0642\u0631\u0627\u0631 \u0645\u0631\u062A\u062C\u0639 \u0641\u0627\u062A\u0648\u0631\u0629 ${inv.number} (${key}) \xD7 ${qty}: ${dec === "restock" ? "\u0631\u062C\u0639 \u0644\u0644\u0645\u062E\u0632\u0648\u0646" : "\u062A\u0627\u0644\u0641"}`,
    details: { invoice: inv.number, code: key, decision: dec, qty },
    result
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
     ORDER BY r.id DESC LIMIT 200`,
    ctx.storeId
  );
  return {
    items: rows.map((r) => ({
      invoice: r.invoice,
      code: r.code,
      name: itemName(r),
      qty: r.qty,
      by: r.by || "",
      date: r.date,
      reason: r.reason || ""
    }))
  };
}
async function listSuppliers(ctx) {
  const rows = await ctx.q(
    `SELECT s.id, s.name, s.phone,
       COALESCE((SELECT SUM(total_cents) FROM purchases WHERE supplier_id = s.id), 0) AS purchases,
       COALESCE((SELECT SUM(paid_cents) FROM purchases WHERE supplier_id = s.id), 0) AS paid_at,
       COALESCE((SELECT SUM(amount_cents) FROM supplier_payments WHERE supplier_id = s.id), 0) AS later
     FROM suppliers s WHERE s.store_id = ? ORDER BY s.name`,
    ctx.storeId
  );
  let total = 0;
  const items = rows.map((r) => {
    const owed = r.purchases - r.paid_at - r.later;
    if (owed > 0) total += owed;
    return {
      name: r.name,
      phone: r.phone || "",
      purchases: r.purchases,
      paidAtPurchase: r.paid_at,
      later: r.later,
      owed,
      status: owed > 0 ? "\u0639\u0644\u064A\u0647 \u0628\u0627\u0642\u064A" : "\u0645\u0633\u062F\u062F"
    };
  });
  items.sort((a, b) => b.owed - a.owed);
  return { items, total };
}
async function supplierOwed(ctx, supplierId) {
  const r = await ctx.q1(
    `SELECT COALESCE((SELECT SUM(total_cents - paid_cents) FROM purchases WHERE supplier_id = ?), 0)
          - COALESCE((SELECT SUM(amount_cents) FROM supplier_payments WHERE supplier_id = ?), 0) AS owed`,
    supplierId,
    supplierId
  );
  return r ? r.owed : 0;
}
async function findSupplier(ctx, name) {
  return ctx.q1("SELECT * FROM suppliers WHERE store_id = ? AND name_key = ?", ctx.storeId, nameKey(name));
}
async function addSupplier(ctx, p) {
  const name = txt(normName(p.name), 80);
  if (name.length < 2) fail("\u0627\u0643\u062A\u0628 \u0627\u0633\u0645 \u0627\u0644\u0645\u0648\u0631\u062F");
  if (await findSupplier(ctx, name)) fail("\u0627\u0644\u0645\u0648\u0631\u062F \u062F\u0647 \u0645\u0633\u062C\u0644 \u0642\u0628\u0644 \u0643\u062F\u0647");
  const result = { name };
  await ctx.write([ctx.db.prepare("INSERT INTO suppliers (store_id, name, name_key, phone) VALUES (?,?,?,?)").bind(ctx.storeId, name, nameKey(name), phoneDigits(p.phone))], {
    summary: "\u0645\u0648\u0631\u062F \u062C\u062F\u064A\u062F " + name,
    details: { name },
    result
  });
  return result;
}
async function addSupplierPayment(ctx, p) {
  const lst = await loadLists(ctx, true);
  const name = normName(p.supplier);
  const amount = money(p.amount);
  const method = String(p.method || "");
  if (!lst.suppliers.includes(name)) fail("\u0627\u0644\u0645\u0648\u0631\u062F \u0645\u0634 \u0645\u0633\u062C\u0644");
  if (!realMethod(lst, method)) fail("\u0627\u062E\u062A\u0627\u0631 \u0637\u0631\u064A\u0642\u0629 \u0627\u0644\u062F\u0641\u0639");
  if (!(amount > 0)) fail("\u0627\u0643\u062A\u0628 \u0645\u0628\u0644\u063A \u0623\u0643\u0628\u0631 \u0645\u0646 \u0635\u0641\u0631");
  const sup = await findSupplier(ctx, name);
  const owed = await supplierOwed(ctx, sup.id);
  if (owed <= 0) fail("\u0645\u0641\u064A\u0634 \u0639\u0644\u064A\u0643 \u0645\u0628\u0644\u063A \u0644\u0644\u0645\u0648\u0631\u062F \u062F\u0647");
  if (amount > owed) fail(`\u0627\u0644\u0645\u0628\u0644\u063A \u0623\u0643\u0628\u0631 \u0645\u0646 \u0627\u0644\u0645\u062A\u0628\u0642\u064A (${owed})`);
  const result = { owed: owed - amount };
  await ctx.write([ctx.db.prepare(`INSERT INTO supplier_payments (store_id, supplier_id, paid_on, amount_cents,
      method, note, user_id, created_at) VALUES (?,?,?,?,?,?,?,?)`).bind(ctx.storeId, sup.id, ctx.today, amount, method, txt(p.note, 150), ctx.user.id, ctx.iso)], {
    summary: `\u062F\u0641\u0639\u0629 \u0645\u0648\u0631\u062F ${name} \u0645\u0628\u0644\u063A ${amount}`,
    details: { supplier: name, amount, method },
    result
  });
  return result;
}
async function addPurchase(ctx, p) {
  const { db, user, cfg } = ctx;
  const lst = await loadLists(ctx);
  const key = codeKey(p.code);
  const prod = await ctx.q1("SELECT * FROM v_stock WHERE store_id = ? AND code_key = ?", ctx.storeId, key);
  if (!prod) fail("\u0627\u062E\u062A\u0627\u0631 \u0627\u0644\u0635\u0646\u0641");
  const qty = intQty(p.qty);
  const cost = money(p.cost, "\u062A\u0643\u0644\u0641\u0629 \u0627\u0644\u0648\u062D\u062F\u0629");
  let supplier = txt(normName(p.supplier), 80);
  const mode = String(p.payMode || "all");
  if (!["all", "credit", "part"].includes(mode)) fail("\u0637\u0631\u064A\u0642\u0629 \u0627\u0644\u062F\u0641\u0639 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629");
  if (mode !== "all" && !supplier) fail("\u0627\u0644\u0634\u0631\u0627\u0621 \u0627\u0644\u0622\u062C\u0644 \u0623\u0648 \u0627\u0644\u062C\u0632\u0626\u064A \u0645\u062D\u062A\u0627\u062C \u062A\u0643\u062A\u0628 \u0627\u0633\u0645 \u0627\u0644\u0645\u0648\u0631\u062F");
  let newSup = false;
  let supRow = null;
  if (supplier) {
    supRow = await findSupplier(ctx, supplier);
    if (supRow) supplier = supRow.name;
    else newSup = true;
  }
  const total = qty * cost;
  const paidNow = mode === "all" ? total : mode === "credit" ? 0 : money(p.paidNow, "\u0627\u0644\u0645\u062F\u0641\u0648\u0639");
  if (paidNow > total) fail("\u0627\u0644\u0645\u062F\u0641\u0648\u0639 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D");
  if (mode === "part" && !(paidNow > 0 && paidNow < total)) fail("\u0627\u0644\u062F\u0641\u0639 \u0627\u0644\u062C\u0632\u0626\u064A \u0644\u0627\u0632\u0645 \u064A\u0643\u0648\u0646 \u0623\u0643\u0628\u0631 \u0645\u0646 \u0635\u0641\u0631 \u0648\u0623\u0642\u0644 \u0645\u0646 \u0627\u0644\u0625\u062C\u0645\u0627\u0644\u064A");
  const method = paidNow > 0 ? String(p.method || ctx.cashName) : "";
  if (paidNow > 0 && !realMethod(lst, method)) fail("\u0627\u062E\u062A\u0627\u0631 \u0637\u0631\u064A\u0642\u0629 \u0627\u0644\u062F\u0641\u0639");
  const stmts = [];
  if (newSup) {
    stmts.push(db.prepare("INSERT INTO suppliers (store_id, name, name_key, phone) VALUES (?,?,?,?)").bind(ctx.storeId, supplier, nameKey(supplier), ""));
  }
  stmts.push(db.prepare(`INSERT INTO purchases (store_id, occurred_on, product_id, supplier_id, supplier_name,
      qty, unit_cost_cents, total_cents, paid_cents, pay_method, user_id, note, created_at)
      SELECT ?,?,?, (SELECT id FROM suppliers WHERE store_id = ? AND name_key = ?), ?,?,?,?,?,?,?,?,?`).bind(
    ctx.storeId,
    ctx.today,
    prod.product_id,
    ctx.storeId,
    nameKey(supplier || ""),
    supplier || null,
    qty,
    cost,
    total,
    paidNow,
    method || null,
    user.id,
    txt(p.note, 150),
    ctx.iso
  ));
  if (cfg.cost_from_purchases === 1) {
    stmts.push(db.prepare(
      `UPDATE products SET cost_cents = CAST(ROUND(
         (((SELECT available FROM v_stock WHERE product_id = ?) - ?) * cost_cents + ? * ?) * 1.0
         / (SELECT available FROM v_stock WHERE product_id = ?)
       ) AS INTEGER), updated_at = ?
       WHERE id = ? AND (SELECT available FROM v_stock WHERE product_id = ?) > 0`
    ).bind(prod.product_id, qty, qty, cost, prod.product_id, ctx.iso, prod.product_id, prod.product_id));
  }
  const result = {
    total,
    owedToSupplier: total - paidNow,
    newSupplier: newSup ? supplier : "",
    newCost: prod.cost_cents
  };
  await ctx.write(stmts, {
    summary: `\u0634\u0631\u0627\u0621 \u0628\u0636\u0627\u0639\u0629 ${prod.code} \xD7 ${qty} \u0625\u062C\u0645\u0627\u0644\u064A ${total}`,
    details: { code: prod.code, qty, cost, total, paidNow, method, supplier, avgCost: [prod.cost_cents, result.newCost] },
    result
  });
  const after = await ctx.q1("SELECT cost_cents FROM products WHERE id = ?", prod.product_id);
  if (after) result.newCost = after.cost_cents;
  return result;
}
async function addExpense(ctx, p) {
  const lst = await loadLists(ctx);
  const cat = String(p.category || "");
  const method = String(p.method || "");
  if (!lst.expenseCats.includes(cat)) fail("\u0627\u062E\u062A\u0627\u0631 \u0627\u0644\u0628\u0646\u062F");
  if (!realMethod(lst, method)) fail("\u0627\u062E\u062A\u0627\u0631 \u0637\u0631\u064A\u0642\u0629 \u0627\u0644\u062F\u0641\u0639");
  const amount = money(p.amount);
  if (!(amount > 0)) fail("\u0627\u0643\u062A\u0628 \u0645\u0628\u0644\u063A \u0623\u0643\u0628\u0631 \u0645\u0646 \u0635\u0641\u0631");
  await ctx.write([ctx.db.prepare(`INSERT INTO expenses (store_id, occurred_on, category, amount_cents,
      method, note, user_id, created_at) VALUES (?,?,?,?,?,?,?,?)`).bind(ctx.storeId, ctx.today, cat, amount, method, txt(p.note, 150), ctx.user.id, ctx.iso)], {
    summary: `\u0645\u0635\u0631\u0648\u0641 ${cat} ${amount}`,
    details: { category: cat, amount, method },
    result: { ok: true }
  });
  return { ok: true };
}
var ST_DB = { \u062C\u062F\u064A\u062F: "new", \u0627\u062A\u0634\u062D\u0646: "shipped", \u0627\u062A\u0633\u0644\u0645: "delivered", \u0645\u0631\u062A\u062C\u0639: "returned", \u0645\u0644\u063A\u064A: "cancelled" };
var ST_AR = { new: "\u062C\u062F\u064A\u062F", shipped: "\u0627\u062A\u0634\u062D\u0646", delivered: "\u0627\u062A\u0633\u0644\u0645", returned: "\u0645\u0631\u062A\u062C\u0639", cancelled: "\u0645\u0644\u063A\u064A" };
var ONLINE_NEXT = { \u062C\u062F\u064A\u062F: ["\u0627\u062A\u0634\u062D\u0646"], \u0627\u062A\u0634\u062D\u0646: ["\u0627\u062A\u0633\u0644\u0645", "\u0645\u0631\u062A\u062C\u0639"], \u0627\u062A\u0633\u0644\u0645: ["\u0645\u0631\u062A\u062C\u0639"], \u0645\u0631\u062A\u062C\u0639: [], \u0645\u0644\u063A\u064A: [] };
async function listOnline(ctx, p) {
  const filter = String(p && p.filter || "open");
  const params = [ctx.storeId];
  let sql = `SELECT o.*, i.number AS invoice_number, i.customer_name, i.customer_phone,
                    (SELECT COUNT(*) FROM returns r WHERE r.invoice_id = o.invoice_id) AS ret_count
             FROM online_orders o JOIN invoices i ON i.id = o.invoice_id
             WHERE o.store_id = ?`;
  if (ctx.user.role === "cashier") {
    sql += " AND i.user_id = ?";
    params.push(ctx.user.id);
  }
  sql += " ORDER BY o.id DESC LIMIT 200";
  const rows = await ctx.q(sql, ...params);
  const pending = {};
  for (const r of rows) {
    if (r.status === "delivered" && r.collected !== 1) {
      pending[r.shipping_company] = (pending[r.shipping_company] || 0) + r.cod_cents - r.fee_cents;
    }
  }
  const items = rows.filter((r) => {
    if (filter === "all") return true;
    if (r.status === "new" || r.status === "shipped") return true;
    if (r.status === "delivered" && r.collected !== 1) return true;
    return r.status === "returned" && r.ret_count === 0;
  }).map((r) => ({
    row: r.id,
    id: r.id,
    invoice: r.invoice_number,
    name: normName(r.customer_name || ""),
    phone: r.customer_phone || "",
    address: r.address,
    company: r.shipping_company,
    fee: r.fee_cents,
    cod: r.cod_cents,
    status: ST_AR[r.status] || r.status,
    delivered: r.status_on || "",
    collected: r.collected === 1 ? "\u0646\u0639\u0645" : "",
    note: r.note || "",
    received: r.collected_cents,
    by: "",
    custShip: r.customer_ship_cents,
    shipOn: r.return_ship_on === "shop" ? "\u0627\u0644\u0645\u062D\u0644" : r.return_ship_on === "customer" ? "\u0627\u0644\u0639\u0645\u064A\u0644" : "",
    needReturn: r.status === "returned" && r.ret_count === 0
  }));
  return { items: items.slice(0, 80), pending: ctx.user.role === "cashier" ? {} : pending };
}
async function onlineOrder(ctx, id, invoice) {
  const n = Number(id);
  if (!Number.isInteger(n) || n < 1) fail("\u0627\u0644\u0637\u0644\u0628 \u0645\u0634 \u0645\u0648\u062C\u0648\u062F");
  const o = await ctx.q1("SELECT * FROM online_orders WHERE store_id = ? AND id = ?", ctx.storeId, n);
  if (!o) fail("\u0627\u0644\u0637\u0644\u0628 \u0645\u0634 \u0645\u0648\u062C\u0648\u062F");
  if (invoice != null && invoice !== "" && Number(invoice) !== 0) {
    const inv = await ctx.q1("SELECT number FROM invoices WHERE id = ?", o.invoice_id);
    if (!inv || inv.number !== Number(invoice)) fail("\u0627\u0644\u0642\u0627\u064A\u0645\u0629 \u0627\u062A\u063A\u064A\u0651\u0631\u062A. \u062D\u062F\u0651\u062B \u0627\u0644\u0635\u0641\u062D\u0629 \u0648\u062C\u0631\u0651\u0628 \u062A\u0627\u0646\u064A.");
  }
  return o;
}
async function setOnlineStatus(ctx, p) {
  const st = String(p.status || "");
  const o = await onlineOrder(ctx, p.row, p.invoice);
  const cur = ST_AR[o.status] || o.status;
  if (!Object.keys(ST_DB).includes(st)) fail("\u062D\u0627\u0644\u0629 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629");
  if (st === "\u0645\u0644\u063A\u064A") fail('\u0644\u0625\u0644\u063A\u0627\u0621 \u0627\u0644\u0637\u0644\u0628 \u0627\u0633\u062A\u062E\u062F\u0645 "\u0625\u0644\u063A\u0627\u0621 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629" (\u0628\u062A\u0631\u062C\u0651\u0639 \u0627\u0644\u0645\u062E\u0632\u0648\u0646 \u0648\u062A\u0633\u062C\u0651\u0644 \u0627\u0644\u0623\u062B\u0631)');
  if (o.collected === 1) fail("\u0627\u0644\u0637\u0644\u0628 \u062F\u0647 \u0627\u062A\u062D\u0635\u0651\u0644 \u062E\u0644\u0627\u0635 \u0648\u0645\u064A\u0646\u0641\u0639\u0634 \u062A\u062A\u063A\u064A\u0651\u0631 \u062D\u0627\u0644\u062A\u0647");
  const allowed = ONLINE_NEXT[cur];
  if (!allowed || !allowed.includes(st)) fail(`\u0645\u064A\u0646\u0641\u0639\u0634 \u062A\u0646\u0642\u0644 \u0627\u0644\u0637\u0644\u0628 \u0645\u0646 "${cur}" \u0644\u0640 "${st}"`);
  let shipOn = String(p.shipOn || "");
  if (st === "\u0645\u0631\u062A\u062C\u0639") {
    if (shipOn !== "\u0627\u0644\u0645\u062D\u0644" && shipOn !== "\u0627\u0644\u0639\u0645\u064A\u0644") {
      fail("\u062D\u062F\u0651\u062F \u0645\u064A\u0646 \u0627\u0644\u0644\u064A \u0628\u064A\u062A\u062D\u0645\u0651\u0644 \u0634\u062D\u0646 \u0627\u0644\u0645\u0631\u062A\u062C\u0639: \u0627\u0644\u0645\u062D\u0644 (\u0644\u0648 \u0641\u064A\u0647 \u0639\u064A\u0628) \u0623\u0648 \u0627\u0644\u0639\u0645\u064A\u0644 (\u0644\u0648 \u0627\u0633\u062A\u0628\u062F\u0627\u0644/\u063A\u064A\u0651\u0631 \u0631\u0623\u064A\u0647)");
    }
    shipOn = shipOn === "\u0627\u0644\u0645\u062D\u0644" ? "shop" : "customer";
  }
  const result = { invoice: (await ctx.q1("SELECT number FROM invoices WHERE id = ?", o.invoice_id)).number, status: st };
  await ctx.write([ctx.db.prepare(`UPDATE online_orders SET status = ?, status_on = ?,
      return_ship_on = COALESCE(?, return_ship_on) WHERE id = ?`).bind(ST_DB[st], st === "\u0627\u062A\u0633\u0644\u0645" || st === "\u0645\u0631\u062A\u062C\u0639" ? ctx.today : o.status_on, shipOn || null, o.id)], {
    summary: `\u062D\u0627\u0644\u0629 \u0623\u0648\u0646\u0644\u0627\u064A\u0646 \u0641\u0627\u062A\u0648\u0631\u0629 ${result.invoice} \u2190 ${st}${st === "\u0645\u0631\u062A\u062C\u0639" ? ` (\u0627\u0644\u0634\u062D\u0646 \u0639\u0644\u0649 ${p.shipOn})` : ""}`,
    details: { invoice: result.invoice, from: cur, to: st, shipOn },
    result
  });
  return result;
}
async function settleOnline(ctx, p) {
  const items = Array.isArray(p.items) ? p.items : [];
  if (!items.length) fail("\u0627\u062E\u062A\u0627\u0631 \u0637\u0644\u0628 \u0648\u0627\u062D\u062F \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644");
  const seen = /* @__PURE__ */ new Set();
  const stmts = [];
  let n = 0;
  const details = [];
  for (const it of items) {
    const o = await onlineOrder(ctx, it.row, it.invoice);
    if (seen.has(o.id)) continue;
    seen.add(o.id);
    const num = (await ctx.q1("SELECT number FROM invoices WHERE id = ?", o.invoice_id)).number;
    if (o.status !== "delivered") fail(`\u0627\u0644\u0637\u0644\u0628 \u0631\u0642\u0645 ${num} \u0644\u0633\u0647 \u0645\u0627 \u0627\u062A\u0633\u0644\u0645\u0634`);
    if (o.collected === 1) fail(`\u0627\u0644\u0637\u0644\u0628 \u0631\u0642\u0645 ${num} \u0627\u062A\u062D\u0635\u0651\u0644 \u0642\u0628\u0644 \u0643\u062F\u0647`);
    const rec = it.received === "" || it.received == null ? o.cod_cents - o.fee_cents : money(it.received, "\u0627\u0644\u0645\u0628\u0644\u063A \u0627\u0644\u0645\u0633\u062A\u0644\u0645");
    if (rec > o.cod_cents) fail(`\u0627\u0644\u0645\u0628\u0644\u063A \u0627\u0644\u0645\u0633\u062A\u0644\u0645 \u0623\u0643\u0628\u0631 \u0645\u0646 \u0627\u0644\u0645\u0637\u0644\u0648\u0628 \u0645\u0646 \u0627\u0644\u0639\u0645\u064A\u0644 (${o.cod_cents})`);
    stmts.push(ctx.db.prepare("UPDATE online_orders SET collected = 1, collected_cents = ? WHERE id = ?").bind(rec, o.id));
    details.push({ id: o.id, invoice: num, received: rec });
    n++;
  }
  await ctx.write(stmts, {
    summary: `\u062A\u0633\u0648\u064A\u0629 \u0634\u062D\u0646 ${n} \u0637\u0644\u0628`,
    details: { count: n, items: details },
    result: { count: n }
  });
  return { count: n };
}
var moneyOps = {
  listDebtors,
  matchCustomer,
  payCustomer,
  addPayment,
  submitReturn,
  restockReturn,
  listPendingReturns,
  listSuppliers,
  addSupplier,
  addSupplierPayment,
  addPurchase,
  addExpense,
  listOnline,
  setOnlineStatus,
  settleOnline
};

// src/app.js
var ALL = ["owner", "manager", "cashier"];
var OM = ["owner", "manager"];
var O = ["owner"];
function buildTable(ops) {
  const t = {
    bootstrap: { roles: ALL },
    changePin: { roles: ALL, write: true, mc: true },
    submitSale: { roles: ALL, write: true, idem: true },
    listDebtors: { roles: ALL },
    matchCustomer: { roles: ALL },
    payCustomer: { roles: ALL, write: true, idem: true },
    addInvoicePhone: { roles: ALL, write: true, idem: true },
    setBrand: { roles: O, write: true },
    addPayment: { roles: ALL, write: true, idem: true },
    lookupInvoice: { roles: ALL },
    restockReturn: { roles: OM, write: true, idem: true },
    listPendingReturns: { roles: OM },
    submitReturn: { roles: ALL, write: true, idem: true },
    editInvoice: { roles: OM, write: true, idem: true },
    cancelInvoice: { roles: OM, write: true, idem: true },
    undoLast: { roles: ALL, write: true, idem: true },
    findInvoices: { roles: ALL },
    listInventory: { roles: ALL },
    listSuppliers: { roles: O },
    addSupplierPayment: { roles: O, write: true, idem: true },
    addPurchase: { roles: OM, write: true, idem: true },
    addSupplier: { roles: OM, write: true, idem: true },
    setList: { roles: O, write: true },
    addExpense: { roles: O, write: true, idem: true },
    addProduct: { roles: ALL, write: true, idem: true },
    addProducts: { roles: ALL, write: true, idem: true },
    getDeadStock: { roles: OM },
    editProduct: { roles: O, write: true },
    uploadPhoto: { roles: OM, write: true },
    listOnline: { roles: ALL },
    setOnlineStatus: { roles: OM, write: true, idem: true },
    settleOnline: { roles: OM, write: true, idem: true },
    submitCount: { roles: OM, write: true, idem: true },
    getSummary: { roles: OM },
    getDashboard: { roles: O },
    getLog: { roles: O },
    growSheet: { roles: O, write: true },
    // --- additive (documented in fixes-log.md); no existing name changes ---
    searchProducts: { roles: ALL },
    getCashClose: { roles: O },
    integrityCheck: { roles: O },
    unlockUser: { roles: O, write: true }
  };
  for (const [name, spec] of Object.entries(t)) {
    const impl = ops[name];
    if (typeof impl !== "function") throw new Error(`missing handler for ${name}`);
    spec.fn = impl;
  }
  return t;
}
function createApp(options = {}) {
  const db = options.db;
  if (!db) throw new Error("createApp needs a db");
  const env = options.env || {};
  const clock = options.now || (() => /* @__PURE__ */ new Date());
  const pbkdf2Iter = options.pbkdf2Iter || PIN_ITERATIONS;
  const ops = Object.assign({}, coreOps, reportOps, salesOps, moneyOps, authOps);
  const table = buildTable(ops);
  async function makeCtx({ user = null, session = null, ip = "", storeId } = {}) {
    const now = clock();
    const base = await loadCtxBase({ db, storeId, now });
    const ctx = {
      db,
      env,
      now,
      ip,
      pbkdf2Iter,
      storeId: base.store.id,
      store: base.store,
      cfg: base.cfg,
      tz: base.store.timezone,
      cashName: base.store.cash_method || "\u0643\u0627\u0634",
      today: localDate(now, base.store.timezone),
      iso: now.toISOString(),
      user,
      session,
      reqId: "",
      fn: "",
      async q(sql, ...params) {
        return (await db.prepare(sql).bind(...params).all()).results;
      },
      async q1(sql, ...params) {
        return db.prepare(sql).bind(...params).first();
      },
      async log(action, details) {
        try {
          await db.prepare(`INSERT INTO op_log (store_id, created_at, user_name, action, details)
                            VALUES (?,?,?,?,?)`).bind(
            base.store.id,
            now.toISOString(),
            user ? user.name : "\u0627\u0644\u0646\u0638\u0627\u0645",
            txt(action, 100),
            txt(details, 500)
          ).run();
        } catch {
        }
      },
      /**
       * Retries a write whose transaction lost an invoice-number race. The whole
       * batch rolls back on a conflict, so re-running it cannot duplicate anything.
       */
      async retry(fn, tries = 4) {
        let last;
        for (let i = 0; i < tries; i++) {
          try {
            return await fn();
          } catch (e) {
            last = e;
            const m = String(e && e.message || e);
            if (!/UNIQUE constraint failed: invoices\.store_id, invoices\.number|\bBUSY\b/.test(m)) throw e;
            await new Promise((r) => setTimeout(r, 2 + i * 3));
          }
        }
        throw last;
      },
      /** Write path: audit row first (UNIQUE(store_id,request_id) makes a replay impossible), same transaction. */
      async write(stmts, meta = {}) {
        const list = [];
        if (!meta.noAudit) {
          list.push(db.prepare(`INSERT INTO audit_log
            (store_id, created_at, user_id, user_name, role, operation, request_id, summary, details, result)
            VALUES (?,?,?,?,?,?,?,?,?,?)`).bind(
            base.store.id,
            now.toISOString(),
            user ? user.id : null,
            user ? user.name : "\u0627\u0644\u0646\u0638\u0627\u0645",
            user ? user.role : "",
            meta.operation || ctx.fn,
            ctx.reqId || null,
            txt(meta.summary || ctx.fn, 1e3),
            jsonOr("{}", meta.details),
            jsonOr("", meta.result)
          ));
        }
        list.push(...stmts);
        const out = await db.batch(list);
        return meta.noAudit ? out : out.slice(1);
      }
    };
    return ctx;
  }
  function replayOf(dup) {
    let cached = null;
    try {
      cached = dup.result ? JSON.parse(dup.result) : null;
    } catch {
      cached = null;
    }
    const r0 = cached && typeof cached === "object" ? cached : { ok: true };
    return Object.assign({}, r0, { duplicate: true });
  }
  async function findAudit(storeId, reqId) {
    return db.prepare(`SELECT operation, user_name, result FROM audit_log
                       WHERE store_id = ? AND request_id = ?`).bind(storeId, reqId).first();
  }
  async function api(fn, token, args, meta = {}) {
    const ip = meta.ip || "";
    let ctx = null;
    try {
      let a = args;
      if (typeof a === "string") {
        try {
          a = a ? JSON.parse(a) : {};
        } catch {
          fail("\u0637\u0644\u0628 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D");
        }
      }
      if (a === null || typeof a !== "object" || Array.isArray(a)) a = {};
      const name = String(fn || "");
      if (name === "login") {
        ctx = await makeCtx({ ip });
        ctx.fn = "login";
        return { ok: true, data: await authOps.login(ctx, a) };
      }
      if (!name) fail("\u0639\u0645\u0644\u064A\u0629 \u063A\u064A\u0631 \u0645\u0639\u0631\u0648\u0641\u0629");
      const sess = await authenticate({ db, token, now: clock(), pbkdf2Iter });
      ctx = await makeCtx({ user: sess.user, session: sess.session, ip, storeId: sess.user.store_id });
      ctx.fn = name;
      if (name === "logout") {
        await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(sess.tokenHash).run();
        await ctx.log("\u062E\u0631\u0648\u062C", "\u062A\u0633\u062C\u064A\u0644 \u062E\u0631\u0648\u062C");
        return { ok: true, data: { ok: true } };
      }
      const spec = table[name];
      if (!spec) fail("\u0639\u0645\u0644\u064A\u0629 \u063A\u064A\u0631 \u0645\u0639\u0631\u0648\u0641\u0629");
      if (sess.mustChange && !spec.mc) fail("\u0644\u0627\u0632\u0645 \u062A\u063A\u064A\u0651\u0631 \u0627\u0644\u0643\u0648\u062F \u0627\u0644\u0633\u0631\u064A \u0627\u0644\u0623\u0648\u0644", "MUSTCHANGE");
      if (!spec.roles.includes(sess.user.role)) fail("\u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u062F\u064A \u0645\u0634 \u0645\u0633\u0645\u0648\u062D\u0629 \u0644\u062D\u0633\u0627\u0628\u0643", "FORBIDDEN");
      let data;
      if (spec.write) {
        const reqId = validReqId(a.reqId);
        if (spec.idem && !reqId) fail("\u0637\u0644\u0628 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D (\u0645\u0639\u0631\u0651\u0641 \u0627\u0644\u0637\u0644\u0628 \u0646\u0627\u0642\u0635). \u062D\u062F\u0651\u062B \u0627\u0644\u0635\u0641\u062D\u0629 \u0648\u062C\u0631\u0651\u0628 \u062A\u0627\u0646\u064A.");
        if (reqId) {
          const dup = await findAudit(sess.user.store_id, reqId);
          if (dup) {
            if (dup.user_name !== sess.user.name || dup.operation !== name) {
              fail("\u0645\u0639\u0631\u0651\u0641 \u0627\u0644\u0637\u0644\u0628 \u0645\u0633\u062A\u062E\u062F\u0645 \u0642\u0628\u0644 \u0643\u062F\u0647 \u0644\u0639\u0645\u0644\u064A\u0629 \u062A\u0627\u0646\u064A\u0629", "DUPLICATE");
            }
            return { ok: true, data: replayOf(dup) };
          }
        }
        ctx.reqId = reqId;
        data = await spec.fn(ctx, a);
      } else {
        data = await spec.fn(ctx, a);
      }
      return { ok: true, data };
    } catch (e) {
      if (e instanceof AppError) return { ok: false, error: e.message, code: e.code };
      const msg = String(e && e.message || e);
      if (/UNIQUE constraint failed: invoices\.store_id, invoices\.number/.test(msg)) {
        return { ok: false, error: "\u0627\u0644\u0646\u0638\u0627\u0645 \u0645\u0634\u063A\u0648\u0644 \u0628\u062D\u0641\u0638 \u0641\u0627\u062A\u0648\u0631\u0629 \u062A\u0627\u0646\u064A\u0629. \u062C\u0631\u0651\u0628 \u062A\u062D\u0641\u0638 \u062A\u0627\u0646\u064A.", code: "BUSY" };
      }
      if (/UNIQUE constraint failed: audit_log/.test(msg)) {
        if (ctx && ctx.reqId) {
          for (let i = 0; i < 6; i++) {
            const dup = await findAudit(ctx.storeId, ctx.reqId).catch(() => null);
            if (dup) return { ok: true, data: replayOf(dup) };
            await new Promise((r) => setTimeout(r, 5));
          }
        }
        return { ok: false, error: "\u0627\u0644\u0637\u0644\u0628 \u062F\u0647 \u0627\u062A\u0633\u062C\u0644 \u0642\u0628\u0644 \u0643\u062F\u0647. \u062D\u062F\u0651\u062B \u0627\u0644\u0635\u0641\u062D\u0629 \u0648\u0634\u0648\u0641 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629.", code: "DUPLICATE" };
      }
      if (/STOCK/.test(msg)) return { ok: false, error: "\u0627\u0644\u0643\u0645\u064A\u0629 \u0627\u0644\u0645\u062A\u0627\u062D\u0629 \u0623\u0642\u0644 \u0645\u0646 \u0627\u0644\u0645\u0637\u0644\u0648\u0628. \u062D\u062F\u0651\u062B \u0627\u0644\u0635\u0641\u062D\u0629 \u0648\u062C\u0631\u0651\u0628 \u062A\u0627\u0646\u064A.", code: "STOCK" };
      if (/RETURN_QTY/.test(msg)) return { ok: false, error: "\u0643\u0645\u064A\u0629 \u0627\u0644\u0645\u0631\u062A\u062C\u0639 \u0623\u0643\u0628\u0631 \u0645\u0646 \u0627\u0644\u0645\u062A\u0627\u062D \u0641\u064A \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629.", code: "RETURN_QTY" };
      if (/OVERPAY/.test(msg)) return { ok: false, error: "\u0627\u0644\u0645\u0628\u0644\u063A \u0623\u0643\u0628\u0631 \u0645\u0646 \u0627\u0644\u0645\u062A\u0628\u0642\u064A \u0639\u0644\u0649 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629.", code: "OVERPAY" };
      if (/ALREADY_CLOSED/.test(msg)) {
        return { ok: false, error: "\u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u062F\u064A \u0627\u062A\u0644\u063A\u062A \u0623\u0648 \u0627\u062A\u0639\u062F\u0644\u062A \u0642\u0628\u0644 \u0643\u062F\u0647. \u062D\u062F\u0651\u062B \u0627\u0644\u0635\u0641\u062D\u0629 \u0648\u062C\u0631\u0651\u0628 \u062A\u0627\u0646\u064A.", code: "ALREADY_CLOSED" };
      }
      if (ctx) {
        try {
          await ctx.log("\u062E\u0637\u0623 \u062F\u0627\u062E\u0644\u064A", `${fn}: ${msg}`.slice(0, 500));
        } catch {
        }
      }
      return { ok: false, error: "\u062D\u0635\u0644 \u062E\u0637\u0623 \u0641\u064A \u0627\u0644\u0646\u0638\u0627\u0645. \u062C\u0631\u0651\u0628 \u062A\u0627\u0646\u064A\u060C \u0648\u0644\u0648 \u0627\u062A\u0643\u0631\u0631 \u0628\u0644\u0651\u063A \u0627\u0644\u0645\u0627\u0644\u0643.", code: "INTERNAL" };
    }
  }
  return { api, table, makeCtx };
}
function jsonOr(dflt, v) {
  if (v === void 0 || v === null) return dflt;
  try {
    return JSON.stringify(v).slice(0, 45e3);
  } catch {
    return dflt;
  }
}

// src/embedded-assets.js
var EMBEDDED_HTML = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<base target="_top">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>\u0633\u064A\u0633\u062A\u0645 \u0627\u0644\u0645\u062D\u0644</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700&display=swap">
<style>
  :root { --bg:#f5f7fa; --card:#fff; --ink:#1b2430; --mut:#6b7686; --pri:#1f3a5f; --acc:#0f8b8d; --ok:#2e9e5b; --bad:#d64545; --warn:#f2a93b; --line:#e3e8ef; }
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  body { margin:0; font-family:'Cairo', Tahoma, Arial, sans-serif; background:var(--bg); color:var(--ink); font-size:16px; }
  header { background:var(--pri); color:#fff; padding:11px 14px; display:flex; align-items:center; justify-content:space-between; position:sticky; top:0; z-index:5; box-shadow:0 2px 8px rgba(0,0,0,.15); }
  header b { font-size:18px; display:flex; align-items:center; gap:8px; } header small { opacity:.9; font-size:13px; }
  .logo { width:30px; height:30px; border-radius:8px; object-fit:cover; background:#fff; }
  #alertbar { background:var(--bad); color:#fff; padding:9px 14px; font-size:14px; cursor:pointer; position:sticky; top:56px; z-index:4; }
  main { padding:12px; max-width:680px; margin:0 auto; padding-bottom:100px; }
  .card { background:var(--card); border-radius:16px; padding:14px; margin-bottom:12px; box-shadow:0 1px 2px rgba(16,24,40,.06), 0 4px 12px rgba(16,24,40,.05); }
  h2 { margin:0 0 10px; font-size:18px; color:var(--pri); }
  label { display:block; font-size:13px; color:var(--mut); margin:8px 0 4px; }
  input, select, textarea { width:100%; padding:11px; font-size:16px; border:1px solid var(--line); border-radius:12px; background:#fff; font-family:inherit; transition:border-color .15s, box-shadow .15s; }
  input:focus, select:focus { outline:none; border-color:var(--acc); box-shadow:0 0 0 3px rgba(15,139,141,.15); }
  button { font-family:inherit; font-size:16px; border:0; border-radius:12px; padding:12px 14px; cursor:pointer; background:var(--acc); color:#fff; font-weight:600; transition:transform .08s, opacity .15s; }
  button:active { transform:scale(.97); }
  button.sec { background:#e8f0f2; color:var(--pri); } button.bad { background:#fdeceb; color:var(--bad); } button.ok { background:var(--ok); }
  button.big { width:100%; padding:14px; font-size:17px; } button:disabled { opacity:.45; } button.sm { padding:9px 13px; font-size:14px; min-height:40px; }
  .grid { display:grid; grid-template-columns:1fr 1fr; gap:10px; } .grid3 { display:grid; grid-template-columns:1fr 1fr 1fr; gap:8px; }
  .menu button { padding:16px 8px; font-size:15px; background:#fff; color:var(--pri); box-shadow:0 1px 2px rgba(16,24,40,.08), 0 3px 8px rgba(16,24,40,.06); border-radius:16px; min-height:74px; }
  .chips { display:flex; flex-wrap:wrap; gap:8px; margin:6px 0; }
  .chip { background:#e8f0f2; color:var(--pri); padding:9px 14px; border-radius:20px; font-size:15px; cursor:pointer; font-weight:600; }
  .chip.off { background:#f0f0f0; color:#aaa; text-decoration:line-through; } .chip.on { background:var(--pri); color:#fff; }
  .row { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:10px 0; border-bottom:1px solid var(--line); }
  .row:last-child { border-bottom:0; } .row > div:first-child { flex:1; min-width:0; }
  .mut { color:var(--mut); font-size:13px; } .tot { font-size:21px; font-weight:700; color:var(--pri); } .badtxt { color:var(--bad); font-weight:700; } .oktxt { color:var(--ok); }
  .msg { padding:10px 12px; border-radius:12px; margin:8px 0; font-size:15px; } .msg.err { background:#fdeceb; color:var(--bad); } .msg.ok { background:#e6f4ea; color:var(--ok); } .msg.warn { background:#fff4e0; color:#8a5a00; }
  .qty { display:flex; align-items:center; gap:8px; } .qty button { padding:6px 12px; min-width:46px; min-height:44px; font-size:19px; } .qty span { min-width:22px; text-align:center; font-weight:700; }
  .modal { position:fixed; inset:0; background:rgba(15,23,42,.5); display:flex; align-items:flex-end; z-index:20; }
  .sheet { background:#fff; width:100%; max-height:86vh; overflow:auto; border-radius:20px 20px 0 0; padding:16px; animation:up .22s ease-out; }
  @keyframes up { from { transform:translateY(40px); opacity:.4; } to { transform:none; opacity:1; } }
  #saleToast { position:fixed; right:12px; left:12px; bottom:calc(96px + env(safe-area-inset-bottom)); z-index:7; } #saleToast .msg { box-shadow:0 4px 14px rgba(0,0,0,.2); font-weight:600; display:flex; justify-content:space-between; gap:10px; align-items:flex-start; } #saleToast .msg button { background:transparent; border:0; font-size:18px; color:inherit; padding:0 4px; }
  .bar { position:fixed; bottom:0; right:0; left:0; background:#fff; padding:10px 12px; box-shadow:0 -2px 10px rgba(0,0,0,.12); display:flex; align-items:center; justify-content:space-between; gap:10px; z-index:6; }
  .nav { position:fixed; bottom:0; right:0; left:0; background:#fff; display:flex; box-shadow:0 -2px 10px rgba(0,0,0,.1); z-index:6; padding-bottom:env(safe-area-inset-bottom); }
  .nav button { flex:1; background:transparent; color:var(--mut); border-radius:0; padding:8px 4px 6px; font-size:12px; display:flex; flex-direction:column; align-items:center; gap:2px; }
  .nav button span { font-size:20px; } .nav button.on { color:var(--pri); box-shadow:inset 0 3px 0 var(--acc); }
  .kpi { display:flex; justify-content:space-between; padding:10px 0; border-bottom:1px solid var(--line); } .kpi b { color:var(--pri); }
  .res { display:flex; align-items:center; gap:10px; padding:9px 0; border-bottom:1px solid var(--line); cursor:pointer; }
  .thumb { width:46px; height:46px; border-radius:10px; object-fit:cover; background:#eef1f6; flex:none; }
  .check { width:64px; height:64px; border-radius:50%; background:var(--ok); color:#fff; font-size:36px; line-height:64px; margin:4px auto 10px; animation:pop .35s cubic-bezier(.2,1.4,.4,1); }
  @keyframes pop { from { transform:scale(.2); opacity:0; } to { transform:scale(1); opacity:1; } }
  .center { text-align:center; } .hide { display:none !important; }
  details summary { cursor:pointer; padding:4px 0; }
  #printArea { display:none; }
  #netbar { position:fixed; top:0; right:0; left:0; height:3px; z-index:30; pointer-events:none; }
  #netbar i { display:block; height:100%; width:0; background:var(--acc); transition:width .25s; }
  #netbar.on i { width:100%; background:linear-gradient(90deg,var(--acc),var(--pri),var(--acc)); background-size:200% 100%; animation:slide 1s linear infinite; }
  @keyframes slide { from { background-position:0 0; } to { background-position:200% 0; } }
  #offbar { background:#8a5a00; color:#fff; padding:9px 14px; font-size:14px; text-align:center; position:sticky; top:0; z-index:25; }
  .qtynum { min-width:34px; text-align:center; font-weight:700; font-size:17px; cursor:pointer; padding:6px 0; border-radius:8px; }
  .qtynum:active { background:#eef1f6; }
  .rcpt { font-family:'Cairo', Tahoma, Arial, sans-serif; color:#000; direction:rtl; }
  .rcpt.r80 { width:72mm; font-size:11.5px; } .rcpt.a4 { width:190mm; font-size:14px; }
  .rcpt h3 { margin:0; text-align:center; font-size:16px; } .rcpt .c { text-align:center; } .rcpt hr { border:0; border-top:1px dashed #000; margin:6px 0; }
  .rcpt { line-height:1.35; } .rcpt table { width:100%; border-collapse:collapse; table-layout:fixed; } .rcpt td { padding:1px 0; vertical-align:top; word-wrap:break-word; overflow-wrap:anywhere; } .rcpt td.n { text-align:left; white-space:nowrap; width:26mm; font-variant-numeric:tabular-nums; } .rcpt.r80 td.n { width:25mm; } .rcpt .t span:last-child { white-space:nowrap; font-variant-numeric:tabular-nums; }
  .rcpt .t { display:flex; justify-content:space-between; gap:4mm; font-weight:700; } .rcpt .mut2 { font-size:90%; } .rcpt img { max-width:40mm; max-height:20mm; display:block; margin:0 auto 4px; }
  @media print {
    html, body { background:#fff !important; }
    body > *:not(#printArea) { display:none !important; }
    #printArea { display:block !important; position:static !important; width:auto; margin:0; padding:0; }
    #printArea * { visibility:visible !important; }
    .rcpt { color:#000; }
    .rcpt tr, .rcpt .t, .rcpt h3 { page-break-inside:avoid; break-inside:avoid; }
    .rcpt hr { border-top:1px dashed #000; }
  }
</style><style id="pgstyle"></style>
</head>
<body>
<div id="netbar"><i></i></div>
<header><b id="hTitle">\u0633\u064A\u0633\u062A\u0645 \u0627\u0644\u0645\u062D\u0644</b><small id="hUser"></small></header>
<div id="offbar" class="hide">\u0645\u0641\u064A\u0634 \u0646\u062A \u2014 \u0623\u064A \u0639\u0645\u0644\u064A\u0629 \u0645\u0634 \u0647\u062A\u062A\u0633\u062C\u0644 \u0644\u062D\u062F \u0645\u0627 \u0627\u0644\u0627\u062A\u0635\u0627\u0644 \u064A\u0631\u062C\u0639</div>
<div id="alertbar" class="hide" onclick="viewInventory('alert')"></div>
<main id="main"></main>
<div id="modal" class="modal hide"><div class="sheet" id="sheet"></div></div>
<nav id="nav" class="nav hide"><button id="nv_home" onclick="viewHome()"><span>\u{1F3E0}</span>\u0627\u0644\u0631\u0626\u064A\u0633\u064A\u0629</button><button onclick="viewSale(false)"><span>\u{1F6D2}</span>\u0628\u064A\u0639</button><button id="nv_debt" onclick="viewDebtors()"><span>\u{1F4B0}</span>\u0627\u0644\u062F\u064A\u0648\u0646</button><button id="nv_invn" onclick="viewInventory()"><span>\u{1F4E6}</span>\u0627\u0644\u0645\u062E\u0632\u0648\u0646</button></nav>
<div id="printArea"></div>

<script>
var S = { token:'', rids:{}, lastTs:0, user:null, boot:null, cart:[], byModel:{}, view:'login', busy:false, mode:'sale', lastDone:null, stream:null };
var $ = function (id) { return document.getElementById(id); };
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]; }); }
// \u0623\u0631\u0642\u0627\u0645 \u0639\u0631\u0628\u064A\u0629 (\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669 / \u06F0\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7\u06F8\u06F9) \u0628\u062A\u062A\u062D\u0648\u0651\u0644 \u0644\u0627\u062A\u064A\u0646\u064A \u0642\u0628\u0644 \u0623\u064A \u0628\u062D\u062B \u0623\u0648 \u062D\u0633\u0627\u0628
var AR_DIGITS = /[\\u0660-\\u0669\\u06F0-\\u06F9]/g;
function normDigits(v) { return String(v == null ? '' : v).replace(AR_DIGITS, function (d) { var c = d.charCodeAt(0); return String(c >= 0x06F0 ? c - 0x06F0 : c - 0x0660); }); }
// \u0627\u0644\u0641\u0644\u0648\u0633 \u0643\u0644\u0647\u0627 \u0628\u0627\u0644\u0645\u0644\u064A\u0645 (\u0642\u0631\u0634 \u0635\u062D\u064A\u062D) \u0641\u064A \u0627\u0644\u0643\u0648\u062F \u0648\u0641\u064A \u0627\u0644\u0640 API. \u0627\u0644\u0639\u0631\u0636 \u0628\u0627\u0644\u062C\u0646\u064A\u0647\u060C \u0648\u0627\u0644\u0625\u062F\u062E\u0627\u0644 \u0628\u0627\u0644\u062C\u0646\u064A\u0647 \u0628\u064A\u062A\u062D\u0648\u0651\u0644 \u0644\u0645\u0644\u064A\u0645 \u0645\u0646 \u063A\u064A\u0631 \u0643\u0633\u0648\u0631 \u0639\u0627\u064A\u0645\u0629.
function toP(v) {   // \u062C\u0646\u064A\u0647 \u0645\u0643\u062A\u0648\u0628 \u0623\u0648 \u0631\u0642\u0645 \u2192 \u0645\u0644\u064A\u0645 \u0635\u062D\u064A\u062D\u060C \u0623\u0648 null \u0644\u0648 \u0645\u0634 \u0631\u0642\u0645
  if (v === null || v === undefined) return null;
  var t = normDigits(v).replace(/[\\u066C\\u066B,\\s]/g, function (c) { return c === '\\u066B' ? '.' : ''; }).replace(/[^\\d.\\-]/g, '');
  if (t === '' || t === '-' || t === '.') return null;
  var f = parseFloat(t); if (!isFinite(f)) return null;
  return Math.round(f * 100);
}
function toInt(v) { var t = normDigits(v).replace(/[^\\d\\-]/g, ''); if (t === '' || t === '-') return null; var x = parseInt(t, 10); return isFinite(x) ? x : null; }
function fromP(p) { var n = Number(p); if (!isFinite(n)) return ''; return (Math.round(n) / 100).toFixed(2); }
function money(p) { var n = Number(p); if (!isFinite(n)) n = 0; return (Math.round(n) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function localDate(d) { d = d || new Date(); try { return d.toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' }); } catch (e) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); } }
function localStamp(d) { d = d || new Date(); try { var t = d.toLocaleTimeString('en-GB', { timeZone: 'Africa/Cairo', hour12: false, hour: '2-digit', minute: '2-digit' }); return localDate(d).split('-').reverse().join('/') + ' ' + t; } catch (e) { return localDate(d); } }
function photoSrc(p) { var v = p && p.photo ? String(p.photo) : ''; if (!v) return ''; if (v.charAt(0) === '/' || v.indexOf('http') === 0) return v; return 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(v) + '&sz=w300'; }
function setView(v) {
  S.view = v; var nav = $('nav'); if (!nav) return;
  nav.classList.toggle('hide', !S.user || v === 'login' || v === 'sale');
  ['home', 'debt', 'invn'].forEach(function (k) { var b = $('nv_' + k); if (b) b.classList.toggle('on', k === v); });
}
function applyBrand() {
  var b = (S.boot && S.boot.brand) || {};
  if (b.color) document.documentElement.style.setProperty('--pri', b.color);
  $('hTitle').innerHTML = (b.logo ? '<img class="logo" src="' + esc(b.logo) + '" alt="">' : '') + '<span>' + esc((S.boot && S.boot.store) || '\u0633\u064A\u0633\u062A\u0645 \u0627\u0644\u0645\u062D\u0644') + '</span>';
}
function role() { return S.user ? S.user.role : ''; }
function isOwner() { return role() === 'owner'; }
function isOM() { return role() === 'owner' || role() === 'manager'; }
function canReturn() { return isOM() || (S.boot && S.boot.flags.cashierReturn); }
function canAddProduct() { return isOM() || (S.boot && S.boot.flags.cashierQuickAdd); }
function canDiscount() { return isOM() || (S.boot && S.boot.flags.cashierEditDisc); }
function pname(p) { return [p.model, p.color, p.size].filter(function (x) { return String(x).trim() !== ''; }).join(' - '); }
function thumb(p) { var src = photoSrc(p); return src ? '<img class="thumb" loading="lazy" src="' + esc(src) + '" alt="">' : '<div class="thumb"></div>'; }
function beep(kind) {
  try {
    if (!soundOn()) return;
    var A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    S.ac = S.ac || new A(); var o = S.ac.createOscillator(), g = S.ac.createGain();
    o.frequency.value = kind === 'bad' ? 220 : 880; g.gain.value = 0.08; o.connect(g); g.connect(S.ac.destination);
    o.start(); o.stop(S.ac.currentTime + (kind === 'bad' ? 0.35 : 0.12));
  } catch (e) { /* \u0627\u0644\u0635\u0648\u062A \u0627\u062E\u062A\u064A\u0627\u0631\u064A */ }
}
// \u062F\u0648\u0627\u0644 \u0627\u0644\u0643\u062A\u0627\u0628\u0629: \u0628\u062A\u0627\u062E\u062F \u0645\u0639\u0631\u0651\u0641 \u0637\u0644\u0628 (reqId) \u062B\u0627\u0628\u062A \u0644\u0646\u0641\u0633 \u0627\u0644\u0639\u0645\u0644\u064A\u0629. \u0644\u0648 \u0627\u0644\u0627\u062A\u0635\u0627\u0644 \u0642\u0637\u0639 \u0648\u062F\u0648\u0633\u062A \u062A\u0627\u0646\u064A \u0628\u0646\u0641\u0633 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A\u060C \u0627\u0644\u0633\u064A\u0631\u0641\u0631 \u064A\u0639\u0631\u0641 \u0625\u0646\u0647\u0627 \u0646\u0641\u0633 \u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u0648\u0645\u0627\u064A\u0643\u0631\u0651\u0631\u0647\u0627\u0634.
var WRITE_FNS = { submitSale:1, payCustomer:1, addPayment:1, submitReturn:1, restockReturn:1, editInvoice:1, cancelInvoice:1, undoLast:1, addSupplierPayment:1, addPurchase:1, addSupplier:1, addExpense:1, addProduct:1, addProducts:1, addInvoicePhone:1, setOnlineStatus:1, settleOnline:1, submitCount:1, changePin:1 };
function newRid() {
  var a = new Uint8Array(12), t = '';
  try { (window.crypto || window.msCrypto).getRandomValues(a); } catch (e) { for (var k = 0; k < 12; k++) a[k] = Math.floor(Math.random() * 256); }
  for (var n = 0; n < a.length; n++) t += ('0' + a[n].toString(16)).slice(-2);
  return 'r' + Date.now().toString(36) + t;
}
// \u0627\u0644\u0627\u062A\u0635\u0627\u0644 \u0628\u0627\u0644\u0640 Worker: POST /api \u0639\u0644\u0649 \u0646\u0641\u0633 \u0627\u0644\u0623\u0635\u0644 (\u0645\u0633\u0627\u0631 \u0646\u0633\u0628\u064A\u060C \u0645\u0641\u064A\u0634 \u062F\u0648\u0645\u064A\u0646 \u0645\u0643\u062A\u0648\u0628 \u0641\u064A \u0627\u0644\u0643\u0648\u062F) \u0628\u0627\u0644\u0634\u0643\u0644 {fn, token, args}.
var API_BASE = '';
var CALL_TIMEOUT_MS = 25000;
function apiPost(fn, token, args) {
  var ctl = window.AbortController ? new AbortController() : null;
  var t = setTimeout(function () { if (ctl) try { ctl.abort(); } catch (e) { } }, CALL_TIMEOUT_MS);
  return fetch('/api', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ fn: fn, token: token, args: args }), signal: ctl ? ctl.signal : undefined })
    .then(function (res) {
      return res.text().then(function (txt) {
        clearTimeout(t);
        var r; try { r = JSON.parse(txt); } catch (e) { throw new Error('\u0631\u062F \u063A\u064A\u0631 \u0645\u0641\u0647\u0648\u0645 \u0645\u0646 \u0627\u0644\u0633\u064A\u0631\u0641\u0631 (' + res.status + '). \u0627\u0636\u063A\u0637 \u062A\u0627\u0646\u064A (\u0645\u0634 \u0647\u062A\u062A\u0643\u0631\u0631 \u0627\u0644\u0639\u0645\u0644\u064A\u0629).'); }
        return r;
      });
    }, function (e) { clearTimeout(t); throw e; });
}
function call(fn, args) {
  args = args || {};
  var rid = null;
  // \u0645\u0639\u0631\u0651\u0641 \u0627\u0644\u0637\u0644\u0628 \u062B\u0627\u0628\u062A \u0644\u0643\u0644 \u0639\u0645\u0644\u064A\u0629 \u0644\u062D\u062F \u0645\u0627 \u0627\u0644\u0633\u064A\u0631\u0641\u0631 \u064A\u0631\u062F \u0631\u062F \u0646\u0647\u0627\u0626\u064A\u060C \u062D\u062A\u0649 \u0644\u0648 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u062A\u0639\u062F\u0644\u062A \u0641\u064A \u0627\u0644\u0646\u0635
  if (WRITE_FNS[fn]) rid = S.rids[fn] || (S.rids[fn] = newRid());
  var sent = JSON.parse(JSON.stringify(args));
  if (rid) sent.reqId = rid;
  return new Promise(function (resolve, reject) {
    var timedOut = false;
    netStart();
    var timer = setTimeout(function () {
      timedOut = true; netEnd(); S.busy = false;
      document.querySelectorAll('button[data-busy]').forEach(function (b) { b.disabled = false; busyLabel(b, false); });
      reject(new Error('\u0627\u0644\u0634\u0628\u0643\u0629 \u0648\u0627\u0642\u0641\u0629 \u0648\u0645\u0641\u064A\u0634 \u0631\u062F \u0645\u0646 \u0627\u0644\u0633\u064A\u0631\u0641\u0631. \u0645\u062A\u0623\u0643\u062F\u0634 \u0625\u0646 \u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u0627\u062A\u0633\u062C\u0644\u062A \u2014 \u0627\u0636\u063A\u0637 \u062A\u0627\u0646\u064A\u060C \u0648\u0647\u062A\u062A\u0633\u062C\u0644 \u0645\u0631\u0629 \u0648\u0627\u062D\u062F\u0629 \u0628\u0633.'));
    }, CALL_TIMEOUT_MS);
    apiPost(fn, S.token, sent).then(function (r) {
      if (timedOut) return;
      clearTimeout(timer); netEnd();
      if (r && r.ok) { if (rid) delete S.rids[fn]; S.lastTs = Date.now(); resolve(r.data); return; }
      if (rid) delete S.rids[fn];   // \u0627\u0644\u0633\u064A\u0631\u0641\u0631 \u0631\u062F \u0628\u0634\u0643\u0644 \u0646\u0647\u0627\u0626\u064A (\u0646\u062C\u0627\u062D \u0623\u0648 \u0631\u0641\u0636) \u2192 \u0639\u0645\u0644\u064A\u0629 \u062C\u062F\u064A\u062F\u0629 \u0627\u0644\u0645\u0631\u0629 \u0627\u0644\u062C\u0627\u064A\u0629
      if (r && r.code === 'AUTH') { sessionLost(r.error); return; }
      if (r && r.code === 'MUSTCHANGE') { viewChangePin(true); return; }
      if (r && r.code !== 'DUPLICATE') beep('bad');
      reject(new Error((r && r.error) || '\u062D\u0635\u0644\u062A \u0645\u0634\u0643\u0644\u0629 \u0641\u064A \u0627\u0644\u0633\u064A\u0631\u0641\u0631. \u062C\u0631\u0651\u0628 \u062A\u0627\u0646\u064A.'));
    }).catch(function (e) {
      if (timedOut) return;
      clearTimeout(timer); netEnd();
      // \u0645\u0641\u064A\u0634 \u0631\u062F \u0648\u0627\u0636\u062D: \u0645\u0639\u0631\u0651\u0641 \u0627\u0644\u0637\u0644\u0628 \u0628\u064A\u0641\u0636\u0644 \u0632\u064A \u0645\u0627 \u0647\u0648 \u0639\u0634\u0627\u0646 \u0625\u0639\u0627\u062F\u0629 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629 \u0645\u0627\u062A\u0643\u0631\u0631\u0634 \u0627\u0644\u0639\u0645\u0644\u064A\u0629
      reject(new Error((e && /\u0631\u062F \u063A\u064A\u0631 \u0645\u0641\u0647\u0648\u0645/.test(e.message)) ? e.message : '\u062D\u0635\u0644\u062A \u0645\u0634\u0643\u0644\u0629 \u0641\u064A \u0627\u0644\u0627\u062A\u0635\u0627\u0644 \u0628\u0627\u0644\u0633\u064A\u0631\u0641\u0631. \u0644\u0648 \u0636\u063A\u0637\u062A \u062A\u0627\u0646\u064A \u0647\u062A\u062A\u0633\u062C\u0644 \u0645\u0631\u0629 \u0648\u0627\u062D\u062F\u0629 \u0628\u0633.'));
    });
  });
}
function sessionLost(msg) { saveDraft(); stopScan(); S.token = ''; S.user = null; S.boot = null; S.cart = []; S.cust = {}; closeModal(); viewLogin(); setMsg('loginMsg', (msg || '\u0633\u062C\u0651\u0644 \u062F\u062E\u0648\u0644\u0643 \u0645\u0646 \u062C\u062F\u064A\u062F') + ' \u2014 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0627\u0644\u0645\u0641\u062A\u0648\u062D\u0629 \u0627\u062A\u062D\u0641\u0638\u062A \u0648\u0647\u062A\u0631\u062C\u0639 \u0644\u0645\u0627 \u062A\u062F\u062E\u0644 \u062A\u0627\u0646\u064A \u0628\u0646\u0641\u0633 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645.', 'err'); }
// \u0645\u0624\u0634\u0631 \u0627\u062A\u0635\u0627\u0644: \u0634\u0631\u064A\u0637 \u0631\u0641\u064A\u0639 \u0641\u0648\u0642 + \u062A\u0646\u0628\u064A\u0647 \u0644\u0645\u0627 \u0627\u0644\u0646\u062A \u064A\u0642\u0637\u0639
function netStart() { S.pend = (S.pend || 0) + 1; netDraw(); }
function netEnd() { S.pend = Math.max(0, (S.pend || 0) - 1); netDraw(); }
function netDraw() { var b = $('netbar'); if (b) b.classList.toggle('on', (S.pend || 0) > 0); }
function updOffline() { var el = $('offbar'); if (el) el.classList.toggle('hide', navigator.onLine !== false); }
window.addEventListener('online', function () { updOffline(); if (S.user) bgRefresh(); });
window.addEventListener('offline', updOffline);
function setMsg(id, text, kind) { var el = $(id); if (el) el.innerHTML = text ? '<div class="msg ' + (kind || 'err') + '">' + esc(text) + '</div>' : ''; }
function openModal(html) { $('sheet').innerHTML = html; $('modal').classList.remove('hide'); }
// \u0628\u062F\u064A\u0644 \u062F\u0627\u062E\u0644\u064A \u0644\u0640 prompt/confirm (\u0628\u064A\u0634\u062A\u063A\u0644 \u0639\u0644\u0649 \u0627\u0644\u0622\u064A\u0641\u0648\u0646 \u0648\u0623\u0634\u0643\u0627\u0644\u0647 \u0632\u064A \u0628\u0627\u0642\u064A \u0627\u0644\u0634\u0627\u0634\u0627\u062A)
function askText(title, sub, ph, okLabel, cb) {
  S.askCb = cb;
  openModal('<h2>' + esc(title) + '</h2>' + (sub ? '<div class="mut">' + esc(sub) + '</div>' : '') +
    '<label>\u0627\u0644\u0633\u0628\u0628</label><input id="askInp" placeholder="' + esc(ph || '') + '" autocomplete="off"><div id="askMsg"></div>' +
    '<div class="grid" style="margin-top:10px"><button class="sec" onclick="closeModal()">\u0631\u062C\u0648\u0639</button><button class="ok" id="askBtn" onclick="askDone()">' + esc(okLabel || '\u062A\u0623\u0643\u064A\u062F') + '</button></div>');
  setTimeout(function () { if ($('askInp')) $('askInp').focus(); }, 60);
}
function askDone() { var v = ($('askInp') ? $('askInp').value.trim() : ''); if (!v) return setMsg('askMsg', '\u0644\u0627\u0632\u0645 \u062A\u0643\u062A\u0628 \u0633\u0628\u0628', 'err'); var cb = S.askCb; S.askCb = null; closeModal(); if (cb) cb(v); }
function askConfirm(text, okLabel, cb) { S.askCb = cb; openModal('<h2>' + esc(text) + '</h2><div class="grid" style="margin-top:10px"><button class="sec" onclick="closeModal()">\u0631\u062C\u0648\u0639</button><button class="ok" onclick="askYes()">' + esc(okLabel || '\u0623\u064A\u0648\u0647') + '</button></div>'); }
function askYes() { var cb = S.askCb; S.askCb = null; closeModal(); if (cb) cb(); }
function closeModal() { stopScan(); $('modal').classList.add('hide'); }
$('modal').addEventListener('click', function (e) { if (e.target.id === 'modal') closeModal(); });
function waUrl(phone, text) {
  var p = String(phone || '').replace(/[\\s\\-+]/g, '');
  if (p) { if (p.indexOf('20') === 0) { /* \u0643\u0627\u0645\u0644 */ } else if (p.charAt(0) === '0') p = '2' + p; else if (p.length === 10 && p.charAt(0) === '1') p = '20' + p; }
  return 'https://wa.me/' + p + '?text=' + encodeURIComponent(text);
}
function opt(a, ph) { return (ph === false ? '' : '<option value="">' + (ph || '\u0627\u062E\u062A\u0627\u0631') + '</option>') + a.map(function (x) { return '<option>' + esc(x) + '</option>'; }).join(''); }
function back() { return '<div style="margin-bottom:10px"><button class="sec" onclick="viewHome()">\u2B05 \u0627\u0644\u0631\u0626\u064A\u0633\u064A\u0629</button></div>'; }
function payList() { return S.boot.lists.payMethods.filter(function (x) { return x !== '\u0622\u062C\u0644' && x !== '\u062F\u0641\u0639 \u0639\u0646\u062F \u0627\u0644\u0627\u0633\u062A\u0644\u0627\u0645'; }); }
// \u0627\u0644\u0632\u0631\u0627\u0631 \u0628\u064A\u062A\u0642\u0641\u0644 \u0648\u0628\u064A\u0644\u0628\u0633 \u0639\u0644\u0627\u0645\u0629 \u0627\u0646\u062A\u0638\u0627\u0631 \u0644\u062D\u062F \u0645\u0627 \u0627\u0644\u0631\u062F \u064A\u0631\u062C\u0639\u060C \u0648\u0644\u0648 \u0645\u0641\u064A\u0634 \u0631\u062F \u0628\u064A\u0631\u062C\u0639 \u0644\u062D\u0627\u0644\u0647 (\u0634\u0648\u0641 call)
function busyLabel(b, on) {
  if (!b) return;
  if (on) { if (!b.dataset.busy) b.dataset.lbl = b.innerHTML; b.dataset.busy = '1'; b.innerHTML = '\u23F3 \u062C\u0627\u0631\u064A \u0627\u0644\u062A\u0646\u0641\u064A\u0630...'; }
  else if (b.dataset.busy) { b.innerHTML = b.dataset.lbl || b.innerHTML; delete b.dataset.busy; }
}
function guard(btnId, fn) { if (S.busy) return; S.busy = true; var b = $(btnId); if (b) b.disabled = true; busyLabel(b, true); fn(function () { S.busy = false; if (b) b.disabled = false; busyLabel(b, false); }); }

// ---------- \u0627\u0644\u062F\u062E\u0648\u0644 ----------
function viewLogin() {
  setView('login'); $('hUser').textContent = ''; $('alertbar').classList.add('hide');
  $('main').innerHTML = '<div class="card"><h2>\u062F\u062E\u0648\u0644</h2><label>\u0627\u0633\u0645 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645</label><input id="uname" autocomplete="username" placeholder="\u0645\u062B\u0627\u0644: \u0633\u0639\u062F">' +
    '<label>\u0627\u0644\u0643\u0648\u062F \u0627\u0644\u0633\u0631\u064A</label><input id="pin" type="password" inputmode="numeric" autocomplete="current-password" placeholder="\u0627\u0643\u062A\u0628 \u0627\u0644\u0643\u0648\u062F">' +
    '<div id="loginMsg"></div><button class="big" style="margin-top:10px" id="loginBtn" onclick="doLogin()">\u062F\u062E\u0648\u0644</button></div>';
  $('pin').addEventListener('keydown', function (e) { if (e.key === 'Enter') doLogin(); });
  $('uname').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('pin').focus(); });
}
function enterApp() {
  return call('bootstrap').then(function (d) {
    // \u0627\u0644\u0641\u0644\u0648\u0633 \u0644\u0627\u0632\u0645 \u062A\u064A\u062C\u064A \u0628\u0627\u0644\u0645\u0644\u064A\u0645 \u0645\u0646 \u0627\u0644\u0640 API \u2014 \u0644\u0648 \u0627\u0644\u0633\u064A\u0631\u0641\u0631 \u0645\u0634 \u0643\u062F\u0647 \u0646\u0648\u0642\u0641 \u0628\u062F\u0644 \u0645\u0627 \u0646\u0639\u0631\u0636 \u0623\u0631\u0642\u0627\u0645 \u063A\u0644\u0637
    if (!d.api || d.api.money !== 'piasters') {
      S.token = ''; S.user = null; S.boot = null;
      return setMsg('loginMsg', '\u0646\u0633\u062E\u0629 \u0627\u0644\u0633\u064A\u0631\u0641\u0631 \u0645\u0634 \u0645\u062A\u0648\u0627\u0641\u0642\u0629 \u0645\u0639 \u0646\u0633\u062E\u0629 \u0627\u0644\u0634\u0627\u0634\u0629 \u062F\u064A (\u0644\u0627\u0632\u0645 \u0627\u0644\u0641\u0644\u0648\u0633 \u062A\u064A\u062C\u064A \u0628\u0627\u0644\u0645\u0644\u064A\u0645). \u0645\u0634 \u0647\u0646\u0643\u0645\u0644 \u0639\u0634\u0627\u0646 \u0627\u0644\u0623\u0631\u0642\u0627\u0645 \u0645\u0627\u062A\u063A\u0644\u0637\u0634 \u2014 \u0643\u0644\u0651\u0645 \u0627\u0644\u0644\u064A \u0645\u0633\u0624\u0648\u0644 \u0639\u0646 \u0627\u0644\u0631\u0641\u0639.', 'err');
    }
    S.boot = d; S.user = d.user; indexCatalog(); document.title = d.store || '\u0633\u064A\u0633\u062A\u0645 \u0627\u0644\u0645\u062D\u0644';
    try { S.recent = JSON.parse(localStorage.getItem('recent') || '[]') || []; } catch (e) { S.recent = []; }
    applyBrand();
    $('hUser').textContent = d.user.name + ' \u2022 ' + ({ owner: '\u0645\u0627\u0644\u0643', manager: '\u0645\u062F\u064A\u0631', cashier: '\u0643\u0627\u0634\u064A\u0631' }[d.user.role]);
    startIdleWatch(d.idleMin); restoreDraft(); viewHome();
  });
}
function doLogin() {
  var u = $('uname').value.trim(), pin = normDigits($('pin').value).trim(); if (!u || !pin) return setMsg('loginMsg', '\u0627\u0643\u062A\u0628 \u0627\u0633\u0645 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u0648\u0627\u0644\u0643\u0648\u062F', 'err');
  if (S.busy) return; S.busy = true; $('loginBtn').disabled = true; setMsg('loginMsg', '\u062C\u0627\u0631\u064A \u0627\u0644\u062F\u062E\u0648\u0644...', 'ok');
  call('login', { user: u, pin: pin }).then(function (d) {
    S.busy = false; S.token = d.token; S.idleMin = d.idleMin;
    if (d.mustChange) return viewChangePin(true);
    return enterApp();
  }).catch(function (e) { S.busy = false; if ($('loginBtn')) $('loginBtn').disabled = false; S.token = ''; if ($('loginMsg')) setMsg('loginMsg', e.message, 'err'); });
}
function viewChangePin(forced) {
  setView('pin'); $('alertbar').classList.add('hide');
  $('main').innerHTML = (forced ? '' : back()) + '<div class="card"><h2>' + (forced ? '\u0644\u0627\u0632\u0645 \u062A\u063A\u064A\u0651\u0631 \u0627\u0644\u0643\u0648\u062F \u0627\u0644\u0633\u0631\u064A \u0642\u0628\u0644 \u0645\u0627 \u062A\u0643\u0645\u0644' : '\u062A\u063A\u064A\u064A\u0631 \u0627\u0644\u0643\u0648\u062F \u0627\u0644\u0633\u0631\u064A') + '</h2>' +
    '<label>\u0627\u0644\u0643\u0648\u062F \u0627\u0644\u062D\u0627\u0644\u064A</label><input id="op" type="password" inputmode="numeric" autocomplete="current-password">' +
    '<label>\u0627\u0644\u0643\u0648\u062F \u0627\u0644\u062C\u062F\u064A\u062F (6 \u0644\u0640 12 \u0631\u0642\u0645\u060C \u0645\u0634 \u0633\u0647\u0644 \u0627\u0644\u062A\u062E\u0645\u064A\u0646)</label><input id="np" type="password" inputmode="numeric" autocomplete="new-password">' +
    '<label>\u0623\u0639\u062F \u0643\u062A\u0627\u0628\u0629 \u0627\u0644\u0643\u0648\u062F \u0627\u0644\u062C\u062F\u064A\u062F</label><input id="np2" type="password" inputmode="numeric" autocomplete="new-password"><div id="pinMsg"></div>' +
    '<button class="big ok" style="margin-top:10px" id="pinBtn" onclick="doChangePin(' + (forced ? 'true' : 'false') + ')">\u062D\u0641\u0638 \u0627\u0644\u0643\u0648\u062F \u0627\u0644\u062C\u062F\u064A\u062F</button>' +
    (forced ? '<div style="margin-top:10px"><button class="sec" onclick="logout()">\u062E\u0631\u0648\u062C</button></div>' : '') + '</div>';
}
function doChangePin(forced) {
  var op = normDigits($('op').value).trim(), np = normDigits($('np').value).trim();
  if (!/^\\d{6,12}$/.test(np)) return setMsg('pinMsg', '\u0627\u0644\u0643\u0648\u062F \u0627\u0644\u062C\u062F\u064A\u062F \u0644\u0627\u0632\u0645 \u064A\u0643\u0648\u0646 \u0645\u0646 6 \u0644\u0640 12 \u0631\u0642\u0645', 'err');
  if (np !== normDigits($('np2').value).trim()) return setMsg('pinMsg', '\u0627\u0644\u0643\u0648\u062F\u064A\u0646 \u0645\u0634 \u0645\u062A\u0637\u0627\u0628\u0642\u064A\u0646', 'err');
  guard('pinBtn', function (done) {
    call('changePin', { oldPin: op, newPin: np }).then(function () {
      done(); if (forced) return enterApp(); setMsg('pinMsg', '\u0627\u062A\u063A\u064A\u0651\u0631 \u0627\u0644\u0643\u0648\u062F \u0627\u0644\u0633\u0631\u064A', 'ok'); $('op').value = $('np').value = $('np2').value = '';
    }).catch(function (e) { done(); setMsg('pinMsg', e.message, 'err'); });
  });
}
// \u062E\u0631\u0648\u062C \u062A\u0644\u0642\u0627\u0626\u064A \u0628\u0639\u062F \u062E\u0645\u0648\u0644 (\u0627\u0644\u0633\u064A\u0631\u0641\u0631 \u0628\u064A\u0637\u0628\u0651\u0642\u0647 \u0628\u0631\u0636\u0647\u060C \u062F\u0647 \u0628\u0633 \u0639\u0634\u0627\u0646 \u0627\u0644\u0634\u0627\u0634\u0629 \u0645\u0627\u062A\u0641\u0636\u0644\u0634 \u0645\u0641\u062A\u0648\u062D\u0629)
function startIdleWatch(min) {
  if (S.idleT) clearInterval(S.idleT); var lim = (Number(min) || 30) * 60000; S.lastTs = Date.now();
  ['click', 'keydown', 'touchstart'].forEach(function (ev) { if (!S.idleBound) document.addEventListener(ev, function () { S.lastTs = Date.now(); }, true); }); S.idleBound = true;
  S.idleT = setInterval(function () { if (S.user && Date.now() - S.lastTs > lim) { clearInterval(S.idleT); sessionLost('\u062E\u0631\u062C\u062A \u062A\u0644\u0642\u0627\u0626\u064A\u064B\u0627 \u0628\u0633\u0628\u0628 \u0639\u062F\u0645 \u0627\u0644\u0646\u0634\u0627\u0637'); } }, 20000);
}
function logout() { saveDraft(); stopScan(); if (S.idleT) clearInterval(S.idleT); S.token = ''; S.user = null; S.boot = null; S.cart = []; S.cust = {}; viewLogin(); }
// \u0645\u0633\u0648\u062F\u0629 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0627\u0644\u0645\u0641\u062A\u0648\u062D\u0629 (\u0628\u062A\u062A\u062D\u0641\u0638 \u0645\u062D\u0644\u064A\u064B\u0627 \u0639\u0644\u0649 \u0646\u0641\u0633 \u0627\u0644\u062C\u0647\u0627\u0632 \u0648\u062A\u0631\u062C\u0639 \u0644\u0646\u0641\u0633 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u0628\u0633)
function draftKey() { return 'draft:' + ((S.user && S.user.name) || ''); }
function saveDraft() {
  try {
    if (!S.user) return;
    var c = S.cust || {};
    if (!S.cart.length && !(c.name || c.phone)) { localStorage.removeItem(draftKey()); return; }
    localStorage.setItem(draftKey(), JSON.stringify({ cart: S.cart, cust: c, mode: S.mode, at: Date.now() }));
  } catch (e) { /* \u0645\u0641\u064A\u0634 \u062A\u062E\u0632\u064A\u0646 */ }
}
function clearDraft() { try { if (S.user) localStorage.removeItem(draftKey()); } catch (e) { } }
function restoreDraft() {
  S.cart = []; S.cust = {}; S.restored = 0;
  try {
    var raw = localStorage.getItem(draftKey()); if (!raw) return;
    var d = JSON.parse(raw); if (!d || !d.cart || !d.cart.length) return;
    S.cart = d.cart; S.cust = d.cust || {}; S.mode = d.mode === 'online' ? 'online' : 'sale'; S.restored = d.cart.length;
  } catch (e) { }
}
window.addEventListener('beforeunload', function (e) { if (S.cart && S.cart.length) { e.preventDefault(); e.returnValue = ''; return ''; } });
window.addEventListener('pagehide', function () { saveDraft(); });
document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') saveDraft(); });
// \u0645\u0627\u0633\u062D \u0628\u0627\u0631\u0643\u0648\u062F USB/\u0628\u0644\u0648\u062A\u0648\u062B \u0628\u064A\u0643\u062A\u0628 \u0623\u0631\u0642\u0627\u0645 \u0648Enter \u2014 \u0628\u0646\u0644\u0645\u0651\u0647\u0645 \u062D\u062A\u0649 \u0644\u0648 \u0627\u0644\u062A\u0631\u0643\u064A\u0632 \u0645\u0634 \u0641\u064A \u062E\u0627\u0646\u0629 \u0627\u0644\u0628\u062D\u062B
var scanBuf = '', scanT = 0;
document.addEventListener('keydown', function (e) {
  if (S.view !== 'sale' || !S.boot) return;
  var t = e.target, tag = t && t.tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || (t && t.isContentEditable)) return;
  if (e.key === 'Enter') { if (scanBuf.length >= 4) { var c = scanBuf; scanBuf = ''; addByCode(c); } return; }
  if (e.key.length === 1) { var now = Date.now(); if (now - scanT > 400) scanBuf = ''; scanT = now; scanBuf += e.key; }
}, true);
function indexCatalog() { S.byModel = {}; S.boot.products.forEach(function (p) { (S.byModel[p.model] = S.byModel[p.model] || []).push(p); }); updateAlert(); }
function bgRefresh() { call('bootstrap').then(function (d) { S.boot = d; indexCatalog(); S.stale = false; }).catch(function () { S.stale = true; if (S.view === 'sale' && $('saleToast')) saleNotice('\u0645\u0634 \u0642\u0627\u062F\u0631 \u0623\u062D\u064A\u0651\u0646 \u0627\u0644\u0623\u0633\u0639\u0627\u0631 \u0648\u0627\u0644\u0645\u062E\u0632\u0648\u0646 \u062F\u0644\u0648\u0642\u062A\u064A. \u0627\u0644\u0645\u0639\u0631\u0648\u0636 \u0645\u0645\u0643\u0646 \u064A\u0643\u0648\u0646 \u0642\u062F\u064A\u0645 \u2014 \u062C\u0631\u0651\u0628 \u062A\u0627\u0646\u064A \u0628\u0639\u062F \u0634\u0648\u064A\u0629.', 'warn'); }); }
function refresh(next) { bgRefresh(); if (next) next(); return Promise.resolve(); }
function bumpStock(code, delta) {
  var p = S.boot.products.filter(function (x) { return x.code === code; })[0];
  if (p) { p.avail = Math.max(0, p.avail + delta); if (p.avail <= 0) p.status = '\u0646\u0641\u062F'; else if (p.status === '\u0646\u0641\u062F') p.status = ''; }
  if (S.inv) { var q = S.inv.filter(function (x) { return x.code === code; })[0]; if (q) { q.avail = Math.max(0, (Number(q.avail) || 0) + delta); if (q.avail <= 0) q.status = '\u0646\u0641\u062F'; else if (q.status === '\u0646\u0641\u062F') q.status = ''; } }
}
function updateAlert() {
  var a = S.boot.alerts, el = $('alertbar');
  if (a.out + a.low > 0) { el.textContent = '\u26A0 ' + (a.out ? a.out + ' \u0635\u0646\u0641 \u062E\u0644\u0635' : '') + (a.out && a.low ? ' \u0648' : '') + (a.low ? a.low + ' \u0635\u0646\u0641 \u0642\u0627\u0631\u0628 \u0639\u0644\u0649 \u0627\u0644\u062E\u0644\u0627\u0635' : '') + ' \u2014 \u0627\u0636\u063A\u0637 \u0644\u0644\u062A\u0641\u0627\u0635\u064A\u0644'; el.classList.remove('hide'); }
  else el.classList.add('hide');
}

// ---------- \u0627\u0644\u0631\u0626\u064A\u0633\u064A\u0629 ----------
function viewHome() {
  stopScan(); setView('home');
  var h = '';
  (S.boot.capacityWarnings || []).forEach(function (w) { h += '<div class="msg warn">' + esc(w) + '</div>'; });
  if (S.restored) { h += '<div class="msg ok">\u0631\u062C\u0651\u0639\u062A \u0641\u0627\u062A\u0648\u0631\u0629 \u0645\u0641\u062A\u0648\u062D\u0629 \u0641\u064A\u0647\u0627 ' + S.restored + ' \u0635\u0646\u0641 \u2014 \u0643\u0645\u0651\u0644 \u0645\u0646 \xAB\u0641\u0627\u062A\u0648\u0631\u0629 \u0628\u064A\u0639\xBB.</div>'; S.restored = 0; }
  h += '<div class="grid menu"><button onclick="viewSale(false)">\u{1F6D2} \u0641\u0627\u062A\u0648\u0631\u0629 \u0628\u064A\u0639</button><button onclick="viewSale(true)">\u{1F310} \u0637\u0644\u0628 \u0623\u0648\u0646\u0644\u0627\u064A\u0646</button>' +
    '<button onclick="viewDebtors()">\u{1F4B0} \u062F\u064A\u0648\u0646 \u0627\u0644\u0639\u0645\u0644\u0627\u0621</button><button onclick="viewInvoices()">\u{1F50E} \u0641\u0648\u0627\u062A\u064A\u0631 \u0648\u0639\u0645\u0644\u0627\u0621</button>' +
    '<button onclick="viewInventory()">\u{1F4E6} \u0627\u0644\u0645\u062E\u0632\u0648\u0646</button><button onclick="viewOnline()">\u{1F69A} \u0645\u062A\u0627\u0628\u0639\u0629 \u0627\u0644\u0623\u0648\u0646\u0644\u0627\u064A\u0646</button>';
  if (canReturn()) h += '<button onclick="viewReturn()">\u21A9\uFE0F \u0645\u0631\u062A\u062C\u0639</button>';
  if (canAddProduct()) h += '<button onclick="viewProduct()">\u2795 \u0635\u0646\u0641 \u062C\u062F\u064A\u062F</button>';
  if (isOM()) h += '<button onclick="viewBulk()">\u{1F9E9} \u0623\u0635\u0646\u0627\u0641 \u0628\u0627\u0644\u0645\u0642\u0627\u0633\u0627\u062A/\u0625\u0643\u0633\u0644</button>';
  if (isOM()) h += '<button onclick="viewDead()">\u{1F40C} \u0628\u0636\u0627\u0639\u0629 \u0631\u0627\u0643\u062F\u0629</button>';
  if (isOM()) h += '<button onclick="viewBuy()">\u{1F4E5} \u0634\u0631\u0627\u0621 \u0628\u0636\u0627\u0639\u0629</button><button onclick="viewCount()">\u{1F4CB} \u062C\u0631\u062F \u0648\u062A\u0633\u0648\u064A\u0629</button><button onclick="viewPending()">\u23F3 \u0645\u0631\u062A\u062C\u0639\u0627\u062A \u062A\u0646\u062A\u0638\u0631 \u0627\u0639\u062A\u0645\u0627\u062F</button><button onclick="viewSummary()">\u{1F4CA} \u0645\u0644\u062E\u0635 \u0627\u0644\u064A\u0648\u0645</button>';
  if (isOwner()) h += '<button onclick="viewSuppliers()">\u{1F3ED} \u0627\u0644\u0645\u0648\u0631\u062F\u064A\u0646</button><button onclick="viewExpense()">\u{1F9FE} \u0645\u0635\u0631\u0648\u0641</button><button onclick="viewLog()">\u{1F558} \u0633\u062C\u0644 \u0627\u0644\u0639\u0645\u0644\u064A\u0627\u062A</button><button onclick="viewLists()">\u2699\uFE0F \u0627\u0644\u0642\u0648\u0627\u0626\u0645 \u0648\u0627\u0644\u0627\u062E\u062A\u064A\u0627\u0631\u0627\u062A</button><button onclick="viewBrand()">\u{1F3A8} \u0647\u0648\u064A\u0629 \u0627\u0644\u0645\u062D\u0644</button>';
  h += '</div><div class="center" style="margin-top:16px"><button class="sec" onclick="viewChangePin(false)">\u{1F511} \u062A\u063A\u064A\u064A\u0631 \u0627\u0644\u0643\u0648\u062F \u0627\u0644\u0633\u0631\u064A</button> <button class="sec" onclick="logout()">\u062E\u0631\u0648\u062C</button></div>';
  $('main').innerHTML = h;
}

// ---------- \u0627\u0644\u0628\u062D\u062B \u0627\u0644\u0630\u0643\u064A ----------
function matches(p, q) {
  var hay = normDigits(p.code + ' ' + p.model + ' ' + p.color + ' ' + p.size + ' ' + p.barcode).toLowerCase();
  return normDigits(q).toLowerCase().split(/\\s+/).filter(Boolean).every(function (t) { return hay.indexOf(t) >= 0; });
}
function findProducts(q) {
  q = normDigits(String(q || '')).trim(); if (!q) return [];
  var low = q.toLowerCase();
  var list = S.boot.products.filter(function (p) { return matches(p, q); });
  list.sort(function (a, b) {
    var sa = (a.code.toLowerCase() === low || a.barcode === q ? 0 : (a.code.toLowerCase().indexOf(low) === 0 || a.model.toLowerCase().indexOf(low) === 0 ? 1 : 2));
    var sb = (b.code.toLowerCase() === low || b.barcode === q ? 0 : (b.code.toLowerCase().indexOf(low) === 0 || b.model.toLowerCase().indexOf(low) === 0 ? 1 : 2));
    return sa - sb;
  });
  return list.slice(0, 12);
}
function exactProduct(q) {
  q = normDigits(String(q || '')).trim(); if (!q) return null;
  var low = q.toLowerCase();
  return S.boot.products.filter(function (p) { return normDigits(p.barcode) === q || p.code.toLowerCase() === low; })[0] || null;
}
function resHtml(list, fn) {
  if (!list.length) return '<div class="mut" style="padding:8px 0">\u0645\u0641\u064A\u0634 \u0635\u0646\u0641 \u0645\u0637\u0627\u0628\u0642. \u0644\u0648 \u0627\u0644\u0635\u0646\u0641 \u0645\u0634 \u0645\u0633\u062C\u0644\u060C \u0627\u0637\u0644\u0628 \u0645\u0646 \u0627\u0644\u0645\u062F\u064A\u0631 \u0623\u0648 \u0627\u0644\u0645\u0627\u0644\u0643 \u064A\u0636\u064A\u0641\u0647.</div>';
  return list.map(function (p) {
    return '<div class="res" data-code="' + esc(p.code) + '" onclick="' + fn + '(this.dataset.code,true)">' + thumb(p) + '<div style="flex:1;min-width:0"><div>' + esc(pname(p)) + '</div>' +
      '<div class="mut">' + esc(p.code) + (p.price ? ' \u2022 ' + money(p.price) + ' \u062C.\u0645' : '') + '</div></div><div class="' + (p.avail <= 0 ? 'badtxt' : (p.status === '\u0642\u0627\u0631\u0628 \u0639\u0644\u0649 \u0627\u0644\u0646\u0641\u0627\u062F' ? 'badtxt' : 'oktxt')) + '">' + (p.avail <= 0 ? '\u062E\u0644\u0635' : '\u0645\u062A\u0627\u062D ' + p.avail) + '</div></div>';
  }).join('');
}

// ---------- \u0645\u0627\u0633\u062D \u0627\u0644\u0628\u0627\u0631\u0643\u0648\u062F \u0628\u0627\u0644\u0643\u0627\u0645\u064A\u0631\u0627 (\u0627\u062E\u062A\u064A\u0627\u0631\u064A) ----------
function stopScan() { if (S.stream) { S.stream.getTracks().forEach(function (t) { t.stop(); }); S.stream = null; } S.scanning = false; }
function scanBarcode(onCode) {
  if (!('BarcodeDetector' in window) || !navigator.mediaDevices) return openModal('<h2>\u0627\u0644\u0643\u0627\u0645\u064A\u0631\u0627 \u0645\u0634 \u0645\u062F\u0639\u0648\u0645\u0629 \u0641\u064A \u0627\u0644\u0645\u062A\u0635\u0641\u062D \u062F\u0647</h2><div class="mut">\u0627\u0644\u0645\u062A\u0635\u0641\u062D \u062F\u0647 \u0645\u0627\u064A\u0642\u0631\u0627\u0634 \u0627\u0644\u0628\u0627\u0631\u0643\u0648\u062F \u0645\u0646 \u0627\u0644\u0643\u0627\u0645\u064A\u0631\u0627. \u0627\u0633\u062A\u062E\u062F\u0645 \u0645\u0627\u0633\u062D \u0628\u0627\u0631\u0643\u0648\u062F \u0623\u0648 \u0627\u0643\u062A\u0628 \u0627\u0644\u0643\u0648\u062F \u0641\u064A \u062E\u0627\u0646\u0629 \u0627\u0644\u0628\u062D\u062B.</div><button class="big sec" style="margin-top:10px" onclick="closeModal()">\u062A\u0645\u0627\u0645</button>');
  openModal('<h2>\u0648\u062C\u0651\u0647 \u0627\u0644\u0643\u0627\u0645\u064A\u0631\u0627 \u0639\u0644\u0649 \u0627\u0644\u0628\u0627\u0631\u0643\u0648\u062F</h2><video id="vid" autoplay playsinline style="width:100%;border-radius:10px;background:#000"></video><button class="big sec" style="margin-top:10px" onclick="closeModal()">\u0625\u0644\u063A\u0627\u0621</button>');
  var det = new BarcodeDetector();
  navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(function (st) {
    S.stream = st; S.scanning = true; var v = $('vid'); v.srcObject = st;
    (function loop() {
      if (!S.scanning) return;
      det.detect(v).then(function (codes) { if (codes.length) { var c = codes[0].rawValue; closeModal(); onCode(c); } else setTimeout(loop, 250); }).catch(function () { setTimeout(loop, 400); });
    })();
  }).catch(function () { photoBarcodeModal(onCode); });
}
// \u0628\u062F\u064A\u0644 \u0644\u0648 \u0627\u0644\u0643\u0627\u0645\u064A\u0631\u0627 \u0627\u0644\u0645\u0628\u0627\u0634\u0631\u0629 \u0645\u0634 \u0645\u062A\u0627\u062D\u0629 (\u0632\u064A \u0635\u0641\u062D\u0627\u062A Apps Script): \u062A\u0635\u0648\u064A\u0631 \u0627\u0644\u0628\u0627\u0631\u0643\u0648\u062F \u0628\u0643\u0627\u0645\u064A\u0631\u0627 \u0627\u0644\u0645\u0648\u0628\u0627\u064A\u0644 \u0627\u0644\u0639\u0627\u062F\u064A\u0629 \u0648\u0642\u0631\u0627\u0621\u062A\u0647 \u0645\u0646 \u0627\u0644\u0635\u0648\u0631\u0629
function photoBarcodeModal(onCode) {
  S.bcCb = onCode;
  openModal('<h2>\u0627\u0644\u0643\u0627\u0645\u064A\u0631\u0627 \u0627\u0644\u0645\u0628\u0627\u0634\u0631\u0629 \u0645\u0634 \u0645\u062A\u0627\u062D\u0629 \u0647\u0646\u0627</h2><div class="mut">\u0627\u0636\u063A\u0637 \u0627\u0644\u0632\u0631\u0627\u0631 \u0648\u0635\u0648\u0651\u0631 \u0627\u0644\u0628\u0627\u0631\u0643\u0648\u062F \u0628\u0643\u0627\u0645\u064A\u0631\u0627 \u0627\u0644\u0645\u0648\u0628\u0627\u064A\u0644\u060C \u0648\u0647\u0642\u0631\u0627\u0647 \u0645\u0646 \u0627\u0644\u0635\u0648\u0631\u0629.</div>' +
    '<label class="big ok" style="display:block;text-align:center;margin-top:10px;padding:14px;border-radius:10px;background:var(--pri);color:#fff;cursor:pointer">\u{1F4F8} \u0635\u0648\u0651\u0631 \u0627\u0644\u0628\u0627\u0631\u0643\u0648\u062F<input id="bcfile" type="file" accept="image/*" capture="environment" style="display:none" onchange="photoBarcodeDone(this)"></label>' +
    '<div id="bcMsg"></div><button class="big sec" style="margin-top:10px" onclick="closeModal()">\u0625\u0644\u063A\u0627\u0621</button>');
}
function photoBarcodeDone(inp) {
  var f = inp.files && inp.files[0]; if (!f) return;
  if (!('BarcodeDetector' in window) || !window.createImageBitmap) return setMsg('bcMsg', '\u0627\u0644\u0645\u062A\u0635\u0641\u062D \u062F\u0647 \u0645\u0634 \u0628\u064A\u0642\u0631\u0627 \u0627\u0644\u0628\u0627\u0631\u0643\u0648\u062F \u0645\u0646 \u0627\u0644\u0635\u0648\u0631\u0629. \u0627\u0643\u062A\u0628 \u0627\u0644\u0643\u0648\u062F \u0623\u0648 \u0627\u0633\u062A\u062E\u062F\u0645 \u0642\u0627\u0631\u0626 \u0628\u0627\u0631\u0643\u0648\u062F.', 'err');
  setMsg('bcMsg', '\u0628\u0642\u0631\u0627 \u0627\u0644\u0635\u0648\u0631\u0629...', 'ok');
  createImageBitmap(f).then(function (bmp) { return new BarcodeDetector().detect(bmp); }).then(function (codes) {
    if (codes && codes.length) { var cb = S.bcCb; closeModal(); if (cb) cb(codes[0].rawValue); }
    else { inp.value = ''; setMsg('bcMsg', '\u0645\u0642\u062F\u0631\u062A\u0634 \u0623\u0642\u0631\u0627 \u0628\u0627\u0631\u0643\u0648\u062F \u0641\u064A \u0627\u0644\u0635\u0648\u0631\u0629. \u0642\u0631\u0651\u0628 \u0648\u062E\u0644\u064A \u0627\u0644\u0625\u0636\u0627\u0621\u0629 \u0643\u0648\u064A\u0633\u0629 \u0648\u0635\u0648\u0651\u0631 \u062A\u0627\u0646\u064A.', 'err'); }
  }).catch(function () { inp.value = ''; setMsg('bcMsg', '\u0645\u0642\u062F\u0631\u062A\u0634 \u0623\u0642\u0631\u0627 \u0627\u0644\u0635\u0648\u0631\u0629. \u062C\u0631\u0651\u0628 \u062A\u0635\u0648\u0651\u0631 \u062A\u0627\u0646\u064A.', 'err'); });
}

// ---------- \u0641\u0627\u062A\u0648\u0631\u0629 \u0627\u0644\u0628\u064A\u0639 / \u0637\u0644\u0628 \u0623\u0648\u0646\u0644\u0627\u064A\u0646 ----------
// \u062E\u0627\u0646\u0627\u062A \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0627\u0644\u0644\u064A \u0628\u062A\u062A\u062D\u0641\u0638 \u0645\u0639 \u0627\u0644\u0645\u0633\u0648\u062F\u0629 (\u0628\u062A\u0641\u0636\u0644 \u0645\u0648\u062C\u0648\u062F\u0629 \u0644\u0648 \u0627\u0644\u0634\u0627\u0634\u0629 \u0627\u062A\u063A\u064A\u0651\u0631\u062A \u0623\u0648 \u0627\u0644\u062C\u0644\u0633\u0629 \u0642\u0641\u0644\u062A)
var SALE_FIELDS = { cname: 'name', cphone: 'phone', snote: 'note', oaddr: 'addr', ocomp: 'comp', ofee: 'fee', ocs: 'cs', paid: 'paid' };
function saleField(k) { var el = $(k); if (!el) return; S.cust = S.cust || {}; S.cust[SALE_FIELDS[k]] = el.value; saveDraft(); }
function fillSaleFields() { Object.keys(SALE_FIELDS).forEach(function (k) { var el = $(k); if (!el) return; var v = (S.cust || {})[SALE_FIELDS[k]]; if (v !== undefined && v !== null && v !== '') el.value = v; }); }
function viewSale(online) {
  var want = online ? 'online' : 'sale';
  // \u0641\u0627\u062A\u0648\u0631\u0629 \u0645\u0641\u062A\u0648\u062D\u0629 \u0648\u0645\u0639\u0646\u0627\u0647\u0627 \u0647\u064A\u062A\u063A\u064A\u0631\u061F \u0628\u0646\u0633\u0623\u0644 \u0627\u0644\u0623\u0648\u0644 \u0628\u062F\u0644 \u0645\u0627 \u0627\u0644\u0637\u0644\u0628 \u0627\u0644\u0623\u0648\u0646\u0644\u0627\u064A\u0646 \u064A\u062A\u062D\u0648\u0651\u0644 \u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0645\u062D\u0644 \u0641\u064A \u0627\u0644\u0633\u0643\u0648\u062A
  if (S.cart.length && S.mode && S.mode !== want && S.modeOk !== want) {
    var fromT = S.mode === 'online' ? '\u0637\u0644\u0628 \u0623\u0648\u0646\u0644\u0627\u064A\u0646' : '\u0641\u0627\u062A\u0648\u0631\u0629 \u0628\u064A\u0639', toT = online ? '\u0637\u0644\u0628 \u0623\u0648\u0646\u0644\u0627\u064A\u0646' : '\u0641\u0627\u062A\u0648\u0631\u0629 \u0628\u064A\u0639';
    return askConfirm('\u0641\u064A ' + fromT + ' \u0645\u0641\u062A\u0648\u062D\u0629 \u0641\u064A\u0647\u0627 ' + S.cart.length + ' \u0635\u0646\u0641. \u062A\u062D\u0648\u0651\u0644\u0647\u0627 \u0644\u0640' + toT + '\u061F', '\u062D\u0648\u0651\u0644\u0647\u0627', function () { S.modeOk = want; viewSale(online); });
  }
  S.modeOk = null;
  setView('sale'); S.mode = want; S.credit = false; S.sameAs = ''; S.matchDone = ''; S.cust = S.cust || {}; var L = S.boot.lists;
  var chOpts = L.channels.filter(function (c) { return c !== '\u0623\u0648\u0646\u0644\u0627\u064A\u0646'; }); if (!chOpts.length) chOpts = L.channels.slice();
  var top = (S.boot.top || []).map(function (m) { return '<span class="chip" data-m="' + esc(m) + '" onclick="pickModel(this.dataset.m)">' + esc(m) + '</span>'; }).join('');
  var onl = online ? '<div class="card"><h2>\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0637\u0644\u0628</h2><label>\u0627\u0644\u0639\u0646\u0648\u0627\u0646</label><input id="oaddr" oninput="saleField(\\'oaddr\\')"><div class="grid"><div><label>\u0634\u0631\u0643\u0629 \u0627\u0644\u0634\u062D\u0646</label><select id="ocomp" onchange="saleField(\\'ocomp\\')">' + opt(L.ship) + '</select></div>' +
    '<div><label>\u0623\u062C\u0631\u0629 \u0627\u0644\u0634\u062D\u0646 \u0639\u0644\u064A\u0646\u0627</label><input id="ofee" type="text" inputmode="decimal" value="0" oninput="saleField(\\'ofee\\');updateTotals()"></div></div>' +
    '<label>\u0634\u062D\u0646 \u0628\u064A\u062F\u0641\u0639\u0647 \u0627\u0644\u0639\u0645\u064A\u0644 \u0641\u0648\u0642 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 (\u0633\u064A\u0628\u0647 0 \u0644\u0648 \u0627\u0644\u0634\u062D\u0646 \u0645\u062C\u0627\u0646\u064A \u0648\u0627\u0644\u0645\u062D\u0644 \u0645\u062A\u062D\u0645\u0644\u0647)</label><input id="ocs" type="text" inputmode="decimal" value="0" oninput="saleField(\\'ocs\\');updateTotals()">' +
    '<label><input type="checkbox" id="ocod" checked style="width:auto" onchange="renderCart()"> \u0627\u0644\u062F\u0641\u0639 \u0639\u0646\u062F \u0627\u0644\u0627\u0633\u062A\u0644\u0627\u0645 (\u0627\u0644\u0641\u0644\u0648\u0633 \u0639\u0646\u062F \u0634\u0631\u0643\u0629 \u0627\u0644\u0634\u062D\u0646)</label><div class="mut" id="codNote"></div></div>' : '';
  $('main').innerHTML = back() +
    '<div class="card"><h2>' + (online ? '\u0637\u0644\u0628 \u0623\u0648\u0646\u0644\u0627\u064A\u0646' : '\u0641\u0627\u062A\u0648\u0631\u0629 \u0628\u064A\u0639') + '</h2>' +
    '<div style="display:flex;gap:8px"><input id="q" placeholder="\u0627\u0628\u062D\u062B \u0628\u0627\u0644\u0627\u0633\u0645 \u0623\u0648 \u0627\u0644\u0643\u0648\u062F \u0623\u0648 \u0627\u0644\u0628\u0627\u0631\u0643\u0648\u062F..." oninput="renderSearch()" onkeydown="searchKey(event)" autocomplete="off" enterkeyhint="done" autocapitalize="off" spellcheck="false">' +
    ('<button class="sec" onclick="scanBarcode(addByCode)">\u{1F4F7}</button>') + '</div>' +
    '<div id="results"></div>' + (top ? '<div class="mut" style="margin-top:8px">\u0627\u0644\u0623\u0643\u062B\u0631 \u0645\u0628\u064A\u0639\u0627\u064B</div><div class="chips">' + top + '</div>' : '') +
    '<details style="margin-top:6px"><summary class="mut">\u062A\u0635\u0641\u062D \u0628\u0627\u0644\u0645\u0648\u062F\u064A\u0644</summary><div id="models" class="chips"></div></details></div>' +
    '<div class="card"><h2>\u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629</h2><div id="cart"></div><div id="saleMsg"></div></div>' + onl +
    '<div class="card" id="checkout">' + (online ? '' : (chOpts.length === 1 ? '<input type="hidden" id="channel" value="' + esc(chOpts[0]) + '">' : '<label>\u0627\u0644\u0642\u0646\u0627\u0629</label><select id="channel">' + opt(chOpts) + '</select>')) +
    '<div id="payBox"><label>\u0627\u0644\u062F\u0641\u0639</label><div class="grid"><button class="ok" id="pmode_full" onclick="setPayMode(false)">\u062F\u0641\u0639 \u0643\u0627\u0645\u0644</button><button class="sec" id="pmode_credit" onclick="setPayMode(true)">\u0622\u062C\u0644 / \u062F\u0641\u0639 \u062C\u0632\u0621</button></div>' +
    '<div id="pmWrap"><label id="pmLabel">\u0637\u0631\u064A\u0642\u0629 \u0627\u0644\u062F\u0641\u0639</label><select id="pm">' + opt(payList()) + '</select></div>' +
    '<div id="paidWrap" class="hide"><label>\u0627\u0644\u0645\u062F\u0641\u0648\u0639 \u0627\u0644\u0622\u0646 (\u0633\u064A\u0628\u0647 \u0641\u0627\u0636\u064A \u0644\u0648 \u0644\u0633\u0647 \u0645\u0627 \u062F\u0641\u0639\u0634)</label><input id="paid" type="text" inputmode="decimal" oninput="saleField(\\'paid\\');updateTotals()"></div>' +
    '<div id="credit" class="hide"><div class="msg warn">\u0628\u064A\u0639 \u0622\u062C\u0644: \u0627\u0633\u0645 \u0627\u0644\u0639\u0645\u064A\u0644 \u0645\u0637\u0644\u0648\u0628. \u0631\u0642\u0645 \u0627\u0644\u062A\u0644\u064A\u0641\u0648\u0646 \u0627\u062E\u062A\u064A\u0627\u0631\u064A \u0644\u0643\u0646 \u0645\u0641\u064A\u062F \u0639\u0634\u0627\u0646 \u062A\u0628\u0639\u062A \u062A\u0630\u0643\u064A\u0631 \u0648\u0627\u062A\u0633\u0627\u0628.</div></div></div>' +
    '<label>\u0627\u0633\u0645 \u0627\u0644\u0639\u0645\u064A\u0644' + (online ? '' : ' (\u0627\u062E\u062A\u064A\u0627\u0631\u064A\u060C \u0648\u0645\u0637\u0644\u0648\u0628 \u0644\u0648 \u0622\u062C\u0644)') + '</label><input id="cname" list="custs" oninput="S.sameAs=\\'\\';S.matchDone=\\'\\';fillPhone();saleField(\\'cname\\')"><datalist id="custs">' + (S.boot.customers || []).map(function (c) { return '<option value="' + esc(c.name) + '">'; }).join('') + '</datalist>' +
    '<label>\u0631\u0642\u0645 \u062A\u0644\u064A\u0641\u0648\u0646 \u0627\u0644\u0639\u0645\u064A\u0644 / \u0648\u0627\u062A\u0633\u0627\u0628' + (online ? '' : ' (\u0627\u062E\u062A\u064A\u0627\u0631\u064A)') + '</label><input id="cphone" type="tel" inputmode="tel" oninput="saleField(\\'cphone\\')">' +
    '<label>\u0645\u0644\u0627\u062D\u0638\u0629 (\u0627\u062E\u062A\u064A\u0627\u0631\u064A)</label><input id="snote" oninput="saleField(\\'snote\\')"></div>' +
    '<div class="mut" style="text-align:center;margin:8px 0 90px"><a href="#" id="sndLink" onclick="toggleSound();return false"></a></div>' +
    '<div id="saleToast" aria-live="polite"></div>' +
    '<div class="bar"><div>\u0627\u0644\u0625\u062C\u0645\u0627\u0644\u064A<div class="tot" id="total">0</div><div class="mut" id="pcount"></div></div><button class="ok" id="saveSale" onclick="reviewSale()">\u0645\u0631\u0627\u062C\u0639\u0629 \u0648\u062D\u0641\u0638</button></div>';
  renderModels(); fillSaleFields(); renderCart(); if (!online && chOpts.length > 1) $('channel').value = chOpts[0]; soundLabel();
  if ($('q') && window.matchMedia && !window.matchMedia('(pointer: coarse)').matches) $('q').focus();
}
function renderSearch() {
  var q = $('q').value;
  if (!q.trim()) { $('results').innerHTML = ''; return; }
  var all = S.boot.products.filter(function (p) { return matches(p, q); });
  $('results').innerHTML = resHtml(findProducts(q), 'addByCode') + (all.length > 12 ? '<div class="mut center">\u0641\u064A\u0647 ' + all.length + ' \u0646\u062A\u064A\u062C\u0629 \u2014 \u0628\u062A\u0638\u0647\u0631 \u0623\u0648\u0644 12. \u0643\u0645\u0651\u0644 \u062D\u0631\u0648\u0641 \u0623\u0648 \u0627\u0643\u062A\u0628 \u0627\u0644\u0643\u0648\u062F.</div>' : '');
}
function searchKey(e) {
  if (e.key !== 'Enter') return; e.preventDefault();
  var q = $('q').value, ex = exactProduct(q), list = findProducts(q);
  if (ex) addByCode(ex.code); else if (list.length === 1) addByCode(list[0].code);
}
// keep=true: \u0645\u0646 \u0642\u0627\u064A\u0645\u0629 \u0627\u0644\u0646\u062A\u0627\u0626\u062C \u2014 \u0628\u0646\u0633\u064A\u0628 \u0627\u0644\u0628\u062D\u062B \u0632\u064A \u0645\u0627 \u0647\u0648 \u0639\u0634\u0627\u0646 \u0636\u063A\u0637\u0629 \u062A\u0627\u0646\u064A\u0629 \u062A\u0632\u0648\u062F \u0642\u0637\u0639\u0629 \u062A\u0627\u0646\u064A\u0629
function addByCode(code, keep) {
  code = normDigits(code);
  var p = S.boot.products.filter(function (x) { return x.code === code; })[0] || exactProduct(code);
  if (!p) return setMsg('saleMsg', '\u0627\u0644\u0643\u0648\u062F "' + code + '" \u0645\u0634 \u0645\u0648\u062C\u0648\u062F. \u0644\u0648 \u0627\u0644\u0635\u0646\u0641 \u062C\u062F\u064A\u062F \u0627\u0637\u0644\u0628 \u0645\u0646 \u0627\u0644\u0645\u062F\u064A\u0631 \u064A\u0636\u064A\u0641\u0647.', 'err');
  addToCart(p);
  if ($('q')) { if (!keep) { $('q').value = ''; $('results').innerHTML = ''; } $('q').focus(); }
}
function renderModels() {
  if (!$('models')) return;
  var ks = Object.keys(S.byModel);
  $('models').innerHTML = ks.slice(0, 80).map(function (m) { return '<span class="chip" data-m="' + esc(m) + '" onclick="pickModel(this.dataset.m)">' + esc(m) + '</span>'; }).join('') + (ks.length > 80 ? '<div class="mut">\u0645\u0639\u0631\u0648\u0636 \u0623\u0648\u0644 80 \u0645\u0648\u062F\u064A\u0644 \u0645\u0646 ' + ks.length + ' \u2014 \u0627\u0633\u062A\u062E\u062F\u0645 \u0627\u0644\u0628\u062D\u062B \u0641\u0648\u0642.</div>' : '');
}
function pickModel(m) {
  var items = S.byModel[m] || [], colors = []; items.forEach(function (i) { if (colors.indexOf(i.color) < 0) colors.push(i.color); });
  if (colors.length === 1) return pickColor(m, colors[0]);
  openModal('<h2>' + esc(m) + '</h2><div class="mut">\u0627\u062E\u062A\u0627\u0631 \u0627\u0644\u0644\u0648\u0646</div><div class="chips">' + colors.map(function (c) {
    return '<span class="chip" data-m="' + esc(m) + '" data-c="' + esc(c) + '" onclick="pickColor(this.dataset.m,this.dataset.c)">' + esc(c || '\u0628\u062F\u0648\u0646 \u0644\u0648\u0646') + '</span>'; }).join('') + '</div>');
}
function pickColor(m, c) {
  var items = (S.byModel[m] || []).filter(function (i) { return i.color === c; });
  if (items.length === 1) { closeModal(); return addToCart(items[0]); }
  var cols = []; (S.byModel[m] || []).forEach(function (i) { if (cols.indexOf(i.color) < 0) cols.push(i.color); });
  openModal('<h2>' + esc(m) + (c ? ' - ' + esc(c) : '') + '</h2><div class="mut">\u0627\u062E\u062A\u0627\u0631 \u0627\u0644\u0645\u0642\u0627\u0633</div><div class="chips">' + items.map(function (i) {
    return '<span class="chip' + (i.avail > 0 ? '' : ' off') + '" data-code="' + esc(i.code) + '" onclick="pickItem(this.dataset.code)">' + esc(i.size || '\u0628\u062F\u0648\u0646 \u0645\u0642\u0627\u0633') + ' (' + i.avail + ')</span>'; }).join('') + '</div>' +
    (cols.length > 1 ? '<button class="big sec" style="margin-top:10px" data-m="' + esc(m) + '" onclick="pickModel(this.dataset.m)">\u2B05 \u0631\u062C\u0648\u0639 \u0644\u0644\u0623\u0644\u0648\u0627\u0646</button>' : ''));
}
function pickItem(code) { var p = S.boot.products.filter(function (x) { return x.code === code; })[0]; closeModal(); if (p) addToCart(p); }
// \u0627\u0644\u0645\u062A\u0627\u062D \u0628\u064A\u062A\u0642\u0631\u0623 \u0645\u0646 \u0627\u0644\u0643\u062A\u0627\u0644\u0648\u062C \u0627\u0644\u062D\u0627\u0644\u064A \u0645\u0634 \u0645\u0646 \u0644\u0642\u0637\u0629 \u0642\u062F\u064A\u0645\u0629 \u0648\u0642\u062A \u0645\u0627 \u0627\u0644\u0635\u0646\u0641 \u0627\u062A\u0636\u0627\u0641
function liveAvail(code) { var p = (S.boot && S.boot.products || []).filter(function (x) { return x.code === code; })[0]; return p ? Number(p.avail) || 0 : null; }
function addToCart(p) {
  var av = liveAvail(p.code); if (av !== null) p.avail = av;
  recentAdd(p.code);
  if (p.avail <= 0) { beep('bad'); return setMsg('saleMsg', '\u0627\u0644\u0635\u0646\u0641 \u062F\u0647 \u062E\u0644\u0635: ' + pname(p), 'err'); }
  var l = S.cart.filter(function (x) { return x.code === p.code; })[0];
  if (l) { if (l.qty + 1 > p.avail) { beep('bad'); return setMsg('saleMsg', '\u0627\u0644\u0645\u062A\u0627\u062D ' + p.avail + ' \u0628\u0633', 'err'); } l.qty++; l.avail = p.avail; }
  else S.cart.push({ code: p.code, name: pname(p), qty: 1, price: Math.round(Number(p.price) || 0), discount: 0, avail: p.avail, photo: p.photo });
  beep('ok');   // \u0627\u0644\u0625\u0636\u0627\u0641\u0629 \u0646\u062C\u062D\u062A \u2014 \u0627\u0644\u0635\u0648\u062A \u0645\u0627\u064A\u0628\u0642\u0627\u0634 \u0635\u0648\u062A \u0631\u0641\u0636
  setMsg('saleMsg', p.avail <= 2 ? '\u062A\u0646\u0628\u064A\u0647: \u0628\u0627\u0642\u064A ' + p.avail + ' \u0628\u0633 \u0645\u0646 ' + pname(p) : '', p.avail <= 2 ? 'warn' : 'ok'); renderCart();
}
function chg(i, d) {
  var l = S.cart[i]; if (!l) return; var n = l.qty + d, av = liveAvail(l.code); if (av !== null) l.avail = av;
  if (n < 1) S.cart.splice(i, 1); else if (n > l.avail) return setMsg('saleMsg', '\u0627\u0644\u0645\u062A\u0627\u062D ' + l.avail + ' \u0628\u0633', 'err'); else l.qty = n;
  renderCart();
}
var MAX_LINE_P = 10000000;    // 100 \u0623\u0644\u0641 \u062C\u0646\u064A\u0647 \u0644\u0644\u0648\u062D\u062F\u0629 \u2014 \u0641\u0648\u0642 \u0643\u062F\u0647 \u063A\u0627\u0644\u0628\u064B\u0627 \u063A\u0644\u0637\u0629 \u0643\u062A\u0627\u0628\u0629
var MAX_TOTAL_P = 100000000;  // \u0645\u0644\u064A\u0648\u0646 \u062C\u0646\u064A\u0647 \u0644\u0644\u0641\u0627\u062A\u0648\u0631\u0629
// \u0627\u0644\u0633\u0639\u0631 \u0648\u0627\u0644\u062E\u0635\u0645 \u0628\u0627\u0644\u0645\u0644\u064A\u0645. \u0627\u0644\u0645\u062F\u062E\u0644\u0627\u062A \u0628\u0627\u0644\u062C\u0646\u064A\u0647 \u0648\u0628\u062A\u062A\u062D\u0648\u0651\u0644 \u0645\u0646 \u063A\u064A\u0631 \u0643\u0633\u0648\u0631 \u0639\u0627\u064A\u0645\u0629.
function setField(i, f, v) {
  var l = S.cart[i]; if (!l) return;
  var pv = toP(v);
  if (pv === null) { saleNotice(f === 'price' ? '\u0633\u0639\u0631 \u0627\u0644\u0648\u062D\u062F\u0629 \u0644\u0627\u0632\u0645 \u064A\u0643\u0648\u0646 \u0631\u0642\u0645 \u2014 \u0633\u064A\u0628\u0646\u0627 \u0622\u062E\u0631 \u0633\u0639\u0631 \u0635\u062D\u064A\u062D.' : '\u0627\u0644\u062E\u0635\u0645 \u0644\u0627\u0632\u0645 \u064A\u0643\u0648\u0646 \u0631\u0642\u0645 \u2014 \u0633\u064A\u0628\u0646\u0627 \u0622\u062E\u0631 \u062E\u0635\u0645 \u0635\u062D\u064A\u062D.', 'warn'); return; }
  if (pv < 0) return saleNotice('\u0645\u0641\u064A\u0634 \u0633\u0639\u0631 \u0623\u0648 \u062E\u0635\u0645 \u0628\u0627\u0644\u0633\u0627\u0644\u0628.', 'err');
  if (f === 'price') {
    if (pv > MAX_LINE_P) return saleNotice('\u0627\u0644\u0633\u0639\u0631 \u062F\u0647 \u0643\u0628\u064A\u0631 \u0623\u0648\u064A \u2014 \u0631\u0627\u062C\u0639\u0647.', 'err');
    l.price = pv;
  } else {
    var gross = (Number(l.qty) || 0) * (Number(l.price) || 0), cap = gross, pct = 0;
    if (!isOwner()) { pct = Number(S.boot.flags.mgrDiscPct) || 0; cap = Math.floor(gross * pct / 100); }
    if (pv > cap) return saleNotice('\u0627\u0644\u062E\u0635\u0645 \u0623\u0643\u0628\u0631 \u0645\u0646 \u0627\u0644\u0645\u0633\u0645\u0648\u062D (' + money(cap) + ' \u062C.\u0645' + (isOwner() ? '' : ' \u2014 ' + pct + '% \u0645\u0646 \u0627\u0644\u0633\u0637\u0631') + ').', 'err');
    l.discount = pv;
  }
  updateTotals(); saveDraft();
}
function lineTotal(l) { return (Number(l.qty) || 0) * (Number(l.price) || 0) - (Number(l.discount) || 0); }  // \u0628\u0627\u0644\u0645\u0644\u064A\u0645\u060C \u0631\u0642\u0645 \u0635\u062D\u064A\u062D
function cartTotal() { var t = 0; S.cart.forEach(function (l) { t += lineTotal(l); }); return Math.round(t); }
function renderCart() {
  if (!S.cart.length) $('cart').innerHTML = '<div class="mut">\u0627\u0628\u062D\u062B \u0639\u0646 \u0635\u0646\u0641 \u0623\u0648 \u0627\u0636\u063A\u0637 \u0639\u0644\u0649 \u0645\u0648\u062F\u064A\u0644 \u0639\u0634\u0627\u0646 \u062A\u0636\u064A\u0641\u0647</div>' + recentHtml();
  else $('cart').innerHTML = S.cart.map(function (l, i) {
    var edit = '';
    if (isOwner()) edit = '<div class="grid" style="margin-top:6px"><div><div class="mut">\u0633\u0639\u0631 \u0627\u0644\u0648\u062D\u062F\u0629</div><input id="p' + i + '" type="text" inputmode="decimal" value="' + fromP(l.price) + '" oninput="setField(' + i + ',\\'price\\',this.value)"></div>' +
      '<div><div class="mut">\u062E\u0635\u0645</div><input id="d' + i + '" type="text" inputmode="decimal" value="' + (l.discount ? fromP(l.discount) : '') + '" oninput="setField(' + i + ',\\'discount\\',this.value)"></div></div>';
    else if (canDiscount()) edit = '<div style="margin-top:6px"><div class="mut">\u062E\u0635\u0645 (\u0644\u062D\u062F ' + S.boot.flags.mgrDiscPct + '% \u0645\u0646 \u0627\u0644\u0633\u0637\u0631)</div><input id="d' + i + '" type="text" inputmode="decimal" value="' + (l.discount ? fromP(l.discount) : '') + '" oninput="setField(' + i + ',\\'discount\\',this.value)"></div>';
    return '<div class="row"><div>' + esc(l.name) + '<div class="mut">' + money(l.price) + ' \u062C.\u0645</div>' + edit + '</div>' +
      '<div class="qty"><button class="sec" onclick="chg(' + i + ',-1)">\u2212</button><span class="qtynum" data-i="' + i + '" onclick="qtyPad(this.dataset.i)">' + l.qty + '</span><button class="sec" onclick="chg(' + i + ',1)">+</button></div></div>';
  }).join('') + recentHtml();
  updateTotals(); saveDraft();
}
// \u0643\u064A\u0628\u0648\u0631\u062F \u0623\u0631\u0642\u0627\u0645 \u062F\u0627\u062E\u0644\u064A \u2014 \u0628\u062F\u064A\u0644 \u0643\u064A\u0628\u0648\u0631\u062F \u0627\u0644\u0645\u0648\u0628\u0627\u064A\u0644 \u0641\u064A \u062E\u0627\u0646\u0629 \u0627\u0644\u0643\u0645\u064A\u0629
function qtyPad(i) {
  var l = S.cart[i]; if (!l) return;
  S.padVal = String(l.qty); S.padIdx = Number(i);
  var keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '\u0645\u0633\u062D', '0', '\u232B'];
  openModal('<h2>' + esc(l.name) + '</h2><div class="mut">\u0627\u0644\u0645\u062A\u0627\u062D ' + l.avail + '</div>' +
    '<div id="padVal" style="font-size:34px;font-weight:700;text-align:center;padding:8px;border:1px solid var(--line);border-radius:12px;margin:8px 0">' + l.qty + '</div>' +
    '<div class="grid3" style="gap:8px">' + keys.map(function (k) {
      return '<button class="sec" style="font-size:19px;padding:15px 0" data-k="' + k + '" onclick="padKey(this.dataset.k)">' + k + '</button>'; }).join('') + '</div>' +
    '<div class="grid" style="margin-top:10px"><button class="sec" onclick="closeModal()">\u0631\u062C\u0648\u0639</button><button class="ok" onclick="padOk()">\u062A\u0623\u0643\u064A\u062F</button></div>');
}
function padKey(k) {
  if (k === '\u0645\u0633\u062D') S.padVal = '';
  else if (k === '\u232B') S.padVal = String(S.padVal || '').slice(0, -1);
  else if (String(S.padVal || '').length < 4) S.padVal = String(S.padVal || '') + k;
  if ($('padVal')) $('padVal').textContent = S.padVal || '0';
}
function padOk() {
  var n = toInt(S.padVal), i = S.padIdx, l = S.cart[i];
  closeModal();
  if (!l || n === null || n < 0) return;
  if (n === 0) { S.cart.splice(i, 1); return renderCart(); }
  if (n > l.avail) { setMsg('saleMsg', '\u0627\u0644\u0645\u062A\u0627\u062D ' + l.avail + ' \u0628\u0633 \u2014 \u062D\u0637\u064A\u0646\u0627 ' + l.avail, 'warn'); n = l.avail; }
  l.qty = n; renderCart();
}
// \u0622\u062E\u0631 \u0627\u0644\u0623\u0635\u0646\u0627\u0641 \u0627\u0644\u0644\u064A \u0627\u062A\u0636\u0627\u0641\u062A \u2014 \u0636\u063A\u0637\u0629 \u0648\u0627\u062D\u062F\u0629 \u062A\u0632\u0648\u062F \u0642\u0637\u0639\u0629 \u062A\u0627\u0646\u064A\u0629
function recentAdd(code) {
  S.recent = (S.recent || []).filter(function (c) { return c !== code; });
  S.recent.unshift(code); S.recent = S.recent.slice(0, 6);
  try { localStorage.setItem('recent', JSON.stringify(S.recent)); } catch (e) { }
}
function recentHtml() {
  var codes = (S.recent || []).filter(function (c) { return S.boot.products.some(function (p) { return p.code === c; }); });
  if (codes.length < 2) return '';
  return '<div class="mut" style="margin-top:8px">\u0622\u062E\u0631 \u0627\u0644\u0623\u0635\u0646\u0627\u0641</div><div class="chips">' + codes.map(function (c) {
    var p = S.boot.products.filter(function (x) { return x.code === c; })[0];
    return '<span class="chip" data-code="' + esc(c) + '" onclick="addByCode(this.dataset.code,true)">' + esc(p ? pname(p) : c) + '</span>';
  }).join('') + '</div>';
}
function setPayMode(c) {
  S.credit = !!c; $('pmode_full').className = c ? 'sec' : 'ok'; $('pmode_credit').className = c ? 'ok' : 'sec';
  $('paidWrap').classList.toggle('hide', !c); $('credit').classList.toggle('hide', !c);
  $('pmLabel').textContent = c ? '\u0637\u0631\u064A\u0642\u0629 \u062F\u0641\u0639 \u0627\u0644\u0645\u0642\u062F\u0645 (\u0644\u0648 \u062F\u0641\u0639 \u062D\u0627\u062C\u0629 \u062F\u0644\u0648\u0642\u062A\u064A)' : '\u0637\u0631\u064A\u0642\u0629 \u0627\u0644\u062F\u0641\u0639'; updateTotals();
}
function fillPhone() {
  var n = $('cname').value.trim().toLowerCase(), c = (S.boot.customers || []).filter(function (x) { return x.name.toLowerCase() === n; })[0];
  if (c && c.phone && !$('cphone').value) $('cphone').value = c.phone;
}
function updateTotals() {
  var t = cartTotal(); if ($('total')) $('total').textContent = money(t);
  if ($('pcount')) { var pc = 0; S.cart.forEach(function (l) { pc += Number(l.qty) || 0; }); $('pcount').textContent = S.cart.length ? pc + ' \u0642\u0637\u0639\u0629' : ''; }
  var cod = S.mode === 'online' && $('ocod') && $('ocod').checked;
  if ($('codNote')) $('codNote').textContent = cod ? '\u0647\u062A\u062A\u062D\u0635\u0651\u0644 \u0645\u0646 \u0627\u0644\u0639\u0645\u064A\u0644: ' + money(t + (toP($('ocs').value) || 0)) + ' \u062C.\u0645 (\u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 + \u0627\u0644\u0634\u062D\u0646)' : '';
  if ($('payBox')) $('payBox').classList.toggle('hide', cod);
}
function saleArgs() {
  var online = S.mode === 'online', cod = online && $('ocod').checked;
  // \u0627\u0644\u0645\u062F\u0641\u0648\u0639 \u0628\u0627\u0644\u0645\u0644\u064A\u0645 (\u0635\u062D\u064A\u062D). \u0641\u0627\u0636\u064A = \u062F\u0641\u0639 \u0643\u0627\u0645\u0644.
  var paidVal = cod ? '' : (S.credit ? (toP($('paid').value) === null ? 0 : toP($('paid').value)) : '');
  var a = { payMethod: $('pm') ? $('pm').value : '', paid: paidVal, customerName: $('cname').value, phone: normDigits($('cphone').value), sameAs: S.sameAs || '', note: $('snote').value,
    lines: S.cart.map(function (l) { return { code: l.code, qty: l.qty, price: l.price, discount: l.discount }; }) };
  if (online) { a.online = { address: $('oaddr').value, company: $('ocomp').value, fee: (toP($('ofee').value) || 0), custShip: (toP($('ocs').value) || 0) }; a.cod = cod; } else a.channel = $('channel').value;
  return a;
}
// \u0625\u0634\u0639\u0627\u0631 \u062B\u0627\u0628\u062A \u0642\u0631\u0628 \u0634\u0631\u064A\u0637 \u0627\u0644\u062D\u0641\u0638 (\u0645\u0627\u064A\u062E\u062A\u0641\u064A\u0634 \u0644\u0648\u062D\u062F\u0647)\u060C \u0648\u0645\u0639\u0627\u0647 \u0646\u0642\u0644 \u0627\u0644\u062A\u0631\u0643\u064A\u0632 \u0644\u062E\u0627\u0646\u0629 \u0627\u0644\u0645\u0634\u0643\u0644\u0629. \u2716 \u062E\u0637\u0623 \u064A\u0645\u0646\u0639 \u0627\u0644\u062D\u0641\u0638\u060C \u26A0 \u062A\u062D\u0630\u064A\u0631\u060C \u2714 \u0646\u062C\u0627\u062D
function saleNotice(text, kind, focusId) {
  var el = $('saleToast'); if (!el) return setMsg('saleMsg', text, kind);
  var ic = kind === 'ok' ? '\u2714 ' : (kind === 'warn' ? '\u26A0 ' : '\u2716 ');
  el.innerHTML = text ? '<div class="msg ' + (kind || 'err') + '"><span>' + ic + esc(text) + '</span><button onclick="this.parentNode.parentNode.innerHTML=\\'\\'" aria-label="\u0625\u063A\u0644\u0627\u0642">\xD7</button></div>' : '';
  if (kind !== 'ok') beep('bad');
  if (focusId && $(focusId)) { try { $(focusId).scrollIntoView({ block: 'center', behavior: 'smooth' }); $(focusId).focus(); } catch (e) { /* \u0627\u062E\u062A\u064A\u0627\u0631\u064A */ } }
}
function soundOn() { try { return localStorage.getItem('mute') !== '1'; } catch (e) { return true; } }
function soundLabel() { var l = $('sndLink'); if (l) l.textContent = soundOn() ? '\u{1F514} \u0635\u0648\u062A \u0627\u0644\u062A\u0646\u0628\u064A\u0647: \u0634\u063A\u0651\u0627\u0644 (\u0627\u0636\u063A\u0637 \u0644\u0625\u064A\u0642\u0627\u0641\u0647)' : '\u{1F515} \u0635\u0648\u062A \u0627\u0644\u062A\u0646\u0628\u064A\u0647: \u0645\u062A\u0648\u0642\u0641 (\u0627\u0636\u063A\u0637 \u0644\u062A\u0634\u063A\u064A\u0644\u0647)'; }
function toggleSound() { try { localStorage.setItem('mute', soundOn() ? '1' : '0'); } catch (e) { /* \u0645\u0641\u064A\u0634 \u062A\u062E\u0632\u064A\u0646 */ } soundLabel(); }
// \u0627\u0644\u0622\u062C\u0644 \u0645\u0646 \u063A\u064A\u0631 \u062A\u0644\u064A\u0641\u0648\u0646: \u0644\u0648 \u0627\u0644\u0627\u0633\u0645 \u0645\u0648\u062C\u0648\u062F \u0648\u0639\u0644\u064A\u0647 \u0628\u0627\u0642\u064A\u060C \u0646\u0633\u0623\u0644 \u0627\u0644\u0643\u0627\u0634\u064A\u0631 "\u0646\u0641\u0633 \u0627\u0644\u0639\u0645\u064A\u0644 \u0648\u0644\u0627 \u0639\u0645\u064A\u0644 \u062A\u0627\u0646\u064A\u061F" \u0642\u0628\u0644 \u0627\u0644\u0645\u0631\u0627\u062C\u0639\u0629
function reviewSale() {
  var a = saleArgs(), t = cartTotal(), online = S.mode === 'online', cod = online && a.cod;
  var paid = (cod || a.paid === '') ? t : Number(a.paid), digits = normDigits(a.phone || '').replace(/\\D/g, '').length;
  if (S.cart.length && !online && !cod && S.credit && paid < t && a.customerName.trim() && digits < 8 && !S.sameAs && S.matchDone !== a.customerName.trim() && (paid <= 0 || a.payMethod)) {
    return call('matchCustomer', { name: a.customerName }).then(function (r) {
      if (!r.matches.length) { S.matchDone = a.customerName.trim(); return reviewSale1(); }
      S.matchR = r; openModal('<h2>\u0641\u064A \u0639\u0645\u064A\u0644 \u0628\u0646\u0641\u0633 \u0627\u0644\u0627\u0633\u0645</h2><div class="mut">\u0627\u062E\u062A\u0627\u0631 \u0647\u0644 \u062F\u0647 \u0646\u0641\u0633 \u0627\u0644\u0639\u0645\u064A\u0644 \u0648\u0644\u0627 \u0639\u0645\u064A\u0644 \u062A\u0627\u0646\u064A \u0628\u0646\u0641\u0633 \u0627\u0644\u0627\u0633\u0645:</div>' +
        r.matches.map(function (m, i) { return '<button class="big sec" style="margin-top:8px;text-align:right" onclick="chooseCust(' + i + ')">\u0646\u0641\u0633 \u0627\u0644\u0639\u0645\u064A\u0644: ' + esc(m.name) + '<br><span class="mut">' + (m.hasPhone ? esc(m.phone) : '\u0628\u062F\u0648\u0646 \u0631\u0642\u0645') + ' \u2022 \u0639\u0644\u064A\u0647 ' + money(m.total) + ' \u062C.\u0645 \u2022 ' + esc(m.invoices) + ' \u0641\u0627\u062A\u0648\u0631\u0629' + (m.lastDate ? ' \u2022 \u0622\u062E\u0631 \u0641\u0627\u062A\u0648\u0631\u0629 ' + esc(m.lastDate) : '') + '</span></button>'; }).join('') +
        '<button class="big" style="margin-top:8px" onclick="chooseNewCust()">\u0639\u0645\u064A\u0644 \u062A\u0627\u0646\u064A (\u0647\u064A\u062A\u0633\u062C\u0644 \u0628\u0627\u0633\u0645 \xAB' + esc(r.suggest) + '\xBB)</button><button class="big sec" style="margin-top:8px" onclick="closeModal()">\u0631\u062C\u0648\u0639</button>');
    }).catch(function (e) { saleNotice(e.message, 'err'); });
  }
  reviewSale1();
}
function chooseCust(i) { S.sameAs = S.matchR.matches[i].key; closeModal(); reviewSale1(); }
function chooseNewCust() { $('cname').value = S.matchR.suggest; S.matchDone = S.matchR.suggest; S.sameAs = ''; closeModal(); reviewSale1(); }
function reviewSale1() {
  if (!S.cart.length) return saleNotice('\u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0641\u0627\u0636\u064A\u0629. \u0623\u0636\u0641 \u0635\u0646\u0641 \u0627\u0644\u0623\u0648\u0644.', 'err', 'q');
  var a = saleArgs(), t = cartTotal(), online = S.mode === 'online', cod = online && a.cod;
  if (!online && !a.channel) return saleNotice('\u0627\u062E\u062A\u0627\u0631 \u0627\u0644\u0642\u0646\u0627\u0629', 'err', 'channel');
  // \u0641\u062D\u0635 \u0627\u0644\u0633\u0637\u0648\u0631 \u0642\u0628\u0644 \u0623\u064A \u062D\u0627\u062C\u0629: \u0645\u0641\u064A\u0634 \u0643\u0645\u064A\u0629 \u0623\u0648 \u0633\u0639\u0631 \u0646\u0627\u0642\u0635\u060C \u0648\u0645\u0641\u064A\u0634 \u0625\u062C\u0645\u0627\u0644\u064A \u0633\u0627\u0644\u0628
  for (var i = 0; i < S.cart.length; i++) {
    var ln = S.cart[i];
    if (!(Number(ln.qty) >= 1)) return saleNotice('\u0643\u0645\u064A\u0629 \xAB' + ln.name + '\xBB \u0645\u0634 \u0635\u062D\u064A\u062D\u0629. \u0623\u0642\u0644 \u062D\u0627\u062C\u0629 1.', 'err');
    if (ln.price === '' || ln.price === null || !(Number(ln.price) >= 0)) return saleNotice('\u0633\u0639\u0631 \xAB' + ln.name + '\xBB \u0646\u0627\u0642\u0635. \u0627\u0643\u062A\u0628 \u0627\u0644\u0633\u0639\u0631 \u0627\u0644\u0623\u0648\u0644 (\u0645\u064A\u0646\u0641\u0639\u0634 \u0646\u0633\u064A\u0628 \u0627\u0644\u062E\u0627\u0646\u0629 \u0641\u0627\u0636\u064A\u0629).', 'err');
    if (lineTotal(ln) < 0) return saleNotice('\u062E\u0635\u0645 \xAB' + ln.name + '\xBB \u0623\u0643\u0628\u0631 \u0645\u0646 \u0642\u064A\u0645\u062A\u0647 \u2014 \u0627\u0644\u0633\u0637\u0631 \u0628\u0642\u0649 \u0628\u0627\u0644\u0633\u0627\u0644\u0628.', 'err');
  }
  if (t < 0) return saleNotice('\u0625\u062C\u0645\u0627\u0644\u064A \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0633\u0627\u0644\u0628. \u0631\u0627\u062C\u0639 \u0627\u0644\u062E\u0635\u0648\u0645\u0627\u062A.', 'err');
  if (t > MAX_TOTAL_P) return saleNotice('\u0625\u062C\u0645\u0627\u0644\u064A \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0643\u0628\u064A\u0631 \u0623\u0648\u064A (' + money(t) + ' \u062C.\u0645). \u0631\u0627\u062C\u0639 \u0627\u0644\u0623\u0633\u0639\u0627\u0631 \u0648\u0627\u0644\u0643\u0645\u064A\u0627\u062A.', 'err');
  var paid = (cod || a.paid === '') ? t : Number(a.paid);
  if (!cod && paid > t) return saleNotice('\u0627\u0644\u0645\u062F\u0641\u0648\u0639 \u0623\u0643\u0628\u0631 \u0645\u0646 \u0625\u062C\u0645\u0627\u0644\u064A \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 (' + money(t) + ' \u062C.\u0645). \u0635\u062D\u0651\u062D \u0627\u0644\u0645\u0628\u0644\u063A \u0623\u0648 \u0633\u064A\u0628\u0647 \u0641\u0627\u0636\u064A \u0644\u0644\u062F\u0641\u0639 \u0627\u0644\u0643\u0627\u0645\u0644.', 'err', 'paid');
  if (!cod && S.credit && !a.customerName.trim()) return saleNotice('\u0627\u0644\u0628\u064A\u0639 \u0627\u0644\u0622\u062C\u0644 \u0645\u062D\u062A\u0627\u062C \u0627\u0633\u0645 \u0627\u0644\u0639\u0645\u064A\u0644', 'err', 'cname');
  if (!cod && (!S.credit || paid > 0) && !a.payMethod) return saleNotice('\u0627\u062E\u062A\u0627\u0631 \u0637\u0631\u064A\u0642\u0629 \u0627\u0644\u062F\u0641\u0639', 'err', 'pm');
  var phDigits = normDigits(a.phone || '').replace(/\\D/g, '').length;
  if (!cod && paid < t && phDigits > 0 && phDigits < 8) return saleNotice('\u0631\u0642\u0645 \u0627\u0644\u062A\u0644\u064A\u0641\u0648\u0646 \u0646\u0627\u0642\u0635 (\u0644\u0627\u0632\u0645 8 \u0623\u0631\u0642\u0627\u0645 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644). \u0635\u062D\u0651\u062D\u0647 \u0623\u0648 \u0627\u0645\u0633\u062D\u0647 \u0648\u0633\u064A\u0628\u0647 \u0641\u0627\u0636\u064A.', 'err', 'cphone');
  var noPhone = !cod && paid < t && phDigits < 8;
  openModal('<h2>\u0631\u0627\u062C\u0639 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0642\u0628\u0644 \u0627\u0644\u062D\u0641\u0638</h2>' + S.cart.map(function (l) { return '<div class="row"><div>' + esc(l.name) + ' \xD7 ' + l.qty + '</div><b>' + money(lineTotal(l)) + '</b></div>'; }).join('') +
    '<div class="kpi"><span>\u0627\u0644\u0625\u062C\u0645\u0627\u0644\u064A</span><b>' + money(t) + ' \u062C.\u0645</b></div>' +
    (online ? '<div class="kpi"><span>\u0634\u062D\u0646 \u0627\u0644\u0639\u0645\u064A\u0644 / \u0623\u062C\u0631\u0629 \u0627\u0644\u0634\u0631\u0643\u0629</span><b>' + money(Number(a.online.custShip) || 0) + ' / ' + money(Number(a.online.fee) || 0) + '</b></div>' : '') +
    '<div class="kpi"><span>' + (cod ? '\u0627\u0644\u062F\u0641\u0639' : '\u0627\u0644\u0645\u062F\u0641\u0648\u0639') + '</span><b>' + (cod ? '\u0639\u0646\u062F \u0627\u0644\u0627\u0633\u062A\u0644\u0627\u0645' : money(paid) + (a.payMethod ? ' (' + esc(a.payMethod) + ')' : '')) + '</b></div>' +
    (paid < t && !cod ? '<div class="msg warn">\u0645\u062A\u0628\u0642\u064A \u0639\u0644\u0649 \u0627\u0644\u0639\u0645\u064A\u0644 ' + money(t - paid) + ' \u062C.\u0645 (\u0622\u062C\u0644) \u2014 ' + esc(a.customerName) + '</div>' : '') +
    (S.sameAs ? '<div class="msg ok">\u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u062F\u064A \u0647\u062A\u062A\u0636\u0627\u0641 \u0639\u0644\u0649 \u062D\u0633\u0627\u0628\u0647 \u0627\u0644\u0642\u062F\u064A\u0645.</div>' : '') + (noPhone && !S.sameAs ? '<div class="msg warn">\u26A0 \u0645\u0641\u064A\u0634 \u0631\u0642\u0645 \u062A\u0644\u064A\u0641\u0648\u0646 \u0644\u0644\u0639\u0645\u064A\u0644. \u0647\u062A\u0642\u062F\u0631 \u062A\u0643\u0645\u0644\u060C \u0644\u0643\u0646 \u0645\u0634 \u0647\u062A\u0642\u062F\u0631 \u062A\u0628\u0639\u062A \u0644\u0647 \u062A\u0630\u0643\u064A\u0631 \u0648\u0627\u062A\u0633\u0627\u0628. \u062A\u0642\u062F\u0631 \u062A\u0636\u064A\u0641 \u0627\u0644\u0631\u0642\u0645 \u0628\u0639\u062F\u064A\u0646 \u0645\u0646 \xAB\u062F\u064A\u0648\u0646 \u0627\u0644\u0639\u0645\u0644\u0627\u0621 \u2190 \u0625\u0636\u0627\u0641\u0629 \u0631\u0642\u0645\xBB.</div>' : '') +
    '<div id="revMsg"></div><div class="grid" style="margin-top:10px"><button class="sec" onclick="closeModal()">\u0631\u062C\u0648\u0639</button><button class="ok" id="confBtn" onclick="saveSale()">\u062A\u0623\u0643\u064A\u062F \u0648\u062D\u0641\u0638</button></div>');
}
function saveSale() {
  guard('confBtn', function (done) {
    var cartCopy = S.cart.slice();
    call('submitSale', saleArgs()).then(function (r) {
      r.date = r.date || localDate(); r.by = S.user.name; S.lastSale = r;
      done(); cartCopy.forEach(function (l) { bumpStock(l.code, -l.qty); }); S.cart = []; S.cust = {}; clearDraft(); S.lastDone = { invoice: r.invoice, ts: Date.now() }; closeModal(); beep('ok');
      viewDone(r); bgRefresh();
    }).catch(function (e) { done(); setMsg('revMsg', e.message, 'err'); });
  });
}
function viewDone(r) {
  setView('done');
  var text = '\u0641\u0627\u062A\u0648\u0631\u0629 \u0631\u0642\u0645 ' + r.invoice + ' - ' + (S.boot.store || '') + '\\n' + r.lines.map(function (l) { return '\u2022 ' + l.name + ' \xD7 ' + l.qty + ' = ' + money(l.qty * l.price - l.disc); }).join('\\n') +
    '\\n\u0627\u0644\u0625\u062C\u0645\u0627\u0644\u064A: ' + money(r.total) + ' \u062C.\u0645' + (r.credit ? '\\n\u0627\u0644\u0645\u062F\u0641\u0648\u0639: ' + money(r.paid) + '\\n\u0627\u0644\u0645\u062A\u0628\u0642\u064A: ' + money(r.remaining) : '') + '\\n\u0634\u0643\u0631\u0627\u064B \u0644\u062A\u0639\u0627\u0645\u0644\u0643\u0645 \u0645\u0639\u0646\u0627';
  $('main').innerHTML = '<div class="card center"><div class="check">\u2714</div><h2>\u062A\u0645 \u0627\u0644\u062D\u0641\u0638</h2><div class="tot">\u0641\u0627\u062A\u0648\u0631\u0629 \u0631\u0642\u0645 ' + esc(r.invoice) + '</div><p>\u0627\u0644\u0625\u062C\u0645\u0627\u0644\u064A: <b>' + money(r.total) + '</b> \u062C.\u0645</p>' +
    (r.credit ? '<div class="msg warn">\u0628\u064A\u0639 \u0622\u062C\u0644: \u0627\u0644\u0645\u062F\u0641\u0648\u0639 ' + money(r.paid) + ' \u0648\u0627\u0644\u0645\u062A\u0628\u0642\u064A ' + money(r.remaining) + ' \u062C.\u0645 (\u0627\u062A\u0633\u062C\u0644 \u0641\u064A \u0627\u0644\u062F\u064A\u0648\u0646)' + (r.noPhone ? '<br>\u26A0 \u0645\u0641\u064A\u0634 \u0631\u0642\u0645 \u062A\u0644\u064A\u0641\u0648\u0646: \u0645\u0634 \u0647\u062A\u0642\u062F\u0631 \u062A\u0628\u0639\u062A \u062A\u0630\u0643\u064A\u0631 \u0648\u0627\u062A\u0633\u0627\u0628' : '') + '</div>' : '') +
    '<a href="' + esc(waUrl(r.phone, text)) + '" target="_blank"><button class="big sec" style="margin-bottom:10px">' + (r.phone ? '\u0625\u0631\u0633\u0627\u0644 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0644\u0644\u0639\u0645\u064A\u0644 \u0648\u0627\u062A\u0633\u0627\u0628' : '\u0625\u0631\u0633\u0627\u0644 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0648\u0627\u062A\u0633\u0627\u0628') + '</button></a>' +
    '<button class="big sec" style="margin-bottom:10px" onclick="printSale()">\u{1F5A8} \u0637\u0628\u0627\u0639\u0629 \u0627\u0644\u0625\u064A\u0635\u0627\u0644</button><button class="big" onclick="viewSale(' + (S.mode === 'online') + ')">\u0641\u0627\u062A\u0648\u0631\u0629 \u062C\u062F\u064A\u062F\u0629</button>' +
    '<div class="grid" style="margin-top:10px"><button class="sec" onclick="viewHome()">\u0627\u0644\u0631\u0626\u064A\u0633\u064A\u0629</button><button class="bad" id="undoBtn" onclick="undoLast()">\u062A\u0631\u0627\u062C\u0639 \u0639\u0646 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629</button></div><div id="doneMsg"></div></div>';
}
function undoLast() {
  askText('\u062A\u0644\u063A\u064A \u0622\u062E\u0631 \u0641\u0627\u062A\u0648\u0631\u0629 \u0633\u062C\u0644\u062A\u0647\u0627\u061F', '\u0645\u062A\u0627\u062D \u0644\u0645\u062F\u0629 ' + S.boot.flags.undoMin + ' \u062F\u0642\u064A\u0642\u0629', '\u0627\u0643\u062A\u0628 \u0633\u0628\u0628 \u0627\u0644\u062A\u0631\u0627\u062C\u0639', '\u062A\u0631\u0627\u062C\u0639', function (why) {
    guard('undoBtn', function (done) {
      call('undoLast', { reason: why }).then(function (r) { done(); refresh(function () { $('main').innerHTML = '<div class="card center"><h2>\u062A\u0645 \u0625\u0644\u063A\u0627\u0621 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 ' + esc(r.invoice) + '</h2>' + (r.refund ? '<div class="msg warn">\u0627\u0631\u062C\u0639 \u0644\u0644\u0639\u0645\u064A\u0644 \u0627\u0644\u0645\u0642\u062F\u0645: ' + money(r.refund) + ' \u062C.\u0645</div>' : '') + '<button class="big" onclick="viewHome()">\u0627\u0644\u0631\u0626\u064A\u0633\u064A\u0629</button></div>'; }); })
        .catch(function (e) { done(); setMsg('doneMsg', e.message, 'err'); });
    });
  });
}

// ---------- \u062F\u064A\u0648\u0646 \u0627\u0644\u0639\u0645\u0644\u0627\u0621 (\u0645\u062C\u0645\u0651\u0639\u0629 \u0628\u0627\u0644\u0639\u0645\u064A\u0644) ----------
function viewDebtors() {
  setView('debt');
  $('main').innerHTML = back() + '<div class="card"><h2>\u062F\u064A\u0648\u0646 \u0627\u0644\u0639\u0645\u0644\u0627\u0621</h2><input id="cq" placeholder="' + (isOM() ? '\u0641\u0644\u062A\u0631 \u0628\u0627\u0644\u0627\u0633\u0645 \u0623\u0648 \u0627\u0644\u062A\u0644\u064A\u0641\u0648\u0646 \u0623\u0648 \u0631\u0642\u0645 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629...' : '\u0627\u0643\u062A\u0628 3 \u062D\u0631\u0648\u0641 \u0623\u0648 \u0623\u0631\u0642\u0627\u0645 \u0645\u0646 \u0627\u0633\u0645 \u0627\u0644\u0639\u0645\u064A\u0644 \u0623\u0648 \u062A\u0644\u064A\u0641\u0648\u0646\u0647') + '"><button class="big" style="margin-top:8px" onclick="loadDebtors()">\u0628\u062D\u062B</button><div id="custMsg"></div></div><div id="custRes"><div class="card center mut">' + (isOM() ? '\u062C\u0627\u0631\u064A \u0627\u0644\u062A\u062D\u0645\u064A\u0644...' : '\u0627\u0643\u062A\u0628 \u0627\u0633\u0645 \u0627\u0644\u0639\u0645\u064A\u0644 \u0623\u0648 \u062A\u0644\u064A\u0641\u0648\u0646\u0647 \u0648\u0627\u062F\u0648\u0633 \u0628\u062D\u062B') + '</div></div>';
  $('cq').addEventListener('keydown', function (e) { if (e.key === 'Enter') loadDebtors(); });
  if (isOM()) { var dt = null; $('cq').addEventListener('input', function () { renderDebtors(); clearTimeout(dt); dt = setTimeout(loadDebtors, 350); }); loadDebtors(); }
}
function loadDebtors() {
  var q = normDigits($('cq').value).trim();
  if (!isOM() && q.length < 3) return setMsg('custMsg', '\u0627\u0643\u062A\u0628 3 \u062D\u0631\u0648\u0641 \u0623\u0648 \u0623\u0631\u0642\u0627\u0645 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644', 'err');
  setMsg('custMsg', '');
  var my = S.debtSeq = (S.debtSeq || 0) + 1;
  call('listDebtors', { query: isOM() ? '' : q }).then(function (r) { if (my !== S.debtSeq) return; S.debts = r; renderDebtors(); }).catch(function (e) { if (my === S.debtSeq) setMsg('custMsg', e.message, 'err'); });
}
function renderDebtors() {
  var q = normDigits(($('cq') ? $('cq').value : '')).trim().toLowerCase(), r = S.debts; if (!r) return;
  var byNo = /^[1-9]\\d{0,5}$/.test(q), list = [];
  r.customers.forEach(function (c, ci) {
    var ok = !isOM() || !q || (byNo ? c.invoices.some(function (v) { return String(v.invoice) === q; }) : (c.name.toLowerCase().indexOf(q) >= 0 || c.phone.indexOf(q) >= 0));
    if (ok) list.push({ c: c, ci: ci });
  });
  if (!list.length) { $('custRes').innerHTML = '<div class="card center mut">' + (r.customers.length ? '\u0645\u0641\u064A\u0634 \u0646\u062A\u064A\u062C\u0629' : (isOM() ? '\u0645\u0641\u064A\u0634 \u062D\u062F \u0639\u0644\u064A\u0647 \u0641\u0644\u0648\u0633 \u{1F389}' : '\u0645\u0641\u064A\u0634 \u0646\u062A\u064A\u062C\u0629 \u0645\u0637\u0627\u0628\u0642\u0629')) + '</div>'; return; }
  var tot = 0; list.forEach(function (x) { tot += x.c.total; });
  $('custRes').innerHTML = (isOM() ? '<div class="card"><div class="kpi"><span>' + (q ? '\u0625\u062C\u0645\u0627\u0644\u064A \u0627\u0644\u0646\u062A\u064A\u062C\u0629' : '\u0625\u062C\u0645\u0627\u0644\u064A \u0627\u0644\u0644\u064A \u0639\u0646\u062F \u0627\u0644\u0639\u0645\u0644\u0627\u0621') + ' (' + list.length + ' \u0639\u0645\u064A\u0644)</span><b>' + money(tot) + ' \u062C.\u0645</b></div></div>' : '') + list.map(function (x) {
    var c = x.c, ci = x.ci, canWa = c.phone && String(c.phone).indexOf('*') < 0;
    return '<div class="card"><div class="row"><div><b>' + esc(c.name || '\u0628\u062F\u0648\u0646 \u0627\u0633\u0645') + '</b><div class="mut">' + (c.phone ? esc(c.phone) + ' \u2022 ' : '') + c.invoices.length + ' \u0641\u0627\u062A\u0648\u0631\u0629</div></div>' +
      '<div class="center"><div class="tot">' + money(c.total) + '</div><div class="mut">\u062C.\u0645 \u0639\u0644\u064A\u0647</div></div></div>' +
      '<div class="chips"><button class="ok sm" onclick="payAll(' + ci + ')">\u{1F4B5} \u0627\u062F\u0641\u0639 \u062D\u0633\u0627\u0628\u0647 \u0643\u0644\u0647</button>' +
      (!c.phone ? '<button class="sec sm" onclick="addPhone(' + ci + ')">\u{1F4DE} \u0625\u0636\u0627\u0641\u0629 \u0631\u0642\u0645</button>' : '') +
      (canWa ? '<a href="' + esc(waUrl(c.phone, '\u0623\u0647\u0644\u0627\u064B ' + c.name + '\u060C \u0625\u062C\u0645\u0627\u0644\u064A \u0627\u0644\u0645\u062A\u0628\u0642\u064A \u0639\u0644\u064A\u0643 ' + money(c.total) + ' \u062C\u0646\u064A\u0647 (\u0641\u0648\u0627\u062A\u064A\u0631: ' + c.invoices.map(function (v) { return v.invoice; }).join('\u060C ') + '). \u0634\u0643\u0631\u0627\u064B \u0644\u062A\u0639\u0627\u0645\u0644\u0643 \u0645\u0639 ' + (S.boot.store || ''))) + '" target="_blank"><button class="sec sm">\u062A\u0630\u0643\u064A\u0631 \u0648\u0627\u062A\u0633\u0627\u0628</button></a>' : '') + '</div>' +
      '<details><summary class="mut">\u062A\u0641\u0627\u0635\u064A\u0644 \u0627\u0644\u0641\u0648\u0627\u062A\u064A\u0631</summary>' + c.invoices.map(function (v, ii) {
        return '<div class="row"><div><b>\u0641\u0627\u062A\u0648\u0631\u0629 ' + esc(v.invoice) + '</b><div class="mut">' + esc(v.date) + ' \u2022 \u0627\u0644\u0625\u062C\u0645\u0627\u0644\u064A ' + money(v.net) + ' \u2022 \u0627\u062A\u062F\u0641\u0639 ' + money(v.paid) + '</div></div>' +
          '<div class="center"><div class="badtxt">' + money(v.remaining) + '</div><button class="sec sm" onclick="payOne(' + ci + ',' + ii + ')">\u062F\u0641\u0639\u0629</button></div></div>';
      }).join('') + '</details></div>';
  }).join('');
}
function allocPreview(c, amount) {
  var left = amount, out = [];
  c.invoices.forEach(function (v) { if (left < 0.005) return; var t = Math.min(v.remaining, left); t = Math.round(t * 100) / 100; left = Math.round((left - t) * 100) / 100; out.push({ invoice: v.invoice, paid: t, remaining: Math.round((v.remaining - t) * 100) / 100 }); });
  return out;
}
function payAll(ci) {
  var c = S.debts.customers[ci];
  openModal('<h2>\u062D\u0633\u0627\u0628 ' + esc(c.name) + '</h2><div class="kpi"><span>\u0625\u062C\u0645\u0627\u0644\u064A \u0627\u0644\u0644\u064A \u0639\u0644\u064A\u0647</span><b>' + money(c.total) + ' \u062C.\u0645</b></div>' +
    '<label>\u0627\u0644\u0645\u0628\u0644\u063A \u0627\u0644\u0644\u064A \u0647\u064A\u062F\u0641\u0639\u0647</label><input id="pamt" type="text" inputmode="decimal" value="' + fromP(c.total) + '" oninput="allocShow(' + ci + ')">' +
    '<div id="alloc" class="mut" style="margin:8px 0"></div><label>\u0637\u0631\u064A\u0642\u0629 \u0627\u0644\u062F\u0641\u0639</label><select id="pmeth">' + opt(payList()) + '</select><label>\u0645\u0644\u0627\u062D\u0638\u0629 (\u0627\u062E\u062A\u064A\u0627\u0631\u064A)</label><input id="pnote"><div id="payMsg"></div>' +
    '<button class="big ok" style="margin-top:10px" id="payBtn" onclick="savePayAll(' + ci + ')">\u062A\u0623\u0643\u064A\u062F \u0627\u0644\u062F\u0641\u0639</button>');
  allocShow(ci);
}
function addPhone(ci) {
  var c = S.debts.customers[ci], v = c.invoices[0];
  openModal('<h2>\u0625\u0636\u0627\u0641\u0629 \u062A\u0644\u064A\u0641\u0648\u0646 \u0644\u062D\u0633\u0627\u0628 ' + esc(c.name) + '</h2><div class="mut">\u0645\u0646 \u063A\u064A\u0631 \u0631\u0642\u0645 \u0645\u0641\u064A\u0634 \u062A\u0630\u0643\u064A\u0631 \u0648\u0627\u062A\u0633\u0627\u0628. \u0627\u0644\u0631\u0642\u0645 \u0628\u064A\u062A\u0633\u062C\u0651\u0644 \u0639\u0644\u0649 ' + (c.invoices.length > 1 ? '\u0643\u0644 \u0641\u0648\u0627\u062A\u064A\u0631 \u0627\u0644\u062D\u0633\u0627\u0628 (' + c.invoices.length + ')' : '\u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 ' + esc(v.invoice)) + ' \u0645\u0646 \u063A\u064A\u0631 \u0645\u0627 \u064A\u063A\u064A\u0651\u0631 \u0623\u064A \u0645\u0628\u0644\u063A.</div>' +
    '<label>\u0631\u0642\u0645 \u0627\u0644\u062A\u0644\u064A\u0641\u0648\u0646</label><input id="aph" type="tel" inputmode="tel"><div id="phMsg"></div>' +
    '<button class="big ok" style="margin-top:10px" id="phBtn" onclick="saveAddPhone(' + ci + ')">\u062D\u0641\u0638 \u0627\u0644\u0631\u0642\u0645</button>');
}
function saveAddPhone(ci) {
  var c = S.debts.customers[ci], v = c.invoices[0];
  guard('phBtn', function (done) {
    call('addInvoicePhone', { invoice: v.invoice, phone: $('aph').value, all: true }).then(function () {
      done(); closeModal(); beep('ok'); viewDebtors(); setTimeout(function () { setMsg('custMsg', '\u0627\u062A\u0633\u062C\u0644 \u0627\u0644\u0631\u0642\u0645 \u0639\u0644\u0649 \u062D\u0633\u0627\u0628 ' + esc(c.name) + '. \u062F\u0644\u0648\u0642\u062A\u064A \u062A\u0642\u062F\u0631 \u062A\u0628\u0639\u062A \u062A\u0630\u0643\u064A\u0631 \u0648\u0627\u062A\u0633\u0627\u0628.', 'ok'); }, 500);
    }).catch(function (e) { done(); setMsg('phMsg', e.message, 'err'); });
  });
}
function allocShow(ci) {
  var c = S.debts.customers[ci], a = toP($('pamt').value) || 0;
  $('alloc').innerHTML = a > c.total ? '<span class="badtxt">\u0627\u0644\u0645\u0628\u0644\u063A \u0623\u0643\u0628\u0631 \u0645\u0646 \u0625\u062C\u0645\u0627\u0644\u064A \u062D\u0633\u0627\u0628\u0647</span>' : (a > 0 ? '\u0647\u064A\u062A\u0648\u0632\u0639 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u062F\u0645 \u0627\u0644\u0623\u0648\u0644:<br>' + allocPreview(c, a).map(function (x) { return '\u2022 \u0641\u0627\u062A\u0648\u0631\u0629 ' + esc(x.invoice) + ': ' + money(x.paid) + (x.remaining > 0 ? ' (\u064A\u0641\u0636\u0644 ' + money(x.remaining) + ')' : ' \u2714 \u0627\u062A\u0642\u0641\u0644\u062A'); }).join('<br>') : '');
}
function savePayAll(ci) {
  var c = S.debts.customers[ci];
  guard('payBtn', function (done) {
    var amt = toP($('pamt').value);
    if (amt === null || amt <= 0) return done() || setMsg('payMsg', '\u0627\u0643\u062A\u0628 \u0645\u0628\u0644\u063A \u0635\u062D\u064A\u062D \u0623\u0643\u0628\u0631 \u0645\u0646 \u0635\u0641\u0631', 'err');
    if (amt > c.total) return done() || setMsg('payMsg', '\u0627\u0644\u0645\u0628\u0644\u063A \u0623\u0643\u0628\u0631 \u0645\u0646 \u0625\u062C\u0645\u0627\u0644\u064A \u062D\u0633\u0627\u0628\u0647 (' + money(c.total) + ' \u062C.\u0645)', 'err');
    call('payCustomer', { key: c.key, amount: amt, method: $('pmeth').value, note: $('pnote').value }).then(function (r) {
      done(); closeModal(); beep('ok'); viewDebtors(); setTimeout(function () { setMsg('custMsg', '\u0627\u062A\u0633\u062C\u0644 \u062F\u0641\u0639 ' + esc(r.name) + '. \u0627\u0644\u0645\u062A\u0628\u0642\u064A \u0639\u0644\u0649 \u062D\u0633\u0627\u0628\u0647: ' + money(r.remaining), 'ok'); }, 500);
    }).catch(function (e) { done(); setMsg('payMsg', e.message, 'err'); });
  });
}
function payOne(ci, ii) {
  var c = S.debts.customers[ci], v = c.invoices[ii]; S.payTarget = v;
  openModal('<h2>\u062F\u0641\u0639\u0629 \u0639\u0644\u0649 \u0641\u0627\u062A\u0648\u0631\u0629 ' + esc(v.invoice) + '</h2><div class="mut">' + esc(c.name) + ' \u2022 \u0627\u0644\u0645\u062A\u0628\u0642\u064A ' + money(v.remaining) + '</div><label>\u0627\u0644\u0645\u0628\u0644\u063A</label><input id="pamt" type="text" inputmode="decimal" value="' + fromP(v.remaining) + '">' +
    '<label>\u0637\u0631\u064A\u0642\u0629 \u0627\u0644\u062F\u0641\u0639</label><select id="pmeth">' + opt(payList()) + '</select><label>\u0645\u0644\u0627\u062D\u0638\u0629 (\u0627\u062E\u062A\u064A\u0627\u0631\u064A)</label><input id="pnote"><div id="payMsg"></div>' +
    '<button class="big ok" style="margin-top:10px" id="payBtn" onclick="savePayOne()">\u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062F\u0641\u0639\u0629</button>');
}
function savePayOne() {
  var v = S.payTarget;
  guard('payBtn', function (done) {
    var amt = toP($('pamt').value);
    if (amt === null || amt <= 0) return done() || setMsg('payMsg', '\u0627\u0643\u062A\u0628 \u0645\u0628\u0644\u063A \u0635\u062D\u064A\u062D \u0623\u0643\u0628\u0631 \u0645\u0646 \u0635\u0641\u0631', 'err');
    if (amt > v.remaining) return done() || setMsg('payMsg', '\u0627\u0644\u0645\u0628\u0644\u063A \u0623\u0643\u0628\u0631 \u0645\u0646 \u0627\u0644\u0645\u062A\u0628\u0642\u064A \u0639\u0644\u0649 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 (' + money(v.remaining) + ' \u062C.\u0645)', 'err');
    call('addPayment', { invoice: v.invoice, amount: amt, method: $('pmeth').value, note: $('pnote').value }).then(function (r) {
      done(); closeModal(); beep('ok'); viewDebtors(); setTimeout(function () { setMsg('custMsg', '\u0627\u062A\u0633\u062C\u0644\u062A \u0627\u0644\u062F\u0641\u0639\u0629. \u0627\u0644\u0645\u062A\u0628\u0642\u064A \u0639\u0644\u0649 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629: ' + money(r.remaining), 'ok'); }, 500);
    }).catch(function (e) { done(); setMsg('payMsg', e.message, 'err'); });
  });
}

// ---------- \u0641\u0648\u0627\u062A\u064A\u0631 \u0648\u0639\u0645\u0644\u0627\u0621 ----------
function viewInvoices() {
  setView('inv');
  $('main').innerHTML = back() + '<div class="card"><h2>\u0641\u0648\u0627\u062A\u064A\u0631 \u0648\u0639\u0645\u0644\u0627\u0621</h2><label>\u0631\u0642\u0645 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 (\u0628\u062F\u0648\u0646 \u0635\u0641\u0631 \u0641\u064A \u0627\u0644\u0623\u0648\u0644) \u0623\u0648 \u0627\u0633\u0645 \u0627\u0644\u0639\u0645\u064A\u0644 \u0623\u0648 \u062A\u0644\u064A\u0641\u0648\u0646\u0647</label><input id="iq" placeholder="\u0645\u062B\u0627\u0644: 125 \u0623\u0648 \u0623\u062D\u0645\u062F \u0623\u0648 01001234567">' +
    '<button class="big" style="margin-top:8px" onclick="searchInvoices()">\u0628\u062D\u062B</button><div id="invMsg"></div></div><div id="invRes"></div>';
  $('iq').addEventListener('keydown', function (e) { if (e.key === 'Enter') searchInvoices(); });
}
function searchInvoices() {
  setMsg('invMsg', '\u062C\u0627\u0631\u064A \u0627\u0644\u0628\u062D\u062B...', 'ok');
  call('findInvoices', { query: $('iq').value }).then(function (r) {
    setMsg('invMsg', r.items.length ? '' : '\u0645\u0641\u064A\u0634 \u0641\u0648\u0627\u062A\u064A\u0631 \u0645\u0637\u0627\u0628\u0642\u0629', r.items.length ? 'ok' : 'warn'); S.invItems = r.items;
    $('invRes').innerHTML = r.items.map(function (v, i) {
      return '<div class="card"><div class="row"><div><b>\u0641\u0627\u062A\u0648\u0631\u0629 ' + esc(v.invoice) + '</b><div class="mut">' + esc(v.date) + ' \u2022 ' + esc(v.channel) + ' \u2022 ' + esc(v.payMethod) + '</div>' +
        '<div class="mut">' + esc(v.name || '\u0628\u062F\u0648\u0646 \u0627\u0633\u0645') + (v.phone ? ' \u2022 ' + esc(v.phone) : '') + (v.by ? ' \u2022 ' + esc(v.by) : '') + '</div></div><div class="tot" style="font-size:17px">' + money(v.total) + '</div></div>' +
        v.items.map(function (x) { return '<div class="mut">\u2022 ' + esc(x.name) + ' \xD7 ' + x.qty + ' = ' + money(x.amount) + '</div>'; }).join('') +
        '<div class="chips" style="margin-top:8px">' + (isOM() ? '<button class="sec sm" onclick="viewEditInvoice(' + v.invoice + ')">\u062A\u0639\u062F\u064A\u0644 / \u0625\u0644\u063A\u0627\u0621</button>' : '') +
        (canReturn() ? '<button class="sec sm" onclick="viewReturn(' + v.invoice + ')">\u0645\u0631\u062A\u062C\u0639</button>' : '') +
        '<button class="sec sm" onclick="printInv(' + i + ')">\u{1F5A8} \u0637\u0628\u0627\u0639\u0629</button><a href="' + esc(waUrl(v.phone, '\u0641\u0627\u062A\u0648\u0631\u0629 \u0631\u0642\u0645 ' + v.invoice + ' - ' + (S.boot.store || '') + '\\n' + v.items.map(function (x) { return '\u2022 ' + x.name + ' \xD7 ' + x.qty + ' = ' + money(x.amount); }).join('\\n') + '\\n\u0627\u0644\u0625\u062C\u0645\u0627\u0644\u064A: ' + money(v.total) + ' \u062C.\u0645')) + '" target="_blank"><button class="sec sm">\u0648\u0627\u062A\u0633\u0627\u0628</button></a></div></div>';
    }).join('') + (r.more ? '<div class="mut center">\u0641\u064A\u0647 \u0646\u062A\u0627\u064A\u062C \u0623\u0643\u062A\u0631\u060C \u0636\u064A\u0651\u0642 \u0627\u0644\u0628\u062D\u062B</div>' : '');
  }).catch(function (e) { setMsg('invMsg', e.message, 'err'); });
}

// ---------- \u062A\u0639\u062F\u064A\u0644 / \u0625\u0644\u063A\u0627\u0621 \u0641\u0627\u062A\u0648\u0631\u0629 ----------
function viewEditInvoice(inv) {
  setView('edit'); $('main').innerHTML = back() + '<div class="card"><h2>\u062A\u0639\u062F\u064A\u0644 \u0641\u0627\u062A\u0648\u0631\u0629 ' + esc(inv) + '</h2><div id="editBody">\u062C\u0627\u0631\u064A \u0627\u0644\u062A\u062D\u0645\u064A\u0644...</div></div>';
  call('lookupInvoice', { invoice: inv }).then(function (d) {
    S.edit = { invoice: d.invoice, lines: d.rows.map(function (r) { return { code: r.code, name: r.name, qty: r.qty, price: r.price, discount: r.discount }; }) };
    renderEdit(d);
  }).catch(function (e) { $('editBody').innerHTML = '<div class="msg err">' + esc(e.message) + '</div>'; });
}
function renderEdit(d) {
  var e = S.edit;
  $('editBody').innerHTML = '<div class="mut">' + esc(d ? d.date + ' \u2022 ' + d.channel + ' \u2022 ' + d.payMethod + ' \u2022 ' + (d.name || '') : '') + '</div>' + e.lines.map(function (l, i) {
    return '<div class="row"><div><div>' + esc(l.name) + '</div><div class="grid3" style="margin-top:6px"><div><div class="mut">\u0643\u0645\u064A\u0629</div><input type="text" inputmode="numeric" value="' + l.qty + '" oninput="var v=toInt(this.value);S.edit.lines[' + i + '].qty=(v===null?0:v)"></div>' +
      '<div><div class="mut">\u0633\u0639\u0631</div><input type="text" inputmode="decimal" value="' + fromP(l.price) + '" ' + (isOwner() ? '' : 'disabled') + ' oninput="var v=toP(this.value);S.edit.lines[' + i + '].price=(v===null?0:v)"></div>' +
      '<div><div class="mut">\u062E\u0635\u0645</div><input type="text" inputmode="decimal" value="' + (l.discount ? fromP(l.discount) : '') + '" oninput="var v=toP(this.value);S.edit.lines[' + i + '].discount=(v===null?0:v)"></div></div></div>' +
      '<button class="bad sm" onclick="S.edit.lines.splice(' + i + ',1);renderEdit()">\u062D\u0630\u0641</button></div>';
  }).join('') + '<label>\u0625\u0636\u0627\u0641\u0629 \u0635\u0646\u0641</label><input id="eq" placeholder="\u0627\u0628\u062D\u062B..." oninput="editSearch()"><div id="eres"></div><label>\u0633\u0628\u0628 \u0627\u0644\u062A\u0639\u062F\u064A\u0644</label><input id="ereason" placeholder="\u0645\u062B\u0627\u0644: \u062A\u0635\u062D\u064A\u062D \u0643\u0645\u064A\u0629"><div id="editMsg"></div>' +
    '<button class="big ok" style="margin-top:10px" id="editBtn" onclick="saveEdit()">\u062D\u0641\u0638 \u0627\u0644\u062A\u0639\u062F\u064A\u0644</button>' +
    '<button class="big bad" id="cancelBtn" style="margin-top:10px" onclick="cancelInv()">\u0625\u0644\u063A\u0627\u0621 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0628\u0627\u0644\u0643\u0627\u0645\u0644</button>';
}
function editSearch() { $('eres').innerHTML = $('eq').value.trim() ? resHtml(findProducts($('eq').value), 'editAdd') : ''; }
function editAdd(code) {
  var p = S.boot.products.filter(function (x) { return x.code === code; })[0]; if (!p) return;
  S.edit.lines.push({ code: p.code, name: pname(p), qty: 1, price: p.price, discount: 0 }); renderEdit();
}
function saveEdit() {
  guard('editBtn', function (done) {
    call('editInvoice', { invoice: S.edit.invoice, reason: ($('ereason') ? $('ereason').value : ''), lines: S.edit.lines.map(function (l) { return { code: l.code, qty: l.qty, price: l.price, discount: l.discount }; }) }).then(function (r) {
      done(); refresh(function () { $('main').innerHTML = '<div class="card center"><h2>\u2714 \u0627\u062A\u0639\u062F\u0644\u062A \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 ' + esc(r.oldInvoice) + '</h2><div class="msg warn">\u0627\u062A\u0633\u062C\u0644\u062A \u0641\u0627\u062A\u0648\u0631\u0629 \u062C\u062F\u064A\u062F\u0629 \u0628\u062F\u0644\u0647\u0627 \u0628\u0631\u0642\u0645 <b>' + esc(r.invoice) + '</b> (\u0627\u0644\u0642\u062F\u064A\u0645\u0629 \u0638\u0627\u0647\u0631\u0629 \u0643\u0645\u0633\u062A\u0628\u062F\u0644\u0629 \u0641\u064A \u0627\u0644\u0633\u062C\u0644)</div><p>\u0627\u0644\u0625\u062C\u0645\u0627\u0644\u064A \u0627\u0644\u062C\u062F\u064A\u062F: <b>' + money(r.total) + '</b></p><button class="big" onclick="viewHome()">\u0627\u0644\u0631\u0626\u064A\u0633\u064A\u0629</button></div>'; });
    }).catch(function (e) { done(); setMsg('editMsg', e.message, 'err'); });
  });
}
function cancelInv() {
  askText('\u062A\u0644\u063A\u064A \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 ' + S.edit.invoice + ' \u0628\u0627\u0644\u0643\u0627\u0645\u0644\u061F', '\u0627\u0644\u0635\u0646\u0641 \u0647\u064A\u0631\u062C\u0639 \u0644\u0644\u0645\u062E\u0632\u0648\u0646.', '\u0627\u0643\u062A\u0628 \u0633\u0628\u0628 \u0627\u0644\u0625\u0644\u063A\u0627\u0621 (\u0645\u0637\u0644\u0648\u0628)', '\u0625\u0644\u063A\u0627\u0621 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629', function (why) {
    guard('cancelBtn', function (done) {
      call('cancelInvoice', { invoice: S.edit.invoice, reason: why }).then(function (r) {
        done(); refresh(function () { $('main').innerHTML = '<div class="card center"><h2>\u0627\u062A\u0644\u063A\u062A \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 ' + esc(r.invoice) + '</h2>' + (r.refund ? '<div class="msg warn">\u0627\u0631\u062C\u0639 \u0644\u0644\u0639\u0645\u064A\u0644 \u0627\u0644\u0645\u0642\u062F\u0645: ' + money(r.refund) + ' \u062C.\u0645</div>' : '') + '<button class="big" onclick="viewHome()">\u0627\u0644\u0631\u0626\u064A\u0633\u064A\u0629</button></div>'; });
      }).catch(function (e) { done(); setMsg('editMsg', e.message, 'err'); });
    });
  });
}

// ---------- \u0627\u0644\u0645\u0631\u062A\u062C\u0639\u0627\u062A ----------
function viewReturn(inv) {
  setView('ret'); var L = S.boot.lists;
  $('main').innerHTML = back() + '<div class="card"><h2>\u0645\u0631\u062A\u062C\u0639</h2><label>\u0631\u0642\u0645 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u0627\u0644\u0623\u0635\u0644\u064A\u0629</label><input id="rinv" type="text" inputmode="numeric" value="' + esc(inv || '') + '">' +
    '<button class="big" style="margin-top:8px" onclick="loadInvoice()">\u0639\u0631\u0636 \u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629</button><div id="retMsg"></div></div><div id="retBody"></div>';
  if (inv) loadInvoice();
}
function loadInvoice() {
  setMsg('retMsg', '\u062C\u0627\u0631\u064A \u0627\u0644\u062A\u062D\u0645\u064A\u0644...', 'ok');
  call('lookupInvoice', { invoice: $('rinv').value, forReturn: true }).then(function (r) {
    setMsg('retMsg', ''); S.retInv = r; var L = S.boot.lists;
    $('retBody').innerHTML = '<div class="card"><h2>\u0641\u0627\u062A\u0648\u0631\u0629 ' + esc(r.invoice) + '</h2>' + r.lines.map(function (l, i) {
      return '<div class="row"><div><div>' + esc(l.name) + '</div><div class="mut">\u0627\u062A\u0628\u0627\u0639 ' + l.sold + ' \u2022 \u0631\u062C\u0639 \u0642\u0628\u0644 \u0643\u062F\u0647 ' + l.returned + ' \u2022 \u0633\u0639\u0631 \u0627\u0644\u0648\u062D\u062F\u0629 ' + money(l.unit) + '</div></div>' +
        (l.left > 0 ? '<div style="width:92px"><input type="text" inputmode="numeric" min="0" max="' + l.left + '" placeholder="\u0627\u0644\u0643\u0645\u064A\u0629" id="rq' + i + '"><label style="margin:4px 0 0"><input type="checkbox" id="rs' + i + '" checked style="width:auto"> ' + (isOM() ? '\u0633\u0644\u064A\u0645 (\u064A\u0631\u062C\u0639 \u0644\u0644\u0645\u062E\u0632\u0648\u0646)' : '\u0633\u0644\u064A\u0645 (\u0628\u0639\u062F \u0627\u0639\u062A\u0645\u0627\u062F \u0627\u0644\u0645\u062F\u064A\u0631)') + '</label></div>' : '<span class="mut">\u0627\u062A\u0631\u062C\u0639 \u0643\u0644\u0647</span>') + '</div>';
    }).join('') + '<label>\u0646\u0648\u0639 \u0627\u0644\u0645\u0631\u062A\u062C\u0639</label><select id="rtype" onchange="$(\\'rmbox\\').classList.toggle(\\'hide\\', this.value !== \\'\u0627\u0633\u062A\u0631\u062C\u0627\u0639 \u0641\u0644\u0648\u0633\\')">' + opt(L.returnTypes) + '</select><div id="rmbox" class="hide"><label>\u0637\u0631\u064A\u0642\u0629 \u0631\u062F \u0627\u0644\u0641\u0644\u0648\u0633 (\u0644\u0648 \u0641\u064A\u0647 \u0645\u0628\u0644\u063A \u064A\u062A\u0631\u062F\u0651)</label><select id="rmeth">' + opt(payList(), false) + '</select></div><label>\u0627\u0644\u0633\u0628\u0628</label><select id="rreason">' + opt(L.reasons) + '</select><div id="retMsg2"></div>' +
      '<button class="big ok" style="margin-top:10px" id="retBtn" onclick="saveReturn()">\u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u0645\u0631\u062A\u062C\u0639</button></div>';
  }).catch(function (e) { setMsg('retMsg', e.message, 'err'); $('retBody').innerHTML = ''; });
}
function saveReturn() {
  var items = [];
  S.retInv.lines.forEach(function (l, i) {
    var q = $('rq' + i); if (!q) return;
    var v = toInt(q.value); if (v === null || v <= 0) return;
    if (v > l.left) v = l.left;             // \u0645\u064A\u0646\u0641\u0639\u0634 \u062A\u0631\u062C\u0639 \u0623\u0643\u062A\u0631 \u0645\u0646 \u0627\u0644\u0644\u064A \u0645\u062A\u0628\u0642\u064A \u0645\u0646 \u0627\u0644\u0633\u0637\u0631
    items.push({ code: l.code, qty: v, toStock: $('rs' + i).checked });
  });
  if (!items.length) return setMsg('retMsg2', '\u0627\u0643\u062A\u0628 \u0643\u0645\u064A\u0629 \u0645\u0631\u062A\u062C\u0639 \u0641\u064A \u0633\u0637\u0631 \u0648\u0627\u062D\u062F \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644 (\u0645\u0646 \u063A\u064A\u0631 \u0645\u0627 \u062A\u0632\u064A\u062F \u0639\u0646 \u0627\u0644\u0645\u062A\u0628\u0642\u064A)', 'err');
  guard('retBtn', function (done) {
    var rtype = $('rtype').value;
    call('submitReturn', { invoice: S.retInv.invoice, items: items, type: rtype, reason: $('rreason').value, refundMethod: ($('rmeth') ? $('rmeth').value : '') }).then(function (r) {
      done(); bgRefresh(); $('main').innerHTML = '<div class="card center"><h2>\u2714 \u062A\u0645 \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u0645\u0631\u062A\u062C\u0639</h2><p>\u0642\u064A\u0645\u0629 \u0627\u0644\u0645\u0631\u062A\u062C\u0639: <b>' + money(r.value) + '</b> \u062C.\u0645</p>' + (r.refund > 0 && rtype !== '\u0627\u0633\u062A\u0628\u062F\u0627\u0644' ? '<div class="msg warn">\u0627\u0631\u062C\u0639 \u0644\u0644\u0639\u0645\u064A\u0644 \u0646\u0642\u062F\u064B\u0627: <b>' + money(r.refund) + '</b> \u062C.\u0645' + (r.refundMethod ? ' (' + esc(r.refundMethod) + ')' : '') + '</div>' : (r.uncollected ? '<div class="msg ok">\u0627\u0644\u0637\u0644\u0628 \u062F\u0647 \u0644\u0633\u0647 \u0645\u0627 \u0627\u062A\u0633\u0644\u0645\u0634\u060C \u0641\u0627\u0644\u0639\u0645\u064A\u0644 \u0645\u0627 \u062F\u0641\u0639\u0634 \u062D\u0627\u062C\u0629 \u0648\u0645\u0641\u064A\u0634 \u0641\u0644\u0648\u0633 \u062A\u062A\u0631\u062F\u0651.</div>' : (rtype === '\u0627\u0633\u062A\u0631\u062C\u0627\u0639 \u0641\u0644\u0648\u0633' ? '<div class="msg ok">\u0627\u062A\u062E\u0635\u0645 \u0645\u0646 \u0627\u0644\u062F\u064A\u0646 \u0627\u0644\u0645\u062A\u0628\u0642\u064A \u0639\u0644\u0649 \u0627\u0644\u0639\u0645\u064A\u0644\u060C \u0645\u0641\u064A\u0634 \u0641\u0644\u0648\u0633 \u062A\u062A\u0631\u062F\u0651.</div>' : ''))) + (r.pendingRestock ? '<div class="msg warn">\u0627\u0644\u0642\u0637\u0639 \u0627\u0644\u0644\u064A \u0627\u062E\u062A\u0631\u062A\u0647\u0627 "\u0633\u0644\u064A\u0645" \u0645\u0633\u062A\u0646\u064A\u0629 \u0627\u0639\u062A\u0645\u0627\u062F \u0627\u0644\u0645\u062F\u064A\u0631 \u0642\u0628\u0644 \u0645\u0627 \u062A\u0631\u062C\u0639 \u0644\u0644\u0645\u062E\u0632\u0648\u0646.</div>' : '') +
        (rtype === '\u0627\u0633\u062A\u0628\u062F\u0627\u0644' ? '<div class="msg warn">\u062F\u0647 \u0627\u0633\u062A\u0628\u062F\u0627\u0644. \u0627\u0644\u0642\u0637\u0639\u0629 \u0627\u0644\u0644\u064A \u0631\u062C\u0639\u062A \u0642\u064A\u0645\u062A\u0647\u0627 ' + money(r.value) + ' \u062C.\u0645\u060C \u0648\u0645\u062A\u0631\u062F\u0651\u0634 \u0644\u0644\u0639\u0645\u064A\u0644 \u0641\u0644\u0648\u0633 \u062F\u0644\u0648\u0642\u062A\u064A. \u0633\u062C\u0651\u0644 \u0627\u0644\u0635\u0646\u0641 \u0627\u0644\u062C\u062F\u064A\u062F \u0643\u0641\u0627\u062A\u0648\u0631\u0629 \u0628\u064A\u0639 \u062C\u062F\u064A\u062F\u0629 <b>\u0628\u0633\u0639\u0631\u0647 \u0627\u0644\u0643\u0627\u0645\u0644 \u0648\u0628\u0637\u0631\u064A\u0642\u0629 \u062F\u0641\u0639 \u0643\u0627\u0634</b>. \u0648\u0628\u0639\u062F\u0647\u0627: \u0644\u0648 \u0627\u0644\u0635\u0646\u0641 \u0627\u0644\u062C\u062F\u064A\u062F <b>\u0623\u063A\u0644\u0649</b> \u0645\u0646 ' + money(r.value) + ' \u062E\u062F \u0645\u0646 \u0627\u0644\u0639\u0645\u064A\u0644 \u0627\u0644\u0641\u0631\u0642\u060C \u0648\u0644\u0648 <b>\u0623\u0631\u062E\u0635</b> \u0627\u0631\u062C\u0639 \u0644\u0644\u0639\u0645\u064A\u0644 \u0627\u0644\u0641\u0631\u0642 \u0645\u0646 \u0627\u0644\u062F\u0631\u062C. \u0643\u062F\u0647 \u0642\u0641\u0644 \u0627\u0644\u064A\u0648\u0645\u064A\u0629 \u0628\u064A\u0638\u0628\u0637.</div><button class="big ok" style="margin-bottom:10px" onclick="viewSale(false)">\u{1F6D2} \u0633\u062C\u0651\u0644 \u0627\u0644\u0628\u064A\u0639 \u0627\u0644\u062C\u062F\u064A\u062F</button>' : '') +
        '<button class="big" onclick="viewHome()">\u0627\u0644\u0631\u0626\u064A\u0633\u064A\u0629</button></div>';
    }).catch(function (e) { done(); setMsg('retMsg2', e.message, 'err'); });
  });
}

// ---------- \u0645\u0631\u062A\u062C\u0639\u0627\u062A \u062A\u0646\u062A\u0638\u0631 \u0627\u0639\u062A\u0645\u0627\u062F \u0627\u0644\u0645\u062F\u064A\u0631 ----------
function viewPending() {
  setView('pend'); $('main').innerHTML = back() + '<div class="card"><h2>\u0645\u0631\u062A\u062C\u0639\u0627\u062A \u062A\u0646\u062A\u0638\u0631 \u0627\u0644\u0627\u0639\u062A\u0645\u0627\u062F</h2><div class="mut">\u0642\u0637\u0639 \u0627\u0644\u0643\u0627\u0634\u064A\u0631 \u0627\u0644\u0644\u064A \u0642\u0627\u0644 \u0639\u0644\u064A\u0647\u0627 "\u0633\u0644\u064A\u0645": \u0627\u0639\u062A\u0645\u062F \u0631\u062C\u0648\u0639\u0647\u0627 \u0644\u0644\u0645\u062E\u0632\u0648\u0646 \u0623\u0648 \u0627\u0639\u062A\u0628\u0631\u0647\u0627 \u062A\u0627\u0644\u0641.</div><div id="pendMsg"></div></div><div id="pendBody"><div class="card center mut">\u062C\u0627\u0631\u064A \u0627\u0644\u062A\u062D\u0645\u064A\u0644...</div></div>';
  call('listPendingReturns').then(function (r) {
    S.pend = r.items;
    $('pendBody').innerHTML = r.items.length ? r.items.map(function (x, i) {
      return '<div class="card"><div class="row"><div><b>' + esc(x.name) + ' \xD7 ' + esc(x.qty) + '</b><div class="mut">\u0641\u0627\u062A\u0648\u0631\u0629 ' + esc(x.invoice) + ' \u2022 ' + esc(x.date) + ' \u2022 ' + esc(x.by) + '</div><div class="mut">' + esc(x.reason) + '</div></div></div>' +
        '<div class="grid"><button class="ok sm" onclick="decidePend(' + i + ',\\'restock\\')">\u0631\u062C\u0651\u0639\u0647 \u0644\u0644\u0645\u062E\u0632\u0648\u0646</button><button class="bad sm" onclick="decidePend(' + i + ',\\'damaged\\')">\u062A\u0627\u0644\u0641</button></div></div>';
    }).join('') : '<div class="card center mut">\u0645\u0641\u064A\u0634 \u0645\u0631\u062A\u062C\u0639\u0627\u062A \u0645\u0639\u0644\u0651\u0642\u0629 \u2714</div>';
  }).catch(function (e) { setMsg('pendMsg', e.message, 'err'); });
}
function decidePend(i, dec) {
  var x = S.pend[i]; if (!x || S.busy) return; S.busy = true;
  document.querySelectorAll('#pendBody button').forEach(function (b) { b.disabled = true; });
  call('restockReturn', { invoice: x.invoice, code: x.code, decision: dec }).then(function () { S.busy = false; bgRefresh(); viewPending(); })
    .catch(function (e) { S.busy = false; document.querySelectorAll('#pendBody button').forEach(function (b) { b.disabled = false; }); setMsg('pendMsg', e.message, 'err'); });
}

// ---------- \u0627\u0644\u0645\u062E\u0632\u0648\u0646 ----------
function viewInventory(filter) {
  setView('invn'); S.invFilter = filter === 'alert' ? 'alert' : 'all';
  $('main').innerHTML = back() + '<div class="card"><h2>\u0627\u0644\u0645\u062E\u0632\u0648\u0646</h2><input id="iq2" placeholder="\u0627\u0628\u062D\u062B \u0628\u0627\u0644\u0627\u0633\u0645 \u0623\u0648 \u0627\u0644\u0643\u0648\u062F..." oninput="S.invCap=80;renderInventory()"><div class="chips">' +
    '<span class="chip on" id="f_all" onclick="setInvFilter(\\'all\\')">\u0627\u0644\u0643\u0644</span><span class="chip" id="f_alert" onclick="setInvFilter(\\'alert\\')">\u26A0 \u0646\u0648\u0627\u0642\u0635</span></div>' +
    '<div class="mut">\xAB\u0646\u0648\u0627\u0642\u0635\xBB = \u0627\u0644\u0635\u0646\u0641 \u062E\u0644\u0635\u060C \u0623\u0648 \u0645\u062A\u0627\u062D \u0645\u0646\u0647 ' + esc(S.boot.defaultThreshold) + ' \u0642\u0637\u0639 \u0623\u0648 \u0623\u0642\u0644 (\u0627\u0644\u062D\u062F \u0627\u0644\u0627\u0641\u062A\u0631\u0627\u0636\u064A \u0645\u0646 \u0627\u0644\u0625\u0639\u062F\u0627\u062F\u0627\u062A)\u060C \u0623\u0648 \u0645\u062E\u0632\u0648\u0646\u0647 \u0633\u0627\u0644\u0628. \u062A\u0642\u062F\u0631 \u062A\u062D\u062F\u062F \u062D\u062F \u0645\u062E\u062A\u0644\u0641 \u0644\u0643\u0644 \u0635\u0646\u0641 \u0645\u0646 \xAB\u062A\u0639\u062F\u064A\u0644 \u0627\u0644\u0635\u0646\u0641\xBB.</div><div id="invList">\u062C\u0627\u0631\u064A \u0627\u0644\u062A\u062D\u0645\u064A\u0644...</div></div>';
  call('listInventory').then(function (r) { S.inv = r.items; setInvFilter(S.invFilter); }).catch(function (e) { $('invList').innerHTML = '<div class="msg err">' + esc(e.message) + '</div>'; });
}
function invMore() { S.invCap = (S.invCap || 80) + 80; renderInventory(); }
function setInvFilter(f) { S.invCap = 80; S.invFilter = f; ['all', 'alert'].forEach(function (k) { if ($('f_' + k)) $('f_' + k).classList.toggle('on', k === f); }); renderInventory(); }
function renderInventory() {
  if (!S.inv) return; var q = $('iq2') ? $('iq2').value : '';
  var all = S.inv.filter(function (p) { return (!q || matches(p, q)) && (S.invFilter !== 'alert' || p.avail <= 0 || p.status === '\u0642\u0627\u0631\u0628 \u0639\u0644\u0649 \u0627\u0644\u0646\u0641\u0627\u062F' || String(p.status).charAt(0) === '\u26A0'); });
  var cap = S.invCap || 80, list = all.slice(0, cap);
  $('invList').innerHTML = (list.length ? list.map(function (p) {
    return '<div class="res" data-code="' + esc(p.code) + '" onclick="itemModal(this.dataset.code)">' + thumb(p) + '<div style="flex:1;min-width:0"><div>' + esc(pname(p)) + '</div><div class="mut">' + esc(p.code) + (p.barcode ? ' \u2022 ' + esc(p.barcode) : '') + '</div></div>' +
      '<div class="center"><div class="' + (p.avail <= 0 || p.status === '\u0642\u0627\u0631\u0628 \u0639\u0644\u0649 \u0627\u0644\u0646\u0641\u0627\u062F' ? 'badtxt' : 'oktxt') + '"><b>' + p.avail + '</b></div><div class="mut">' + esc(p.status) + '</div></div></div>';
  }).join('') : '<div class="mut center">\u0645\u0641\u064A\u0634 \u0623\u0635\u0646\u0627\u0641</div>') + (all.length > list.length ? '<div class="mut center" style="margin-top:8px">\u0645\u0639\u0631\u0648\u0636 ' + list.length + ' \u0645\u0646 ' + all.length + '</div><button class="big sec" style="margin-top:6px" onclick="invMore()">\u0634\u0648\u0641 \u0627\u0644\u0645\u0632\u064A\u062F (' + (all.length - list.length) + ')</button>' : '');
}
function itemModal(code) {
  var p = S.inv.filter(function (x) { return x.code === code; })[0]; if (!p) return;
  var cost = isOwner() ? '<div class="kpi"><span>\u0633\u0639\u0631 \u0627\u0644\u062A\u0643\u0644\u0641\u0629</span><b>' + money(p.cost) + '</b></div>' : '';
  openModal('<h2>' + esc(pname(p)) + '</h2>' + (p.photo ? '<img src="' + esc(photoSrc(p)) + '" style="width:100%;border-radius:10px;margin-bottom:8px" alt="">' : '') +
    '<div class="kpi"><span>\u0627\u0644\u0643\u0648\u062F</span><b>' + esc(p.code) + '</b></div>' + (p.barcode ? '<div class="kpi"><span>\u0627\u0644\u0628\u0627\u0631\u0643\u0648\u062F</span><b>' + esc(p.barcode) + '</b></div>' : '') +
    '<div class="kpi"><span>\u0633\u0639\u0631 \u0627\u0644\u0628\u064A\u0639</span><b>' + money(p.price) + '</b></div>' + cost + '<div class="kpi"><span>\u0627\u0644\u0645\u062A\u0627\u062D</span><b>' + p.avail + ' (' + esc(p.status) + ')</b></div><div id="itemMsg"></div>' +
    (isOM() ? '<button class="big sec" style="margin-top:10px" data-code="' + esc(p.code) + '" onclick="pickPhoto(this.dataset.code)">\u{1F4F7} \u0635\u0648\u0631\u0629 \u0627\u0644\u0645\u0646\u062A\u062C</button>' : '') +
    (isOwner() ? '<button class="big sec" style="margin-top:8px" data-code="' + esc(p.code) + '" onclick="viewProduct(this.dataset.code)">\u270F\uFE0F \u062A\u0639\u062F\u064A\u0644 \u0627\u0644\u0635\u0646\u0641</button>' : ''));
}
function pickPhoto(code) {
  var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
  inp.onchange = function () {
    var f = inp.files[0]; if (!f) return; setMsg('itemMsg', '\u062C\u0627\u0631\u064A \u062A\u062C\u0647\u064A\u0632 \u0627\u0644\u0635\u0648\u0631\u0629...', 'ok');
    var img = new Image(), url = URL.createObjectURL(f);
    img.onload = function () {
      var max = 700, k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      var data = c.toDataURL('image/jpeg', 0.7).split(',')[1]; URL.revokeObjectURL(url);
      call('uploadPhoto', { code: code, data: data }).then(function () { closeModal(); refresh(function () { viewInventory(); }); }).catch(function (e) { setMsg('itemMsg', e.message, 'err'); });
    };
    img.onerror = function () { setMsg('itemMsg', '\u0627\u0644\u0635\u0648\u0631\u0629 \u0645\u0634 \u0645\u0642\u0631\u0648\u0621\u0629', 'err'); }; img.src = url;
  };
  inp.click();
}

// ---------- \u0635\u0646\u0641 \u062C\u062F\u064A\u062F / \u062A\u0639\u062F\u064A\u0644 \u0635\u0646\u0641 ----------
function viewProduct(code) {
  closeModal(); setView('prod'); var L = S.boot.lists, p = code ? S.boot.products.filter(function (x) { return x.code === code; })[0] : null;
  var v = function (k) { return p ? esc(p[k] == null ? '' : p[k]) : ''; };
  $('main').innerHTML = back() + '<div class="card"><h2>' + (p ? '\u062A\u0639\u062F\u064A\u0644 \u0635\u0646\u0641' : '\u0635\u0646\u0641 \u062C\u062F\u064A\u062F') + '</h2><label>\u0627\u0644\u0643\u0648\u062F (\u0641\u0631\u064A\u062F)</label><input id="pcode" value="' + v('code') + '" ' + (p ? 'disabled' : '') + '>' +
    '<label>\u0627\u0633\u0645 \u0627\u0644\u0645\u0648\u062F\u064A\u0644</label><input id="pmodel" value="' + v('model') + '"><label>\u0627\u0644\u0646\u0648\u0639</label><select id="ptype"><option value="">\u0628\u062F\u0648\u0646</option>' + L.productTypes.map(function (x) { return '<option' + (p && p.type === x ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select>' +
    '<div class="grid"><div><label>\u0627\u0644\u0644\u0648\u0646 (\u0627\u062E\u062A\u064A\u0627\u0631\u064A)</label><input id="pcolor" value="' + v('color') + '"></div><div><label>\u0627\u0644\u0645\u0642\u0627\u0633 (\u0627\u062E\u062A\u064A\u0627\u0631\u064A)</label><input id="psize" value="' + v('size') + '"></div></div>' +
    '<div class="grid"><div><label>\u0633\u0639\u0631 \u0627\u0644\u062A\u0643\u0644\u0641\u0629</label><input id="pcost" type="text" inputmode="decimal" value="' + (p && p.cost != null ? fromP(p.cost) : '') + '" ' + (!isOwner() && p ? 'disabled' : '') + '></div><div><label>\u0633\u0639\u0631 \u0627\u0644\u0628\u064A\u0639</label><input id="pprice" type="text" inputmode="decimal" value="' + (p ? fromP(p.price) : '') + '"></div></div>' +
    '<label>\u0628\u0627\u0631\u0643\u0648\u062F (\u0627\u062E\u062A\u064A\u0627\u0631\u064A)</label><input id="pbar" value="' + v('barcode') + '">' + (p ? '<label>\u062D\u062F \u0627\u0644\u062A\u0646\u0628\u064A\u0647 \u0644\u0647\u0630\u0627 \u0627\u0644\u0635\u0646\u0641 (\u0627\u062E\u062A\u064A\u0627\u0631\u064A \u2014 \u0641\u0627\u0636\u064A = \u0627\u0644\u062D\u062F \u0627\u0644\u0627\u0641\u062A\u0631\u0627\u0636\u064A ' + esc(S.boot.defaultThreshold) + ')</label><input id="pthr" type="text" inputmode="numeric" value="' + (p.threshold === '' || p.threshold == null ? '' : esc(p.threshold)) + '">' : '<label>\u0631\u0635\u064A\u062F \u0627\u0641\u062A\u062A\u0627\u062D\u064A (\u0627\u062E\u062A\u064A\u0627\u0631\u064A)</label><input id="popen" type="text" inputmode="numeric">') +
    '<div id="prodMsg"></div><button class="big ok" style="margin-top:10px" id="prodBtn" onclick="saveProduct(' + (p ? 'true' : 'false') + ')">\u062D\u0641\u0638</button></div>';
}
function saveProduct(isEdit) {
  var a = { code: $('pcode').value, model: $('pmodel').value, type: $('ptype').value, color: $('pcolor').value, size: $('psize').value, cost: ($('pcost').value === '' ? '' : toP($('pcost').value)), price: toP($('pprice').value), barcode: $('pbar').value };
  if (!String(a.code).trim()) return setMsg('prodMsg', '\u0627\u0643\u062A\u0628 \u0643\u0648\u062F \u0627\u0644\u0635\u0646\u0641', 'err');
  if (!String(a.model).trim()) return setMsg('prodMsg', '\u0627\u0643\u062A\u0628 \u0627\u0633\u0645 \u0627\u0644\u0645\u0648\u062F\u064A\u0644', 'err');
  if (a.price === null || a.price < 0) return setMsg('prodMsg', '\u0633\u0639\u0631 \u0627\u0644\u0628\u064A\u0639 \u0644\u0627\u0632\u0645 \u064A\u0643\u0648\u0646 \u0631\u0642\u0645 0 \u0623\u0648 \u0623\u0643\u062A\u0631', 'err');
  if (a.cost !== '' && (a.cost === null || a.cost < 0)) return setMsg('prodMsg', '\u0633\u0639\u0631 \u0627\u0644\u062A\u0643\u0644\u0641\u0629 \u0644\u0627\u0632\u0645 \u064A\u0643\u0648\u0646 \u0631\u0642\u0645 0 \u0623\u0648 \u0623\u0643\u062A\u0631', 'err');
  if (!isEdit) { var op0 = toInt($('popen').value); a.opening = (op0 === null ? '' : op0); if (op0 !== null && op0 < 0) return setMsg('prodMsg', '\u0627\u0644\u0631\u0635\u064A\u062F \u0627\u0644\u0627\u0641\u062A\u062A\u0627\u062D\u064A \u0644\u0627\u0632\u0645 \u064A\u0643\u0648\u0646 0 \u0623\u0648 \u0623\u0643\u062A\u0631', 'err'); }
  else { var th0 = $('pthr') ? String($('pthr').value).trim() : ''; a.threshold = (th0 === '' ? '' : toInt(th0)); if (a.threshold === null || a.threshold < 0) return setMsg('prodMsg', '\u062D\u062F \u0627\u0644\u062A\u0646\u0628\u064A\u0647 \u0644\u0627\u0632\u0645 \u064A\u0643\u0648\u0646 0 \u0623\u0648 \u0623\u0643\u062A\u0631', 'err'); }
  guard('prodBtn', function (done) {
    call(isEdit ? 'editProduct' : 'addProduct', a).then(function () {
      done();
      if (isEdit) { var q0 = S.boot.products.filter(function (x) { return x.code === a.code; })[0]; if (q0) { q0.model = a.model; q0.type = a.type; q0.color = a.color; q0.size = a.size; q0.price = Number(a.price); if (a.cost !== '') q0.cost = Number(a.cost); q0.barcode = a.barcode; q0.threshold = a.threshold; indexCatalog(); } }
      else { S.boot.products.push({ code: a.code.trim(), model: a.model.trim(), type: a.type, color: a.color.trim(), size: a.size.trim(), price: Number(a.price), cost: Number(a.cost), avail: Number(a.opening) || 0, status: '', barcode: a.barcode.trim(), photo: '', threshold: '' }); indexCatalog(); }
      bgRefresh(); (function (f) { f(); })(function () { $('main').innerHTML = '<div class="card center"><h2>\u2714 \u0627\u062A\u062D\u0641\u0638 \u0627\u0644\u0635\u0646\u0641</h2><button class="big" onclick="viewProduct()">\u0635\u0646\u0641 \u062C\u062F\u064A\u062F</button><div style="margin-top:10px"><button class="sec" onclick="viewHome()">\u0627\u0644\u0631\u0626\u064A\u0633\u064A\u0629</button></div></div>'; });
    }).catch(function (e) { done(); setMsg('prodMsg', e.message, 'err'); });
  });
}

// ---------- \u0625\u0636\u0627\u0641\u0629 \u0623\u0635\u0646\u0627\u0641 \u062F\u0641\u0639\u0629 \u0648\u0627\u062D\u062F\u0629 ----------
function viewDead(days) {
  setView('dead'); days = days || 60;
  $('main').innerHTML = back() + '<div class="card"><h2>\u0628\u0636\u0627\u0639\u0629 \u0631\u0627\u0643\u062F\u0629</h2><div class="mut">\u0623\u0635\u0646\u0627\u0641 \u0644\u064A\u0647\u0627 \u0631\u0635\u064A\u062F \u0648\u0645\u062A\u0628\u0627\u0639\u062A\u0634 \u0648\u0645\u062A\u0634\u062A\u0631\u062A\u0634 \u0645\u0646 \u0641\u062A\u0631\u0629.</div><div class="grid3" style="margin-top:8px">' +
    [30, 60, 90].map(function (d) { return '<button class="' + (d === days ? '' : 'sec') + '" onclick="viewDead(' + d + ')">' + d + ' \u064A\u0648\u0645</button>'; }).join('') + '</div><div id="deadBody" class="mut" style="margin-top:8px">\u062C\u0627\u0631\u064A \u0627\u0644\u062A\u062D\u0645\u064A\u0644...</div></div>';
  call('getDeadStock', { days: days }).then(function (r) {
    var h = '<div class="kpi"><span>\u0639\u062F\u062F \u0627\u0644\u0623\u0635\u0646\u0627\u0641 \u0627\u0644\u0631\u0627\u0643\u062F\u0629</span><b>' + r.count + '</b></div>' + (r.valueCost != null ? '<div class="kpi"><span>\u0642\u064A\u0645\u062A\u0647\u0627 \u0628\u0627\u0644\u062A\u0643\u0644\u0641\u0629</span><b>' + money(r.valueCost) + ' \u062C.\u0645</b></div>' : '');
    h += r.items.length ? r.items.map(function (x) {
      return '<div class="row"><div><b>' + esc(x.name) + '</b><div class="mut">' + esc(x.code) + ' \u2022 \u0631\u0635\u064A\u062F ' + x.avail + ' \u2022 ' + (x.last ? '\u0622\u062E\u0631 \u062D\u0631\u0643\u0629 \u0645\u0646 ' + x.days + ' \u064A\u0648\u0645' : '\u0645\u0627\u062A\u062D\u0631\u0643\u0634 \u0623\u0628\u062F\u064B\u0627') + (x.value != null ? ' \u2022 ' + money(x.value) + ' \u062C.\u0645' : '') + '</div></div></div>';
    }).join('') : '<div class="mut center">\u0645\u0641\u064A\u0634 \u0628\u0636\u0627\u0639\u0629 \u0631\u0627\u0643\u062F\u0629 \u{1F389}</div>';
    if (r.count > r.items.length) h += '<div class="mut">\u0645\u0639\u0631\u0648\u0636 \u0623\u0648\u0644 ' + r.items.length + ' \u0628\u0633</div>';
    $('deadBody').innerHTML = h;
  }).catch(function (e) { $('deadBody').innerHTML = '<div class="msg err">' + esc(e.message) + '</div>'; });
}
function viewBulk() {
  setView('bulk'); S.bulkMode = 'var'; var L = S.boot.lists;
  $('main').innerHTML = back() + '<div class="card"><h2>\u0625\u0636\u0627\u0641\u0629 \u0623\u0635\u0646\u0627\u0641 \u062F\u0641\u0639\u0629 \u0648\u0627\u062D\u062F\u0629</h2>' +
    '<div class="grid"><button id="bk_var" onclick="bulkMode(\\'var\\')">\u0645\u0648\u062F\u064A\u0644 \u0628\u0645\u0642\u0627\u0633\u0627\u062A \u0648\u0623\u0644\u0648\u0627\u0646</button><button id="bk_xl" class="sec" onclick="bulkMode(\\'xl\\')">\u0644\u0635\u0642 \u0645\u0646 \u0625\u0643\u0633\u0644</button></div>' +
    '<div id="bulkVar"><label>\u0643\u0648\u062F \u0627\u0644\u0645\u0648\u062F\u064A\u0644 (\u0628\u064A\u0628\u062F\u0623 \u0628\u064A\u0647 \u0643\u0644 \u0643\u0648\u062F)</label><input id="bkcode" placeholder="\u0645\u062B\u0627\u0644: M1" oninput="bulkPreview()">' +
    '<label>\u0627\u0633\u0645 \u0627\u0644\u0645\u0648\u062F\u064A\u0644</label><input id="bkmodel"><label>\u0627\u0644\u0646\u0648\u0639</label><select id="bktype"><option value="">\u0628\u062F\u0648\u0646</option>' + L.productTypes.map(function (x) { return '<option>' + esc(x) + '</option>'; }).join('') + '</select>' +
    '<div class="grid"><div><label>\u0633\u0639\u0631 \u0627\u0644\u062A\u0643\u0644\u0641\u0629</label><input id="bkcost" type="text" inputmode="decimal"></div><div><label>\u0633\u0639\u0631 \u0627\u0644\u0628\u064A\u0639</label><input id="bkprice" type="text" inputmode="decimal"></div></div>' +
    '<label>\u0627\u0644\u0623\u0644\u0648\u0627\u0646 (\u0627\u0641\u0635\u0644 \u0628\u064A\u0646\u0647\u0645 \u0628\u0641\u0627\u0635\u0644\u0629\u060C \u0623\u0648 \u0633\u064A\u0628\u0647 \u0641\u0627\u0636\u064A)</label><input id="bkcolors" placeholder="\u0623\u0633\u0648\u062F\u060C \u0623\u0628\u064A\u0636" oninput="bulkPreview()">' +
    '<label>\u0627\u0644\u0645\u0642\u0627\u0633\u0627\u062A (\u0627\u0641\u0635\u0644 \u0628\u064A\u0646\u0647\u0645 \u0628\u0641\u0627\u0635\u0644\u0629\u060C \u0623\u0648 \u0633\u064A\u0628\u0647 \u0641\u0627\u0636\u064A)</label><input id="bksizes" placeholder="S\u060C M\u060C L\u060C XL" oninput="bulkPreview()">' +
    '<label>\u0631\u0635\u064A\u062F \u0627\u0641\u062A\u062A\u0627\u062D\u064A \u0644\u0643\u0644 \u0635\u0646\u0641 (\u0627\u062E\u062A\u064A\u0627\u0631\u064A)</label><input id="bkopen" type="text" inputmode="numeric"></div>' +
    '<div id="bulkXl" class="hide"><div class="mut">\u0627\u0646\u0633\u062E \u0627\u0644\u0635\u0641\u0648\u0641 \u0645\u0646 \u0625\u0643\u0633\u0644 \u0648\u0627\u0644\u0635\u0642\u0647\u0627 \u0647\u0646\u0627. \u0627\u0644\u0623\u0639\u0645\u062F\u0629 \u0628\u0627\u0644\u062A\u0631\u062A\u064A\u0628: \u0627\u0644\u0643\u0648\u062F\u060C \u0627\u0644\u0645\u0648\u062F\u064A\u0644\u060C \u0627\u0644\u0646\u0648\u0639\u060C \u0627\u0644\u0644\u0648\u0646\u060C \u0627\u0644\u0645\u0642\u0627\u0633\u060C \u0627\u0644\u062A\u0643\u0644\u0641\u0629\u060C \u0627\u0644\u0628\u064A\u0639\u060C \u0627\u0644\u0631\u0635\u064A\u062F\u060C \u0627\u0644\u0628\u0627\u0631\u0643\u0648\u062F (\u0622\u062E\u0631 3 \u0627\u062E\u062A\u064A\u0627\u0631\u064A\u064A\u0646). \u0627\u0644\u0633\u0637\u0631 \u0627\u0644\u0623\u0648\u0644 \u0645\u0645\u0643\u0646 \u064A\u0643\u0648\u0646 \u0639\u0646\u0627\u0648\u064A\u0646.</div><textarea id="bkpaste" rows="8" oninput="bulkPreview()" style="width:100%"></textarea></div>' +
    '<div id="bkPrev" class="mut" style="margin-top:8px"></div><div id="bulkMsg"></div><button class="big ok" style="margin-top:10px" id="bulkBtn" onclick="saveBulk()">\u062D\u0641\u0638 \u0627\u0644\u0623\u0635\u0646\u0627\u0641</button></div>';
}
function bulkMode(m) {
  S.bulkMode = m; $('bulkVar').classList.toggle('hide', m !== 'var'); $('bulkXl').classList.toggle('hide', m !== 'xl');
  $('bk_var').className = m === 'var' ? '' : 'sec'; $('bk_xl').className = m === 'xl' ? '' : 'sec'; bulkPreview();
}
function splitList(t) { return String(t || '').split(/[,\u060C\\n]/).map(function (x) { return x.trim(); }).filter(function (x) { return x; }); }
function bulkItems() {
  if (S.bulkMode === 'xl') {
    var rows = String($('bkpaste').value || '').split(/\\r?\\n/).filter(function (l) { return l.trim(); }).map(function (l) { return l.indexOf('\\t') >= 0 ? l.split('\\t') : l.split(','); });
    if (rows.length && /^(\u0627\u0644\u0643\u0648\u062F|code)$/i.test(String(rows[0][0]).trim())) rows.shift();
    return rows.map(function (c) { var op1 = toInt(c[7]); return { code: c[0], model: c[1], type: c[2], color: c[3], size: c[4], cost: toP(c[5]), price: toP(c[6]), opening: (op1 === null ? '' : op1), barcode: c[8] }; });
  }
  var base = $('bkcode').value.trim(), cols = splitList($('bkcolors').value), szs = splitList($('bksizes').value), out = [];
  if (!base) return out;
  if (!cols.length) cols = ['']; if (!szs.length) szs = [''];
  cols.forEach(function (c) { szs.forEach(function (z) {
    out.push({ code: [base, c, z].filter(function (x) { return x; }).join('-').replace(/\\s+/g, ''), model: $('bkmodel').value, type: $('bktype').value, color: c, size: z, cost: toP($('bkcost').value), price: toP($('bkprice').value), opening: (toInt($('bkopen').value) === null ? '' : toInt($('bkopen').value)), barcode: '' });
  }); });
  return out;
}
function bulkPreview() {
  var it = bulkItems(), el = $('bkPrev'); if (!el) return;
  el.innerHTML = it.length ? '\u0647\u064A\u062A\u0633\u062C\u0644 ' + it.length + ' \u0635\u0646\u0641' + (it.length > 200 ? ' <b class="badtxt">(\u0627\u0644\u062D\u062F \u0627\u0644\u0623\u0642\u0635\u0649 200)</b>' : '') + ': ' + it.slice(0, 6).map(function (x) { return esc(String(x.code || '').trim()); }).join('\u060C ') + (it.length > 6 ? ' ...' : '') : '';
}
function saveBulk() {
  var it = bulkItems(); if (!it.length) return setMsg('bulkMsg', '\u0645\u0641\u064A\u0634 \u0623\u0635\u0646\u0627\u0641 \u0644\u0644\u062D\u0641\u0638', 'err');
  guard('bulkBtn', function (done) {
    call('addProducts', { items: it }).then(function (r) {
      done(); bgRefresh();
      $('main').innerHTML = '<div class="card center"><h2>\u2714 \u0627\u062A\u0633\u062C\u0644 ' + r.count + ' \u0635\u0646\u0641</h2><button class="big" onclick="viewBulk()">\u062F\u0641\u0639\u0629 \u062A\u0627\u0646\u064A\u0629</button><div style="margin-top:10px"><button class="sec" onclick="viewHome()">\u0627\u0644\u0631\u0626\u064A\u0633\u064A\u0629</button></div></div>';
    }).catch(function (e) { done(); $('bulkMsg').innerHTML = '<div class="msg err" style="white-space:pre-line">' + esc(e.message) + '</div>'; });
  });
}

// ---------- \u0634\u0631\u0627\u0621 \u0628\u0636\u0627\u0639\u0629 ----------
function viewBuy() {
  setView('buy'); var L = S.boot.lists; S.buyMode = 'all';
  $('main').innerHTML = back() + '<div class="card"><h2>\u0634\u0631\u0627\u0621 \u0628\u0636\u0627\u0639\u0629</h2><label>\u0627\u0644\u0635\u0646\u0641</label><input id="bprod" list="plist" placeholder="\u0627\u0643\u062A\u0628 \u0627\u0644\u0643\u0648\u062F \u0623\u0648 \u0627\u0644\u0627\u0633\u0645" oninput="buyPick()">' +
    '<datalist id="plist">' + S.boot.products.map(function (p) { return '<option value="' + esc(p.code + ' | ' + pname(p)) + '">'; }).join('') + '</datalist>' +
    '<div class="grid"><div><label>\u0627\u0644\u0643\u0645\u064A\u0629</label><input id="bqty" type="text" inputmode="numeric" oninput="buyTotal()"></div><div><label>\u062A\u0643\u0644\u0641\u0629 \u0627\u0644\u0648\u062D\u062F\u0629</label><input id="bcost" type="text" inputmode="decimal" oninput="buyTotal()"></div></div>' +
    '<div class="kpi"><span>\u0627\u0644\u0625\u062C\u0645\u0627\u0644\u064A</span><b id="btotal">0</b></div><label>\u0627\u0644\u0645\u0648\u0631\u062F (\u0627\u0643\u062A\u0628 \u0627\u0633\u0645 \u062C\u062F\u064A\u062F \u0648\u0647\u064A\u062A\u0636\u0627\u0641 \u062A\u0644\u0642\u0627\u0626\u064A \u0641\u064A \u0627\u0644\u0645\u0648\u0631\u062F\u064A\u0646)</label><input id="bsup" list="suplist" oninput="supHint()" autocomplete="off"><datalist id="suplist">' + L.suppliers.map(function (x) { return '<option value="' + esc(x) + '">'; }).join('') + '</datalist><div id="suphint" class="mut"></div>' +
    '<label>\u0627\u0644\u062F\u0641\u0639</label><div class="grid3"><button class="ok" id="bm_all" onclick="buyMode(\\'all\\')">\u062F\u0641\u0639\u062A \u0627\u0644\u0643\u0644</button><button class="sec" id="bm_part" onclick="buyMode(\\'part\\')">\u062F\u0641\u0639\u062A \u062C\u0632\u0621</button><button class="sec" id="bm_credit" onclick="buyMode(\\'credit\\')">\u0622\u062C\u0644</button></div>' +
    '<div id="bpartBox" class="hide"><label>\u0627\u0644\u0645\u062F\u0641\u0648\u0639 \u0627\u0644\u0622\u0646</label><input id="bpaid" type="text" inputmode="decimal"></div><div id="bmBox"><label>\u0637\u0631\u064A\u0642\u0629 \u0627\u0644\u062F\u0641\u0639 (\u0644\u0648 \u062F\u0641\u0639\u062A \u062D\u0627\u062C\u0629)</label><select id="bmeth">' + opt(payList(), false) + '</select></div><label>\u0645\u0644\u0627\u062D\u0638\u0629</label><input id="bnote"><div id="buyMsg"></div>' +
    '<button class="big ok" style="margin-top:10px" id="buyBtn" onclick="saveBuy()">\u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u0634\u0631\u0627\u0621</button></div>';
}
function supHint() {
  var v = $('bsup').value.replace(/\\s+/g, ' ').trim().toLowerCase(), known = S.boot.lists.suppliers.some(function (x) { return x.toLowerCase() === v; });
  $('suphint').textContent = v && !known ? '\u2795 \u0645\u0648\u0631\u062F \u062C\u062F\u064A\u062F: \u0647\u064A\u062A\u0636\u0627\u0641 \u062A\u0644\u0642\u0627\u0626\u064A \u0641\u064A \u0634\u064A\u062A \u0627\u0644\u0645\u0648\u0631\u062F\u064A\u0646' : '';
}
function buyMode(m) { S.buyMode = m; $('bmBox').classList.toggle('hide', m === 'credit'); ['all', 'part', 'credit'].forEach(function (k) { $('bm_' + k).className = k === m ? 'ok' : 'sec'; }); $('bpartBox').classList.toggle('hide', m !== 'part'); }
function buyCode() { var v = $('bprod').value; return v.indexOf(' | ') > 0 ? v.split(' | ')[0] : v.trim(); }
function buyPick() { var p = S.boot.products.filter(function (x) { return x.code === buyCode(); })[0]; if (p && !$('bcost').value && p.cost != null) $('bcost').value = p.cost; buyTotal(); }
function buyTotal() { $('btotal').textContent = money((toInt($('bqty').value) || 0) * (toP($('bcost').value) || 0)); }
function saveBuy() {
  guard('buyBtn', function (done) {
    var bcode = buyCode(), bqty = toInt($('bqty').value), bcost = toP($('bcost').value);
    if (!bcode) return done() || setMsg('buyMsg', '\u0627\u062E\u062A\u0627\u0631 \u0627\u0644\u0635\u0646\u0641 \u0627\u0644\u0623\u0648\u0644', 'err');
    if (bqty === null || bqty < 1) return done() || setMsg('buyMsg', '\u0627\u0644\u0643\u0645\u064A\u0629 \u0644\u0627\u0632\u0645 \u062A\u0643\u0648\u0646 \u0631\u0642\u0645 \u0635\u062D\u064A\u062D 1 \u0623\u0648 \u0623\u0643\u062A\u0631', 'err');
    if (bcost === null || bcost < 0) return done() || setMsg('buyMsg', '\u062A\u0643\u0644\u0641\u0629 \u0627\u0644\u0648\u062D\u062F\u0629 \u0644\u0627\u0632\u0645 \u062A\u0643\u0648\u0646 \u0631\u0642\u0645 0 \u0623\u0648 \u0623\u0643\u062A\u0631', 'err');
    call('addPurchase', { code: bcode, qty: bqty, cost: bcost, supplier: $('bsup').value, payMode: S.buyMode, paidNow: (toP($('bpaid').value) === null ? 0 : toP($('bpaid').value)), method: $('bmeth').value, note: $('bnote').value }).then(function (r) {
      done(); bumpStock(bcode, bqty); if (r.newSupplier) S.boot.lists.suppliers.push(r.newSupplier); bgRefresh();
      (function (f) { f(); })(function () { $('main').innerHTML = '<div class="card center"><h2>\u2714 \u0627\u062A\u0633\u062C\u0644 \u0627\u0644\u0634\u0631\u0627\u0621</h2><p>\u0627\u0644\u0625\u062C\u0645\u0627\u0644\u064A: <b>' + money(r.total) + '</b>' + (r.owedToSupplier > 0 ? '<br>\u0647\u064A\u062A\u0633\u062C\u0644 \u0639\u0644\u064A\u0643 \u0644\u0644\u0645\u0648\u0631\u062F: <b>' + money(r.owedToSupplier) + '</b>' : '') + (r.newSupplier ? '<br>\u2795 \u0627\u062A\u0636\u0627\u0641 \u0645\u0648\u0631\u062F \u062C\u062F\u064A\u062F: <b>' + esc(r.newSupplier) + '</b>' : '') + '</p><button class="big" onclick="viewBuy()">\u0634\u0631\u0627\u0621 \u062A\u0627\u0646\u064A</button><div style="margin-top:10px"><button class="sec" onclick="viewHome()">\u0627\u0644\u0631\u0626\u064A\u0633\u064A\u0629</button></div></div>'; });
    }).catch(function (e) { done(); setMsg('buyMsg', e.message, 'err'); });
  });
}

// ---------- \u0627\u0644\u0645\u0648\u0631\u062F\u064A\u0646 ----------
function viewSuppliers() {
  setView('supp'); $('main').innerHTML = back() + '<div class="card"><h2>\u0627\u0644\u0645\u0648\u0631\u062F\u064A\u0646</h2><div id="suppBody">\u062C\u0627\u0631\u064A \u0627\u0644\u062A\u062D\u0645\u064A\u0644...</div></div>';
  call('listSuppliers').then(function (r) {
    S.supp = r.items;
    $('suppBody').innerHTML = '<button class="sec" style="margin-bottom:8px" onclick="supForm()">\u2795 \u0645\u0648\u0631\u062F \u062C\u062F\u064A\u062F</button><div class="kpi"><span>\u0625\u062C\u0645\u0627\u0644\u064A \u0627\u0644\u0645\u0633\u062A\u062D\u0642 \u0639\u0644\u064A\u0646\u0627</span><b>' + money(r.total) + ' \u062C.\u0645</b></div>' + (r.items.length ? r.items.map(function (s, i) {
      return '<div class="row"><div><b>' + esc(s.name) + '</b><div class="mut">\u0645\u0634\u062A\u0631\u064A\u0627\u062A ' + money(s.purchases) + ' \u2022 \u062F\u0641\u0639\u0627\u062A \u0644\u0627\u062D\u0642\u0629 ' + money(s.later) + '</div></div><div class="center"><div class="' + (s.owed > 0 ? 'badtxt' : 'oktxt') + '">' + money(s.owed) + '</div>' + (s.owed > 0 ? '<button class="sm" onclick="supPayForm(' + i + ')">\u062F\u0641\u0639\u0629</button>' : '') + '</div></div>';
    }).join('') : '<div class="mut">\u0645\u0641\u064A\u0634 \u0645\u0648\u0631\u062F\u064A\u0646 \u0644\u0633\u0647. \u0627\u0636\u063A\u0637 \xAB\u0645\u0648\u0631\u062F \u062C\u062F\u064A\u062F\xBB.</div>') + '<div id="suppMsg"></div>';
  }).catch(function (e) { $('suppBody').innerHTML = '<div class="msg err">' + esc(e.message) + '</div>'; });
}
function supForm() {
  openModal('<h2>\u0645\u0648\u0631\u062F \u062C\u062F\u064A\u062F</h2><label>\u0627\u0633\u0645 \u0627\u0644\u0645\u0648\u0631\u062F</label><input id="sname"><label>\u0627\u0644\u062A\u0644\u064A\u0641\u0648\u0646 (\u0627\u062E\u062A\u064A\u0627\u0631\u064A)</label><input id="sphone" type="tel"><div id="sMsg"></div>' +
    '<button class="big ok" style="margin-top:10px" id="sBtn" onclick="saveSupplier()">\u062D\u0641\u0638</button>');
}
function saveSupplier() {
  guard('sBtn', function (done) {
    call('addSupplier', { name: $('sname').value, phone: $('sphone').value }).then(function (r) { done(); S.boot.lists.suppliers.push(r.name); closeModal(); viewSuppliers(); })
      .catch(function (e) { done(); setMsg('sMsg', e.message, 'err'); });
  });
}
function supPayForm(i) {
  var s = S.supp[i];
  openModal('<h2>\u062F\u0641\u0639\u0629 \u0644\u0644\u0645\u0648\u0631\u062F ' + esc(s.name) + '</h2><div class="mut">\u0627\u0644\u0645\u062A\u0628\u0642\u064A \u0639\u0644\u064A\u0646\u0627 ' + money(s.owed) + '</div><label>\u0627\u0644\u0645\u0628\u0644\u063A</label><input id="spamt" type="text" inputmode="decimal" value="' + fromP(s.owed) + '">' +
    '<label>\u0637\u0631\u064A\u0642\u0629 \u0627\u0644\u062F\u0641\u0639</label><select id="spm">' + opt(payList()) + '</select><label>\u0645\u0644\u0627\u062D\u0638\u0629</label><input id="spnote"><div id="spMsg"></div><button class="big ok" style="margin-top:10px" id="spBtn" onclick="saveSupPay(' + i + ')">\u062A\u0633\u062C\u064A\u0644</button>');
}
function saveSupPay(i) {
  var s = S.supp[i];
  guard('spBtn', function (done) {
    var amt = toP($('spamt').value);
    if (amt === null || amt <= 0) return done() || setMsg('spMsg', '\u0627\u0643\u062A\u0628 \u0645\u0628\u0644\u063A \u0635\u062D\u064A\u062D \u0623\u0643\u0628\u0631 \u0645\u0646 \u0635\u0641\u0631', 'err');
    call('addSupplierPayment', { supplier: s.name, amount: amt, method: $('spm').value, note: $('spnote').value }).then(function () { done(); closeModal(); viewSuppliers(); })
      .catch(function (e) { done(); setMsg('spMsg', e.message, 'err'); });
  });
}

// ---------- \u0627\u0644\u0645\u0635\u0631\u0648\u0641\u0627\u062A ----------
function viewExpense() {
  setView('exp'); var L = S.boot.lists;
  $('main').innerHTML = back() + '<div class="card"><h2>\u0645\u0635\u0631\u0648\u0641</h2><label>\u0627\u0644\u0628\u0646\u062F</label><select id="ecat">' + opt(L.expenseCats) + '</select><label>\u0627\u0644\u0645\u0628\u0644\u063A</label><input id="eamt" type="text" inputmode="decimal">' +
    '<label>\u0637\u0631\u064A\u0642\u0629 \u0627\u0644\u062F\u0641\u0639</label><select id="emeth">' + opt(payList()) + '</select><label>\u0645\u0644\u0627\u062D\u0638\u0629</label><input id="enote"><div id="expMsg"></div><button class="big ok" style="margin-top:10px" id="expBtn" onclick="saveExpense()">\u062A\u0633\u062C\u064A\u0644</button></div>';
}
function saveExpense() {
  guard('expBtn', function (done) {
    var eamt = toP($('eamt').value);
    if (eamt === null || eamt <= 0) return done() || setMsg('expMsg', '\u0627\u0643\u062A\u0628 \u0645\u0628\u0644\u063A \u0635\u062D\u064A\u062D \u0623\u0643\u0628\u0631 \u0645\u0646 \u0635\u0641\u0631', 'err');
    call('addExpense', { category: $('ecat').value, amount: eamt, method: $('emeth').value, note: $('enote').value }).then(function () {
      done(); $('main').innerHTML = '<div class="card center"><h2>\u2714 \u0627\u062A\u0633\u062C\u0644 \u0627\u0644\u0645\u0635\u0631\u0648\u0641</h2><button class="big" onclick="viewExpense()">\u0645\u0635\u0631\u0648\u0641 \u062A\u0627\u0646\u064A</button><div style="margin-top:10px"><button class="sec" onclick="viewHome()">\u0627\u0644\u0631\u0626\u064A\u0633\u064A\u0629</button></div></div>';
    }).catch(function (e) { done(); setMsg('expMsg', e.message, 'err'); });
  });
}

// ---------- \u0645\u062A\u0627\u0628\u0639\u0629 \u0627\u0644\u0623\u0648\u0646\u0644\u0627\u064A\u0646 ----------
function viewOnline(filter) {
  setView('onl'); S.onlFilter = filter || 'open';
  $('main').innerHTML = back() + '<div class="card"><h2>\u0645\u062A\u0627\u0628\u0639\u0629 \u0627\u0644\u0623\u0648\u0646\u0644\u0627\u064A\u0646</h2>' +
    '<details style="margin-bottom:8px"><summary class="mut">\u0625\u0632\u0627\u064A \u0628\u062A\u0634\u062A\u063A\u0644\u061F (\u0627\u0636\u063A\u0637 \u0644\u0644\u0634\u0631\u062D)</summary><div class="mut" style="line-height:1.9">' +
    '1) \u0627\u0644\u0637\u0644\u0628 \u0628\u064A\u062A\u0633\u062C\u0644 \u0645\u0646 \xAB\u{1F310} \u0637\u0644\u0628 \u0623\u0648\u0646\u0644\u0627\u064A\u0646\xBB (\u0627\u0644\u0645\u0648\u0638\u0641 \u0623\u0648 \u0627\u0644\u0645\u0627\u0644\u0643). \u0628\u064A\u062A\u0639\u0645\u0644 \u0641\u0627\u062A\u0648\u0631\u0629 \u0648\u0637\u0644\u0628 \u0628\u062D\u0627\u0644\u0629 <b>\u062C\u062F\u064A\u062F</b>.<br>' +
    '2) \u0644\u0645\u0627 \u0627\u0644\u0637\u0644\u0628 \u064A\u062A\u0633\u0644\u0645 \u0644\u0634\u0631\u0643\u0629 \u0627\u0644\u0634\u062D\u0646 \u0627\u0636\u063A\u0637 <b>\u0627\u062A\u0634\u062D\u0646</b>.<br>' +
    '3) \u0644\u0645\u0627 \u0627\u0644\u0639\u0645\u064A\u0644 \u064A\u0633\u062A\u0644\u0645 \u0627\u0636\u063A\u0637 <b>\u0627\u062A\u0633\u0644\u0645</b>. \u0644\u0648 \u0627\u0644\u062F\u0641\u0639 \u0639\u0646\u062F \u0627\u0644\u0627\u0633\u062A\u0644\u0627\u0645\u060C \u0627\u0644\u0641\u0644\u0648\u0633 \u0628\u062A\u0628\u0642\u0649 \u0639\u0646\u062F \u0634\u0631\u0643\u0629 \u0627\u0644\u0634\u062D\u0646 \u0644\u062D\u062F \u0645\u0627 \u062A\u062D\u0648\u0651\u0644\u0647\u0627 \u0644\u0643.<br>' +
    '4) \u0644\u0645\u0627 \u0634\u0631\u0643\u0629 \u0627\u0644\u0634\u062D\u0646 \u062A\u062D\u0648\u0651\u0644 \u0627\u0644\u0641\u0644\u0648\u0633 \u0639\u0644\u0651\u0645 \u0639\u0644\u0649 \u0627\u0644\u0637\u0644\u0628\u0627\u062A (\u062A\u062D\u0635\u064A\u0644) \u0648\u0627\u0636\u063A\u0637 \xAB\u062A\u0633\u062C\u064A\u0644 \u062A\u062D\u0635\u064A\u0644\xBB. \u0627\u0644\u0645\u0628\u0644\u063A \u0627\u0644\u0645\u0633\u062A\u0644\u0645 = \u0627\u0644\u0645\u0637\u0644\u0648\u0628 \u2212 \u0623\u062C\u0631\u0629 \u0627\u0644\u0634\u062D\u0646.<br>' +
    '5) \u0644\u0648 \u0627\u0644\u0639\u0645\u064A\u0644 \u0631\u0641\u0636 \u0627\u0644\u0627\u0633\u062A\u0644\u0627\u0645 \u0627\u0636\u063A\u0637 <b>\u0645\u0631\u062A\u062C\u0639</b> \u0648\u0647\u064A\u0633\u0623\u0644\u0643 \u062A\u0633\u062C\u0644 \u0645\u0631\u062A\u062C\u0639 \u0648\u062A\u0631\u062C\u0651\u0639 \u0627\u0644\u0642\u0637\u0639\u0629 \u0644\u0644\u0645\u062E\u0632\u0648\u0646.<br>' +
    '\u2022 \u0627\u0644\u0634\u0631\u064A\u0637 \u0627\u0644\u0623\u0635\u0641\u0631 \u0641\u0648\u0642 \u0628\u064A\u0648\u0631\u064A\u0643 \u0643\u0627\u0645 \u0644\u0633\u0647 \u0639\u0646\u062F \u0643\u0644 \u0634\u0631\u0643\u0629 \u0634\u062D\u0646. \u0627\u0644\u0637\u0644\u0628 \u0628\u064A\u062E\u062A\u0641\u064A \u0645\u0646 \xAB\u0627\u0644\u0645\u0641\u062A\u0648\u062D\xBB \u0628\u0639\u062F \u0627\u0644\u062A\u062D\u0635\u064A\u0644.<br>' +
    '\u2022 \u062A\u063A\u064A\u064A\u0631 \u0627\u0644\u062D\u0627\u0644\u0627\u062A \u0648\u0627\u0644\u062A\u062D\u0635\u064A\u0644 \u0644\u0644\u0645\u062F\u064A\u0631 \u0648\u0627\u0644\u0645\u0627\u0644\u0643 \u0628\u0633. \u0627\u0644\u0645\u0648\u0638\u0641 \u0628\u064A\u0633\u062C\u0644 \u0648\u064A\u062A\u0627\u0628\u0639.</div></details><div class="chips"><span class="chip ' + (S.onlFilter === 'open' ? 'on' : '') + '" onclick="viewOnline(\\'open\\')">\u0627\u0644\u0645\u0641\u062A\u0648\u062D</span><span class="chip ' + (S.onlFilter === 'all' ? 'on' : '') + '" onclick="viewOnline(\\'all\\')">\u0627\u0644\u0643\u0644</span></div><div id="onlBody">\u062C\u0627\u0631\u064A \u0627\u0644\u062A\u062D\u0645\u064A\u0644...</div></div>';
  call('listOnline', { filter: S.onlFilter }).then(function (r) { S.onl = r; renderOnline(); }).catch(function (e) { $('onlBody').innerHTML = '<div class="msg err">' + esc(e.message) + '</div>'; });
}
function renderOnline() {
  var r = S.onl, h = '', comps = Object.keys(r.pending);
  if (comps.length) h += '<div class="msg warn">\u0644\u0633\u0647 \u0639\u0646\u062F \u0634\u0631\u0643\u0627\u062A \u0627\u0644\u0634\u062D\u0646: ' + comps.map(function (c) { return esc(c) + ' ' + money(r.pending[c]); }).join(' \u2022 ') + '</div>';
  h += r.items.length ? r.items.map(function (o) {
    var st = o.status === '\u0627\u062A\u0633\u0644\u0645' ? (o.collected === '\u0646\u0639\u0645' ? '\u0627\u062A\u062D\u0635\u0651\u0644' : '\u0627\u062A\u0633\u0644\u0645 - \u0644\u0633\u0647 \u0645\u0627\u062A\u062D\u0635\u0644\u0634') : o.status;
    var acts = '';
    if (isOM()) {
      // \u0631\u0642\u0645 \u0627\u0644\u0637\u0644\u0628 \u0628\u0642\u0649 \u0645\u0639\u0631\u0651\u0641 \u0646\u0635\u0651\u064A \u062B\u0627\u0628\u062A \u2014 \u0628\u0646\u0645\u0631\u0631\u0647 \u0643\u0640 dataset \u0645\u0634 \u0643\u0631\u0642\u0645
      if (o.status === '\u062C\u062F\u064A\u062F') acts += '<button class="sec sm" data-row="' + esc(o.row) + '" data-st="\u0627\u062A\u0634\u062D\u0646" onclick="setOnl(this.dataset.row,this.dataset.st)">\u0627\u062A\u0634\u062D\u0646</button>';
      if (o.status === '\u062C\u062F\u064A\u062F' || o.status === '\u0627\u062A\u0634\u062D\u0646') acts += '<button class="sec sm" data-row="' + esc(o.row) + '" data-st="\u0627\u062A\u0633\u0644\u0645" onclick="setOnl(this.dataset.row,this.dataset.st)">\u0627\u062A\u0633\u0644\u0645</button><button class="bad sm" data-row="' + esc(o.row) + '" data-st="\u0645\u0631\u062A\u062C\u0639" onclick="setOnl(this.dataset.row,this.dataset.st)">\u0645\u0631\u062A\u062C\u0639</button>';
      if (o.status === '\u0627\u062A\u0633\u0644\u0645' && o.collected !== '\u0646\u0639\u0645') acts += '<label style="display:inline"><input type="checkbox" class="settle" data-row="' + o.row + '" data-def="' + (o.cod - o.fee) + '" style="width:auto"> \u062A\u062D\u0635\u064A\u0644</label>';
    }
    return '<div class="row"><div><b>\u0641\u0627\u062A\u0648\u0631\u0629 ' + esc(o.invoice) + ' \u2022 ' + esc(o.name) + '</b><div class="mut">' + esc(o.address) + ' \u2022 ' + esc(o.phone) + '</div><div class="mut">' + esc(o.company) + ' \u2022 \u0645\u0637\u0644\u0648\u0628 ' + money(o.cod) + (o.custShip ? ' (\u0634\u0627\u0645\u0644 \u0634\u062D\u0646 \u0639\u0645\u064A\u0644 ' + money(o.custShip) + ')' : '') + ' \u2022 \u0623\u062C\u0631\u0629 \u0627\u0644\u0634\u0631\u0643\u0629 ' + money(o.fee) + (o.status === '\u0645\u0631\u062A\u062C\u0639' && o.shipOn ? ' \u2022 \u0634\u062D\u0646 \u0627\u0644\u0645\u0631\u062A\u062C\u0639 \u0639\u0644\u0649 ' + esc(o.shipOn) : '') + '</div><div class="' + (o.status === '\u0645\u0631\u062A\u062C\u0639' ? 'badtxt' : 'oktxt') + '">' + esc(st) + '</div>' +
      (o.needReturn ? '<div class="msg err" style="margin:6px 0">\u26A0 \u0627\u0644\u0637\u0644\u0628 \u062D\u0627\u0644\u062A\u0647 \xAB\u0645\u0631\u062A\u062C\u0639\xBB \u0628\u0633 \u0644\u0633\u0647 \u0645\u0627 \u0627\u062A\u0633\u062C\u0644\u0634 \u0644\u0647 \u0645\u0631\u062A\u062C\u0639\u060C \u0641\u0627\u0644\u0628\u064A\u0639 \u0644\u0633\u0647 \u0645\u062D\u0633\u0648\u0628 \u0641\u064A \u0627\u0644\u062A\u0642\u0627\u0631\u064A\u0631 \u0648\u0627\u0644\u0642\u0637\u0639\u0629 \u0644\u0633\u0647 \u0645\u0634 \u0631\u0627\u062C\u0639\u0629 \u0644\u0644\u0645\u062E\u0632\u0648\u0646.</div><button class="bad sm" onclick="viewReturn(' + esc(o.invoice) + ')">\u21A9\uFE0F \u0633\u062C\u0651\u0644 \u0627\u0644\u0645\u0631\u062A\u062C\u0639 \u062F\u0644\u0648\u0642\u062A\u064A</button>' : '') + acts + '</div></div>';
  }).join('') : '<div class="mut center">\u0645\u0641\u064A\u0634 \u0637\u0644\u0628\u0627\u062A</div>';
  if (isOM()) h += '<button class="big ok" style="margin-top:10px" id="settleBtn" onclick="settleSelected()">\u062A\u0633\u062C\u064A\u0644 \u062A\u062D\u0635\u064A\u0644 \u0627\u0644\u0645\u062D\u062F\u062F \u0645\u0646 \u0634\u0631\u0643\u0629 \u0627\u0644\u0634\u062D\u0646</button>';
  h += '<div id="onlMsg"></div>'; $('onlBody').innerHTML = h;
}
function setOnl(row, st) {
  if (st === '\u0645\u0631\u062A\u062C\u0639') return openModal('<h2>\u0645\u064A\u0646 \u0628\u064A\u062A\u062D\u0645\u0651\u0644 \u0634\u062D\u0646 \u0627\u0644\u0645\u0631\u062A\u062C\u0639\u061F</h2><div class="mut">\u0627\u0644\u0645\u062D\u0644: \u0644\u0648 \u0627\u0644\u0645\u0646\u062A\u062C \u0641\u064A\u0647 \u0639\u064A\u0628. \u0627\u0644\u0639\u0645\u064A\u0644: \u0644\u0648 \u0627\u0633\u062A\u0628\u062F\u0627\u0644 \u0623\u0648 \u063A\u064A\u0651\u0631 \u0631\u0623\u064A\u0647.</div><div class="grid" style="margin-top:10px"><button class="bad" data-row="' + esc(row) + '" data-st="\u0645\u0631\u062A\u062C\u0639" data-on="\u0627\u0644\u0645\u062D\u0644" onclick="doOnl(this.dataset.row,this.dataset.st,this.dataset.on)">\u0627\u0644\u0645\u062D\u0644 (\u0639\u064A\u0628)</button><button class="sec" data-row="' + esc(row) + '" data-st="\u0645\u0631\u062A\u062C\u0639" data-on="\u0627\u0644\u0639\u0645\u064A\u0644" onclick="doOnl(this.dataset.row,this.dataset.st,this.dataset.on)">\u0627\u0644\u0639\u0645\u064A\u0644</button></div><button class="sec" style="margin-top:8px" onclick="closeModal()">\u0631\u062C\u0648\u0639</button>');
  doOnl(row, st, '');
}
function doOnl(row, st, shipOn) {
  if (S.busy) return; S.busy = true; closeModal();
  call('setOnlineStatus', { row: row, status: st, shipOn: shipOn }).then(function (r) {
    S.busy = false;
    if (st === '\u0645\u0631\u062A\u062C\u0639') return askConfirm('\u0639\u0627\u064A\u0632 \u062A\u0633\u062C\u0644 \u0645\u0631\u062A\u062C\u0639 \u0644\u0644\u0641\u0627\u062A\u0648\u0631\u0629 ' + r.invoice + ' \u0648\u062A\u0631\u062C\u0651\u0639 \u0627\u0644\u0642\u0637\u0639 \u0644\u0644\u0645\u062E\u0632\u0648\u0646\u061F', '\u0633\u062C\u0651\u0644 \u0627\u0644\u0645\u0631\u062A\u062C\u0639', function () { viewReturn(r.invoice); });
    viewOnline(S.onlFilter);
  }).catch(function (e) { S.busy = false; setMsg('onlMsg', e.message, 'err'); });
}
function settleSelected() {
  var items = []; document.querySelectorAll('.settle').forEach(function (c) { if (c.checked) items.push({ row: c.dataset.row }); });
  if (!items.length) return setMsg('onlMsg', '\u0639\u0644\u0651\u0645 \u0639\u0644\u0649 \u0637\u0644\u0628 \u0648\u0627\u062D\u062F \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644', 'err');
  guard('settleBtn', function (done) {
    call('settleOnline', { items: items }).then(function (r) { done(); viewOnline(S.onlFilter); setTimeout(function () { setMsg('onlMsg', '\u0627\u062A\u0633\u062C\u0644 \u062A\u062D\u0635\u064A\u0644 ' + r.count + ' \u0637\u0644\u0628 (\u0627\u0644\u0645\u0628\u0644\u063A = \u0627\u0644\u0645\u0637\u0644\u0648\u0628 \u2212 \u0623\u062C\u0631\u0629 \u0627\u0644\u0634\u062D\u0646)', 'ok'); }, 400); })
      .catch(function (e) { done(); setMsg('onlMsg', e.message, 'err'); });
  });
}

// ---------- \u0627\u0644\u062C\u0631\u062F \u0648\u0627\u0644\u062A\u0633\u0648\u064A\u0629 ----------
function viewCount() {
  setView('count'); S.count = {}; var L = S.boot.lists;
  $('main').innerHTML = back() + '<div class="card"><h2>\u062C\u0631\u062F \u0648\u062A\u0633\u0648\u064A\u0629</h2><div class="mut">\u0627\u0643\u062A\u0628 \u0627\u0644\u0639\u062F\u062F \u0627\u0644\u0641\u0639\u0644\u064A \u0627\u0644\u0644\u064A \u0639\u062F\u0651\u064A\u062A\u0647 \u0639\u0644\u0649 \u0627\u0644\u0631\u0641. \u0627\u0644\u0641\u0631\u0642 \u0628\u064A\u062A\u0633\u062C\u0644 \u0643\u062A\u0633\u0648\u064A\u0629 \u0628\u0633\u0628\u0628.</div><input id="cq3" placeholder="\u0627\u0628\u062D\u062B \u0639\u0646 \u0635\u0646\u0641..." oninput="countSearch()" style="margin-top:8px"><div id="cres"></div></div>' +
    '<div class="card"><h2>\u0627\u0644\u0644\u064A \u0639\u062F\u0651\u064A\u062A\u0647</h2><div id="clist"></div><label>\u0633\u0628\u0628 \u0627\u0644\u0641\u0631\u0642</label><select id="creason">' + opt(L.adjReasons, false) + '</select><div id="countMsg"></div><button class="big ok" style="margin-top:10px" id="countBtn" onclick="saveCount()">\u062D\u0641\u0638 \u0627\u0644\u062C\u0631\u062F</button></div>';
  renderCount();
}
function countSearch() { var q = $('cq3').value; $('cres').innerHTML = q.trim() ? resHtml(findProducts(q), 'countAdd') : ''; }
function countAdd(code) { if (!(code in S.count)) S.count[code] = ''; $('cq3').value = ''; $('cres').innerHTML = ''; renderCount(); }
function renderCount() {
  var keys = Object.keys(S.count); $('clist').innerHTML = keys.length ? keys.map(function (c) {
    var p = S.boot.products.filter(function (x) { return x.code === c; })[0];
    return '<div class="row"><div>' + esc(pname(p)) + '<div class="mut">\u0627\u0644\u0645\u0633\u062C\u0644 ' + p.avail + '</div></div><div style="width:90px"><input type="text" inputmode="numeric" placeholder="\u0627\u0644\u0641\u0639\u0644\u064A" value="' + esc(S.count[c]) + '" data-code="' + esc(c) + '" oninput="S.count[this.dataset.code]=this.value"></div></div>';
  }).join('') : '<div class="mut">\u0627\u0628\u062D\u062B \u0639\u0646 \u0635\u0646\u0641 \u0648\u0636\u064A\u0641\u0647 \u0644\u0644\u062C\u0631\u062F</div>';
}
function saveCount() {
  var items = Object.keys(S.count).filter(function (c) { return String(S.count[c]).trim() !== ''; }).map(function (c) { return { code: c, counted: toInt(S.count[c]) }; }).filter(function (x) { return x.counted !== null && x.counted >= 0; });
  if (!items.length) return setMsg('countMsg', '\u0627\u0643\u062A\u0628 \u0627\u0644\u0639\u062F\u062F \u0627\u0644\u0641\u0639\u0644\u064A \u0644\u0635\u0646\u0641 \u0648\u0627\u062D\u062F \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644', 'err');
  guard('countBtn', function (done) {
    call('submitCount', { items: items, reason: $('creason').value }).then(function (r) {
      done(); refresh(function () {
        $('main').innerHTML = '<div class="card center"><h2>\u2714 \u0627\u062A\u0633\u062C\u0644 \u0627\u0644\u062C\u0631\u062F</h2><p>' + (r.count ? '\u0627\u062A\u0633\u062C\u0644\u062A \u062A\u0633\u0648\u064A\u0629 \u0644 ' + r.count + ' \u0635\u0646\u0641:' : '\u0645\u0641\u064A\u0634 \u0641\u0631\u0642\u060C \u0627\u0644\u0645\u062E\u0632\u0648\u0646 \u0645\u0638\u0628\u0648\u0637') + '</p>' +
          r.changes.map(function (c) { return '<div class="kpi"><span>' + esc(c.name) + '</span><b class="' + (c.diff < 0 ? 'badtxt' : 'oktxt') + '">' + (c.diff > 0 ? '+' : '') + c.diff + '</b></div>'; }).join('') + '<button class="big" style="margin-top:10px" onclick="viewHome()">\u0627\u0644\u0631\u0626\u064A\u0633\u064A\u0629</button></div>';
      });
    }).catch(function (e) { done(); setMsg('countMsg', e.message, 'err'); });
  });
}

// ---------- \u0645\u0644\u062E\u0635 \u0627\u0644\u064A\u0648\u0645 / \u0627\u0644\u0645\u0627\u0644\u0643 / \u0627\u0644\u0633\u062C\u0644 ----------
function viewSummary() {
  setView('sum');
  var picker = isOwner() ? '<div class="chips"><span class="chip" onclick="loadSummary({preset:\\'today\\'})">\u0627\u0644\u064A\u0648\u0645</span><span class="chip" onclick="loadSummary({preset:\\'week\\'})">\u0622\u062E\u0631 7 \u0623\u064A\u0627\u0645</span>' +
    '<span class="chip" onclick="loadSummary({preset:\\'month\\'})">\u0627\u0644\u0634\u0647\u0631 \u062F\u0647</span><span class="chip" onclick="loadSummary({preset:\\'lastmonth\\'})">\u0627\u0644\u0634\u0647\u0631 \u0627\u0644\u0644\u064A \u0641\u0627\u062A</span><span class="chip" onclick="loadSummary({preset:\\'year\\'})">\u0627\u0644\u0633\u0646\u0629</span></div>' +
    '<div class="grid"><div><label>\u0645\u0646</label><input id="pfrom" type="date"></div><div><label>\u0625\u0644\u0649</label><input id="pto" type="date"></div></div>' +
    '<button class="sec big" style="margin-top:8px" onclick="customPeriod()">\u0639\u0631\u0636 \u0627\u0644\u0641\u062A\u0631\u0629 \u062F\u064A</button><div id="periodTxt" class="mut" style="margin:6px 0"></div>' : '';
  $('main').innerHTML = back() + '<div class="card"><h2>' + (isOwner() ? '\u0645\u0644\u062E\u0635 \u0627\u0644\u0645\u062D\u0644' : '\u0645\u0644\u062E\u0635 \u0627\u0644\u064A\u0648\u0645') + '</h2>' + picker + '<div id="dashBody">\u062C\u0627\u0631\u064A \u0627\u0644\u062A\u062D\u0645\u064A\u0644...</div></div>';
  loadSummary({});
}
function customPeriod() {
  var f = $('pfrom').value, t = $('pto').value;
  if (!f || !t) { $('dashBody').innerHTML = '<div class="msg err">\u0627\u062E\u062A\u0627\u0631 \u062A\u0627\u0631\u064A\u062E \u0627\u0644\u0628\u062F\u0627\u064A\u0629 \u0648\u0627\u0644\u0646\u0647\u0627\u064A\u0629</div>'; return; }
  if (f > t) { $('dashBody').innerHTML = '<div class="msg err">\u062A\u0627\u0631\u064A\u062E \u0627\u0644\u0628\u062F\u0627\u064A\u0629 \u0628\u0639\u062F \u062A\u0627\u0631\u064A\u062E \u0627\u0644\u0646\u0647\u0627\u064A\u0629 \u2014 \u0627\u0639\u0643\u0633\u0647\u0645 \u0648\u062C\u0631\u0651\u0628 \u062A\u0627\u0646\u064A.</div>'; return; }
  loadSummary({ from: f, to: t });
}
function loadSummary(args) {
  $('dashBody').innerHTML = '\u062C\u0627\u0631\u064A \u0627\u0644\u062A\u062D\u0645\u064A\u0644...';
  call(isOwner() ? 'getDashboard' : 'getSummary', isOwner() ? args : {}).then(function (d) {
    var k = '';
    if (isOwner()) {
      if ($('periodTxt') && d.period) $('periodTxt').textContent = '\u0627\u0644\u0641\u062A\u0631\u0629 \u0627\u0644\u0645\u0639\u0631\u0648\u0636\u0629: \u0645\u0646 ' + d.period.from + ' \u0625\u0644\u0649 ' + d.period.to + ' (\u0628\u062A\u062A\u063A\u064A\u0631 \u0641\u064A \u0634\u064A\u062A \u0627\u0644\u062A\u0642\u0627\u0631\u064A\u0631 \u0643\u0645\u0627\u0646)';
      if ($('pfrom') && d.period) { $('pfrom').value = d.period.from; $('pto').value = d.period.to; }
      // \u0643\u0644 KPI \u062C\u0627\u064A {label, value, kind}: kind="money" \u2192 \u0645\u0644\u064A\u0645 \u0628\u064A\u062A\u0639\u0631\u0636 \u0628\u0627\u0644\u062C\u0646\u064A\u0647\u060C kind="count" \u2192 \u0631\u0642\u0645 \u0639\u0627\u062F\u064A.
      // \u0627\u0644\u0628\u062A \u0639\u0644\u0649 kind \u0628\u0633\u060C \u0645\u0634 \u0639\u0644\u0649 \u0627\u0644\u0639\u0646\u0648\u0627\u0646. \u0644\u0648 \u0627\u0644\u0646\u0648\u0639 \u0646\u0627\u0642\u0635 \u0628\u064A\u062A\u0639\u0627\u0645\u0644 \u0643\u0641\u0644\u0648\u0633 (\u0632\u064A \u0627\u0644\u0639\u0642\u062F \u0627\u0644\u062D\u0627\u0644\u064A).
      k = d.kpis.map(function (x) { var v = x.value; if (x.kind !== 'count') v = money(v); return '<div class="kpi"><span>' + esc(x.label) + '</span><b>' + esc(v) + '</b></div>'; }).join('');
    } else k = '<div class="kpi"><span>\u0645\u0628\u064A\u0639\u0627\u062A \u0627\u0644\u064A\u0648\u0645</span><b>' + money(d.total) + ' \u062C.\u0645 (' + d.invoices + ' \u0641\u0627\u062A\u0648\u0631\u0629)</b></div><div class="kpi"><span>\u0645\u0631\u062A\u062C\u0639\u0627\u062A \u0627\u0644\u064A\u0648\u0645</span><b>' + d.returnsCount + '</b></div>';
    var by = (d.byCashier || []).length ? '<h2 style="margin-top:14px">\u0645\u0628\u064A\u0639\u0627\u062A \u0627\u0644\u064A\u0648\u0645 \u0644\u0643\u0644 \u0645\u0648\u0638\u0641</h2>' + d.byCashier.map(function (c) { return '<div class="kpi"><span>' + esc(c.name) + '</span><b>' + money(c.sales) + ' (' + c.invoices + ' \u0641\u0627\u062A\u0648\u0631\u0629)</b></div>'; }).join('') : '';
    var low = d.low.length ? '<h2 style="margin-top:14px">\u0623\u0635\u0646\u0627\u0641 \u062A\u062D\u062A\u0627\u062C \u062A\u062A\u0634\u062A\u0631\u0649</h2>' + d.low.map(function (x) { return '<div class="row"><span>' + esc(x.name) + '</span><b>' + esc(x.avail) + ' (' + esc(x.status) + ')</b></div>'; }).join('') : '';
    $('dashBody').innerHTML = k + by + low;
  }).catch(function (e) { $('dashBody').innerHTML = '<div class="msg err">' + esc(e.message) + '</div>'; });
}
function viewLog() {
  setView('log'); $('main').innerHTML = back() + '<div class="card"><h2>\u0633\u062C\u0644 \u0627\u0644\u0639\u0645\u0644\u064A\u0627\u062A (\u0622\u062E\u0631 100)</h2><div id="logBody">\u062C\u0627\u0631\u064A \u0627\u0644\u062A\u062D\u0645\u064A\u0644...</div></div>';
  call('getLog').then(function (r) {
    $('logBody').innerHTML = r.items.length ? r.items.map(function (x) { return '<div class="row"><div><b>' + esc(x.action) + '</b> \u2022 ' + esc(x.user) + '<div class="mut">' + esc(x.time) + '</div><div class="mut">' + esc(x.details) + '</div></div></div>'; }).join('') : '<div class="mut">\u0627\u0644\u0633\u062C\u0644 \u0641\u0627\u0636\u064A</div>';
  }).catch(function (e) { $('logBody').innerHTML = '<div class="msg err">' + esc(e.message) + '</div>'; });
}

// ---------- \u0627\u0644\u0642\u0648\u0627\u0626\u0645 \u0648\u0627\u0644\u0627\u062E\u062A\u064A\u0627\u0631\u0627\u062A (\u0644\u0644\u0645\u0627\u0644\u0643) ----------
var LISTS = [
  { key: 'payMethods', label: '\u0637\u0631\u0642 \u0627\u0644\u062F\u0641\u0639', cap: 8, locked: ['\u0622\u062C\u0644', '\u062F\u0641\u0639 \u0639\u0646\u062F \u0627\u0644\u0627\u0633\u062A\u0644\u0627\u0645'], hint: '\u0622\u062C\u0644 \u0648\u062F\u0641\u0639 \u0639\u0646\u062F \u0627\u0644\u0627\u0633\u062A\u0644\u0627\u0645 \u062B\u0627\u0628\u062A\u064A\u0646 \u0644\u0623\u0646 \u0627\u0644\u0646\u0638\u0627\u0645 \u0628\u064A\u0633\u062A\u062E\u062F\u0645\u0647\u0645.' },
  { key: 'channels', label: '\u0627\u0644\u0642\u0646\u0648\u0627\u062A', cap: 4, locked: ['\u0645\u062D\u0644', '\u0623\u0648\u0646\u0644\u0627\u064A\u0646'], hint: '' },
  { key: 'reasons', label: '\u0623\u0633\u0628\u0627\u0628 \u0627\u0644\u0645\u0631\u062A\u062C\u0639', cap: 7, locked: [], hint: '' },
  { key: 'expenseCats', label: '\u0628\u0646\u0648\u062F \u0627\u0644\u0645\u0635\u0631\u0648\u0641\u0627\u062A', cap: 10, locked: [], hint: '' },
  { key: 'ship', label: '\u0634\u0631\u0643\u0627\u062A \u0627\u0644\u0634\u062D\u0646', cap: 5, locked: [], hint: '' },
  { key: 'productTypes', label: '\u0623\u0646\u0648\u0627\u0639 \u0627\u0644\u0645\u0646\u062A\u062C\u0627\u062A', cap: 4, locked: [], hint: '' },
  { key: 'adjReasons', label: '\u0623\u0633\u0628\u0627\u0628 \u0627\u0644\u062C\u0631\u062F \u0648\u0627\u0644\u062A\u0633\u0648\u064A\u0629', cap: 7, locked: [], hint: '' }
];
function viewLists() {
  setView('lists'); var h = back() + '<div class="msg ok">\u0623\u064A \u0625\u0636\u0627\u0641\u0629 \u0623\u0648 \u062D\u0630\u0641 \u0628\u064A\u062A\u062D\u0641\u0638 \u0641\u0648\u0631\u0627\u064B \u0648\u064A\u0638\u0647\u0631 \u0641\u064A \u0643\u0644 \u0627\u0644\u0634\u0627\u0634\u0627\u062A. \u0627\u0644\u062D\u0630\u0641 \u0645\u0628\u064A\u0645\u0633\u062D\u0634 \u0639\u0645\u0644\u064A\u0627\u062A \u0642\u062F\u064A\u0645\u0629.</div>';
  LISTS.forEach(function (L) {
    var items = S.boot.lists[L.key] || [];
    h += '<div class="card"><h2>' + esc(L.label) + ' <span class="mut">(' + items.length + ' \u0645\u0646 ' + L.cap + ')</span></h2>' + (L.hint ? '<div class="mut">' + esc(L.hint) + '</div>' : '') + '<div class="chips">' +
      items.map(function (x, i) { var lock = L.locked.indexOf(x) >= 0; return '<span class="chip">' + esc(x) + (lock ? ' \u{1F512}' : ' <b data-k="' + L.key + '" data-i="' + i + '" style="color:#c5221f;cursor:pointer" onclick="listRemove(this.dataset.k, Number(this.dataset.i))">\u2715</b>') + '</span>'; }).join('') + '</div>' +
      (items.length < L.cap ? '<div style="display:flex;gap:8px;margin-top:6px"><input id="li_' + L.key + '" placeholder="\u0625\u0636\u0627\u0641\u0629 \u062C\u062F\u064A\u062F..."><button class="sm" data-k="' + L.key + '" onclick="listAdd(this.dataset.k)">\u0625\u0636\u0627\u0641\u0629</button></div>' : '<div class="mut">\u0648\u0635\u0644\u062A \u0644\u0644\u062D\u062F \u0627\u0644\u0623\u0642\u0635\u0649</div>') + '<div id="lm_' + L.key + '"></div></div>';
  });
  $('main').innerHTML = h;
}
function listSave(key, items) {
  return call('setList', { key: key, items: items }).then(function (r) { S.boot.lists[key] = r.items; viewLists(); })
    .catch(function (e) { setMsg('lm_' + key, e.message, 'err'); });
}
function listAdd(key) { var v = $('li_' + key).value.trim(); if (!v) return; listSave(key, (S.boot.lists[key] || []).concat([v])); }
function listRemove(key, i) { var items = (S.boot.lists[key] || []).slice(); askConfirm('\u062A\u0645\u0633\u062D "' + items[i] + '" \u0645\u0646 \u0627\u0644\u0642\u0627\u064A\u0645\u0629\u061F', '\u0627\u0645\u0633\u062D', function () { items.splice(i, 1); listSave(key, items); }); }

// ---------- \u0637\u0628\u0627\u0639\u0629 \u0627\u0644\u0625\u064A\u0635\u0627\u0644 ----------
function rcptDate(v) { var t = String(v || ''); var m = /^(\\d{4})-(\\d{2})-(\\d{2})$/.exec(t); return m ? (m[3] + '/' + m[2] + '/' + m[1]) : t; }
function receiptHtml(d, size) {
  var st = S.boot.storeInfo || {}, br = S.boot.brand || {};
  // amount \u0647\u0648 \u0627\u0644\u0645\u0628\u0644\u063A \u0627\u0644\u0646\u0647\u0627\u0626\u064A \u0644\u0644\u0633\u0637\u0631 (\u0628\u0627\u0644\u0645\u0644\u064A\u0645) \u2014 \u0628\u0646\u0637\u0628\u0639\u0647 \u0632\u064A \u0645\u0627 \u0647\u0648 \u0628\u062F\u0644 \u0645\u0627 \u0646\u0639\u064A\u062F \u062D\u0633\u0627\u0628\u0647 \u0645\u0646 \u0627\u0644\u0633\u0639\u0631 \xD7 \u0627\u0644\u0643\u0645\u064A\u0629
  var rows = (d.lines || []).map(function (l) {
    var amt = (l.amount != null) ? l.amount : (l.qty * l.price - (l.disc || 0));
    return '<tr><td>' + esc(l.name) + '<br><span class="mut2">' + l.qty + ' \xD7 ' + money(l.price) + (l.disc ? ' - \u062E\u0635\u0645 ' + money(l.disc) : '') + '</span></td><td class="n">' + money(amt) + '</td></tr>';
  }).join('');
  return '<div class="rcpt ' + size + '">' + (br.logo ? '<img src="' + esc(br.logo) + '" alt="">' : '') + '<h3>' + esc(st.name || '') + '</h3>' +
    '<div class="c">' + esc(st.phone || '') + (st.address ? '<br>' + esc(st.address) : '') + '</div><hr>' +
    '<div>\u0641\u0627\u062A\u0648\u0631\u0629 \u0631\u0642\u0645: <b>' + esc(d.invoice) + '</b></div><div>\u0627\u0644\u062A\u0627\u0631\u064A\u062E: ' + esc(rcptDate(d.date)) + '</div>' + (d.by ? '<div>\u0627\u0644\u0643\u0627\u0634\u064A\u0631: ' + esc(d.by) + '</div>' : '') + (d.name ? '<div>\u0627\u0644\u0639\u0645\u064A\u0644: ' + esc(d.name) + '</div>' : '') +
    (d.reprint ? '<div class="c"><b>\u0646\u0633\u062E\u0629 \u0645\u0639\u0627\u062F\u0629</b></div>' : '') + '<hr>' +
    '<table>' + rows + '</table><hr><div class="t"><span>\u0627\u0644\u0625\u062C\u0645\u0627\u0644\u064A</span><span>' + money(d.total) + ' \u062C.\u0645</span></div>' +
    (d.credit ? '<div class="t"><span>\u0627\u0644\u0645\u062F\u0641\u0648\u0639</span><span>' + money(d.paid) + '</span></div><div class="t"><span>\u0627\u0644\u0645\u062A\u0628\u0642\u064A</span><span>' + money(d.remaining) + '</span></div>' : (d.payMethod ? '<div>\u0637\u0631\u064A\u0642\u0629 \u0627\u0644\u062F\u0641\u0639: ' + esc(d.payMethod) + '</div>' : '')) +
    '<hr><div class="c">\u0634\u0643\u0631\u0627\u064B \u0644\u062A\u0639\u0627\u0645\u0644\u0643\u0645 \u0645\u0639\u0646\u0627</div><div class="c mut2">\u0637\u064F\u0628\u0639: ' + esc(d.printedAt || localStamp()) + '</div></div>';
}
function printDoc(d) {
  S.printData = d;
  openModal('<h2>\u0637\u0628\u0627\u0639\u0629 \u0627\u0644\u0625\u064A\u0635\u0627\u0644</h2><div class="grid"><button onclick="doPrint(\\'r80\\')">\u{1F9FE} \u0625\u064A\u0635\u0627\u0644 \u0635\u063A\u064A\u0631 (80 \u0645\u0645)</button><button class="sec" onclick="doPrint(\\'a4\\')">\u{1F4C4} \u0648\u0631\u0642\u0629 A4</button></div><div class="mut" style="margin-top:8px">\u0645\u0646 \u0627\u0644\u0645\u0648\u0628\u0627\u064A\u0644 \u0645\u0645\u0643\u0646 \u062A\u062E\u062A\u0627\u0631 \xAB\u062D\u0641\u0638 \u0643\u0640 PDF\xBB \u0648\u062A\u0628\u0639\u062A\u0647\u0627 \u0648\u0627\u062A\u0633\u0627\u0628.</div>');
}
function doPrint(size) {
  closeModal();
  // \u0645\u0642\u0627\u0633 \u0627\u0644\u0648\u0631\u0642\u0629 \u0627\u0644\u0635\u062D: 80 \u0645\u0645 \u0639\u0631\u0636 \u0648\u0637\u0648\u0644 \u062A\u0644\u0642\u0627\u0626\u064A \u0639\u0644\u0649 \u0627\u0644\u0631\u0648\u0644. 72 \u0645\u0645 = \u0627\u0644\u0639\u0631\u0636 \u0627\u0644\u0645\u0637\u0628\u0648\u0639 \u0627\u0644\u0641\u0639\u0644\u064A.
  $('pgstyle').textContent = size === 'a4' ? '@page{size:A4;margin:10mm}' : '@page{size:80mm 297mm;margin:4mm}';
  $('printArea').innerHTML = receiptHtml(S.printData, size);
  setTimeout(function () { window.print(); }, 150);
}
function printSale() { if (S.lastSale) printDoc({ invoice: S.lastSale.invoice, date: S.lastSale.date, by: S.lastSale.by, name: S.lastSale.name, lines: S.lastSale.lines, total: S.lastSale.total, paid: S.lastSale.paid, remaining: S.lastSale.remaining, credit: S.lastSale.credit, payMethod: S.lastSale.payMethod, printedAt: localStamp() }); }
function printInv(i) {
  var v = S.invItems[i]; if (!v) return;
  printDoc({ invoice: v.invoice, date: v.date, by: v.by, name: v.name, total: v.total, credit: !!v.credit, paid: v.paid, remaining: v.remaining, payMethod: v.payMethod, reprint: true, printedAt: localStamp(),
    lines: v.items.map(function (x) { return { name: x.name, qty: x.qty, price: x.qty ? Math.round(x.amount / x.qty) : x.amount, disc: 0, amount: x.amount }; }) });
}

// ---------- \u0647\u0648\u064A\u0629 \u0627\u0644\u0645\u062D\u0644 ----------
function viewBrand() {
  setView('brand'); var b = S.boot.brand || {};
  $('main').innerHTML = back() + '<div class="card"><h2>\u{1F3A8} \u0647\u0648\u064A\u0629 \u0627\u0644\u0645\u062D\u0644</h2><label>\u0644\u0648\u0646 \u0627\u0644\u062A\u0637\u0628\u064A\u0642</label><div style="display:flex;gap:8px"><input id="bcol" type="color" value="' + esc(b.color || '#1f3a5f') + '" style="width:70px;padding:2px" oninput="brandPreview()"><input id="bhex" value="' + esc(b.color || '') + '" placeholder="#1F3A5F (\u0641\u0627\u0636\u064A = \u0627\u0644\u0644\u0648\u0646 \u0627\u0644\u0627\u0641\u062A\u0631\u0627\u0636\u064A)" oninput="if(/^#[0-9a-fA-F]{6}$/.test(this.value)){$(\\'bcol\\').value=this.value;brandPreview();}"></div>' +
    '<label>\u0644\u0648\u062C\u0648 \u0627\u0644\u0645\u062D\u0644 (\u0631\u0627\u0628\u0637 \u0645\u0646 Drive \u0623\u0648 \u0631\u0627\u0628\u0637 \u0635\u0648\u0631\u0629)</label><input id="blogo" value="' + esc(b.logo || '') + '" placeholder="\u0627\u0644\u0635\u0642 \u0631\u0627\u0628\u0637 \u0635\u0648\u0631\u0629 \u0627\u0644\u0644\u0648\u062C\u0648">' +
    '<div class="mut" style="margin-top:6px;line-height:1.8">\u0627\u0631\u0641\u0639 \u0635\u0648\u0631\u0629 \u0627\u0644\u0644\u0648\u062C\u0648 (\u0645\u0631\u0628\u0639\u0629\u060C 512\xD7512) \u0639\u0644\u0649 Drive\u060C \u0648\u0636\u063A\u0637 \xAB\u0645\u0634\u0627\u0631\u0643\u0629\xBB \u0648\u0627\u062E\u062A\u0627\u0631 \xAB\u0623\u064A \u0634\u062E\u0635 \u0645\u0639\u0647 \u0627\u0644\u0631\u0627\u0628\u0637\xBB\u060C \u0648\u0627\u0646\u0633\u062E \u0627\u0644\u0631\u0627\u0628\u0637 \u0647\u0646\u0627. \u0627\u0644\u0644\u0648\u062C\u0648 \u0628\u064A\u0638\u0647\u0631 \u0641\u064A \u0627\u0644\u0634\u0627\u0634\u0629 \u0648\u0641\u064A \u0627\u0644\u0625\u064A\u0635\u0627\u0644 \u0648\u0639\u0644\u0649 \u0623\u064A\u0642\u0648\u0646\u0629 \u0627\u0644\u0635\u0641\u062D\u0629. \u0623\u064A\u0642\u0648\u0646\u0629 \u0627\u0644\u0645\u0648\u0628\u0627\u064A\u0644 \u0646\u0641\u0633\u0647\u0627 \u062C\u0648\u062F\u062A\u0647\u0627 \u0628\u062A\u062E\u062A\u0644\u0641 \u062D\u0633\u0628 \u0627\u0644\u062C\u0647\u0627\u0632.</div>' +
    '<div id="brandMsg"></div><button class="big ok" style="margin-top:10px" id="brandBtn" onclick="saveBrand()">\u062D\u0641\u0638</button></div>';
}
function brandPreview() { var v = $('bcol').value; $('bhex').value = v; document.documentElement.style.setProperty('--pri', v); }
function saveBrand() {
  var hex = $('bhex').value.trim();
  guard('brandBtn', function (done) {
    call('setBrand', { color: hex, logo: $('blogo').value }).then(function (r) {
      done(); S.boot.brand = r; if (!r.color) document.documentElement.style.removeProperty('--pri'); applyBrand(); setMsg('brandMsg', '\u0627\u062A\u062D\u0641\u0638\u062A \u0647\u0648\u064A\u0629 \u0627\u0644\u0645\u062D\u0644', 'ok');
    }).catch(function (e) { done(); setMsg('brandMsg', e.message, 'err'); });
  });
}

viewLogin(); updOffline();
<\/script>
</body>
</html>
`;

// src/worker.js
var APP = null;
var APP_DB = null;
function app(env) {
  if (!APP || APP_DB !== env.DB) {
    APP = createApp({ db: env.DB, env });
    APP_DB = env.DB;
  }
  return APP;
}
function corsHeaders(env) {
  return {
    "Access-Control-Allow-Origin": env.ALLOW_ORIGIN || "*",
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
    "Access-Control-Allow-Headers": "content-type",
    "Access-Control-Max-Age": "86400"
  };
}
function json(body, status, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra }
  });
}
var worker_default = {
  async fetch(request, env) {
    try {
      return await handle(request, env);
    } catch (e) {
      return new Response(JSON.stringify({
        ok: false,
        error: "\u062D\u0635\u0644 \u062E\u0637\u0623 \u0641\u064A \u0627\u0644\u0646\u0638\u0627\u0645. \u062C\u0631\u0651\u0628 \u062A\u0627\u0646\u064A\u060C \u0648\u0644\u0648 \u0627\u062A\u0643\u0631\u0631 \u0628\u0644\u0651\u063A \u0627\u0644\u0645\u0627\u0644\u0643.",
        code: "INTERNAL"
      }), { status: 200, headers: { "content-type": "application/json; charset=utf-8" } });
    }
  }
};
async function handle(request, env) {
  const url = new URL(request.url);
  const cors = corsHeaders(env);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (url.pathname === "/health") return json({ ok: true, time: (/* @__PURE__ */ new Date()).toISOString() }, 200, cors);
  if (url.pathname === "/api") {
    if (request.method !== "POST") return json({ ok: false, error: "\u0627\u0633\u062A\u062E\u062F\u0645 POST", code: "METHOD" }, 405, cors);
    let body;
    try {
      body = await request.json();
    } catch {
      return json({ ok: false, error: "\u0637\u0644\u0628 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D", code: "BAD_JSON" }, 400, cors);
    }
    const ip = request.headers.get("CF-Connecting-IP") || "";
    const fn = body && (body.fn || body.action);
    const token = body && body.token;
    const args = body && (body.args !== void 0 ? body.args : body.argsJson);
    try {
      const out = await app(env).api(fn, token, args, { ip });
      return json(out, out.ok ? 200 : 200, cors);
    } catch (e) {
      return json({ ok: false, error: "\u062D\u0635\u0644 \u062E\u0637\u0623 \u0641\u064A \u0627\u0644\u0646\u0638\u0627\u0645. \u062C\u0631\u0651\u0628 \u062A\u0627\u0646\u064A.", code: "INTERNAL" }, 200, cors);
    }
  }
  if (url.pathname.startsWith("/photo/")) {
    const code = decodeURIComponent(url.pathname.slice("/photo/".length));
    return servePhoto(env, code);
  }
  if (env.ASSETS) return env.ASSETS.fetch(request);
  if (EMBEDDED_HTML && (url.pathname === "/" || url.pathname === "/index.html")) {
    return new Response(EMBEDDED_HTML, {
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" }
    });
  }
  return json({ ok: false, error: "\u0627\u0644\u0635\u0641\u062D\u0629 \u0645\u0634 \u0645\u0648\u062C\u0648\u062F\u0629", code: "NOT_FOUND" }, 404, cors);
}
async function servePhoto(env, code) {
  if (!env.DB) return new Response("no db", { status: 500 });
  const row = await env.DB.prepare(
    `SELECT p.store_id, p.code_key, p.photo_key FROM products p
     WHERE p.code = ? OR p.code_key = ? LIMIT 1`
  ).bind(code, String(code).toUpperCase()).first();
  if (!row || !row.photo_key) return new Response("not found", { status: 404 });
  const key = `${row.store_id}/${row.code_key}.jpg`;
  if (env.PHOTOS) {
    const obj = await env.PHOTOS.get(key);
    if (!obj) return new Response("not found", { status: 404 });
    return new Response(obj.body, {
      headers: {
        "content-type": obj.httpMetadata?.contentType || "image/jpeg",
        "cache-control": "public, max-age=86400"
      }
    });
  }
  const img = await env.DB.prepare("SELECT mime, bytes FROM product_photos WHERE store_id = ? AND code_key = ?").bind(row.store_id, row.code_key).first();
  if (!img) return new Response("not found", { status: 404 });
  return new Response(img.bytes, {
    headers: { "content-type": img.mime || "image/jpeg", "cache-control": "public, max-age=86400" }
  });
}
export {
  worker_default as default
};
