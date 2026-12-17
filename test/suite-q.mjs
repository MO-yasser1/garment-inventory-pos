/** (q) hostile input against every write operation: nothing crashes, nothing leaks, nothing half-written. */
import { test, shop, assert, eq, rid } from './lib.mjs';

const WRITES = ['submitSale', 'payCustomer', 'addInvoicePhone', 'setBrand', 'addPayment', 'restockReturn',
  'submitReturn', 'editInvoice', 'cancelInvoice', 'undoLast', 'addSupplierPayment', 'addPurchase', 'addSupplier',
  'setList', 'addExpense', 'addProduct', 'addProducts', 'editProduct', 'uploadPhoto', 'setOnlineStatus',
  'settleOnline', 'submitCount', 'growSheet', 'unlockUser', 'changePin'];

const NASTY = [
  null,
  [],
  'string not object',
  { reqId: '', lines: null },
  { code: { a: 1 }, qty: [1, 2], price: 'abc', paid: -1 },
  { code: "'; DROP TABLE invoices; --", name: '<script>alert(1)</script>', qty: 1e9 },
  { code: 'x'.repeat(5000), name: 'y'.repeat(5000), qty: 2.5 },
  { code: 'TS100', qty: NaN, price: Infinity, paid: -99999999, items: 'no' },
  { code: 'TS100', qty: '3', price: '12.345', discount: -5, percent: 200 },
  { date: '2026-13-45', from: 'not-a-date', to: '', period: 'سنة', preset: 'x'.repeat(200) },
];

const LEAK = /SQLITE|TypeError|undefined is not|Cannot read|node:|at Object|constraint failed|RangeError|NaN/i;

export default async function suiteQ() {
  await test('Q1', 'مدخلات غلط على كل عملية كتابة: مفيش 500 ولا تسريب نص إنجليزي', async () => {
    const s = await shop();
    const leaks = []; let calls = 0;
    for (const op of WRITES) {
      for (const bad of NASTY) {
        const r = await s.call(op, bad, 'owner');
        calls++;
        if (r.code === 'INTERNAL') leaks.push(`${op} رجّع INTERNAL: ${r.error}`);
        if (!r.ok && (!r.error || !r.code)) leaks.push(`${op} رجّع غلط من غير code/error`);
        if (r.error && LEAK.test(r.error)) leaks.push(`${op} سرّب: ${r.error}`);
      }
    }
    eq(leaks.slice(0, 6).join(' | '), '', 'تسريبات');
    const chk = await s.ok('integrityCheck', {}, 'owner');
    eq(chk.ok, true, 'سلامة البيانات بعد المدخلات الغلط: ' + JSON.stringify(chk.issues.slice(0, 3)));
    console.log('      نداءات: ' + calls + ' على ' + WRITES.length + ' عملية');
  });

  await test('Q2', 'أرقام على الحدود: صفر، سالب، كسور، وأكبر من المسموح', async () => {
    const s = await shop();
    const cases = [
      ['submitSale', { lines: [] }, 'سلة فاضية'],
      ['submitSale', { lines: [{ code: 'TS100', qty: 0 }] }, 'كمية صفر'],
      ['submitSale', { lines: [{ code: 'TS100', qty: -3 }] }, 'كمية سالبة'],
      ['submitSale', { lines: [{ code: 'TS100', qty: 1 }], paid: -500 }, 'مدفوع سالب'],
      ['submitSale', { lines: [{ code: 'TS100', qty: 1 }], discount: 999999 }, 'خصم أكبر من الفاتورة'],
      ['addProduct', { code: 'NEW1', model: 'حاجة', price: 0 }, 'سعر صفر'],
      ['addProduct', { code: 'NEW2', model: 'حاجة', price: -100 }, 'سعر سالب'],
      ['addProduct', { code: 'NEW3', model: 'حاجة', price: '12.345' }, 'سعر بكسر'],
      ['addExpense', { category: 'كهربا', amount: 0 }, 'مصروف صفر'],
      ['addExpense', { category: 'كهربا', amount: -50 }, 'مصروف سالب'],
      ['submitCount', { items: [{ code: 'TS100', counted: -1 }] }, 'جرد سالب'],
    ];
    const wrong = [];
    for (const [op, args, why] of cases) {
      const r = await s.call(op, args, 'owner');
      if (r.ok) wrong.push(`${op} قبلت ${why}`);
    }
    // السعر صفر: مسموح في المحل، الباقي لأ
    eq(wrong.join(' | '), 'addProduct قبلت سعر صفر', 'حالات قبلت غلط');
    eq((await s.ok('integrityCheck', {}, 'owner')).ok, true, 'السلامة');
  });

  await test('Q3', 'إعادة نفس الطلب بمحتوى مختلف: مابتنفذش تاني', async () => {
    const s = await shop();
    const id = rid('same');
    const a = await s.ok('submitSale', { reqId: id, channel: 'محل', payMethod: 'كاش', paid: '', lines: [{ code: 'TS100', qty: 1 }] });
    const b = await s.call('submitSale', { reqId: id, channel: 'محل', payMethod: 'كاش', paid: '', lines: [{ code: 'TS100', qty: 3 }] });
    assert(b.ok, 'إعادة نفس الطلب بترجع النتيجة القديمة');
    eq(b.data.invoice, a.invoice, 'نفس الفاتورة');
    eq(b.data.duplicate, true, 'معلمة كإعادة');
    eq((await s.db.prepare('SELECT COUNT(*) AS n FROM invoices').first()).n, 1);
    eq((await s.db.prepare("SELECT available FROM v_stock WHERE code='TS100'").first()).available, 19, 'الكمية اتخصمت مرة');
  });

  await test('Q4', 'معرّف طلب مستخدم لعملية تانية بيترفض', async () => {
    const s = await shop();
    const id = rid('cross');
    await s.ok('addExpense', { reqId: id, category: 'كهربا', amount: 1000, method: 'كاش' });
    const r = await s.call('submitSale', { reqId: id, channel: 'محل', payMethod: 'كاش', paid: '', lines: [{ code: 'TS100', qty: 1 }] });
    eq(r.code, 'DUPLICATE', 'نفس المعرّف لعملية تانية');
  });
}
