# سيستم المحل — Cloudflare Worker + D1

A port of the shop's Google Apps Script POS to Cloudflare, keeping the same API
contract the client already uses. Arabic docs for the shop owner are
`deploy-ar.md` (رفع البرنامج) and `scenario-ar.md` (تجربة البرنامج). The
item-by-item fix log with test results is `fixes-log.md`.

## Layout

```
schema.sql            tables, views, and the DB-level guards (stock, return qty, overpayment)
src/worker.js         Worker entry: POST /api, GET /photo/<code>, GET /health, static assets
src/app.js            dispatch table (same 37 operation names), sessions, idempotency, audit
src/auth.js           login, PBKDF2 PINs, sessions, lockout, changePin
src/ops-core.js       products, stock, lists, brand, photos, counts, dead stock
src/ops-sales.js      sale, cancel, edit, lookup, search, attach phone
src/ops-money.js      debtors, payments, returns, exchange, suppliers, purchases, online
src/ops-report.js     bootstrap, summary, dashboard, cash close, audit, integrity check
src/ledger.js         shared reads: invoice, balance, customer groups
src/util.js           text/number cleaning, local dates, money in piasters, PIN hashing
src/sql.js            bulk insert builder that respects D1's 100-parameter limit
seed/first-run.mjs    first shop + owner account, as SQL for wrangler
seed/import.mjs       importer for an export of the old Sheet (carry-forward or full)
seed/demo.mjs         demo shop used by the tests
test/                 the whole suite; d1.mjs is a D1-compatible adapter over node:sqlite
wrangler.toml         bindings: D1 (required), R2 photos and static assets (optional)
```

## Run the tests

```
node --no-warnings test/run.mjs
```

63 tests, about two seconds, no network and no Cloudflare account. Each test
builds a fresh in-memory shop from `schema.sql`. Results are also written to
`test-results.json`.

What the suite covers beyond single operations: a full simulated month (30 days
of sales, returns, payments, purchases, counts) reconciled against a hand-written
ledger, a 1,200-product catalogue with bootstrap size and search timing, the
permission matrix (every operation × cashier/manager/owner × no session), a
backup/restore round trip into a fresh database, triple concurrent replays of one
request id, and a second migration over existing data.

The UI click-through is separate: `node tools/e2e.mjs --driver test/e2e/shop-day.js
--port 8811 --db /tmp/e2e.db` drives the real `public/index.html` in headless
Chrome against the real Worker.

`test/d1.mjs` implements the slice of D1 the Worker uses (`prepare().bind()`,
`all`, `first`, `run`, `batch` as one transaction, `RETURNING`) on top of
`node:sqlite`. The Worker and the tests therefore run the same code; only the
database binding differs.

## Deploy

See `deploy-ar.md`. Short version:

```
npx wrangler d1 create shop-pos                  # put the id in wrangler.toml
npx wrangler d1 execute shop-pos --remote --file=schema.sql
node seed/first-run.mjs --store "..." --owner "..." --pin 482615 --out first-run.sql
npx wrangler d1 execute shop-pos --remote --file=first-run.sql
npx wrangler deploy
```

No secrets are needed in this build: nothing calls an outside service.

## What is verified, and what is not

Verified here, on real SQLite: every operation, the money arithmetic, the
security rules, the concurrency guards, a full shop day, 300 sequential
invoices, 12 concurrent sales, replay, and an interrupted request.

Not verified here: `wrangler deploy` itself (this environment has no network),
and any real export of the old Sheet. The importer is tested against a fixture
that mirrors the Sheet's column layout, not against the owner's file.
