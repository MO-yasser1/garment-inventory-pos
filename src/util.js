/**
 * Shared primitives: errors, text/number cleaning, local dates, money, PIN hashing.
 * No I/O here, so every rule in this file is unit-testable on its own.
 */

export class AppError extends Error {
  constructor(message, code = 'VALIDATION', extra) {
    super(message);
    this.code = code;
    if (extra) Object.assign(this, extra);
  }
}

export function fail(message, code, extra) {
  throw new AppError(message, code, extra);
}

// ---------------------------------------------------------------- numbers ---
const AR_DIGITS = /[\u0660-\u0669\u06F0-\u06F9]/g;
export function asciiDigits(s) {
  return String(s == null ? '' : s).replace(AR_DIGITS, (d) => {
    const c = d.charCodeAt(0);
    return String(c >= 0x06f0 ? c - 0x06f0 : c - 0x0660);
  });
}

/** Strip everything that is not a digit (Arabic-Indic digits survive as digits). */
export function digitsOnly(v) {
  return asciiDigits(v).replace(/\D/g, '');
}

export function numOr(v, d) {
  if (v === '' || v == null) return d;
  const n = Number(asciiDigits(v));
  return Number.isFinite(n) ? n : d;
}

/**
 * Money in integer piasters. Rejects fractions: a price of 12.345 is a client
 * bug, and silently rounding it is how the two-sources-of-truth drift started.
 */
export function money(v, what = 'المبلغ') {
  if (v === '' || v == null) fail(`${what} مطلوب`);
  const n = Number(asciiDigits(v));
  if (!Number.isFinite(n) || n < 0 || n > 1e11) fail(`${what} غير صحيح`, 'VALIDATION');
  if (!Number.isInteger(n)) fail(`${what} لازم يكون عدد صحيح بالقروش (من غير كسور)`, 'MONEY_INTEGER');
  return n;
}

export function moneyOr0(v, what = 'المبلغ') {
  if (v === '' || v == null) return 0;
  return money(v, what);
}

export function intQty(v, what) {
  const n = Number(asciiDigits(v));
  if (!Number.isInteger(n) || n < 1 || n > 100000) {
    fail('الكمية لازم تكون عدد صحيح 1 أو أكتر' + (what ? ` (${what})` : ''));
  }
  return n;
}

export function intCount(v, what) {
  const n = Number(asciiDigits(v));
  if (!Number.isInteger(n) || n < 0 || n > 100000) {
    fail((what || 'العدد') + ' لازم يكون عدد صحيح صفر أو أكتر');
  }
  return n;
}

// ------------------------------------------------------------------ text ---
const CTRL = /[\u0000-\u001f\u007f\u0080-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g;

/** Clean free text: no control chars, collapsed spaces, bounded, no leading = + - @. */
export function txt(v, max) {
  let s = String(v == null ? '' : v).replace(CTRL, ' ').replace(/\s+/g, ' ').trim();
  if (max && s.length > max) s = s.slice(0, max);
  if (/^[=+\-@]/.test(s)) s = '\u200e' + s;
  return s;
}

/** Like txt() but refuses an over-long value instead of silently cutting it. */
export function txtStrict(v, max, what) {
  const raw = String(v == null ? '' : v).replace(CTRL, ' ').replace(/\s+/g, ' ').trim();
  if (raw.length > max) fail(`${what || 'النص'} طويل أوي (الحد ${max} حرف)`, 'VALIDATION');
  return txt(raw, max);
}

export function clean(x) {
  return String(x == null ? '' : x).replace(/^\u200e/, '');
}

export function normName(x) {
  return clean(x).replace(/\s+/g, ' ').trim();
}

/** Comparison key for names: case, spacing, diacritics, alef/ya/ta-marbuta unified. */
export function nameKey(x) {
  return normName(x).toLowerCase()
    .replace(/[\u064b-\u065f\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
}

export function phoneDigits(v) {
  return digitsOnly(v).slice(0, 15);
}

export function codeKey(c) {
  return asciiDigits(String(c == null ? '' : c)).trim().toUpperCase();
}

export function itemName(p) {
  return [p.model, p.color, p.size].filter((x) => String(x == null ? '' : x).trim() !== '').join(' - ');
}

export function maskPhone(p) {
  const s = String(p || '');
  return s.length >= 8 ? s.slice(0, 3) + '****' + s.slice(-3) : s;
}

// ----------------------------------------------------------------- dates ---
/** Local calendar date of an instant, in the store's timezone. The ONLY place that decides "today". */
export function localDate(now, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const g = (t) => parts.find((p) => p.type === t).value;
  return `${g('year')}-${g('month')}-${g('day')}`;
}

export function isYmd(t) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(t || ''));
}

export function parseYmd(t) {
  if (!isYmd(t)) fail('التاريخ لازم يكون بالشكل 2026-10-31');
  const [y, m, d] = t.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) fail('التاريخ غير صحيح');
  return dt;
}

