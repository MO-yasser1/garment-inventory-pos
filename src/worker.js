/**
 * Cloudflare Worker entry point.
 *
 *   POST /api   { fn, token, args }   -> { ok:true, data } | { ok:false, error, code }
 *   GET  /photo/<code>                -> the product photo (R2 if bound, else D1)
 *   GET  /health                      -> { ok:true }
 *   GET  /*                           -> the static UI (Workers Assets), if bound
 *
 * Everything else is the app in ./app.js, so the same code runs here and in the
 * local test suite.
 */
import { createApp } from './app.js';
import { EMBEDDED_HTML } from './embedded-assets.js';

let APP = null;
let APP_DB = null;
function app(env) {
  // Rebuild if the binding changed: a cached app holding another database
  // would be the worst kind of silent mistake.
  if (!APP || APP_DB !== env.DB) {
    APP = createApp({ db: env.DB, env });
    APP_DB = env.DB;
  }
  return APP;
}

function corsHeaders(env) {
  return {
    'Access-Control-Allow-Origin': env.ALLOW_ORIGIN || '*',
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    'Access-Control-Allow-Headers': 'content-type',
    'Access-Control-Max-Age': '86400',
  };
}

function json(body, status, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra },
  });
}

export default {
  async fetch(request, env) {
    try {
      return await handle(request, env);
    } catch (e) {
      // The client must never receive an HTML error page: always JSON.
      return new Response(JSON.stringify({
        ok: false,
        error: 'حصل خطأ في النظام. جرّب تاني، ولو اتكرر بلّغ المالك.',
        code: 'INTERNAL',
      }), { status: 200, headers: { 'content-type': 'application/json; charset=utf-8' } });
    }
  },
};

async function handle(request, env) {
    const url = new URL(request.url);
    const cors = corsHeaders(env);

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    if (url.pathname === '/health') return json({ ok: true, time: new Date().toISOString() }, 200, cors);

    if (url.pathname === '/api') {
      if (request.method !== 'POST') return json({ ok: false, error: 'استخدم POST', code: 'METHOD' }, 405, cors);
      let body;
      try {
        body = await request.json();
      } catch {
        return json({ ok: false, error: 'طلب غير صالح', code: 'BAD_JSON' }, 400, cors);
      }
      const ip = request.headers.get('CF-Connecting-IP') || '';
      const fn = body && (body.fn || body.action);
      const token = body && body.token;
      const args = body && (body.args !== undefined ? body.args : body.argsJson);
      try {
        const out = await app(env).api(fn, token, args, { ip });
        return json(out, out.ok ? 200 : 200, cors);
      } catch (e) {
        // api() already converts every error; this is only a last resort.
        return json({ ok: false, error: 'حصل خطأ في النظام. جرّب تاني.', code: 'INTERNAL' }, 200, cors);
      }
    }

    if (url.pathname.startsWith('/photo/')) {
      const code = decodeURIComponent(url.pathname.slice('/photo/'.length));
      return servePhoto(env, code);
    }

    if (env.ASSETS) return env.ASSETS.fetch(request);
    // No assets binding (the single-file dashboard route): the UI is inside the bundle.
    if (EMBEDDED_HTML && (url.pathname === '/' || url.pathname === '/index.html')) {
      return new Response(EMBEDDED_HTML, {
        headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
      });
    }
    return json({ ok: false, error: 'الصفحة مش موجودة', code: 'NOT_FOUND' }, 404, cors);
}

async function servePhoto(env, code) {
  if (!env.DB) return new Response('no db', { status: 500 });
  const row = await env.DB.prepare(
    `SELECT p.store_id, p.code_key, p.photo_key FROM products p
     WHERE p.code = ? OR p.code_key = ? LIMIT 1`,
  ).bind(code, String(code).toUpperCase()).first();
  if (!row || !row.photo_key) return new Response('not found', { status: 404 });
  const key = `${row.store_id}/${row.code_key}.jpg`;
  if (env.PHOTOS) {
    const obj = await env.PHOTOS.get(key);
    if (!obj) return new Response('not found', { status: 404 });
    return new Response(obj.body, {
      headers: {
        'content-type': obj.httpMetadata?.contentType || 'image/jpeg',
        'cache-control': 'public, max-age=86400',
      },
    });
  }
  const img = await env.DB.prepare('SELECT mime, bytes FROM product_photos WHERE store_id = ? AND code_key = ?')
    .bind(row.store_id, row.code_key).first();
  if (!img) return new Response('not found', { status: 404 });
  return new Response(img.bytes, {
    headers: { 'content-type': img.mime || 'image/jpeg', 'cache-control': 'public, max-age=86400' },
  });
}
