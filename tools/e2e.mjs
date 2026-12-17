#!/usr/bin/env node
/**
 * Runs the real UI in a real browser against the real Worker and a real SQLite
 * database, and reports what happened on screen.
 *
 *   node tools/e2e.mjs --driver test/e2e/shop-day.js [--port 8799]
 *
 * public/index.html is served with one extra <script> that loads the driver.
 * The driver clicks the real buttons, waits for the real network calls, and
 * writes its results into <pre id="e2e-result">. Chrome runs headless, the DOM
 * is dumped, and the JSON is read back out.
 */
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const PORT = Number(arg('port', 8799));
const DRIVER = arg('driver', 'test/e2e/shop-day.js');
const DB = arg('db', '/tmp/shop-e2e-run.db');

const root = new URL('../', import.meta.url).pathname;
const publicDir = join(root, 'public');
const indexPath = join(publicDir, 'index.html');
if (!existsSync(indexPath)) { console.error('public/index.html مش موجود'); process.exit(2); }
const driverSrc = readFileSync(join(root, DRIVER), 'utf8');

const runDir = join(tmpdir(), 'shop-e2e-' + PORT);
mkdirSync(runDir, { recursive: true });
const html = readFileSync(indexPath, 'utf8');
const injected = html.replace(/<\/body>/i, '<script src="/__e2e/driver.js"></script></body>');
writeFileSync(join(runDir, 'index.html'), injected === html ? html + '\n<script src="/__e2e/driver.js"></script>\n' : injected);
writeFileSync(join(runDir, 'driver.js'), driverSrc);
process.env.E2E_DRIVER = join(runDir, 'driver.js');
process.env.E2E_DIR = runDir;

const server = spawn(process.execPath, ['--no-warnings', join(root, 'tools/serve.mjs'), '--port', String(PORT), '--db', DB, '--reset'], { stdio: ['ignore', 'pipe', 'pipe'], env: process.env });
server.stdout.on('data', (d) => process.stdout.write('[serve] ' + d));
server.stderr.on('data', (d) => process.stderr.write('[serve] ' + d));
await new Promise((r) => setTimeout(r, 1500));

const chrome = spawn('google-chrome', [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
  '--virtual-time-budget=60000', '--dump-dom', `http://127.0.0.1:${PORT}/__e2e/index.html`,
], { stdio: ['ignore', 'pipe', 'pipe'] });
let out = ''; let err = '';
chrome.stdout.on('data', (d) => { out += d; });
chrome.stderr.on('data', (d) => { err += d; });
const code = await new Promise((resolve) => chrome.on('close', resolve));
server.kill('SIGTERM');

const m = /<pre id="e2e-result"[^>]*>([\s\S]*?)<\/pre>/.exec(out);
if (!m) {
  console.error('مفيش نتيجة من الواجهة. Chrome exit=' + code);
  console.error(err.split('\n').filter((l) => !/dbus|Failed to connect|GPU|gpu|Fontconfig/i.test(l)).slice(-10).join('\n'));
  console.error('--- DOM ---\n' + out.slice(0, 2000));
  process.exit(1);
}
const text = m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'");
let results;
try { results = JSON.parse(text); } catch { console.error('النتيجة مش JSON:\n' + text.slice(0, 800)); process.exit(1); }
let pass = 0; let fail = 0;
for (const r of results) {
  if (r.ok) { pass++; console.log(`PASS  ${r.step}  ${r.what}${r.detail ? '  [' + r.detail + ']' : ''}`); }
  else { fail++; console.log(`FAIL  ${r.step}  ${r.what}\n      -> ${r.error}${r.detail ? '\n      :: ' + r.detail : ''}`); }
}
console.log(`\n${pass}/${results.length} passed, ${fail} failed`);
writeFileSync(join(root, 'test-results-ui.json'), JSON.stringify({ when: new Date().toISOString(), pass, fail, results }, null, 2));
process.exit(fail ? 1 : 0);
