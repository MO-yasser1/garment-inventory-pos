-- ============================================================================
-- سيستم المحل — Cloudflare D1 / SQLite schema
-- Money: every *_cents column is an INTEGER number of piasters (1 EGP = 100).
--        STRICT tables make a fractional piaster a hard error, not a silent drift.
-- Dates:  *_on columns are the store's LOCAL calendar date as text 'YYYY-MM-DD'.
--         created_at / *_at are ISO-8601 UTC ('YYYY-MM-DDTHH:MM:SS.sssZ').
-- Ledger: append-only. Corrections are new rows with negative qty/amount.
-- ============================================================================
PRAGMA foreign_keys = ON;

-- ---------------------------------------------------------------- store ----
CREATE TABLE stores (
  id                 INTEGER PRIMARY KEY,
  name               TEXT    NOT NULL,
  phone              TEXT,
  address            TEXT,
  currency           TEXT    NOT NULL DEFAULT 'EGP',
  timezone           TEXT    NOT NULL DEFAULT 'Africa/Cairo',
  cash_method        TEXT    NOT NULL DEFAULT 'كاش',
  low_stock_default  INTEGER NOT NULL DEFAULT 3,
  brand_color        TEXT,
  brand_logo         TEXT,
  created_at         TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) STRICT;

CREATE TABLE settings (
  store_id                        INTEGER PRIMARY KEY REFERENCES stores(id),
  mgr_discount_pct                INTEGER NOT NULL DEFAULT 20,
  cashier_return_cap_cents        INTEGER NOT NULL DEFAULT 50000,
  cashier_return_daily_cap_cents  INTEGER NOT NULL DEFAULT 100000,
  cashier_search_days             INTEGER NOT NULL DEFAULT 2,
  cashier_return_days             INTEGER NOT NULL DEFAULT 7,
  mgr_cancel_days                 INTEGER NOT NULL DEFAULT 0,
  cost_from_purchases             INTEGER NOT NULL DEFAULT 1 CHECK (cost_from_purchases IN (0,1)),
  idle_minutes                    INTEGER NOT NULL DEFAULT 30,
  undo_minutes                    INTEGER NOT NULL DEFAULT 15,
  cashier_quick_add               INTEGER NOT NULL DEFAULT 0 CHECK (cashier_quick_add IN (0,1)),
  cashier_edit_disc               INTEGER NOT NULL DEFAULT 0 CHECK (cashier_edit_disc IN (0,1)),
  cashier_return                  INTEGER NOT NULL DEFAULT 0 CHECK (cashier_return IN (0,1)),
  allow_cashier_cancel            INTEGER NOT NULL DEFAULT 0 CHECK (allow_cashier_cancel IN (0,1)),
  alert_email                     TEXT
) STRICT;

CREATE TABLE counters (
  store_id     INTEGER PRIMARY KEY REFERENCES stores(id),
  last_invoice INTEGER NOT NULL DEFAULT 0
) STRICT;

-- ---------------------------------------------------------------- users ----
CREATE TABLE users (
  id              INTEGER PRIMARY KEY,
  store_id        INTEGER NOT NULL REFERENCES stores(id),
  name            TEXT    NOT NULL,
  name_key        TEXT    NOT NULL,
  role            TEXT    NOT NULL CHECK (role IN ('owner','manager','cashier')),
  active          INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  pin_hash        TEXT,
  pin_salt        TEXT,
  pin_iter        INTEGER NOT NULL DEFAULT 210000,
  pin_updated_at  TEXT,
  must_change_pin INTEGER NOT NULL DEFAULT 1 CHECK (must_change_pin IN (0,1)),
  failed_count    INTEGER NOT NULL DEFAULT 0,
  locked_until    TEXT,
  created_at      TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (store_id, name_key)
) STRICT;

-- Sessions live in D1 so a logout, a PIN change or a deactivation revokes at once.
CREATE TABLE sessions (
  token_hash   TEXT    PRIMARY KEY,
  user_id      INTEGER NOT NULL REFERENCES users(id),
  created_at   TEXT    NOT NULL,
  last_seen_at TEXT    NOT NULL,
  expires_at   TEXT    NOT NULL,
  must_change  INTEGER NOT NULL DEFAULT 0 CHECK (must_change IN (0,1)),
  ip_key       TEXT
) STRICT;
CREATE INDEX sessions_user ON sessions(user_id);

