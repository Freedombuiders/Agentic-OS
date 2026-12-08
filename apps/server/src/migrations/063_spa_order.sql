-- Lenxy SMP — đơn hàng & tiền (lát cắt bán hàng).
-- Chạy sau 060_spa_core.sql (spa_branch, spa_staff, spa_seq, spa_audit_log),
-- 061_spa_customer.sql (spa_customer) và 062_spa_catalog.sql (spa_service, spa_product).
--
-- THỨ TỰ MIGRATION — vì sao thiếu vài khoá ngoại:
--   spa_package và spa_card_item nằm ở 064_spa_card.sql, chạy SAU file này.
--   SQLite kiểm khoá ngoại lúc GHI chứ không lúc CREATE TABLE, nhưng khai REFERENCES tới
--   bảng chưa tồn tại sẽ làm mọi lệnh INSERT vào spa_order_line chết với "no such table"
--   nếu 064 chưa chạy. Nên các cột đó để kiểu TEXT trần kèm chú thích; ràng buộc được
--   bảo đảm ở tầng repo (kiểm tra bảng tồn tại rồi mới đối chiếu).

-- ---------------------------------------------------------------- đơn hàng
CREATE TABLE spa_order (
  id            TEXT PRIMARY KEY,
  code          TEXT NOT NULL UNIQUE,              -- ĐH-124
  customer_id   TEXT REFERENCES spa_customer(id),  -- NULL = khách lẻ
  walkin_name   TEXT, walkin_phone TEXT,
  branch_id     TEXT REFERENCES spa_branch(id),
  kind          TEXT NOT NULL DEFAULT 'ban' CHECK (kind IN ('ban','tru_buoi')),

  -- Tiền: số nguyên VND. Mọi con số dưới đây do server tính lại từ spa_order_line
  -- theo đúng thứ tự ở 04-business-rules.md mục 1; client gửi lên chỉ để đối chiếu.
  subtotal       INTEGER NOT NULL DEFAULT 0,       -- Σ amount(line)
  discount       INTEGER NOT NULL DEFAULT 0,       -- giảm giá cấp đơn đã chốt thành tiền
  service_charge INTEGER NOT NULL DEFAULT 0,
  vat            INTEGER NOT NULL DEFAULT 0,
  total          INTEGER NOT NULL DEFAULT 0,
  paid           INTEGER NOT NULL DEFAULT 0,       -- Σ spa_payment.amount (phiếu âm = hoàn tiền)
  debt           INTEGER NOT NULL DEFAULT 0,       -- max(total - paid, 0), cache cho báo cáo

  -- Tham số tính tiền: phải lưu lại thì mới tính lại được total từ các dòng (bất biến 1).
  -- discount_percent và discount_amount loại trừ nhau trong UI nhưng schema giữ cả hai
  -- để di trú dữ liệu hệ thống cũ (04-business-rules.md mục 1).
  discount_amount        INTEGER NOT NULL DEFAULT 0,
  discount_percent       REAL    NOT NULL DEFAULT 0,
  service_charge_percent REAL    NOT NULL DEFAULT 0,
  vat_percent            REAL    NOT NULL DEFAULT 0,

  status        TEXT NOT NULL DEFAULT 'cho_thanh_toan'
                CHECK (status IN ('nhap','cho_thanh_toan','ghi_no','da_thanh_toan','huy')),
  promo_code    TEXT,
  room_bed      TEXT,
  signature_url TEXT,
  note          TEXT,

  -- Người phụ trách dùng để chia hoa hồng cho vai trò không phải KTV
  -- (04-business-rules.md mục 5: "ngược lại lấy người phụ trách tương ứng trên đơn").
  consultant_staff_id TEXT REFERENCES spa_staff(id),
  marketing_staff_id  TEXT REFERENCES spa_staff(id),

  created_by    TEXT NOT NULL REFERENCES spa_staff(id),
  ordered_at    TEXT NOT NULL,                     -- giờ bán, sửa được nếu có quyền
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT,
  -- Huỷ đơn không xoá bản ghi: chỉ đổi status và ghi dấu vết (bất biến 5).
  cancelled_at  TEXT,
  cancelled_by  TEXT REFERENCES spa_staff(id),
  cancel_reason TEXT,
  legacy_id     TEXT
);
CREATE INDEX spa_order_cust_idx   ON spa_order(customer_id, ordered_at DESC);
CREATE INDEX spa_order_debt_idx   ON spa_order(debt) WHERE debt > 0;
CREATE INDEX spa_order_status_idx ON spa_order(status, ordered_at DESC);
CREATE INDEX spa_order_time_idx   ON spa_order(ordered_at DESC);
CREATE INDEX spa_order_legacy_idx ON spa_order(legacy_id);

