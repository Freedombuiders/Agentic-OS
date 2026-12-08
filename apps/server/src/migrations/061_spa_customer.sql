-- Lenxy SMP — lát cắt Khách hàng. Theo docs/lenxy-smp/02-data-model.md mục 2.1.
-- Chạy sau 060_spa_core.sql vì tham chiếu spa_branch và spa_staff.
-- Tiền: INTEGER đồng VND. Thời gian: TEXT ISO 8601.

CREATE TABLE spa_customer_group  (id TEXT PRIMARY KEY, name TEXT NOT NULL, sort INTEGER DEFAULT 0);
CREATE TABLE spa_customer_source (id TEXT PRIMARY KEY, name TEXT NOT NULL, sort INTEGER DEFAULT 0);

CREATE TABLE spa_customer (
  id            TEXT PRIMARY KEY,
  code          TEXT NOT NULL UNIQUE,              -- KH-00035
  code2         TEXT,                              -- mã khách hàng 2 (hệ thống cũ)
  full_name     TEXT NOT NULL,
  phone         TEXT NOT NULL,                     -- khoá chống trùng, đã chuẩn hoá +84 → 0
  email         TEXT,
  gender        TEXT CHECK (gender IN ('nam','nu','khac')),
  birthday      TEXT,                              -- YYYY-MM-DD
  job           TEXT,
  facebook      TEXT,
  nationality   TEXT,
  id_number     TEXT,                              -- CCCD/hộ chiếu
  tax_code      TEXT,
  address       TEXT,
  province      TEXT, district TEXT, ward TEXT,
  branch_id     TEXT REFERENCES spa_branch(id),
  group_id      TEXT REFERENCES spa_customer_group(id),
  source_id     TEXT REFERENCES spa_customer_source(id),
  referrer_code TEXT,                              -- mã giới thiệu
  owner_staff_id   TEXT REFERENCES spa_staff(id),  -- NV phụ trách
  contact_staff_id TEXT REFERENCES spa_staff(id),  -- NV liên hệ
  bank_holder   TEXT, bank_name TEXT, bank_account TEXT,
  note          TEXT,
  legacy_id     TEXT,                              -- id hệ thống cũ, phục vụ đối soát
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT NOT NULL DEFAULT (datetime('now')),
  deleted_at    TEXT
);
-- Chống trùng số điện thoại: chỉ xét hồ sơ chưa xoá, nên gộp/xoá xong vẫn nhập lại số đó được.
CREATE UNIQUE INDEX spa_customer_phone_uq ON spa_customer(phone) WHERE deleted_at IS NULL;
CREATE INDEX spa_customer_name_idx ON spa_customer(full_name);
CREATE INDEX spa_customer_group_idx ON spa_customer(group_id);
CREATE INDEX spa_customer_owner_idx ON spa_customer(owner_staff_id);

-- Hồ sơ y tế: 1 khách 1 bản ghi, quyền đọc/ghi tách riêng (customer.medical.*).
CREATE TABLE spa_medical_record (
  customer_id       TEXT PRIMARY KEY REFERENCES spa_customer(id) ON DELETE CASCADE,
  conditions        TEXT,   -- tiền sử bệnh lý đang mắc
  allergies         TEXT,   -- tiền sử mang thai / dị ứng thuốc
  current_need      TEXT,
  consult_guidance  TEXT,
  consult_target    TEXT,
  symptoms          TEXT,
  extra             TEXT,
  updated_at        TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE spa_tag          (id TEXT PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE spa_customer_tag (customer_id TEXT NOT NULL, tag_id TEXT NOT NULL, PRIMARY KEY (customer_id, tag_id));
CREATE INDEX spa_customer_tag_tag_idx ON spa_customer_tag(tag_id);

-- Ảnh trước/sau. card_usage_id để TEXT không FK: bảng spa_card_usage do lát cắt thẻ
-- liệu trình tạo ở migration sau, ràng buộc ở đây sẽ làm migration này không chạy được.
CREATE TABLE spa_photo (
  id            TEXT PRIMARY KEY,
  customer_id   TEXT NOT NULL REFERENCES spa_customer(id),
  card_usage_id TEXT,                                 -- gắn vào đúng buổi, kiểm ở tầng ứng dụng
  phase         TEXT CHECK (phase IN ('truoc','sau')),
  region        TEXT,                                 -- vùng da đầu
  url           TEXT NOT NULL,
  taken_at      TEXT NOT NULL,
  created_by    TEXT REFERENCES spa_staff(id)
);
CREATE INDEX spa_photo_customer_idx ON spa_photo(customer_id, taken_at DESC);

-- Nhóm khách hàng: 3 nhóm khach_hang đang dùng thật ở hệ thống cũ (xem 05-permissions.md mục 1).
INSERT INTO spa_customer_group (id, name, sort) VALUES
  ('cg_lead',   'KH tiềm năng', 1),
  ('cg_return', 'Khách trở lại', 2),
  ('cg_vip',    'Khách VIP',     3);

-- Nguồn khách hàng đang chạy thật.
INSERT INTO spa_customer_source (id, name, sort) VALUES
  ('cs_facebook', 'Facebook',   1),
  ('cs_zalo_oa',  'Zalo OA',    2),
  ('cs_google',   'Google',     3),
  ('cs_referral', 'Giới thiệu', 4),
  ('cs_walkin',   'Walk-in',    5);