-- One row per failed login. The lockout is keyed (user, ip) so a hostile client
-- can only lock itself out, never the cashier standing at the counter.
CREATE TABLE login_attempts (
  id       INTEGER PRIMARY KEY,
  at       TEXT    NOT NULL,
  ip_key   TEXT    NOT NULL,
  user_key TEXT    NOT NULL,
  ok       INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE INDEX login_attempts_ip   ON login_attempts(ip_key, at);
CREATE INDEX login_attempts_user ON login_attempts(user_key, at);

-- ---------------------------------------------------------------- lists ----
CREATE TABLE lists (
  store_id INTEGER NOT NULL REFERENCES stores(id),
  kind     TEXT    NOT NULL,
  value    TEXT    NOT NULL,
  sort     INTEGER NOT NULL DEFAULT 0,
  locked   INTEGER NOT NULL DEFAULT 0 CHECK (locked IN (0,1)),
  PRIMARY KEY (store_id, kind, value)
) STRICT;

-- ------------------------------------------------------------- products ----
CREATE TABLE products (
  id           INTEGER PRIMARY KEY,
  store_id     INTEGER NOT NULL REFERENCES stores(id),
  code         TEXT    NOT NULL,
  code_key     TEXT    NOT NULL,
  model        TEXT    NOT NULL,
  type         TEXT,
  color        TEXT,
  size         TEXT,
  cost_cents   INTEGER NOT NULL CHECK (cost_cents >= 0),
  price_cents  INTEGER NOT NULL CHECK (price_cents >= 0),
  opening_qty  INTEGER NOT NULL DEFAULT 0,
  threshold    INTEGER,
  barcode      TEXT,
  photo_key    TEXT,
  created_at   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at   TEXT,
  UNIQUE (store_id, code_key)
) STRICT;
CREATE UNIQUE INDEX products_barcode ON products(store_id, barcode) WHERE barcode IS NOT NULL;

-- Photos: R2 when a bucket is bound, otherwise this table (served by GET /photo/:code).
CREATE TABLE product_photos (
  store_id   INTEGER NOT NULL,
  code_key   TEXT    NOT NULL,
  mime       TEXT    NOT NULL DEFAULT 'image/jpeg',
  bytes      BLOB    NOT NULL,
  updated_at TEXT    NOT NULL,
  PRIMARY KEY (store_id, code_key)
) STRICT;

-- ------------------------------------------------------------- invoices ----
CREATE TABLE invoices (
  id             INTEGER PRIMARY KEY,
  store_id       INTEGER NOT NULL REFERENCES stores(id),
  number         INTEGER NOT NULL,
  sold_on        TEXT    NOT NULL,
  created_at     TEXT    NOT NULL,
  channel        TEXT    NOT NULL,
  pay_method     TEXT,
  customer_name  TEXT,
  customer_phone TEXT,
  user_id        INTEGER NOT NULL REFERENCES users(id),
  paid_cents     INTEGER NOT NULL DEFAULT 0,
  opening_cents  INTEGER NOT NULL DEFAULT 0,   -- a balance carried over from the old system
  exchange_credit_cents INTEGER NOT NULL DEFAULT 0 CHECK (exchange_credit_cents >= 0),
  is_credit      INTEGER NOT NULL DEFAULT 0 CHECK (is_credit IN (0,1)),
  is_online      INTEGER NOT NULL DEFAULT 0 CHECK (is_online IN (0,1)),
  status         TEXT    NOT NULL DEFAULT 'open' CHECK (status IN ('open','cancelled','replaced')),
  replaced_by_id INTEGER REFERENCES invoices(id),
  replaces_id    INTEGER REFERENCES invoices(id),
  cancel_reason  TEXT,
  note           TEXT,
  UNIQUE (store_id, number)
) STRICT;
CREATE INDEX invoices_day   ON invoices(store_id, sold_on);
CREATE INDEX invoices_phone ON invoices(store_id, customer_phone);
CREATE INDEX invoices_name  ON invoices(store_id, customer_name);

CREATE TABLE invoice_lines (
  id               INTEGER PRIMARY KEY,
  invoice_id       INTEGER NOT NULL REFERENCES invoices(id),
  line_no          INTEGER NOT NULL,
  product_id       INTEGER NOT NULL REFERENCES products(id),
  code_snapshot    TEXT    NOT NULL,
  qty              INTEGER NOT NULL,
  unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents >= 0),
  discount_cents   INTEGER NOT NULL DEFAULT 0,
  unit_cost_cents  INTEGER NOT NULL,
  occurred_on      TEXT    NOT NULL,
  is_reversal      INTEGER NOT NULL DEFAULT 0 CHECK (is_reversal IN (0,1)),
  created_at       TEXT    NOT NULL
) STRICT;
CREATE INDEX invoice_lines_invoice ON invoice_lines(invoice_id, line_no);
CREATE INDEX invoice_lines_product ON invoice_lines(product_id, occurred_on);

