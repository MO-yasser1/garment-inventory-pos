#!/usr/bin/env node
/**
 * Builds dist/worker.js: one self-contained ES module with the UI inside it, so the
 * whole system can be pasted into the Cloudflare dashboard without a terminal.
 *
 *   node tools/bundle.mjs
 */
import { build } from 'esbuild';
import { readFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
mkdirSync(new URL('../dist', import.meta.url), { recursive: true });

await build({
  entryPoints: [new URL('../src/worker.js', import.meta.url).pathname],
  bundle: true,
  format: 'esm',
  target: 'es2022',
  outfile: new URL('../dist/worker.js', import.meta.url).pathname,
  legalComments: 'none',
  plugins: [{
    name: 'embedded-ui',
    setup(b) {
      b.onLoad({ filter: /embedded-assets\.js$/ }, () => ({
        contents: `export const EMBEDDED_HTML = ${JSON.stringify(html)};`,
        loader: 'js',
      }));
    },
  }],
});
const out = readFileSync(new URL('../dist/worker.js', import.meta.url), 'utf8');
// Prove the bundle serves the same bytes as public/index.html: ask the built
// Worker for "/" and compare what comes back, rather than trusting the build.
const { pathToFileURL } = await import('node:url');
const mod = await import(pathToFileURL(new URL('../dist/worker.js', import.meta.url).pathname).href + '?t=' + Date.now());
const res = await mod.default.fetch(new Request('https://bundle.test/'), {});
const served = await res.text();
const h = (x) => createHash('sha256').update(x, 'utf8').digest('hex');
if (h(served) !== h(html)) throw new Error('the bundle serves a different index.html than public/');
console.log(`dist/worker.js ${(out.length / 1024).toFixed(0)}KB (UI ${(html.length / 1024).toFixed(0)}KB inside)`);
console.log(`index.html ${Buffer.byteLength(html)} bytes sha256 ${h(html)}`);
