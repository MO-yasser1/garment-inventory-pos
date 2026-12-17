/**
 * The API surface: one dispatch table with the same 37 operation names the
 * existing client uses, role gates, sessions, idempotency and the audit row
 * written inside the same transaction as the business change.
 */
import * as U from './util.js';
import { AppError, fail } from './util.js';
import { authOps, authenticate, loadCtxBase } from './auth.js';
import { coreOps } from './ops-core.js';
import { reportOps } from './ops-report.js';
import { salesOps } from './ops-sales.js';
import { moneyOps } from './ops-money.js';

const ALL = ['owner', 'manager', 'cashier'];
const OM = ['owner', 'manager'];
const O = ['owner'];

/** fn -> {fn, roles, write, idem, mc, noAudit} — mirrors Code.gs apiTable_(). */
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
    unlockUser: { roles: O, write: true },
  };
  for (const [name, spec] of Object.entries(t)) {
    const impl = ops[name];
    if (typeof impl !== 'function') throw new Error(`missing handler for ${name}`);
    spec.fn = impl;
  }
  return t;
}

export function createApp(options = {}) {
  const db = options.db;
  if (!db) throw new Error('createApp needs a db');
  const env = options.env || {};
  const clock = options.now || (() => new Date());
  const pbkdf2Iter = options.pbkdf2Iter || U.PIN_ITERATIONS;

  const ops = Object.assign({}, coreOps, reportOps, salesOps, moneyOps, authOps);
  const table = buildTable(ops);

  async function makeCtx({ user = null, session = null, ip = '', storeId } = {}) {
    const now = clock();
    const base = await loadCtxBase({ db, storeId, now });
    const ctx = {
      db, env, now, ip, pbkdf2Iter,
      storeId: base.store.id,
      store: base.store,
      cfg: base.cfg,
      tz: base.store.timezone,
      cashName: base.store.cash_method || 'كاش',
      today: U.localDate(now, base.store.timezone),
      iso: now.toISOString(),
      user, session,
      reqId: '', fn: '',
      async q(sql, ...params) { return (await db.prepare(sql).bind(...params).all()).results; },
      async q1(sql, ...params) { return db.prepare(sql).bind(...params).first(); },
      async log(action, details) {
        try {
          await db.prepare(`INSERT INTO op_log (store_id, created_at, user_name, action, details)
                            VALUES (?,?,?,?,?)`)
            .bind(base.store.id, now.toISOString(), user ? user.name : 'النظام',
              U.txt(action, 100), U.txt(details, 500)).run();
        } catch { /* the ops log must never block the operation */ }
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
            const m = String((e && e.message) || e);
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
            VALUES (?,?,?,?,?,?,?,?,?,?)`)
            .bind(base.store.id, now.toISOString(), user ? user.id : null, user ? user.name : 'النظام',
              user ? user.role : '', meta.operation || ctx.fn, ctx.reqId || null,
              U.txt(meta.summary || ctx.fn, 1000), jsonOr('{}', meta.details), jsonOr('', meta.result)));
        }
        list.push(...stmts);
        const out = await db.batch(list);
        return meta.noAudit ? out : out.slice(1);
      },
    };
    return ctx;
  }

  /** A replay answers with the result the first call stored, flagged so the UI can refresh. */
  function replayOf(dup) {
    let cached = null;
    try { cached = dup.result ? JSON.parse(dup.result) : null; } catch { cached = null; }
    const r0 = cached && typeof cached === 'object' ? cached : { ok: true };
    return Object.assign({}, r0, { duplicate: true });
  }

  async function findAudit(storeId, reqId) {
    return db.prepare(`SELECT operation, user_name, result FROM audit_log
                       WHERE store_id = ? AND request_id = ?`).bind(storeId, reqId).first();
  }

  /**
   * The single entry point. Returns the exact envelope the old server returned:
   * {ok:true,data} or {ok:false,error,code}.
   */
  async function api(fn, token, args, meta = {}) {
    const ip = meta.ip || '';
    let ctx = null;
    try {
      let a = args;
      if (typeof a === 'string') {
        try { a = a ? JSON.parse(a) : {}; } catch { fail('طلب غير صالح'); }
      }
      if (a === null || typeof a !== 'object' || Array.isArray(a)) a = {};

      const name = String(fn || '');
      if (name === 'login') {
        ctx = await makeCtx({ ip });
        ctx.fn = 'login';
        return { ok: true, data: await authOps.login(ctx, a) };
      }
      if (!name) fail('عملية غير معروفة');

      const sess = await authenticate({ db, token, now: clock(), pbkdf2Iter });
      ctx = await makeCtx({ user: sess.user, session: sess.session, ip, storeId: sess.user.store_id });
      ctx.fn = name;

      if (name === 'logout') {
        await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(sess.tokenHash).run();
        await ctx.log('خروج', 'تسجيل خروج');
        return { ok: true, data: { ok: true } };
      }

      const spec = table[name];
      if (!spec) fail('عملية غير معروفة');
      if (sess.mustChange && !spec.mc) fail('لازم تغيّر الكود السري الأول', 'MUSTCHANGE');
      if (!spec.roles.includes(sess.user.role)) fail('العملية دي مش مسموحة لحسابك', 'FORBIDDEN');

      let data;
      if (spec.write) {
        const reqId = U.validReqId(a.reqId);
        if (spec.idem && !reqId) fail('طلب غير صالح (معرّف الطلب ناقص). حدّث الصفحة وجرّب تاني.');
        if (reqId) {
          const dup = await findAudit(sess.user.store_id, reqId);
          if (dup) {
            if (dup.user_name !== sess.user.name || dup.operation !== name) {
              fail('معرّف الطلب مستخدم قبل كده لعملية تانية', 'DUPLICATE');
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
      const msg = String((e && e.message) || e);
      // Never leak raw internals: log them, answer in Arabic.
      if (/UNIQUE constraint failed: invoices\.store_id, invoices\.number/.test(msg)) {
        return { ok: false, error: 'النظام مشغول بحفظ فاتورة تانية. جرّب تحفظ تاني.', code: 'BUSY' };
      }
      if (/UNIQUE constraint failed: audit_log/.test(msg)) {
        // A concurrent replay lost the race: if the winner's row is there, answer with its result.
        if (ctx && ctx.reqId) {
          for (let i = 0; i < 6; i++) {
            const dup = await findAudit(ctx.storeId, ctx.reqId).catch(() => null);
            if (dup) return { ok: true, data: replayOf(dup) };
            await new Promise((r) => setTimeout(r, 5));
          }
        }
        return { ok: false, error: 'الطلب ده اتسجل قبل كده. حدّث الصفحة وشوف الفاتورة.', code: 'DUPLICATE' };
      }
      if (/STOCK/.test(msg)) return { ok: false, error: 'الكمية المتاحة أقل من المطلوب. حدّث الصفحة وجرّب تاني.', code: 'STOCK' };
      if (/RETURN_QTY/.test(msg)) return { ok: false, error: 'كمية المرتجع أكبر من المتاح في الفاتورة.', code: 'RETURN_QTY' };
      if (/OVERPAY/.test(msg)) return { ok: false, error: 'المبلغ أكبر من المتبقي على الفاتورة.', code: 'OVERPAY' };
      if (/ALREADY_CLOSED/.test(msg)) {
        return { ok: false, error: 'الفاتورة دي اتلغت أو اتعدلت قبل كده. حدّث الصفحة وجرّب تاني.', code: 'ALREADY_CLOSED' };
      }
      if (ctx) { try { await ctx.log('خطأ داخلي', `${fn}: ${msg}`.slice(0, 500)); } catch { /* ignore */ } }
      return { ok: false, error: 'حصل خطأ في النظام. جرّب تاني، ولو اتكرر بلّغ المالك.', code: 'INTERNAL' };
    }
  }

  return { api, table, makeCtx };
}

function jsonOr(dflt, v) {
  if (v === undefined || v === null) return dflt;
  try { return JSON.stringify(v).slice(0, 45000); } catch { return dflt; }
}
