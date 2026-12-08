-- Lenxy SMP — lát cắt Kho & Thu chi. Theo docs/lenxy-smp/02-data-model.md mục 2.3 và 2.9.
-- Chạy sau 060_spa_core.sql (spa_branch, spa_staff, spa_seq) và sau 061–065 nên tham chiếu
-- spa_product / spa_payment đã có. Tiền: INTEGER đồng VND. Thời gian: TEXT ISO 8601.
--
-- Bất biến của lát cắt này (docs/lenxy-smp/04-business-rules.md mục 9.4):
--   spa_stock.qty = spa_stock.opening_qty + Σ spa_stock_move.qty
-- Vì vậy spa_stock_move là sổ cái chỉ-ghi-thêm: không UPDATE, không DELETE bản ghi nào.

-- ---------- Kho ----------

CREATE TABLE spa_warehouse (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  branch_id  TEXT REFERENCES spa_branch(id),
  kind       TEXT CHECK (kind IN ('ban','tieu_hao')),  -- NULL = kho dùng chung
  active     INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Tồn hiện tại theo cặp (kho, sản phẩm). Cột qty chỉ do hàm recalc của server ghi lại
-- từ tổng spa_stock_move; không nơi nào khác được UPDATE trực tiếp.
CREATE TABLE spa_stock (
  warehouse_id TEXT NOT NULL REFERENCES spa_warehouse(id),
  product_id   TEXT NOT NULL REFERENCES spa_product(id),
  opening_qty  REAL NOT NULL DEFAULT 0,   -- tồn đầu kỳ (chốt khi di trú)
  qty          REAL NOT NULL DEFAULT 0,   -- tồn hiện tại, chỉ hệ thống ghi
  updated_at   TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (warehouse_id, product_id)
);
CREATE INDEX spa_stock_prod_idx     ON spa_stock(product_id);
-- Tra nhanh "các mã đang âm" cho dải cảnh báo của màn kho.
CREATE INDEX spa_stock_negative_idx ON spa_stock(warehouse_id, product_id) WHERE qty < 0;

CREATE TABLE spa_stock_doc (
  id           TEXT PRIMARY KEY,
  code         TEXT NOT NULL UNIQUE,                  -- PN-000012 / PX-000034 / PK-000007
  kind         TEXT NOT NULL CHECK (kind IN ('nhap','xuat','kiem_ke')),
  warehouse_id TEXT NOT NULL REFERENCES spa_warehouse(id),
  partner      TEXT,                                  -- nhà cung cấp
  status       TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','posted','void')),
  note         TEXT,
  created_by   TEXT NOT NULL REFERENCES spa_staff(id),
  posted_at    TEXT,
  voided_at    TEXT,                                  -- huỷ có dấu vết, không xoá cứng
  voided_by    TEXT REFERENCES spa_staff(id),
  void_reason  TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX spa_stock_doc_wh_idx     ON spa_stock_doc(warehouse_id, created_at DESC);
CREATE INDEX spa_stock_doc_status_idx ON spa_stock_doc(status, created_at DESC);

CREATE TABLE spa_stock_doc_line (
  id         TEXT PRIMARY KEY,
  doc_id     TEXT NOT NULL REFERENCES spa_stock_doc(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES spa_product(id),
  qty        REAL NOT NULL,     -- theo `unit`; phiếu kiểm kê ghi số đếm thực tế
  unit       TEXT NOT NULL,     -- base_unit hoặc sub_unit của sản phẩm
  unit_cost  INTEGER            -- giá nhập 1 đơn vị base, VND
);
CREATE INDEX spa_stock_doc_line_doc_idx ON spa_stock_doc_line(doc_id);

-- Sổ cái tồn kho: chỉ ghi thêm, không sửa, không xoá. Huỷ phiếu = ghi move đảo dấu.
CREATE TABLE spa_stock_move (
  id           TEXT PRIMARY KEY,
  warehouse_id TEXT NOT NULL REFERENCES spa_warehouse(id),
  product_id   TEXT NOT NULL REFERENCES spa_product(id),
  qty          REAL NOT NULL,   -- luôn quy về base_unit; dương = nhập, âm = xuất
  unit         TEXT NOT NULL,   -- base_unit tại thời điểm ghi, giữ để đối soát
  ref_kind     TEXT NOT NULL CHECK (ref_kind IN ('stock_doc','order','service_usage','adjust','migration')),
  ref_id       TEXT NOT NULL,
  note         TEXT,
  created_by   TEXT REFERENCES spa_staff(id),
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX spa_stock_move_prod_idx ON spa_stock_move(product_id, created_at);
CREATE INDEX spa_stock_move_ref_idx  ON spa_stock_move(ref_kind, ref_id);
CREATE INDEX spa_stock_move_wh_idx   ON spa_stock_move(warehouse_id, product_id);

-- ---------- Thu chi ----------

CREATE TABLE spa_cash_category (
  id   TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('thu','chi')),
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE spa_cash_entry (
  id           TEXT PRIMARY KEY,
  code         TEXT NOT NULL UNIQUE,                 -- PT-000012 (thu) / PC-000012 (chi)
  kind         TEXT NOT NULL CHECK (kind IN ('thu','chi')),
  category_id  TEXT REFERENCES spa_cash_category(id),
  amount       INTEGER NOT NULL,                     -- luôn dương, chiều nằm ở `kind`
  method       TEXT NOT NULL,
  partner_name TEXT, partner_phone TEXT,
  payment_id   TEXT REFERENCES spa_payment(id),      -- phiếu thu sinh tự động từ bán hàng
  reason       TEXT,
  branch_id    TEXT REFERENCES spa_branch(id),
  created_by   TEXT NOT NULL REFERENCES spa_staff(id),
  entry_at     TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX spa_cash_entry_time_idx ON spa_cash_entry(entry_at);
CREATE INDEX spa_cash_entry_kind_idx ON spa_cash_entry(kind, entry_at);
CREATE INDEX spa_cash_entry_cat_idx  ON spa_cash_entry(category_id);
-- Một phiếu thu bán hàng chỉ được ghi quỹ đúng một lần.
CREATE UNIQUE INDEX spa_cash_entry_payment_uq ON spa_cash_entry(payment_id) WHERE payment_id IS NOT NULL;

-- ---------- Bộ đếm mã ----------
-- 060 đã có stock_doc_in / stock_doc_out / cash. Bổ sung phiếu kiểm kê và tách thu/chi.
INSERT OR IGNORE INTO spa_seq (name, next) VALUES
  ('stock_doc_check', 1), ('cash_in', 1), ('cash_out', 1);

-- ---------- Dữ liệu khởi tạo ----------
INSERT INTO spa_warehouse (id, name, branch_id) VALUES ('wh_main', 'Kho tổng', 'br_main');

-- Loại thu chi đang dùng thật ở tiệm, không phải dữ liệu mẫu.
INSERT INTO spa_cash_category (id, name, kind, sort) VALUES
  ('cc_sales',     'Bán hàng',  'thu', 1),
  ('cc_salary',    'Lương',     'chi', 1),
  ('cc_rent',      'Mặt bằng',  'chi', 2),
  ('cc_supplies',  'Vật tư',    'chi', 3),
  ('cc_marketing', 'Marketing', 'chi', 4),
  ('cc_other',     'Khác',      'chi', 9);
