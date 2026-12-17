/** (g) the actual Worker entry point, not just the app object. */
import { test, assert, eq } from './lib.mjs';
import { openDb } from './d1.mjs';
import { seedDemo } from '../seed/demo.mjs';
import worker from '../src/worker.js';

const SCHEMA = new URL('../schema.sql', import.meta.url).pathname;

export default async function suiteG() {
  const db = openDb({ schemaPath: SCHEMA });
  await seedDemo(db);
  const env = { DB: db, ALLOW_ORIGIN: 'https://shop.example' };
  const call = async (path, init = {}) => {
    const req = new Request('https://shop.example' + path, init);
    return worker.fetch(req, env);
  };

  await test('G1', 'نقطة الدخول: /api بترجع نفس الغلاف، و/health و/photo موجودين', async () => {
    const health = await call('/health');
    eq(health.status, 200);
    eq((await health.json()).ok, true);

    const pre = await call('/api', { method: 'OPTIONS' });
    eq(pre.status, 204);
    eq(pre.headers.get('access-control-allow-origin'), 'https://shop.example');

    const bad = await call('/api', { method: 'POST', body: '{oops' });
    eq(bad.status, 400);
    eq((await bad.json()).code, 'BAD_JSON');

    const get = await call('/api', { method: 'GET' });
    eq(get.status, 405);

    const login = await call('/api', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ fn: 'login', args: { user: 'محمد', pin: '246810' } }),
    });
    const lj = await login.json();
    assert(lj.ok, JSON.stringify(lj));
    const token = lj.data.token;

    const boot = await call('/api', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ fn: 'bootstrap', token, args: {} }),
    });
    const bj = await boot.json();
    assert(bj.ok, JSON.stringify(bj));
    eq(bj.data.api.money, 'piasters');

    const noToken = await call('/api', {
      method: 'POST',
      body: JSON.stringify({ fn: 'bootstrap', args: {} }),
    });
    const nj = await noToken.json();
    assert(!nj.ok && nj.code === 'AUTH', 'من غير توكن');

    const photo = await call('/photo/TS100');
    eq(photo.status, 404, 'مفيش صورة للصنف ده لسه');
  });

  await test('G2', 'شكل الرد للواجهة: KPI بنوعه، api.money، القوايم موجودة، وغلاف الخطأ ثابت', async () => {
    const login = await (await call('/api', {
      method: 'POST', body: JSON.stringify({ fn: 'login', args: { user: 'محمد', pin: '246810' } }),
    })).json();
    const token = login.data.token;
    const boot = await (await call('/api', { method: 'POST', body: JSON.stringify({ fn: 'bootstrap', token, args: {} }) })).json();
    eq(boot.data.api.money, 'piasters', 'الواجهة بترفض الدخول من غيره');
    eq(boot.data.api.version, 5);
    assert(Array.isArray(boot.data.lists.returnTypes), 'returnTypes مصفوفة دايمًا');
    assert(boot.data.lists.returnTypes.length >= 2, 'وفيها استرجاع فلوس واستبدال');

    const dash = await (await call('/api', {
      method: 'POST', body: JSON.stringify({ fn: 'getDashboard', token, args: { preset: 'today' } }),
    })).json();
    assert(dash.ok, dash.error);
    for (const k of dash.data.kpis) {
      assert(['money', 'count'].includes(k.kind), 'كل مؤشر ليه kind: ' + JSON.stringify(k));
      assert(Number.isInteger(k.value), 'القيمة عدد صحيح: ' + JSON.stringify(k));
    }
    const count = dash.data.kpis.find((k) => k.label === 'عدد الفواتير');
    eq(count.kind, 'count', 'العدد مش فلوس');
    const money = dash.data.kpis.find((k) => k.label === 'إجمالي المبيعات');
    eq(money.kind, 'money');

    const bad = await (await call('/api', {
      method: 'POST', body: JSON.stringify({ fn: 'submitSale', token, args: { reqId: 'bad-0001', channel: 'محل', payMethod: 'كاش', paid: 1, lines: [{ code: 'NOPE', qty: 1 }] } }),
    })).json();
    eq(bad.ok, false);
    eq(typeof bad.error, 'string');
    eq(typeof bad.code, 'string');
    assert(!('data' in bad), 'مفيش data في الخطأ');
    const keys = Object.keys(bad).sort().join(',');
    eq(keys, 'code,error,ok', 'الغلاف ثابت: ' + keys);
  });
}