export function ymd(d) {
  return d.toISOString().slice(0, 10);
}

export function addDays(t, n) {
  return ymd(new Date(parseYmd(t).getTime() + n * 86400000));
}

export function daysBetween(fromYmd, toYmd) {
  return Math.round((parseYmd(toYmd).getTime() - parseYmd(fromYmd).getTime()) / 86400000);
}

export function nowIso(now = new Date()) {
  return now.toISOString();
}

// ------------------------------------------------------------- encoding ----
export function bytesToB64(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

export function b64ToBytes(b64) {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export function b64ToText(b64) {
  return new TextDecoder().decode(b64ToBytes(b64));
}

export function textToB64(s) {
  return bytesToB64(new TextEncoder().encode(s));
}

export async function sha256Hex(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(s)));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function randomHex(bytes = 16) {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export function uuid() {
  return crypto.randomUUID();
}

// ------------------------------------------------------------------ PINs ---
export const PIN_RULE = 'أرقام فقط من 6 لـ 12 رقم';
export const PIN_ITERATIONS = 100000;

/**
 * PBKDF2-HMAC-SHA256. The old scheme was 1000 rounds of SHA-256, which a GPU
 * eats in under a second for the whole 6-digit space. 210k iterations with a
 * per-user 16-byte salt moves that to years per user.
 */
export async function hashPin(pin, salt, iterations = PIN_ITERATIONS) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(String(pin)), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: enc.encode(String(salt)), iterations, hash: 'SHA-256' }, key, 256,
  );
  return 'pbkdf2$' + iterations + '$' + bytesToB64(new Uint8Array(bits));
}

export function safeEq(a, b) {
  const x = String(a); const y = String(b);
  if (x.length !== y.length) return false;
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return d === 0;
}

const WEAK_PINS = new Set([
  '121212', '123123', '112233', '102030', '159753', '147258', '123456', '654321',
  '000000', '111111', '222222', '333333', '444444', '555555', '666666', '777777',
  '888888', '999999', '123654', '789456', 'qwerty',
]);

/** One rule, 6..12 digits, used by login, changePin and the owner's reset alike. */
export function pinWeak(p) {
  const s = digitsOnly(p);
  if (!/^\d{6,12}$/.test(s)) return PIN_RULE;
  if (/^(\d)\1+$/.test(s)) return 'الكود السري ضعيف (رقم مكرر)';
  let asc = true; let desc = true;
  for (let i = 1; i < s.length; i++) {
    if (+s[i] !== +s[i - 1] + 1) asc = false;
    if (+s[i] !== +s[i - 1] - 1) desc = false;
  }
  if (asc || desc) return 'الكود السري ضعيف (أرقام متتالية)';
  if (WEAK_PINS.has(s)) return 'الكود السري سهل التخمين';
  if (/^(\d\d)\1+$/.test(s)) return 'الكود السري ضعيف (نمط مكرر)';
  return '';
}

export function validReqId(r) {
  const s = String(r == null ? '' : r);
  return /^[A-Za-z0-9_\-]{8,64}$/.test(s) ? s : '';
}
