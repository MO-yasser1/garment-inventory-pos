/**
 * A full shop day, end to end, with every number added up by hand in this file
 * and compared to what the screens and the reports say, to the piaster.
 */
import { test, shop, assert, eq } from './lib.mjs';

const P = (n) => n; // amounts are already piasters

export default async function suiteE() {
  await test('E1', 'يوم كامل في المحل: من فتح اليوم لقفل الدرج', async () => {
    const s = await shop();
    const opening = 300000; // 3,000.00 ج في الدرج أول اليوم

    // 1) بيع كاش
    const t1 = await s.ok('submitSale', { channel: 'محل', payMethod: 'كاش', paid: P(50000), lines: [{ code: 'TS100', qty: 2 }] }, 'cashier');
    eq(t1.total, 50000);

    // 2) بيع آجل بمقدم (هيتلغي بعدين)
    const t2 = await s.ok('submitSale', {
      channel: 'محل', payMethod: 'كاش', paid: P(20000), customerName: 'سمير', phone: '01098765432',
      lines: [{ code: 'PN200', qty: 1 }],
    }, 'cashier');
    eq(t2.total, 55000);
    eq(t2.remaining, 35000);

    // 3) بيع بخصم من المدير
    const t3 = await s.ok('submitSale', { channel: 'محل', payMethod: 'كاش', paid: P(100000), lines: [{ code: 'JK300', qty: 1, discount: P(10000) }] }, 'manager');
    eq(t3.total, 100000);

    // 4) مرتجع نقدي على فاتورة 1
    const t4 = await s.ok('submitReturn', {
      invoice: t1.invoice, type: 'استرجاع فلوس', reason: 'مقاس غلط',
      items: [{ code: 'TS100', qty: 1, toStock: true }], refundMethod: 'كاش',
    }, 'manager');
    eq(t4.value, 25000);
    eq(t4.refund, 25000);

    // 5) استبدال على فاتورة 3: رجّع جاكيت وخد تيشيرت
    const t5 = await s.ok('submitReturn', {
      invoice: t3.invoice, type: 'استبدال', reason: 'غيّر رأيه',
      items: [{ code: 'JK300', qty: 1, toStock: true }],
      newLines: [{ code: 'TS101', qty: 1 }],
    }, 'manager');
    eq(t5.value, 100000);
    eq(t5.exchange.total, 25000);
    eq(t5.refund, 75000);

    // 6) إلغاء فاتورة 2 (مدير، نفس اليوم)
    const t6 = await s.ok('cancelInvoice', { invoice: t2.invoice, reason: 'العميل غيّر رأيه' }, 'manager');
    eq(t6.refund, 20000, 'المقدم رجع للعميل');

    // 7) بيع آجل جديد + دفعة على الحساب
    const t7 = await s.ok('submitSale', {
      channel: 'محل', payMethod: 'كاش', paid: P(5000), customerName: 'هند', phone: '01011112222',
      lines: [{ code: 'TS102', qty: 1 }],
    }, 'cashier');
    eq(t7.remaining, 20000);
    const debtors = await s.ok('listDebtors', {}, 'manager');
    const group = debtors.customers.find((c) => c.name === 'هند');
    const t8 = await s.ok('payCustomer', { key: group.key, amount: P(15000), method: 'كاش' }, 'manager');
    eq(t8.remaining, 5000);

    // 8) شراء بضاعة من مورد جديد + دفعة للمورد
    const t9 = await s.ok('addPurchase', {
      code: 'PN200', qty: 5, cost: P(30000), supplier: 'مورد النور', payMode: 'part', paidNow: P(100000), method: 'كاش',
    }, 'manager');
    eq(t9.total, 150000);
    const t10 = await s.ok('addSupplierPayment', { supplier: 'مورد النور', amount: P(50000), method: 'كاش' });

    // 9) جرد
    const t11 = await s.ok('submitCount', { reason: 'فرق جرد', items: [{ code: 'JK300', counted: 1 }] }, 'manager');
    eq(t11.count, 1);
    eq(t11.changes[0].diff, -2);

    // 10) مصروف
    await s.ok('addExpense', { category: 'كهربا', amount: P(5000), method: 'كاش' });

    // ---------------- الحساب اليدوي ----------------
    // كل حركة نقدية بالترتيب: الافتتاحي، بيع كاش، مقدم الآجل، بيع بخصم،
    // مرتجع نقدي، فرق استبدال راجع للعميل، رد المقدم عند الإلغاء، دفعة عميل،
    // شراء مدفوع، دفعة مورد، مصروف.
    const drawerByHand = opening
      + 50000      // فاتورة 1 كاش
      + 20000      // مقدم فاتورة 2 (اللي اتلغت)
      + 100000     // فاتورة 3 كاش
      - 25000      // مرتجع فاتورة 1
      - 75000      // فرق الاستبدال (رجّع جاكيت 100,000 وخد تيشيرت 25,000)
      - 20000      // رد المقدم لما اتلغت فاتورة 2
      + 5000       // مقدم فاتورة هند
      + 15000      // دفعة هند على الحساب
      - 100000     // شراء بضاعة مدفوع
      - 50000      // دفعة المورد
      - 5000;      // مصروف كهربا
    const revenueByHand = t1.total + t2.total + t3.total + t5.exchange.total + t7.total - t2.total;
    const returnsByHand = t4.value + t5.value;
    const debtByHand = t7.remaining - 15000;

    const close = await s.ok('getCashClose', { opening });
    eq(close.expected, drawerByHand, 'الدرج المتوقع = الحساب اليدوي');
    eq(close.cashSales, 150000, 'مبيعات كاش (50,000 + 100,000 + 0 فرق الاستبدال)');
    eq(close.cashPayments, 20000, 'دفعات العملاء: 5,000 مقدم + 15,000 دفعة + (20,000 مقدم اتلغى واترد) = 20,000');
    eq(close.cashRefunds, 100000, 'مردود نقدي: 25,000 + 75,000');
    eq(close.cashExpenses, 5000);
    eq(close.supplierCash, 150000, '100,000 شراء + 50,000 دفعة مورد');
    eq(close.invoiceCount, 4, 'فواتير اليوم المفتوحة');

    const dash = await s.ok('getDashboard', { preset: 'today' });
    const kpi = (label) => dash.kpis.find((k) => k.label === label).value;
    eq(kpi('إجمالي المبيعات'), revenueByHand, 'التقرير = مجموع الفواتير اللي اتسجلت');
    eq(kpi('عدد الفواتير'), 4);
    eq(kpi('المرتجعات'), returnsByHand);
    eq(kpi('المصروفات'), 5000);
    eq(kpi('إجمالي ديون العملاء'), debtByHand, 'الدين = المتبقي على هند');
    eq(kpi('مبيعات كاش'), 150000);
    eq(kpi('مبيعات آجل'), 25000, 'فاتورة هند بالكامل (نقدي المقدم + الباقي)');

    const sum = await s.ok('getSummary', {}, 'manager');
    eq(sum.total, revenueByHand, 'ملخص اليوم = لوحة التقارير');
    eq(sum.invoices, 4);
    eq(sum.returnsCount, 2);

    // ---------------- المخزون ----------------
    const inv = await s.ok('listInventory', {});
    const avail = (code) => inv.items.find((i) => i.code === code).avail;
    eq(avail('TS100'), 19, '20 - 2 + 1');
    eq(avail('PN200'), 13, '8 - 1 + 1 (الفاتورة الملغاة رجعت) + 5 شراء');
    eq(avail('JK300'), 1, '3 - 1 + 1 - 2 جرد');
    eq(avail('TS102'), 9);
    eq(avail('TS101'), 14, 'البديل في الاستبدال خرج');

    // ---------------- الفواتير ----------------
    const cancelled = await s.ok('lookupInvoice', { invoice: t2.invoice });
    eq(cancelled.state, 'ملغاة');
    eq(cancelled.total, 0, 'الفاتورة الملغاة صافيها صفر');
    eq(cancelled.debt.remaining, 0, 'مفيش دين عليها');

    const check = await s.ok('integrityCheck', {});
    eq(check.ok, true, 'فحص التكامل: ' + JSON.stringify(check.issues));
  });
}
