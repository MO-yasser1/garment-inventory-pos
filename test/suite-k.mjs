/** (k) invalid input of every kind: nothing may crash, leak, or half-write. */
import { test, shop, assert, eq } from './lib.mjs';

const KNOWN = new Set(['VALIDATION', 'MONEY_INTEGER', 'FORBIDDEN', 'AUTH', 'DUPLICATE', 'STOCK', 'RETURN_QTY',
  'OVERPAY', 'BUSY', 'RATE_LIMIT', 'BAD_CREDENTIALS', 'MUSTCHANGE', 'LOCKED', 'INTERNAL', 'SETUP']);

function assertClean(r, label) {
  assert(!r.ok, `${label}: كان المفروض يترفض`);
  assert(typeof r.error === 'string' && r.error.length > 2, `${label}: مفيش رسالة`);
  assert(KNOWN.has(r.code), `${label}: كود غير معروف ${r.code}`);
  assert(r.code !== 'INTERNAL', `${label}: طلع خطأ داخلي بدل رسالة مفهومة (${r.error})`);
  assert(!/SQLITE|TypeError|undefined|null|Error:|at \w+ \(/.test(r.error), `${label}: الرسالة فيها أثر داخلي (${r.error})`);
}

export default async function suiteK() {
  await test('K1', 'بيع بمدخلات غلط من كل نوع: كلها تترفض برسالة عربية', async () => {
    const s = await shop();
    const base = { channel: 'محل', payMethod: 'كاش', paid: 25000, lines: [{ code: 'TS100', qty: 1 }] };
    const cases = [
      ['فاتورة فاضية', { ...base, lines: [] }],
      ['41 سطر', { ...base, lines: new Array(41).fill({ code: 'TS100', qty: 1 }) }],
      ['كمية صفر', { ...base, lines: [{ code: 'TS100', qty: 0 }] }],
      ['كمية سالبة', { ...base, lines: [{ code: 'TS100', qty: -2 }] }],
      ['كمية بكسر', { ...base, lines: [{ code: 'TS100', qty: 1.5 }] }],
      ['كمية نص', { ...base, lines: [{ code: 'TS100', qty: 'abc' }] }],
      ['كمية مليون', { ...base, lines: [{ code: 'TS100', qty: 1e9 }] }],
      ['سعر سالب', { ...base, lines: [{ code: 'TS100', qty: 1, price: -5 }] }],
      ['سعر بكسر', { ...base, lines: [{ code: 'TS100', qty: 1, price: 250.5 }] }],
      ['خصم أكبر من السطر', { ...base, lines: [{ code: 'TS100', qty: 1, discount: 999999 }] }],
      ['كود مش موجود', { ...base, lines: [{ code: 'ZZZ', qty: 1 }] }],
      ['قناة غلط', { ...base, channel: 'تليفون' }],
      ['طريقة دفع غلط', { ...base, payMethod: 'شيك' }],
      ['مدفوع أكبر من الإجمالي', { ...base, paid: 999999 }],
      ['مدفوع نص', { ...base, paid: 'كله' }],
      ['مدفوع بكسر', { ...base, paid: 100.5 }],
      ['آجل بدون اسم', { ...base, paid: 0 }],
      ['آجل بتليفون ناقص', { ...base, paid: 0, customerName: 'سمير', phone: '123' }],
      ['أونلاين بدون عنوان', { ...base, online: { company: 'أرامكس' }, customerName: 'أ', phone: '01000000000' }],
      ['أونلاين بشركة غلط', { ...base, online: { company: 'مش موجودة', address: 'ش', fee: 0, custShip: 0 }, customerName: 'أ', phone: '01000000000' }],
      ['اسم 500 حرف', { ...base, paid: 0, customerName: 'ا'.repeat(500) }],
    ];
    for (const [label, args] of cases) {
      const r = await s.call('submitSale', args, 'owner');
      assertClean(r, label);
    }
    const n = await s.db.prepare('SELECT COUNT(*) AS n FROM invoices').first();
    eq(n.n, 0, 'مفيش فاتورة اتكتبت من أي مدخل غلط');
  });

  await test('K2', 'مدخلات خبيثة: SQL injection وXSS وnull bytes', async () => {
    const s = await shop();
    const evil = [
      "'; DROP TABLE products; --",
      "<script>alert(1)</script>",
      "' OR '1'='1",
      'ا\u0000ب',
      '=HYPERLINK("http://x")',
      '+1+1',
      '@SUM(A1)',
    ];
    for (const v of evil) {
      const r = await s.call('addProduct', { code: 'X' + Math.random().toString(36).slice(2, 6), model: v, price: 1000, cost: 500 });
      if (r.ok) {
        const row = await s.db.prepare('SELECT model FROM products WHERE code = ?').bind(r.data.code).first();
        assert(!String(row.model).startsWith('='), 'الاسم اتحول لمعادلة');
      } else {
        assertClean(r, 'اسم خبيث: ' + v.slice(0, 20));
      }
    }
    const tables = await s.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='products'").first();
    assert(tables, 'الجدول لسه موجود');
    const cnt = await s.db.prepare('SELECT COUNT(*) AS n FROM products').first();
    assert(cnt.n >= 5, 'الأصناف الأصلية لسه موجودة');
  });

  await test('K3', 'reqId ناقص/غلط/طويل', async () => {
    const s = await shop();
    const sale = { channel: 'محل', payMethod: 'كاش', paid: 25000, lines: [{ code: 'TS100', qty: 1 }] };
    assertClean(await s.call('submitSale', { ...sale, reqId: '' }), 'reqId فاضي');
    assertClean(await s.call('submitSale', { ...sale, reqId: 'short' }), 'reqId قصير');
    assertClean(await s.call('submitSale', { ...sale, reqId: 'x'.repeat(200) }), 'reqId طويل');
    assertClean(await s.call('submitSale', { ...sale, reqId: 'has space here!' }), 'reqId برموز');
    const ok = await s.call('submitSale', { ...sale, reqId: 'good-req-0001' });
    assert(ok.ok, ok.error);
    const replayOther = await s.call('addExpense', { reqId: 'good-req-0001', category: 'كهربا', amount: 100, method: 'كاش' });
    assertClean(replayOther, 'نفس المعرّف لعملية تانية');
  });

  await test('K4', 'بقية العمليات بمدخلات غلط', async () => {
    const s = await shop();
    const bad = [
      ['addProduct', { code: '', model: 'x', price: 1, cost: 1 }],
      ['addProduct', { code: '=A1', model: 'x', price: 1, cost: 1 }],
      ['addProduct', { code: 'OK1', model: '', price: 1, cost: 1 }],
      ['addProduct', { code: 'OK2', model: 'x', price: -1, cost: 1 }],
      ['addProduct', { code: 'OK3', model: 'x', price: 1, cost: -1 }],
      ['addProducts', { items: [] }],
      ['addProducts', { items: new Array(201).fill({ code: 'A', model: 'x', price: 1, cost: 1 }) }],
      ['editProduct', { code: 'NOPE', model: 'x', price: 1, cost: 1 }],
      ['submitCount', { reason: 'سبب غلط', items: [{ code: 'TS100', counted: 1 }] }],
      ['submitCount', { reason: 'فرق جرد', items: [{ code: 'TS100', counted: -1 }] }],
      ['submitCount', { reason: 'فرق جرد', items: [{ code: 'TS100', counted: 1.5 }] }],
      ['submitCount', { reason: 'فرق جرد', items: [{ code: 'NOPE', counted: 1 }] }],
      ['submitReturn', { invoice: 999, type: 'استرجاع فلوس', reason: 'مقاس غلط', items: [{ code: 'TS100', qty: 1 }] }],
      ['submitReturn', { invoice: 1, type: 'غلط', reason: 'مقاس غلط', items: [{ code: 'TS100', qty: 1 }] }],
      ['lookupInvoice', { invoice: 'abc' }],
      ['lookupInvoice', { invoice: 99999 }],
      ['findInvoices', { query: '' }],
      ['getDeadStock', { days: 1 }],
      ['getDeadStock', { days: 4000 }],
      ['getDashboard', { from: '2026-12-10', to: '2026-12-01' }],
      ['getDashboard', { from: 'مش تاريخ', to: '2026-12-01' }],
      ['setList', { key: 'nope', items: [] }],
      ['setBrand', { color: 'red', logo: '' }],
      ['addExpense', { category: 'نوع غلط', amount: 100, method: 'كاش' }],
      ['addExpense', { category: 'كهربا', amount: 0, method: 'كاش' }],
      ['addPurchase', { code: 'NOPE', qty: 1, cost: 100, payMode: 'all' }],
      ['addPurchase', { code: 'TS100', qty: 0, cost: 100, payMode: 'all' }],
      ['addPurchase', { code: 'TS100', qty: 1, cost: 100, payMode: 'credit' }],
      ['addSupplierPayment', { supplier: 'مش موجود', amount: 100, method: 'كاش' }],
      ['addPayment', { invoice: 999, amount: 100, method: 'كاش' }],
      ['payCustomer', { key: 'nope', amount: 100, method: 'كاش' }],
      ['setOnlineStatus', { row: 999, status: 'اتشحن' }],
      ['settleOnline', { items: [] }],
      ['restockReturn', { invoice: 1, code: 'TS100', decision: 'nope' }],
      ['addInvoicePhone', { invoice: 1, phone: '123' }],
      ['unlockUser', { user: 'مش موجود' }],
      ['uploadPhoto', { code: 'TS100', data: 'not base64!!!' }],
    ];
    for (const [fn, args] of bad) {
      const r = await s.call(fn, args, 'owner');
      assertClean(r, `${fn} ${JSON.stringify(args).slice(0, 60)}`);
    }
  });

  await test('K5', 'مبالغ ضخمة وأرقام عربية', async () => {
    const s = await shop();
    assertClean(await s.call('submitSale', { channel: 'محل', payMethod: 'كاش', paid: 1e12, lines: [{ code: 'TS100', qty: 1, price: 1e12 }] }), 'مبلغ 1e12');
    // أرقام عربية في الكمية والسعر لازم تتحول لرقم
    const ar = await s.call('submitSale', { channel: 'محل', payMethod: 'كاش', paid: '٢٥٠٠٠', lines: [{ code: 'TS100', qty: '١' }] });
    assert(ar.ok, 'الأرقام العربية لازم تشتغل: ' + ar.error);
    eq(ar.data.total, 25000);
    const arPhone = await s.call('submitSale', {
      channel: 'محل', payMethod: 'كاش', paid: 0, customerName: 'عربي', phone: '٠١٠٩٨٧٦٥٤٣٢',
      lines: [{ code: 'TS101', qty: 1 }],
    });
    assert(arPhone.ok, arPhone.error);
    eq(arPhone.data.phone, '01098765432', 'التليفون بالأرقام العربية اتحول صح');
  });
}
