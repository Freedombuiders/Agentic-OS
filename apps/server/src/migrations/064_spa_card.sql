-- Lenxy SMP: gói liệu trình, thẻ liệu trình và thẻ trả trước (ví khách).
-- Chạy sau 061 (khách), 062 (danh mục dịch vụ/sản phẩm), 063 (đơn hàng) nên mọi khoá ngoại
-- tới spa_customer, spa_service, spa_product, spa_order đều có bảng cha sẵn.
-- Nguyên tắc: buổi liệu trình là tiền khách đã trả nhưng chưa nhận dịch vụ → không xoá cứng gì ở đây.

-- ---------------------------------------------------------------------------
-- Gói liệu trình: combo đem bán. Bán xong mới phát hành thành thẻ cho một khách.
-- ---------------------------------------------------------------------------
CREATE TABLE spa_package (
  id             TEXT PRIMARY KEY,
  code           TEXT NOT NULL UNIQUE,
  name           TEXT NOT NULL,                    -- "2.3B PH Phục Hồi Nang Tóc Yếu - 12 Buổi - Toàn Diện"
  scope          TEXT CHECK (scope IN ('theo_vung','nua_dau','nguyen_dau','khac')),
  face_value     INTEGER NOT NULL,                 -- mệnh giá, đồng VND
  discount       INTEGER NOT NULL DEFAULT 0,
  sale_price     INTEGER NOT NULL,                 -- giá bán, đồng VND
  validity_days  INTEGER,                          -- NULL = không giới hạn hạn dùng
  unlimited      INTEGER NOT NULL DEFAULT 0,       -- gói Unlimited: không đếm trần số buổi

  -- Hai trường dưới đây hệ thống cũ KHÔNG có: phác đồ ("mỗi tuần một buổi, xong trong 3 tháng")
  -- bị chôn trong ô ghi chú tự do nên máy không đọc được, không nhắc lịch được,
  -- và không biết thẻ nào đang bị bỏ quên. Tách thành cột để nhắc lịch và đo rủi ro treo buổi.
  session_gap_days   INTEGER,                      -- nhịp buổi: 7 = mỗi tuần một buổi. NULL = không quy định
  finish_within_days INTEGER,                      -- phải dùng hết trong bao nhiêu ngày kể từ ngày phát hành

  note           TEXT,
  status         TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','blocked')),
  legacy_id      TEXT,
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX spa_package_status_idx ON spa_package(status, name);

-- Số buổi của từng dịch vụ trong gói. Đây là thứ sinh ra spa_card_item khi phát hành thẻ.
CREATE TABLE spa_package_service (
  package_id TEXT NOT NULL REFERENCES spa_package(id) ON DELETE CASCADE,
  service_id TEXT NOT NULL REFERENCES spa_service(id),
  sessions   INTEGER NOT NULL,                     -- số buổi, 0 khi gói unlimited
  unit_price INTEGER NOT NULL,
  PRIMARY KEY (package_id, service_id)
);

-- Sản phẩm tặng kèm trong gói (không sinh buổi, chỉ để tính giá vốn và xuất kho).
CREATE TABLE spa_package_product (
  package_id TEXT NOT NULL REFERENCES spa_package(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES spa_product(id),
  qty        INTEGER NOT NULL,
  unit_price INTEGER NOT NULL,
  PRIMARY KEY (package_id, product_id)
);

-- ---------------------------------------------------------------------------
-- Thẻ liệu trình đã phát hành cho một khách cụ thể (THE-LT-141).
-- value = tiền đã thu. Mỗi buổi chưa dùng là một phần của khoản tiền đang treo.
-- ---------------------------------------------------------------------------
CREATE TABLE spa_card (
  id            TEXT PRIMARY KEY,
  code          TEXT NOT NULL UNIQUE,              -- THE-LT-141
  customer_id   TEXT NOT NULL REFERENCES spa_customer(id),
  package_id    TEXT NOT NULL REFERENCES spa_package(id),
  order_id      TEXT REFERENCES spa_order(id),     -- đơn phát hành thẻ
  value         INTEGER NOT NULL,                  -- giá bán tại thời điểm bán (snapshot)
  paid          INTEGER NOT NULL DEFAULT 0,
  expires_at    TEXT,                              -- NULL = không giới hạn
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','done','expired','revoked')),
  note          TEXT,
  legacy_id     TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX spa_card_cust_idx ON spa_card(customer_id, created_at DESC);
CREATE INDEX spa_card_status_idx ON spa_card(status, created_at DESC);

-- Mỗi dịch vụ trong thẻ giữ số buổi riêng (mã hệ thống cũ: THE-LT-41_DV-43).
-- Bất biến: used = số spa_card_usage của item này chưa voided_at.
CREATE TABLE spa_card_item (
  id          TEXT PRIMARY KEY,
  card_id     TEXT NOT NULL REFERENCES spa_card(id) ON DELETE CASCADE,
  service_id  TEXT NOT NULL REFERENCES spa_service(id),
  total       INTEGER NOT NULL,                    -- tổng buổi, 0 khi unlimited
  used        INTEGER NOT NULL DEFAULT 0,
  legacy_code TEXT
);
CREATE INDEX spa_card_item_card_idx ON spa_card_item(card_id);

-- Từng lần trừ buổi: chỉ ghi thêm. Huỷ buổi là ghi voided_at, không bao giờ DELETE.
CREATE TABLE spa_card_usage (
  id           TEXT PRIMARY KEY,
  card_item_id TEXT NOT NULL REFERENCES spa_card_item(id),
  order_id     TEXT NOT NULL REFERENCES spa_order(id),  -- đơn trừ buổi giá trị 0đ
  staff_id     TEXT REFERENCES spa_staff(id),           -- KTV thực hiện
  seq          INTEGER NOT NULL,                        -- buổi thứ mấy
  note         TEXT,
  used_at      TEXT NOT NULL DEFAULT (datetime('now')),
  voided_at    TEXT,                                    -- huỷ buổi: ghi đè, không xoá
  voided_by    TEXT REFERENCES spa_staff(id),
  void_reason  TEXT
);
CREATE INDEX spa_card_usage_item_idx ON spa_card_usage(card_item_id, seq);
CREATE INDEX spa_card_usage_order_idx ON spa_card_usage(order_id);

-- ---------------------------------------------------------------------------
-- Thẻ trả trước (ví khách): tiền nạp trước, tiêu dần. balance không bao giờ âm.
-- ---------------------------------------------------------------------------
CREATE TABLE spa_prepaid_value (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,                     -- "MEMBER"
  face_value    INTEGER NOT NULL,                  -- mệnh giá nạp vào ví
  sale_price    INTEGER NOT NULL,                  -- giá bán mệnh giá đó
  validity_days INTEGER,                           -- NULL = không giới hạn hạn dùng
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','blocked'))
);

CREATE TABLE spa_prepaid_card (
  id          TEXT PRIMARY KEY,
  code        TEXT NOT NULL UNIQUE,                -- THE-TT-7
  customer_id TEXT NOT NULL REFERENCES spa_customer(id),
  value_id    TEXT NOT NULL REFERENCES spa_prepaid_value(id),
  order_id    TEXT REFERENCES spa_order(id),
  face_value  INTEGER NOT NULL,
  paid        INTEGER NOT NULL DEFAULT 0,
  balance     INTEGER NOT NULL,                    -- số dư khả dụng, CHECK chặn âm ở ngay DB
  expires_at  TEXT,
  status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','used_up','expired','revoked')),
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (balance >= 0)
);
CREATE INDEX spa_prepaid_card_cust_idx ON spa_prepaid_card(customer_id, created_at DESC);

-- Sổ cái của ví: âm = tiêu, dương = nạp/hoàn. Không sửa, không xoá dòng cũ.
CREATE TABLE spa_prepaid_txn (
  id         TEXT PRIMARY KEY,
  card_id    TEXT NOT NULL REFERENCES spa_prepaid_card(id),
  amount     INTEGER NOT NULL,
  order_id   TEXT REFERENCES spa_order(id),
  note       TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX spa_prepaid_txn_card_idx ON spa_prepaid_txn(card_id, created_at DESC);

-- Mệnh giá thẻ trả trước duy nhất đang có thật trên hệ thống cũ (ảnh chụp 08/12/2026).
INSERT INTO spa_prepaid_value (id, name, face_value, sale_price, validity_days, status)
VALUES ('ppv_member', 'MEMBER', 5000000, 5000000, NULL, 'active');