-- -------------------------------------------------------------- returns ----
CREATE TABLE returns (
  id                INTEGER PRIMARY KEY,
  invoice_id        INTEGER NOT NULL REFERENCES invoices(id),
  store_id          INTEGER NOT NULL REFERENCES stores(id),
  occurred_on       TEXT    NOT NULL,
  created_at        TEXT    NOT NULL,
  type              TEXT    NOT NULL,
  reason            TEXT    NOT NULL,
  user_id           INTEGER NOT NULL REFERENCES users(id),
  note              TEXT,
  value_cents       INTEGER NOT NULL,
  cash_refund_cents INTEGER NOT NULL DEFAULT 0,
  refund_method     TEXT,
  exchange_invoice_id INTEGER REFERENCES invoices(id)
) STRICT;
CREATE INDEX returns_invoice ON returns(invoice_id);
CREATE INDEX returns_day     ON returns(store_id, occurred_on);

CREATE TABLE return_lines (
  id               INTEGER PRIMARY KEY,
  return_id        INTEGER NOT NULL REFERENCES returns(id),
  product_id       INTEGER NOT NULL REFERENCES products(id),
  qty              INTEGER NOT NULL CHECK (qty > 0),
  unit_value_cents INTEGER NOT NULL,
  cash_part_cents  INTEGER NOT NULL DEFAULT 0,
  stock_decision   TEXT    NOT NULL DEFAULT 'pending'
                   CHECK (stock_decision IN ('restock','damaged','pending'))
) STRICT;
CREATE INDEX return_lines_return  ON return_lines(return_id);
CREATE INDEX return_lines_product ON return_lines(product_id);

-- ------------------------------------------------------ customer money -----
CREATE TABLE customer_payments (
  id              INTEGER PRIMARY KEY,
  store_id        INTEGER NOT NULL REFERENCES stores(id),
  invoice_id      INTEGER NOT NULL REFERENCES invoices(id),
  paid_on         TEXT    NOT NULL,
  amount_cents    INTEGER NOT NULL,
  method          TEXT    NOT NULL,
  note            TEXT,
  is_down_payment INTEGER NOT NULL DEFAULT 0 CHECK (is_down_payment IN (0,1)),
  is_reversal     INTEGER NOT NULL DEFAULT 0 CHECK (is_reversal IN (0,1)),
  user_id         INTEGER NOT NULL REFERENCES users(id),
  created_at      TEXT    NOT NULL
) STRICT;
CREATE INDEX customer_payments_invoice ON customer_payments(invoice_id);
CREATE INDEX customer_payments_day     ON customer_payments(store_id, paid_on);

-- ------------------------------------------------------------ suppliers ----
CREATE TABLE suppliers (
  id         INTEGER PRIMARY KEY,
  store_id   INTEGER NOT NULL REFERENCES stores(id),
  name       TEXT    NOT NULL,
  name_key   TEXT    NOT NULL,
  phone      TEXT,
  created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (store_id, name_key)
) STRICT;

CREATE TABLE purchases (
  id             INTEGER PRIMARY KEY,
  store_id       INTEGER NOT NULL REFERENCES stores(id),
  occurred_on    TEXT    NOT NULL,
  product_id     INTEGER NOT NULL REFERENCES products(id),
  supplier_id    INTEGER REFERENCES suppliers(id),
  supplier_name  TEXT,
  qty            INTEGER NOT NULL CHECK (qty > 0),
  unit_cost_cents INTEGER NOT NULL CHECK (unit_cost_cents >= 0),
  total_cents    INTEGER NOT NULL,
  paid_cents     INTEGER NOT NULL DEFAULT 0 CHECK (paid_cents >= 0),
  pay_method     TEXT,
  user_id        INTEGER NOT NULL REFERENCES users(id),
  note           TEXT,
  created_at     TEXT    NOT NULL
) STRICT;
CREATE INDEX purchases_product ON purchases(product_id, occurred_on);

