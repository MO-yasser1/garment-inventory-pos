/** Drives the built single-file Worker (dist/worker.js) exactly as Cloudflare would. */
import { openDb } from './d1.mjs';
import { seedDemo, PINS } from '../seed/demo.mjs';

const SCHEMA = new URL('../schema.sql', import.meta.url).pathname;
const worker = (await import('../dist/worker.js')).default;

const db = openDb({ schemaPath: SCHEMA });
await seedDemo(db, { pbkdf2Iter: 1000 });
const env = { DB: db };

const post = async (body) => {
  const r = await worker.fetch(new Request('https://shop.example.workers.dev/api', {
    method: 'POST', headers: { 'content-type': 'application/json', 'CF-Connecting-IP': '1.2.3.4' },
    body: JSON.stringify(body),
  }), env);
  return r.json();
};

const login = await post({ fn: 'login', args: { user: 'محمد', pin: PINS.owner } });
if (!login.ok) throw new Error('login: ' + login.error);
const token = login.data.token;

const sale = await post({ fn: 'submitSale', token, args: { reqId: 'bundle-1', channel: 'محل', payMethod: 'كاش', paid: '', lines: [{ code: 'TS100', qty: 2 }] } });
if (!sale.ok) throw new Error('sale: ' + sale.error);
if (sale.data.total !== 50000) throw new Error('total ' + sale.data.total);

const page = await worker.fetch(new Request('https://shop.example.workers.dev/'), env);
const html = await page.text();
if (!page.headers.get('content-type').includes('text/html')) throw new Error('content-type');
if (!html.includes('<html') && !html.includes('<!DOCTYPE')) throw new Error('not html');

const health = await (await worker.fetch(new Request('https://shop.example.workers.dev/health'), env)).json();
if (health.ok !== true) throw new Error('health');

const bad = await post({ fn: 'noSuchOp', token, args: {} });
if (bad.ok || bad.code !== 'FORBIDDEN' && bad.code !== 'UNKNOWN') {
  if (bad.ok) throw new Error('unknown op passed');
}

console.log(`bundle ok: login, sale total ${sale.data.total / 100} EGP, UI ${(html.length / 1024).toFixed(0)}KB, health ok, unknown op -> ${bad.code}`);
