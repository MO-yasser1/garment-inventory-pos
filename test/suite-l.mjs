/** (l) every operation against every role: the gate is the server's, not the menu's. */
import { test, shop, assert } from './lib.mjs';

const ALL = ['owner', 'manager', 'cashier'];
const OM = ['owner', 'manager'];
const O = ['owner'];

const OPS = {
  bootstrap: { roles: ALL, args: {} },
  changePin: { roles: ALL, args: { oldPin: '000000', newPin: '482615' } },
  submitSale: { roles: ALL, args: { channel: 'محل', payMethod: 'كاش', paid: 25000, lines: [{ code: 'TS100', qty: 1 }] } },
  listDebtors: { roles: ALL, args: {} },
  matchCustomer: { roles: ALL, args: { name: 'سمير' } },
  payCustomer: { roles: ALL, args: { key: 'nope', amount: 100, method: 'كاش' } },
  addInvoicePhone: { roles: ALL, args: { invoice: 1, phone: '01000000000' } },
  setBrand: { roles: O, args: { color: '#1F3A5F', logo: '' } },
  addPayment: { roles: ALL, args: { invoice: 999, amount: 100, method: 'كاش' } },
  lookupInvoice: { roles: ALL, args: { invoice: 1 } },
  restockReturn: { roles: OM, args: { invoice: 1, code: 'TS100', decision: 'restock' } },
  listPendingReturns: { roles: OM, args: {} },
  submitReturn: { roles: ALL, args: { invoice: 1, type: 'استرجاع فلوس', reason: 'مقاس غلط', items: [{ code: 'TS100', qty: 1 }] } },
  editInvoice: { roles: OM, args: { invoice: 1, lines: [{ code: 'TS100', qty: 1 }] } },
  cancelInvoice: { roles: OM, args: { invoice: 1, reason: 'سبب' } },
  undoLast: { roles: ALL, args: { reason: 'سبب' } },
  findInvoices: { roles: ALL, args: { query: '1' } },
  listInventory: { roles: ALL, args: {} },
  listSuppliers: { roles: O, args: {} },
  addSupplierPayment: { roles: O, args: { supplier: 'مش موجود', amount: 100, method: 'كاش' } },
  addPurchase: { roles: OM, args: { code: 'TS100', qty: 1, cost: 100, payMode: 'all' } },
  addSupplier: { roles: OM, args: { name: 'مورد ' + Date.now() } },
  setList: { roles: O, args: { key: 'reasons', items: ['مقاس غلط'] } },
  addExpense: { roles: O, args: { category: 'كهربا', amount: 100, method: 'كاش' } },
  addProduct: { roles: ALL, args: { code: 'ROLE' + Date.now(), model: 'x', price: 100, cost: 50 } },
  addProducts: { roles: ALL, args: { items: [{ code: 'R2' + Date.now(), model: 'x', price: 100, cost: 50 }] } },
  getDeadStock: { roles: OM, args: { days: 30 } },
  editProduct: { roles: O, args: { code: 'TS100', model: 'x', price: 100, cost: 50 } },
  uploadPhoto: { roles: OM, args: { code: 'TS100', data: 'abc' } },
  listOnline: { roles: ALL, args: {} },
  setOnlineStatus: { roles: OM, args: { row: 999, status: 'اتشحن' } },
  settleOnline: { roles: OM, args: { items: [] } },
  submitCount: { roles: OM, args: { reason: 'فرق جرد', items: [{ code: 'TS100', counted: 20 }] } },
  getSummary: { roles: OM, args: {} },
  getDashboard: { roles: O, args: { preset: 'today' } },
  getLog: { roles: O, args: {} },
  growSheet: { roles: O, args: {} },
  searchProducts: { roles: ALL, args: { query: 'TS' } },
  getCashClose: { roles: O, args: {} },
  integrityCheck: { roles: O, args: {} },
  unlockUser: { roles: O, args: { user: 'أحمد' } },
};

export default async function suiteL() {
  await test('L1', 'مصفوفة الصلاحيات: كل عملية على كل دور', async () => {
    const s = await shop();
    // فاتورة أولى عشان العمليات اللي محتاجة فاتورة
    await s.ok('submitSale', { channel: 'محل', payMethod: 'كاش', paid: 25000, lines: [{ code: 'TS100', qty: 1 }] });
    const problems = [];
    for (const [fn, spec] of Object.entries(OPS)) {
      for (const role of ALL) {
        const allowed = spec.roles.includes(role);
        const r = await s.call(fn, spec.args, role);
        if (allowed && r.code === 'FORBIDDEN') problems.push(`${fn}: ${role} اترفض وهو مسموح`);
        if (!allowed && r.code !== 'FORBIDDEN') problems.push(`${fn}: ${role} عدّى (${r.code || 'ok'})`);
      }
    }
    assert(problems.length === 0, problems.slice(0, 6).join(' | '));
  });

  await test('L2', 'عملية غير معروفة أو بلا توكن', async () => {
    const s = await shop();
    const unknown = await s.call('deleteEverything', {}, 'owner');
    assert(!unknown.ok && /غير معروفة/.test(unknown.error), unknown.error);
    const noToken = await s.app.api('submitSale', null, { reqId: 'abc-1234567', channel: 'محل', payMethod: 'كاش', paid: 1, lines: [] });
    assert(!noToken.ok && noToken.code === 'AUTH', JSON.stringify(noToken));
    const badToken = await s.app.api('bootstrap', 'x'.repeat(64), {});
    assert(!badToken.ok && badToken.code === 'AUTH');
    const shortToken = await s.app.api('bootstrap', 'short', {});
    assert(!shortToken.ok && shortToken.code === 'AUTH');
  });
}
