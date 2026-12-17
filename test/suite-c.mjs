/** (c) security: PINs, lockout, sessions, error surface, roles. */
import { test, shop, assert, eq } from './lib.mjs';

export default async function suiteC() {
  await test('C1', 'الأكواد السرية PBKDF2 بملح لكل مستخدم، ومفيش نص صريح', async () => {
    const s = await shop();
    const u = await s.db.prepare("SELECT pin_hash, pin_salt, pin_iter FROM users WHERE name_key = 'محمد'").first();
    assert(/^pbkdf2\$1000\$/.test(u.pin_hash), 'الصيغة: ' + u.pin_hash.slice(0, 20));
    assert(u.pin_salt && u.pin_salt.length >= 16, 'ملح لكل مستخدم');
    const all = await s.db.prepare('SELECT * FROM users').all();
    for (const row of all.results) {
      const dump = JSON.stringify(row);
      assert(!dump.includes('246810') && !dump.includes('135792') && !dump.includes('246813'), 'مفيش كود صريح في الصف');
    }
    const bad = await s.call('login', { user: 'محمد', pin: '246811' }, null);
    assert(!bad.ok && /غلط/.test(bad.error), 'كود غلط بيترفض');
  });

  await test('C2', 'قاعدة واحدة للكود: من 6 لـ 12 رقم', async () => {
    const s = await shop();
    for (const badPin of ['1234', '12345', '1234567890123']) {
      const r = await s.call('changePin', { oldPin: '246810', newPin: badPin });
      assert(!r.ok, `كود ${badPin} لازم يترفض`);
      assert(/6 لـ 12/.test(r.error), r.error);
    }
    const ok = await s.call('changePin', { oldPin: '246810', newPin: '482615' });
    assert(ok.ok, ok.error);
    const login = await s.call('login', { user: 'محمد', pin: '482615' }, null);
    assert(login.ok, 'الدخول بالكود الجديد');
  });

  await test('C3', 'القفل لكل (مستخدم + شبكة): الشبكة الغريبة بتقفل نفسها بس', async () => {
    const s = await shop();
    for (let i = 0; i < 6; i++) {
      const r = await s.call('login', { user: 'أحمد', pin: '999999' }, null, '5.5.5.5');
      assert(!r.ok, 'محاولة غلط');
    }
    const blocked = await s.call('login', { user: 'أحمد', pin: '246813' }, null, '5.5.5.5');
    assert(!blocked.ok, 'الشبكة الغريبة مقفولة');
    eq(blocked.code, 'RATE_LIMIT');
    const fine = await s.call('login', { user: 'أحمد', pin: '246813' }, null, '7.7.7.7');
    assert(fine.ok, 'الكاشير بيدخل من تليفونه في نفس اللحظة: ' + fine.error);
  });

  await test('C4', 'تغيير الكود بيقطع كل الجلسات التانية', async () => {
    const s = await shop();
    const other = await s.call('login', { user: 'محمد', pin: '246810' }, null, '9.9.9.9');
    assert(other.ok);
    const otherToken = other.data.token;
    await s.ok('changePin', { oldPin: '246810', newPin: '482615' });
    const after = await s.app.api('bootstrap', otherToken, {});
    assert(!after.ok, 'الجلسة التانية لازم تقع');
    eq(after.code, 'AUTH');
  });

  await test('C5', 'نص الاستثناء الداخلي مابيوصلش للعميل', async () => {
    const s = await shop();
    const original = s.app.table.getSummary.fn;
    s.app.table.getSummary.fn = () => { throw new Error('SQLITE_ERROR: no such column: secret_salary'); };
    const r = await s.call('getSummary', {}, 'manager');
    s.app.table.getSummary.fn = original;
    assert(!r.ok, 'لازم يفشل');
    eq(r.code, 'INTERNAL');
    assert(!/SQLITE|secret_salary|column/.test(r.error), 'مفيش تسريب: ' + r.error);
    const logged = await s.db.prepare("SELECT COUNT(*) AS n FROM op_log WHERE action = 'خطأ داخلي'").first();
    eq(logged.n, 1, 'الخطأ اتسجل للمالك بدل ما يتبعت للعميل');
  });

  await test('C6', 'غلطة في الدور مابتخليش المالك كاشير', async () => {
    const s = await shop();
    let rejected = false;
    try {
      await s.db.prepare("INSERT INTO users (store_id, name, name_key, role, active) VALUES (1,'تست','تست','صاحب المحل',1)").run();
    } catch (e) { rejected = /CHECK/.test(e.message); }
    assert(rejected, 'القاعدة بترفض دور مش معروف');
    const r = await s.call('listSuppliers', {}, 'cashier');
    assert(!r.ok && r.code === 'FORBIDDEN', 'الكاشير ممنوع');
  });

  await test('C7', 'اسم مش موجود بيدفع نفس التكلفة وبيتحسب في الحد', async () => {
    const s = await shop({ iter: 20000 });
    const a = await s.call('login', { user: 'محمد', pin: '000000' }, null, '3.3.3.3');
    const b = await s.call('login', { user: 'مش موجود خالص', pin: '000000' }, null, '3.3.3.3');
    eq(a.error, b.error, 'نفس الرسالة بالحرف، مفيش فرق');
    // محاولات الاسم الغريب بتستهلك نفس ميزانية الشبكة
    for (let i = 0; i < 5; i++) await s.call('login', { user: 'مش موجود خالص', pin: '000000' }, null, '3.3.3.3');
    const throttled = await s.call('login', { user: 'مش موجود خالص', pin: '000000' }, null, '3.3.3.3');
    eq(throttled.code, 'RATE_LIMIT', 'الشبكة بتتقفل بعد المحاولات الغلط مهما كان الاسم');
  });

  await test('C8', 'الجلسة بتقع بعد عدم النشاط', async () => {
    const s = await shop();
    await s.ok('bootstrap', {});
    s.advance(31 * 60000);
    const r = await s.call('bootstrap', {});
    assert(!r.ok && r.code === 'AUTH', 'قفل تلقائي بعد 30 دقيقة');
    assert(/عدم النشاط/.test(r.error), r.error);
  });
}