-- ---------------------------------------------------------------- dòng đơn
CREATE TABLE spa_order_line (
  id           TEXT PRIMARY KEY,
  order_id     TEXT NOT NULL REFERENCES spa_order(id) ON DELETE CASCADE,
  kind         TEXT NOT NULL CHECK (kind IN ('dich_vu','san_pham','goi_lieu_trinh','the_tra_truoc','tru_buoi')),
  service_id   TEXT REFERENCES spa_service(id),
  product_id   TEXT REFERENCES spa_product(id),
  -- Không khai REFERENCES spa_package(id): bảng đó ở migration 064, chạy sau file này.
  package_id   TEXT,
  -- Không khai REFERENCES spa_card_item(id): cũng ở migration 064. Chỉ có giá trị khi kind = 'tru_buoi'.
  card_item_id TEXT,
  -- Không khai REFERENCES spa_prepaid_value(id): bảng thẻ trả trước cũng nằm ở migration sau.
  prepaid_value_id TEXT,

  name_snapshot TEXT NOT NULL,                     -- ảnh chụp tên tại thời điểm bán, không đổi theo danh mục
  unit_price   INTEGER NOT NULL DEFAULT 0,         -- ảnh chụp giá tại thời điểm bán
  qty          REAL NOT NULL DEFAULT 1,
  discount     INTEGER NOT NULL DEFAULT 0,         -- giảm giá riêng của dòng
  amount       INTEGER NOT NULL DEFAULT 0,         -- round(unit_price * qty) - discount
  staff_id     TEXT REFERENCES spa_staff(id),      -- KTV thực hiện, dùng để chia hoa hồng
  note         TEXT,
  sort         INTEGER NOT NULL DEFAULT 0          -- giữ đúng thứ tự khách thấy trên hoá đơn
);
CREATE INDEX spa_order_line_order_idx ON spa_order_line(order_id, sort);
CREATE INDEX spa_order_line_staff_idx ON spa_order_line(staff_id);
CREATE INDEX spa_order_line_card_idx  ON spa_order_line(card_item_id);

-- ---------------------------------------------------------------- phiếu thu
-- Chỉ ghi thêm. Không bao giờ UPDATE amount hay DELETE một phiếu đã lập:
-- phiếu sai thì lập phiếu đối ứng trỏ về nó qua reverses_payment_id (bất biến 5).
CREATE TABLE spa_payment (
  id         TEXT PRIMARY KEY,
  code       TEXT NOT NULL UNIQUE,                 -- #0000144
  order_id   TEXT REFERENCES spa_order(id),
  -- Không khai REFERENCES spa_card(id): bảng thẻ liệu trình ở migration 064, chạy sau.
  card_id    TEXT,
  method     TEXT NOT NULL CHECK (method IN
             ('tien_mat','chuyen_khoan','the_atm','visa_master','momo','mpos',
              'payon_qr','payoo','payoo_qr','tk_thuong','tk_tra_truoc','khac')),
  amount     INTEGER NOT NULL,                     -- âm = hoàn tiền hoặc phiếu đối ứng
  paid_at    TEXT NOT NULL,
  created_by TEXT NOT NULL REFERENCES spa_staff(id),
  note       TEXT,
  reverses_payment_id TEXT REFERENCES spa_payment(id),  -- phiếu đối ứng trỏ về phiếu gốc
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  legacy_id  TEXT
);
CREATE INDEX spa_payment_order_idx   ON spa_payment(order_id, paid_at);
CREATE INDEX spa_payment_method_idx  ON spa_payment(method, paid_at);
CREATE INDEX spa_payment_time_idx    ON spa_payment(paid_at DESC);
CREATE INDEX spa_payment_reverse_idx ON spa_payment(reverses_payment_id);

-- ---------------------------------------------------------------- hoa hồng
CREATE TABLE spa_commission (
  id        TEXT PRIMARY KEY,
  order_id  TEXT NOT NULL REFERENCES spa_order(id) ON DELETE CASCADE,
  line_id   TEXT REFERENCES spa_order_line(id) ON DELETE CASCADE,
  staff_id  TEXT NOT NULL REFERENCES spa_staff(id),
  role      TEXT NOT NULL CHECK (role IN ('ke_toan','ktv','marketing','tu_van')),
  basis     TEXT NOT NULL CHECK (basis IN ('tien_tour','phan_tram')),
  rate      REAL NOT NULL DEFAULT 0,
  revenue   INTEGER NOT NULL DEFAULT 0,            -- line.amount (sau giảm giá dòng)
  amount    INTEGER NOT NULL,
  paid_at   TEXT,
  note      TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX spa_commission_order_idx ON spa_commission(order_id);
CREATE INDEX spa_commission_staff_idx ON spa_commission(staff_id, paid_at);

-- ---------------------------------------------------------------- Idempotency-Key
-- 03-api-spec.md: mọi endpoint ghi nhận Idempotency-Key tuỳ chọn, trùng key trong 24h
-- trả lại kết quả cũ. Bảng dùng chung cho mọi lát cắt spa nên khai IF NOT EXISTS —
-- lát cắt nào chạy trước thì tạo, các lát sau dùng lại.
CREATE TABLE IF NOT EXISTS spa_idempotency (
  key          TEXT NOT NULL,
  scope        TEXT NOT NULL,                      -- METHOD + đường dẫn, để cùng key khác endpoint không đụng nhau
  status       INTEGER NOT NULL,
  response_json TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (key, scope)
);
CREATE INDEX IF NOT EXISTS spa_idempotency_time_idx ON spa_idempotency(created_at);
