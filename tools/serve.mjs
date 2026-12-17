#!/usr/bin/env node
/**
 * A local server that runs the REAL Worker (src/worker.js) against a REAL
 * SQLite database, and serves the REAL UI from ./public. Used for the
 * integration run; not part of the deployment.
 *
 *   node tools/serve.mjs [--port 8787] [--db /tmp/shop-e2e.db] [--reset]
 *
 * It implements the small part of the Cloudflare runtime the Worker touches:
 * Request/Response, env.DB (the D1 interface) and env.ASSETS (files in public).
 */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { existsSync, readFileSync, unlinkSync } from 'node:fs';
import { join, extname, normalize } from 'node:path';
import worker from '../src/worker.js';
import { openDb } from '../test/d1.mjs';
import { seedDemo } from '../seed/demo.mjs';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const PORT = Number(arg('port', 8787));
const DBFILE = arg('db', '/tmp/shop-e2e.db');
const RESET = process.argv.includes('--reset');
const PUBLIC = new URL('../public/', import.meta.url).pathname;
// Test scaffolding lives outside public/ so the shipped folder only holds the UI.
const E2E_DIR = process.env.E2E_DIR || '';

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
};

if (RESET && existsSync(DBFILE)) unlinkSync(DBFILE);
const db = openDb({ file: DBFILE, schemaPath: new URL('../schema.sql', import.meta.url).pathname });
if (RESET) {
  await seedDemo(db);
  // مستخدم بكود مؤقت عشان اختبار "لازم تغيّر الكود" من الشاشة
  const U = await import('../src/util.js');
  const salt = U.randomHex(16);
  const hash = await U.hashPin('314159', salt, 1000);
  db.prepare(`INSERT INTO users (store_id, name, name_key, role, active, pin_hash, pin_salt, pin_iter, must_change_pin)
              VALUES (1,'منى',?,'cashier',1,?,?,1000,1)`).bind(U.nameKey('منى'), hash, salt).run();
}

const assets = {
  async fetch(request) {
    const url = new URL(request.url);
    let p = decodeURIComponent(url.pathname);
    if (p === '/' || p === '') p = '/index.html';
    const base = p.startsWith('/__e2e/') && E2E_DIR ? E2E_DIR : PUBLIC;
    const rel = p.startsWith('/__e2e/') && E2E_DIR ? p.slice('/__e2e/'.length) : p;
    const full = join(base, normalize(rel).replace(/^(\.\.[/\\])+/, ''));
    try {
      const s = await stat(full);
      if (!s.isFile()) throw new Error('not a file');
      const body = await readFile(full);
      return new Response(body, { headers: { 'content-type': MIME[extname(full)] || 'application/octet-stream' } });
    } catch {
      return new Response('not found', { status: 404 });
    }
  },
};

const env = { DB: db, ASSETS: assets };

const server = createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const url = `http://127.0.0.1:${PORT}${req.url}`;
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
  headers.set('CF-Connecting-IP', req.socket.remoteAddress || '127.0.0.1');
  const request = new Request(url, { method: req.method, headers, body: body && body.length ? body : undefined });
  try {
    const out = await worker.fetch(request, env);
    res.statusCode = out.status;
    out.headers.forEach((v, k) => res.setHeader(k, v));
    const buf = Buffer.from(await out.arrayBuffer());
    res.end(buf);
  } catch (e) {
    res.statusCode = 500;
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ ok: false, error: String(e && e.message), code: 'SERVER' }));
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`serving on http://127.0.0.1:${PORT}  (db ${DBFILE})`);
  if (!existsSync(join(PUBLIC, 'index.html'))) console.log('note: public/index.html is missing - /api still works');
});

process.on('SIGTERM', () => { server.close(); db.close(); });