CREATE TABLE supplier_payments (
  id           INTEGER PRIMARY KEY,
  store_id     INTEGER NOT NULL REFERENCES stores(id),
  supplier_id  INTEGER NOT NULL REFERENCES suppliers(id),
  paid_on      TEXT    NOT NULL,
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  method       TEXT    NOT NULL,
  note         TEXT,
  user_id      INTEGER NOT NULL REFERENCES users(id),
  created_at   TEXT    NOT NULL
) STRICT;

CREATE TABLE expenses (
  id           INTEGER PRIMARY KEY,
  store_id     INTEGER NOT NULL REFERENCES stores(id),
  occurred_on  TEXT    NOT NULL,
  category     TEXT    NOT NULL,
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  method       TEXT    NOT NULL,
  note         TEXT,
  user_id      INTEGER NOT NULL REFERENCES users(id),
  created_at   TEXT    NOT NULL
) STRICT;
CREATE INDEX expenses_day ON expenses(store_id, occurred_on);

-- --------------------------------------------------------- online orders ---
-- UNIQUE(invoice_id): one order per invoice, updated in place. An edited invoice
-- can no longer leave a phantom cancelled order behind.
CREATE TABLE online_orders (
  id                  INTEGER PRIMARY KEY,
  store_id            INTEGER NOT NULL REFERENCES stores(id),
  invoice_id          INTEGER NOT NULL UNIQUE REFERENCES invoices(id),
  address             TEXT    NOT NULL,
  shipping_company    TEXT    NOT NULL,
  fee_cents           INTEGER NOT NULL DEFAULT 0,
  customer_ship_cents INTEGER NOT NULL DEFAULT 0,
  cod_cents           INTEGER NOT NULL DEFAULT 0,
  status              TEXT    NOT NULL DEFAULT 'new'
                      CHECK (status IN ('new','shipped','delivered','returned','cancelled')),
  status_on           TEXT,
  collected           INTEGER NOT NULL DEFAULT 0 CHECK (collected IN (0,1)),
  collected_cents     INTEGER,
  return_ship_on      TEXT    CHECK (return_ship_on IN ('shop','customer')),
  note                TEXT,
  created_at          TEXT    NOT NULL
) STRICT;
CREATE INDEX online_orders_status ON online_orders(store_id, status);

CREATE TABLE stock_adjustments (
  id          INTEGER PRIMARY KEY,
  store_id    INTEGER NOT NULL REFERENCES stores(id),
  occurred_on TEXT    NOT NULL,
  product_id  INTEGER NOT NULL REFERENCES products(id),
  qty_diff    INTEGER NOT NULL CHECK (qty_diff BETWEEN -100000 AND 100000),
  reason      TEXT    NOT NULL,
  user_id     INTEGER NOT NULL REFERENCES users(id),
  created_at  TEXT    NOT NULL
) STRICT;

-- ---------------------------------------------------------------- audit ----
-- request_id is UNIQUE per store: a replay can never write a second time,
-- however old it is (the sheet only looked at the last 400 operations).
CREATE TABLE audit_log (
  id         INTEGER PRIMARY KEY,
  store_id   INTEGER NOT NULL REFERENCES stores(id),
  created_at TEXT    NOT NULL,
  user_id    INTEGER REFERENCES users(id),
  user_name  TEXT    NOT NULL,
  role       TEXT    NOT NULL,
  operation  TEXT    NOT NULL,
  request_id TEXT,
  summary    TEXT    NOT NULL,
  details    TEXT,
  result     TEXT,
  UNIQUE (store_id, request_id)
) STRICT;
CREATE INDEX audit_log_day ON audit_log(store_id, created_at);

CREATE TABLE op_log (
  id         INTEGER PRIMARY KEY,
  store_id   INTEGER NOT NULL REFERENCES stores(id),
  created_at TEXT    NOT NULL,
  user_name  TEXT    NOT NULL,
  action     TEXT    NOT NULL,
  details    TEXT
) STRICT;

