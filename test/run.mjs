/**
 * The whole suite. Run with: node --no-warnings test/run.mjs
 * Every test builds a fresh in-memory shop from schema.sql, so nothing is shared
 * between tests and nothing touches a real database.
 */
import { results } from './lib.mjs';
import suiteA from './suite-a.mjs';
import suiteB from './suite-b.mjs';
import suiteC from './suite-c.mjs';
import suiteD from './suite-d.mjs';
import suiteD2 from './suite-d2.mjs';
import suiteE from './suite-e.mjs';
import suiteF from './suite-f.mjs';
import suiteG from './suite-g.mjs';
import suiteH from './suite-h.mjs';
import suiteI from './suite-i.mjs';
import suiteK from './suite-k.mjs';
import suiteM from './suite-m.mjs';
import suiteL from './suite-l.mjs';
import suiteJ from './suite-j.mjs';
import suiteN from './suite-n.mjs';
import suiteO from './suite-o.mjs';
import suiteP from './suite-p.mjs';
import suiteQ from './suite-q.mjs';
import { writeFileSync } from 'node:fs';

const t0 = Date.now();
await suiteA();
await suiteB();
await suiteC();
await suiteD();
await suiteD2();
await suiteE();
await suiteF();
await suiteG();
await suiteH();
await suiteI();
await suiteK();
await suiteM();
await suiteL();
await suiteJ();
await suiteN();
await suiteO();
await suiteP();
await suiteQ();

const pass = results.filter((r) => r.ok).length;
const fail = results.length - pass;
console.log(`\n${pass}/${results.length} passed, ${fail} failed in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
writeFileSync(new URL('../test-results.json', import.meta.url),
  JSON.stringify({ when: new Date().toISOString(), pass, fail, results }, null, 2));
if (fail) process.exitCode = 1;
