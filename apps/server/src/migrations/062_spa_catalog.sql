-- Lenxy SMP: danh mục dịch vụ & sản phẩm, định mức vật tư, cấu hình hoa hồng.
-- Chạy sau 060_spa_core.sql vì dùng bộ đếm mã trong spa_seq.
-- Khác hệ thống cũ: spa_service.duration_min BẮT BUỘC > 0. Hệ thống cũ để 27/27 dịch vụ ở 0 phút
-- nên module lịch hẹn không tính được end_at. Dữ liệu nạp từ hệ thống cũ đặt thời lượng tạm
-- kèm cờ needs_duration = 1 để màn Dịch vụ cảnh báo chủ phòng khám điền lại trước khi go-live.

CREATE TABLE spa_service_category (
  id   TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX spa_service_category_name_uq ON spa_service_category(name);

CREATE TABLE spa_product_category (
  id   TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX spa_product_category_name_uq ON spa_product_category(name);

CREATE TABLE spa_brand (
  id   TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX spa_brand_name_uq ON spa_brand(name);

CREATE TABLE spa_service (
  id             TEXT PRIMARY KEY,
  code           TEXT NOT NULL UNIQUE,                 -- DV-00075
  code2          TEXT,                                 -- mã phụ của hệ thống cũ
  name           TEXT NOT NULL,
  category_id    TEXT REFERENCES spa_service_category(id),
  price          INTEGER NOT NULL CHECK (price >= 0),  -- VND, số nguyên
  sale_price     INTEGER NOT NULL DEFAULT 0 CHECK (sale_price >= 0), -- 0 = không dùng giá ưu đãi
  duration_min   INTEGER NOT NULL CHECK (duration_min > 0),          -- phút, bắt buộc > 0
  needs_duration INTEGER NOT NULL DEFAULT 0 CHECK (needs_duration IN (0,1)), -- 1 = thời lượng tạm, chờ chủ điền
  sort           INTEGER NOT NULL DEFAULT 0,
  description    TEXT,
  bookable       INTEGER NOT NULL DEFAULT 1 CHECK (bookable IN (0,1)),
  status         TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','blocked')),
  legacy_id      TEXT,
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX spa_service_cat_idx    ON spa_service(category_id, sort);
CREATE INDEX spa_service_name_idx   ON spa_service(name);
CREATE INDEX spa_service_needs_idx  ON spa_service(needs_duration) WHERE needs_duration = 1;

CREATE TABLE spa_product (
  id          TEXT PRIMARY KEY,
  code        TEXT NOT NULL UNIQUE,                    -- SP-00071
  sku         TEXT,
  barcode     TEXT,
  name        TEXT NOT NULL,
  kind        TEXT NOT NULL CHECK (kind IN ('ban','tieu_hao','thuoc')),
  brand_id    TEXT REFERENCES spa_brand(id),
  category_id TEXT REFERENCES spa_product_category(id),
  cost_price  INTEGER CHECK (cost_price IS NULL OR cost_price >= 0), -- giá nhập: dữ liệu nhạy cảm, chỉ quyền product.cost.view đọc được
  price       INTEGER NOT NULL CHECK (price >= 0),
  sale_price  INTEGER NOT NULL DEFAULT 0 CHECK (sale_price >= 0),
  base_unit   TEXT NOT NULL CHECK (base_unit IN ('hop','chai','lo','cai','vien','ml','mg','lit','kg','typ')),
  sub_unit    TEXT CHECK (sub_unit IS NULL OR sub_unit IN ('hop','chai','lo','cai','vien','ml','mg','lit','kg','typ')),
  sub_ratio   REAL CHECK (sub_ratio IS NULL OR sub_ratio > 0),       -- 1 base_unit = sub_ratio sub_unit
  status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','blocked')),
  legacy_id   TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX spa_product_cat_idx   ON spa_product(category_id);
CREATE INDEX spa_product_brand_idx ON spa_product(brand_id);
CREATE INDEX spa_product_kind_idx  ON spa_product(kind, status);
CREATE INDEX spa_product_name_idx  ON spa_product(name);
CREATE UNIQUE INDEX spa_product_sku_uq     ON spa_product(sku)     WHERE sku IS NOT NULL AND sku <> '';
CREATE UNIQUE INDEX spa_product_barcode_uq ON spa_product(barcode) WHERE barcode IS NOT NULL AND barcode <> '';

-- Định mức vật tư tiêu hao cho 1 lần làm dịch vụ.
CREATE TABLE spa_service_consumable (
  service_id TEXT NOT NULL REFERENCES spa_service(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES spa_product(id),
  qty        REAL NOT NULL CHECK (qty > 0),
  unit       TEXT NOT NULL,
  PRIMARY KEY (service_id, product_id)
);
CREATE INDEX spa_service_consumable_product_idx ON spa_service_consumable(product_id);

-- Hoa hồng cấu hình theo dịch vụ / sản phẩm / gói cho từng vai trò nhân viên.
-- basis = 'tien_tour' -> amount × qty; basis = 'phan_tram' -> round(line.amount × rate / 100).
CREATE TABLE spa_commission_rule (
  id        TEXT PRIMARY KEY,
  target    TEXT NOT NULL CHECK (target IN ('service','product','package')),
  target_id TEXT NOT NULL,
  role      TEXT NOT NULL CHECK (role IN ('ke_toan','ktv','marketing','tu_van')),
  basis     TEXT NOT NULL CHECK (basis IN ('tien_tour','phan_tram')),
  amount    INTEGER NOT NULL DEFAULT 0 CHECK (amount >= 0),          -- tiền tour, VND
  rate      REAL NOT NULL DEFAULT 0 CHECK (rate >= 0 AND rate <= 100), -- %
  UNIQUE (target, target_id, role)
);
CREATE INDEX spa_commission_rule_target_idx ON spa_commission_rule(target, target_id);

-- Danh mục thật của phòng khám Lenxy.
INSERT INTO spa_service_category (id, name, sort) VALUES
  ('svc_cat_detox',    'Lenxy Detox',    1),
  ('svc_cat_regrowth', 'Lenxy Regrowth', 2),
  ('svc_cat_smp',      'Lenxy SMP',      3);

INSERT INTO spa_product_category (id, name, sort) VALUES
  ('prd_cat_detox',    'Vật tư tiêu hao Lenxy Detox', 1),
  ('prd_cat_regrowth', 'Vật tư tiêu hao Regrowth',    2),
  ('prd_cat_smp',      'Vật tư tiêu hao SMP',         3);

INSERT INTO spa_brand (id, name, sort) VALUES
  ('brand_genosys',    'Genosys',    1),
  ('brand_gyerimdang', 'Gyerimdang', 2),
  ('brand_rausch',     'Rausch',     3);