-- =============================== views =====================================
CREATE VIEW v_stock AS
SELECT p.id AS product_id, p.store_id, p.code, p.code_key, p.model, p.type, p.color, p.size,
       p.cost_cents, p.price_cents, p.barcode, p.photo_key, p.opening_qty, p.created_at,
       COALESCE(p.threshold, (SELECT s.low_stock_default FROM stores s WHERE s.id = p.store_id)) AS threshold,
       p.opening_qty
       + COALESCE((SELECT SUM(qty)          FROM purchases         WHERE product_id = p.id), 0)
       + COALESCE((SELECT SUM(qty_diff)     FROM stock_adjustments WHERE product_id = p.id), 0)
       + COALESCE((SELECT SUM(rl.qty) FROM return_lines rl
                   WHERE rl.product_id = p.id AND rl.stock_decision = 'restock'), 0)
       - COALESCE((SELECT SUM(qty)          FROM invoice_lines     WHERE product_id = p.id), 0)
       AS available
FROM products p;

CREATE VIEW v_invoice_balance AS
SELECT i.id AS invoice_id, i.store_id, i.number, i.sold_on, i.status, i.customer_name,
       i.customer_phone, i.pay_method, i.is_credit, i.user_id, i.created_at,
       i.opening_cents + COALESCE((SELECT SUM(qty * unit_price_cents - discount_cents)
                 FROM invoice_lines WHERE invoice_id = i.id), 0)              AS net_cents,
       COALESCE((SELECT SUM(value_cents) FROM returns
                 WHERE invoice_id = i.id), 0)                                AS returns_cents,
       i.paid_cents + COALESCE((SELECT SUM(amount_cents) FROM customer_payments
                 WHERE invoice_id = i.id AND is_down_payment = 0), 0)         AS paid_cents,
       i.exchange_credit_cents
FROM invoices i;

-- ============================= triggers ====================================
-- Real guards at the storage layer, so a check-then-write race between two
-- cashiers cannot oversell. The app also pre-checks to give a precise Arabic
-- message; these are the backstop that cannot be bypassed.

CREATE TRIGGER trg_lines_stock_guard BEFORE INSERT ON invoice_lines
WHEN NEW.qty > 0
BEGIN
  SELECT RAISE(ABORT, 'STOCK')
  WHERE NEW.qty > (SELECT available FROM v_stock WHERE product_id = NEW.product_id);
END;

CREATE TRIGGER trg_return_qty_guard BEFORE INSERT ON return_lines
WHEN NEW.qty > 0
BEGIN
  SELECT RAISE(ABORT, 'RETURN_QTY')
  WHERE NEW.qty > (
    COALESCE((SELECT SUM(il.qty) FROM invoice_lines il
              JOIN returns r ON r.invoice_id = il.invoice_id
              WHERE r.id = NEW.return_id AND il.product_id = NEW.product_id), 0)
    - COALESCE((SELECT SUM(rl.qty) FROM return_lines rl
                JOIN returns r2 ON r2.id = rl.return_id
                JOIN returns r3 ON r3.id = NEW.return_id
                WHERE r2.invoice_id = r3.invoice_id AND rl.product_id = NEW.product_id), 0)
  );
END;

-- An invoice leaves 'open' exactly once. Two cancellations (or a cancel and an
-- edit) racing on the same invoice cannot both win: once it is closed, any
-- further change of status is refused by the database itself.
CREATE TRIGGER trg_invoice_status_guard BEFORE UPDATE OF status ON invoices
WHEN OLD.status <> 'open'
BEGIN
  SELECT RAISE(ABORT, 'ALREADY_CLOSED');
END;

CREATE TRIGGER trg_payment_balance_guard BEFORE INSERT ON customer_payments
WHEN NEW.amount_cents > 0 AND NEW.is_down_payment = 0
BEGIN
  SELECT RAISE(ABORT, 'OVERPAY')
  WHERE NEW.amount_cents > (
    SELECT (b.net_cents - b.returns_cents - b.paid_cents - b.exchange_credit_cents)
    FROM v_invoice_balance b WHERE b.invoice_id = NEW.invoice_id
  );
END;
