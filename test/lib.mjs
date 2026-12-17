/** Tiny test harness: one fresh in-memory shop per test, results collected for the log. */
import { openDb } from './d1.mjs';
import { seedDemo, PINS } from '../seed/demo.mjs';
import { createApp } from '../src/app.js';

export const results = [];
let current = null;

export function assert(cond, msg) {
  if (!cond) throw new Error(msg || 'assertion failed');
}
export function eq(a, b, msg) {
  if (a !== b) throw new Error(`${msg ? msg + ': ' : ''}expected ${b}, got ${a}`);
}
export function eqObj(a, b, msg) {
  const x = JSON.stringify(a); const y = JSON.stringify(b);
  if (x !== y) throw new Error(`${msg ? msg + ': ' : ''}expected ${y}, got ${x}`);
}

export async function test(id, name, fn) {
  current = { id, name, ok: false, err: '' };
  try {
    await fn();
    current.ok = true;
  } catch (e) {
    current.err = e && e.message ? e.message : String(e);
  }
  results.push(current);
  const mark = current.ok ? 'PASS' : 'FAIL';
  console.log(`${mark}  ${id}  ${name}${current.ok ? '' : '\n      -> ' + current.err}`);
}

export const SCHEMA = new URL('../schema.sql', import.meta.url).pathname;
export const START = new Date('2026-12-13T09:00:00Z'); // 11:00 Cairo

/** A logged-in shop: owner, manager, cashier, one clock that tests can move. */
export async function shop(opts = {}) {
  const db = openDb({ schemaPath: SCHEMA, interleave: !!opts.interleave });
  const iter = opts.iter || 1000;
  await seedDemo(db, { pbkdf2Iter: iter });
  const clock = { t: opts.now || START };
  const app = createApp({ db, pbkdf2Iter: iter, now: () => clock.t });
  const tokens = {};
  for (const who of ['owner', 'manager', 'cashier']) {
    const r = await app.api('login', null, { user: { owner: 'محمد', manager: 'سارة', cashier: 'أحمد' }[who], pin: PINS[who] }, { ip: `10.0.0.${who.length}` });
    assert(r.ok, `login ${who} failed: ${r.error}`);
    tokens[who] = r.data.token;
  }
  const call = async (fn, args = {}, who = 'owner', ip) => {
    const a = Object.assign({}, args);
    if (a.reqId === undefined) a.reqId = rid(fn);
    return app.api(fn, who === null ? null : tokens[who], a, { ip: ip || '10.0.0.9' });
  };
  const ok = async (fn, args = {}, who = 'owner') => {
    const r = await call(fn, args, who);
    if (!r.ok) throw new Error(`${fn} failed: ${r.error} [${r.code}]`);
    return r.data;
  };
  const bad = async (fn, args = {}, who = 'owner', expectCode) => {
    const r = await call(fn, args, who);
    if (r.ok) throw new Error(`${fn} should have failed but returned ${JSON.stringify(r.data).slice(0, 120)}`);
    if (expectCode && r.code !== expectCode) throw new Error(`${fn} failed with code ${r.code} (${r.error}), expected ${expectCode}`);
    return r;
  };
  const advance = (ms) => { clock.t = new Date(clock.t.getTime() + ms); };
  const setClock = (iso) => { clock.t = new Date(iso); };
  return { db, app, tokens, call, ok, bad, clock, advance, setClock };
}

/** Unique request id per write in tests. */
let seq = 0;
export function rid(tag = 'r') {
  seq++;
  return `${tag}-${String(seq).padStart(8, '0')}-${Math.random().toString(36).slice(2, 8)}`;
}
