BEGIN;
INSERT INTO stores (id, name, phone, address, timezone, cash_method, low_stock_default)
   VALUES (1, 'سيستم المحل', '', '', 'Africa/Cairo', 'كاش', 3);
INSERT INTO settings (store_id) VALUES (1);
INSERT INTO counters (store_id, last_invoice) VALUES (1, 0);
INSERT INTO users (store_id, name, name_key, role, active, pin_hash, pin_salt, pin_iter,
     pin_updated_at, must_change_pin)
   VALUES (1, 'محمد', 'محمد', 'owner', 1, 'pbkdf2$210000$wQ0TAZVC+gZ6lTv23iA1Gduvp++xFl0MEko0AiprIiI=', '43c8d3fb44e0f38e0958ba1c1c2a7882',
     210000, '2026-12-13T00:53:03.563Z', 1);
INSERT INTO lists (store_id, kind, value, sort, locked) VALUES
     (1,'channel','محل',0,1),(1,'channel','أونلاين',1,1),
     (1,'pay_method','كاش',0,1),(1,'pay_method','آجل',1,1),(1,'pay_method','دفع عند الاستلام',2,1),
     (1,'return_type','استرجاع فلوس',0,1),(1,'return_type','استبدال',1,1),
     (1,'return_reason','مقاس غلط',0,0),(1,'return_reason','عيب صناعة',1,0),
     (1,'shipping_company','أرامكس',0,0),
     (1,'expense_category','إيجار',0,0),(1,'expense_category','كهربا',1,0),
     (1,'adjustment_reason','فرق جرد',0,0),
     (1,'online_status','جديد',0,1),(1,'online_status','اتشحن',1,1),(1,'online_status','اتسلم',2,1),
     (1,'online_status','مرتجع',3,1),(1,'online_status','ملغي',4,1);
COMMIT;
