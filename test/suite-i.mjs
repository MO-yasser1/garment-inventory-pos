/** (i) every remaining operation the client calls, at least once, on the real path. */
import { test, shop, assert, eq } from './lib.mjs';

export default async function suiteI() {
  await test('I1', 'العمليات الباقية كلها بترد بالشكل اللي الواجهة مستنياه', async () => {
    const s = await shop();

    // --- lists & brand (owner only) ---
    const lst = await s.ok('setList', { key: 'reasons', items: ['مقاس غلط', 'عيب', 'غيّر رأيه', 'متأخر'] });
    eq(lst.items.length, 4);
    const boot1 = await s.ok('bootstrap', {});
    assert(boot1.lists.reasons.includes('متأخر'), 'القايمة اتحدثت');
    const brand = await s.ok('setBrand', { color: '#1F3A5F', logo: '' });
    eq(brand.color, '#1F3A5F');
    const badBrand = await s.call('setBrand', { color: 'أزرق' });
    assert(!badBrand.ok, 'لون غلط يترفض');

    // --- bulk add ---
    const bulk = await s.ok('addProducts', {
      items: [
        { code: 'BK1', model: 'كاب', color: 'أسود', size: 'M', cost: 5000, price: 12000, opening: 5 },
        { code: 'BK2', model: 'كاب', color: 'أبيض', size: 'M', cost: 5000, price: 12000, opening: 5 },
      ],
    });
    eq(bulk.count, 2);
    const dupBulk = await s.call('addProducts', { items: [{ code: 'BK1', model: 'مكرر', cost: 100, price: 100 }] });
    assert(!dupBulk.ok && /مكرر/.test(dupBulk.error), dupBulk.error);

    // --- edit product ---
    const ed = await s.ok('editProduct', { code: 'BK1', model: 'كاب قطن', cost: 6000, price: 15000, threshold: 2 });
    eq(ed.ok, true);
    const inv1 = await s.ok('listInventory', {});
    const bk1 = inv1.items.find((x) => x.code === 'BK1');
    eq(bk1.price, 15000);
    eq(bk1.threshold, 2);

    // --- search ---
    const found = await s.ok('searchProducts', { query: 'كاب' });
    eq(found.items.length, 2);

    // --- photo ---
    const jpeg = '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==';
    const ph = await s.ok('uploadPhoto', { code: 'BK1', data: jpeg });
    assert(/^\/photo\/BK1\?v=/.test(ph.photo), ph.photo);
    const notJpeg = await s.call('uploadPhoto', { code: 'BK1', data: 'aGVsbG8=' });
    assert(!notJpeg.ok && /JPEG/.test(notJpeg.error), notJpeg.error);

    // --- dead stock ---
    const dead = await s.ok('getDeadStock', { days: 30 }, 'manager');
    assert(dead.items.length >= 2, 'أصناف ليها رصيد ومتباعتش');
    assert(dead.valueCost === undefined, 'المدير مابيشوفش التكلفة');
    const deadOwner = await s.ok('getDeadStock', { days: 30 });
    assert(typeof deadOwner.valueCost === 'number', 'المالك بيشوف القيمة');

    // --- customer match + phone attach ---
    const sale = await s.ok('submitSale', {
      channel: 'محل', payMethod: 'كاش', paid: 0, customerName: 'كريم', lines: [{ code: 'BK1', qty: 1 }],
    }, 'cashier');
    const match = await s.ok('matchCustomer', { name: 'كريم' });
    eq(match.matches.length, 1);
    eq(match.matches[0].phone, '', 'من غير تليفون');
    assert(/كريم \(2\)/.test(match.suggest), match.suggest);
    const ph2 = await s.ok('addInvoicePhone', { invoice: sale.invoice, phone: '01555666777' });
    eq(ph2.rows, 1);
    const match2 = await s.ok('matchCustomer', { name: 'كريم' });
    eq(match2.matches[0].hasPhone, true);
    const dupPhone = await s.call('addInvoicePhone', { invoice: sale.invoice, phone: '01555666777' });
    assert(!dupPhone.ok && /بالفعل/.test(dupPhone.error), dupPhone.error);

    // --- cashier return to stock -> manager approves ---
    await s.db.prepare('UPDATE settings SET cashier_return = 1 WHERE store_id = 1').run();
    const ret = await s.ok('submitReturn', {
      invoice: sale.invoice, type: 'استرجاع فلوس', reason: 'عيب',
      items: [{ code: 'BK1', qty: 1, toStock: true }], refundMethod: 'كاش',
    }, 'cashier');
    eq(ret.pendingRestock, 1, 'مستنية اعتماد المدير');
    const pending = await s.ok('listPendingReturns', {}, 'manager');
    eq(pending.items.length, 1);
    eq(pending.items[0].code, 'BK1');
    const before = (await s.db.prepare("SELECT available FROM v_stock WHERE code='BK1'").first()).available;
    const decision = await s.ok('restockReturn', { invoice: sale.invoice, code: 'BK1', decision: 'restock' }, 'manager');
    eq(decision.qty, 1);
    const after = (await s.db.prepare("SELECT available FROM v_stock WHERE code='BK1'").first()).available;
    eq(after, before + 1, 'القطعة رجعت للمخزون بعد الاعتماد');

    // --- supplier add + list shape ---
    const sup = await s.ok('addSupplier', { name: 'مورد تاني', phone: '01000000001' }, 'manager');
    eq(sup.name, 'مورد تاني');
    const supList = await s.ok('listSuppliers', {});
    assert(supList.items.some((x) => x.name === 'مورد تاني'), 'المورد ظهر');
    eq(supList.total, 0);

    // --- findInvoices by number / name / phone ---
    const byNum = await s.ok('findInvoices', { query: String(sale.invoice) });
    eq(byNum.items.length, 1);
    eq(byNum.items[0].name, 'كريم');
    const byName = await s.ok('findInvoices', { query: 'كريم' });
    eq(byName.items.length, 1);
    const byPhone = await s.ok('findInvoices', { query: '0155566' });
    eq(byPhone.items.length, 1);

    // --- unlockUser ---
    for (let i = 0; i < 6; i++) await s.call('login', { user: 'أحمد', pin: '000000' }, null, '8.8.8.8');
    const locked = await s.call('login', { user: 'أحمد', pin: '246813' }, null, '8.8.8.8');
    eq(locked.code, 'RATE_LIMIT');
    const unlocked = await s.ok('unlockUser', { user: 'أحمد' });
    eq(unlocked.ok, true);
    const back = await s.call('login', { user: 'أحمد', pin: '246813' }, null, '8.8.8.8');
    assert(back.ok, 'بعد فك القفل بيدخل: ' + back.error);
  });
}
