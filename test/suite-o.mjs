/** (o) the permission matrix: every operation, every role, and no session at all. */
import { test, shop, assert, eq } from './lib.mjs';

// The permission map of the old system, written out by hand from the spec so the
// test checks the app, not the app's own table.
const OPS = {
  bootstrap: 'all', changePin: 'all', submitSale: 'all', listDebtors: 'all', matchCustomer: 'all',
  payCustomer: 'all', addInvoicePhone: 'all', lookupInvoice: 'all', submitReturn: 'all', undoLast: 'all',
  findInvoices: 'all', listInventory: 'all', addProduct: 'all', addProducts: 'all', listOnline: 'all',
  searchProducts: 'all',
  setBrand: 'owner', listSuppliers: 'owner', addSupplierPayment: 'owner', setList: 'owner', addExpense: 'owner',
  editProduct: 'owner', getDashboard: 'owner', getLog: 'owner', growSheet: 'owner', getCashClose: 'owner',
  integrityCheck: 'owner', unlockUser: 'owner',
  restockReturn: 'om', listPendingReturns: 'om', editInvoice: 'om', cancelInvoice: 'om', addPurchase: 'om',
  addSupplier: 'om', getDeadStock: 'om', uploadPhoto: 'om', setOnlineStatus: 'om', settleOnline: 'om',
  submitCount: 'om', getSummary: 'om',
};

export default async function suiteO() {
  await test('O1', 'مصفوفة الصلاحيات: كل عملية × 3 أدوار + بدون جلسة', async () => {
    const s = await shop();
    const allowed = (op, role) => OPS[op] === 'all' || (OPS[op] === 'om' && role !== 'cashier') || (OPS[op] === 'owner' && role === 'owner');
    let checked = 0; const wrong = [];
    for (const [op, kind] of Object.entries(OPS)) {
      for (const role of ['cashier', 'manager', 'owner']) {
        const r = await s.call(op, {}, role);
        checked++;
        if (allowed(op, role)) {
          if (r.code === 'FORBIDDEN') wrong.push(`${op} اترفضت لـ${role}`);
        } else if (r.code !== 'FORBIDDEN') {
          wrong.push(`${op} عدت لـ${role} (${r.code || 'ok'})`);
        }
      }
      const anon = await s.call(op, {}, null);
      checked++;
      if (anon.ok) wrong.push(`${op} شغالة من غير جلسة`);
    }
    eq(wrong.slice(0, 5).join(' | '), '', 'مخالفات');
    console.log('      فحوصات: ' + checked + ' على ' + Object.keys(OPS).length + ' عملية');
  });

  await test('O2', 'أوامر القراءة مابتكتبش في سجل التدقيق', async () => {
    const s = await shop();
    const before = await s.db.prepare('SELECT COUNT(*) AS n FROM audit_log').first();
    for (const op of ['bootstrap', 'listDebtors', 'listInventory', 'listOnline', 'findInvoices', 'getDashboard', 'getSummary', 'listSuppliers', 'getCashClose', 'integrityCheck']) {
      await s.call(op, {}, 'owner');
    }
    const after = await s.db.prepare('SELECT COUNT(*) AS n FROM audit_log').first();
    eq(after.n, before.n, 'عدد صفوف التدقيق');
  });

  await test('O3', 'الكاشير مابيشوفش تكلفة ولا أرباح ولا سجل', async () => {
    const s = await shop();
    eq((await s.call('getDashboard', {}, 'cashier')).code, 'FORBIDDEN', 'لوحة المالك');
    eq((await s.call('getLog', {}, 'cashier')).code, 'FORBIDDEN', 'السجل');
    eq((await s.call('getSummary', {}, 'cashier')).code, 'FORBIDDEN', 'ملخص الأرباح');
    const inv = await s.ok('listInventory', {}, 'cashier');
    const line = (inv.rows || inv.items || [])[0] || {};
    assert(line.cost === undefined && line.valueCost === undefined, 'التكلفة ظاهرة للكاشير');
  });

  await test('O4', 'growSheet مابتزوّدش صفوف', async () => {
    const s = await shop();
    const n1 = await s.db.prepare('SELECT COUNT(*) AS n FROM products').first();
    await s.ok('growSheet', {}, 'owner');
    eq((await s.db.prepare('SELECT COUNT(*) AS n FROM products').first()).n, n1.n);
  });
}
