/** (p) a real catalogue: 1,200 products and the screens that have to carry it. */
import { test, shop, assert, eq } from './lib.mjs';

const N = 1200;

export default async function suiteP() {
  await test('P1', 'كتالوج 1,200 صنف: إدخال، بحث، جرد، ووقت الاستجابة', async () => {
    const s = await shop();
    const t0 = Date.now();
    for (let i = 0; i < N; i += 200) {
      const rows = [];
      for (let j = i; j < Math.min(i + 200, N); j++) {
        rows.push({ code: 'SK' + String(j).padStart(4, '0'), model: 'صنف تجربة ' + j, price: 10 + (j % 90), cost: 7 + (j % 50), opening: j % 7 });
      }
      const r = await s.ok('addProducts', { items: rows }, 'owner');
      eq(r.count, rows.length, 'إضافة دفعة');
    }
    const tAdd = Date.now() - t0;
    eq((await s.db.prepare('SELECT COUNT(*) AS n FROM products').first()).n, 5 + N, 'إجمالي الأصناف');

    const t1 = Date.now();
    const boot = await s.ok('bootstrap', {}, 'owner');
    const tBoot = Date.now() - t1;
    const bootBytes = JSON.stringify(boot).length;
    assert(bootBytes < 3_000_000, 'حجم bootstrap: ' + bootBytes);

    const t2 = Date.now();
    const byCode = await s.ok('searchProducts', { query: 'SK0999' }, 'owner');
    const tSearch = Date.now() - t2;
    const hits = byCode.rows || byCode.items || byCode.products || [];
    eq(hits.length >= 1 && hits[0].code, 'SK0999', 'بحث بالكود');
    const byName = await s.ok('searchProducts', { query: 'صنف تجربة 1111' }, 'owner');
    assert((byName.rows || byName.items || byName.products || []).length >= 1, 'بحث بالاسم');

    const inv = await s.ok('listInventory', {}, 'owner');
    const invRows = inv.rows || inv.items || [];
    eq(new Set(invRows.map((r) => r.code)).size, invRows.length, 'مفيش تكرار في الجرد');

    console.log(`      إدخال ${N}: ${tAdd}ms · bootstrap ${(bootBytes / 1024).toFixed(0)}KB في ${tBoot}ms · بحث ${tSearch}ms · جرد ${invRows.length} صف`);
  });

  await test('P2', 'بيع وسط الكتالوج الكبير: الأسعار والكميات بتتطابق', async () => {
    const s = await shop();
    const rows = [];
    for (let j = 0; j < N; j++) rows.push({ code: 'Z' + j, model: 'حاجة ' + j, price: 1200 + (j % 40) * 100, cost: 300, opening: 3 });
    for (let i = 0; i < N; i += 200) await s.ok('addProducts', { items: rows.slice(i, i + 200) }, 'owner');
    const r = await s.ok('submitSale', {
      channel: 'محل', payMethod: 'كاش', paid: 17200,
      lines: [{ code: 'Z7', qty: 1 }, { code: 'Z999', qty: 2 }, { code: 'Z1199', qty: 1 }],
    });
    // 1200+700=1900 · 1200+3900=5100 ×2 · 5100  (كله بالقروش)
    eq(r.total, 1900 + 10200 + 5100, 'الإجمالي');
    const left = await s.db.prepare("SELECT code, available FROM v_stock WHERE code IN ('Z7','Z999','Z1199')").all();
    const m = Object.fromEntries(left.results.map((x) => [x.code, x.available]));
    eq(JSON.stringify([m.Z7, m.Z999, m.Z1199]), JSON.stringify([2, 1, 2]), 'الكميات بعد البيع');
  });
}
