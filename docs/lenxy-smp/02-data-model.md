# 02 — Mô hình dữ liệu

> **Ghi chú (12/2026):** AIOS đã bỏ hẳn SQLite. Mọi bảng nằm ở Postgres; migration ở `apps/server/src/modules/spa/db/migrations/`
> (spa) và `apps/server/src/pg/migrations/` (lõi). Phần dưới mô tả thiết kế ban đầu trên SQLite, giữ làm tham khảo.

SQLite (`better-sqlite3`), đặt trong `apps/server/src/migrations/` theo đúng quy ước sẵn có:
file `NNN_spa_*.sql`, chạy tự động bởi `migrate()` trong `apps/server/src/db.ts`.
Tiền tố bảng: `spa_`. Tiền luôn là **INTEGER đồng VND**, không dùng số thực.
Thời gian là `TEXT` ISO 8601 (`datetime('now')`), đúng như các bảng AIOS hiện có.

## 1. Sơ đồ quan hệ

```mermaid
erDiagram
    spa_customer ||--o{ spa_order : "đặt"
    spa_customer ||--o{ spa_appointment : "hẹn"
    spa_customer ||--o{ spa_card : "sở hữu"
    spa_customer ||--o{ spa_prepaid_card : "sở hữu"
    spa_customer ||--o| spa_medical_record : "hồ sơ y tế"
    spa_customer ||--o{ spa_photo : "ảnh trước/sau"

    spa_order ||--|{ spa_order_line : "gồm"
    spa_order ||--o{ spa_payment : "thu"
    spa_order ||--o{ spa_commission : "sinh"
    spa_order_line }o--o| spa_service : "là dịch vụ"
    spa_order_line }o--o| spa_product : "là sản phẩm"
    spa_order_line }o--o| spa_package : "là gói liệu trình"
    spa_order_line }o--o| spa_card_item : "trừ buổi của"

    spa_package ||--|{ spa_package_service : "định nghĩa buổi"
    spa_package ||--o{ spa_package_product : "tặng kèm"
    spa_package ||--o{ spa_card : "phát hành thành"
    spa_card ||--|{ spa_card_item : "gồm dịch vụ"
    spa_card_item ||--o{ spa_card_usage : "từng buổi"

    spa_service }o--o| spa_service_category : "thuộc"
    spa_service ||--o{ spa_service_consumable : "định mức vật tư"
    spa_service ||--o{ spa_commission_rule : "hoa hồng"
    spa_product }o--o| spa_product_category : "thuộc"
    spa_product }o--o| spa_brand : "nhãn hiệu"
    spa_product ||--o{ spa_stock : "tồn theo kho"
    spa_product ||--o{ spa_stock_move : "biến động"

    spa_stock_doc ||--|{ spa_stock_doc_line : "dòng phiếu"
    spa_stock_doc_line ||--|| spa_stock_move : "sinh"

    spa_appointment ||--o{ spa_appointment_service : "dịch vụ"
    spa_appointment }o--o| spa_staff : "KTV"
    spa_staff ||--o{ spa_commission : "nhận"
    spa_staff }o--|{ spa_role : "thuộc nhóm"
    spa_role }o--|{ spa_permission : "được cấp"

    spa_payment ||--o| spa_cash_entry : "ghi quỹ"
```

## 2. Bảng chính

### 2.1 Khách hàng

```sql
CREATE TABLE spa_customer (
  id            TEXT PRIMARY KEY,
  code          TEXT NOT NULL UNIQUE,              -- KH-00035
  code2         TEXT,                              -- mã khách hàng 2 (hệ thống cũ)
  full_name     TEXT NOT NULL,
  phone         TEXT NOT NULL,                     -- khoá chống trùng, đã chuẩn hoá +84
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
CREATE UNIQUE INDEX spa_customer_phone_uq ON spa_customer(phone) WHERE deleted_at IS NULL;
CREATE INDEX spa_customer_name_idx ON spa_customer(full_name);
```

```sql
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

CREATE TABLE spa_customer_group  (id TEXT PRIMARY KEY, name TEXT NOT NULL, sort INTEGER DEFAULT 0);
CREATE TABLE spa_customer_source (id TEXT PRIMARY KEY, name TEXT NOT NULL, sort INTEGER DEFAULT 0);
CREATE TABLE spa_tag            (id TEXT PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE spa_customer_tag   (customer_id TEXT NOT NULL, tag_id TEXT NOT NULL, PRIMARY KEY (customer_id, tag_id));
```

### 2.2 Dịch vụ & sản phẩm

```sql
CREATE TABLE spa_service_category (id TEXT PRIMARY KEY, name TEXT NOT NULL, sort INTEGER DEFAULT 0);
CREATE TABLE spa_product_category (id TEXT PRIMARY KEY, name TEXT NOT NULL, sort INTEGER DEFAULT 0);
CREATE TABLE spa_brand            (id TEXT PRIMARY KEY, name TEXT NOT NULL);

CREATE TABLE spa_service (
  id           TEXT PRIMARY KEY,
  code         TEXT NOT NULL UNIQUE,               -- DV-00075
  code2        TEXT,
  name         TEXT NOT NULL,
  category_id  TEXT REFERENCES spa_service_category(id),
  price        INTEGER NOT NULL,                   -- VND
  sale_price   INTEGER NOT NULL DEFAULT 0,         -- giá ưu đãi, 0 = không dùng
  duration_min INTEGER NOT NULL,                   -- BẮT BUỘC > 0, khác hệ thống cũ
  sort         INTEGER NOT NULL DEFAULT 0,
  description  TEXT,
  bookable     INTEGER NOT NULL DEFAULT 1,         -- cho đặt online
  status       TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','blocked')),
  legacy_id    TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE spa_product (
  id            TEXT PRIMARY KEY,
  code          TEXT NOT NULL UNIQUE,              -- SP-00071
  sku           TEXT,
  barcode       TEXT,
  name          TEXT NOT NULL,
  kind          TEXT NOT NULL CHECK (kind IN ('ban','tieu_hao','thuoc')),
  brand_id      TEXT REFERENCES spa_brand(id),
  category_id   TEXT REFERENCES spa_product_category(id),
  cost_price    INTEGER,                           -- giá nhập, chỉ vai trò có quyền mới đọc
  price         INTEGER NOT NULL,
  sale_price    INTEGER NOT NULL DEFAULT 0,
  base_unit     TEXT NOT NULL,                     -- hop|chai|lo|cai|vien|ml|mg|lit|kg|typ
  sub_unit      TEXT,                              -- đơn vị quy đổi
  sub_ratio     REAL,                              -- 1 base_unit = sub_ratio sub_unit
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','blocked')),
  legacy_id     TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

-- định mức vật tư tiêu hao cho 1 lần làm dịch vụ
CREATE TABLE spa_service_consumable (
  service_id TEXT NOT NULL REFERENCES spa_service(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES spa_product(id),
  qty        REAL NOT NULL,
  unit       TEXT NOT NULL,
  PRIMARY KEY (service_id, product_id)
);
```

### 2.3 Kho

```sql
CREATE TABLE spa_warehouse (id TEXT PRIMARY KEY, name TEXT NOT NULL, branch_id TEXT, kind TEXT CHECK (kind IN ('ban','tieu_hao')));

CREATE TABLE spa_stock (
  warehouse_id TEXT NOT NULL REFERENCES spa_warehouse(id),
  product_id   TEXT NOT NULL REFERENCES spa_product(id),
  opening_qty  REAL NOT NULL DEFAULT 0,            -- tồn đầu kỳ
  qty          REAL NOT NULL DEFAULT 0,            -- tồn hiện tại, chỉ hệ thống ghi
  PRIMARY KEY (warehouse_id, product_id)
);

CREATE TABLE spa_stock_doc (
  id           TEXT PRIMARY KEY,
  code         TEXT NOT NULL UNIQUE,               -- PN-000012 / PX-000034
  kind         TEXT NOT NULL CHECK (kind IN ('nhap','xuat','kiem_ke')),
  warehouse_id TEXT NOT NULL REFERENCES spa_warehouse(id),
  partner      TEXT,                               -- nhà cung cấp
  status       TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','posted','void')),
  note         TEXT,
  created_by   TEXT NOT NULL REFERENCES spa_staff(id),
  posted_at    TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE spa_stock_doc_line (
  id         TEXT PRIMARY KEY,
  doc_id     TEXT NOT NULL REFERENCES spa_stock_doc(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES spa_product(id),
  qty        REAL NOT NULL,
  unit       TEXT NOT NULL,
  unit_cost  INTEGER
);

-- sổ cái tồn kho: chỉ ghi thêm, không sửa, không xoá
CREATE TABLE spa_stock_move (
  id           TEXT PRIMARY KEY,
  warehouse_id TEXT NOT NULL,
  product_id   TEXT NOT NULL,
  qty          REAL NOT NULL,                      -- dương = nhập, âm = xuất
  unit         TEXT NOT NULL,
  ref_kind     TEXT NOT NULL CHECK (ref_kind IN ('stock_doc','order','service_usage','adjust','migration')),
  ref_id       TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX spa_stock_move_prod_idx ON spa_stock_move(product_id, created_at);
```

### 2.4 Gói & thẻ liệu trình

```sql
-- combo liệu trình: thứ đem bán
CREATE TABLE spa_package (
  id             TEXT PRIMARY KEY,
  code           TEXT NOT NULL UNIQUE,
  name           TEXT NOT NULL,                    -- "2.3B PH Phục Hồi Nang Tóc Yếu - 12 Buổi - Toàn Diện"
  scope          TEXT CHECK (scope IN ('theo_vung','nua_dau','nguyen_dau','khac')),
  face_value     INTEGER NOT NULL,                 -- mệnh giá
  discount       INTEGER NOT NULL DEFAULT 0,
  sale_price     INTEGER NOT NULL,                 -- giá bán
  validity_days  INTEGER,                          -- NULL = không giới hạn
  unlimited      INTEGER NOT NULL DEFAULT 0,       -- gói Unlimited: không đếm trần số buổi
  note           TEXT,
  status         TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','blocked')),
  legacy_id      TEXT
);

CREATE TABLE spa_package_service (
  package_id TEXT NOT NULL REFERENCES spa_package(id) ON DELETE CASCADE,
  service_id TEXT NOT NULL REFERENCES spa_service(id),
  sessions   INTEGER NOT NULL,                     -- số buổi
  unit_price INTEGER NOT NULL,
  PRIMARY KEY (package_id, service_id)
);

CREATE TABLE spa_package_product (
  package_id TEXT NOT NULL REFERENCES spa_package(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES spa_product(id),
  qty        INTEGER NOT NULL,
  unit_price INTEGER NOT NULL,
  PRIMARY KEY (package_id, product_id)
);

-- thẻ đã phát hành cho một khách cụ thể
CREATE TABLE spa_card (
  id            TEXT PRIMARY KEY,
  code          TEXT NOT NULL UNIQUE,              -- THE-LT-141
  customer_id   TEXT NOT NULL REFERENCES spa_customer(id),
  package_id    TEXT NOT NULL REFERENCES spa_package(id),
  order_id      TEXT REFERENCES spa_order(id),     -- đơn phát hành
  value         INTEGER NOT NULL,                  -- giá bán tại thời điểm bán
  paid          INTEGER NOT NULL DEFAULT 0,
  expires_at    TEXT,                              -- NULL = không giới hạn
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','done','expired','revoked')),
  legacy_id     TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

-- mỗi dịch vụ trong thẻ, giữ số buổi riêng (mã cũ: THE-LT-41_DV-43)
CREATE TABLE spa_card_item (
  id          TEXT PRIMARY KEY,
  card_id     TEXT NOT NULL REFERENCES spa_card(id) ON DELETE CASCADE,
  service_id  TEXT NOT NULL REFERENCES spa_service(id),
  total       INTEGER NOT NULL,                    -- tổng buổi, 0 khi unlimited
  used        INTEGER NOT NULL DEFAULT 0,
  legacy_code TEXT
);

-- từng lần trừ buổi: chỉ ghi thêm
CREATE TABLE spa_card_usage (
  id           TEXT PRIMARY KEY,
  card_item_id TEXT NOT NULL REFERENCES spa_card_item(id),
  order_id     TEXT NOT NULL REFERENCES spa_order(id),   -- đơn trừ buổi giá trị 0đ
  staff_id     TEXT REFERENCES spa_staff(id),
  seq          INTEGER NOT NULL,                   -- buổi thứ mấy
  note         TEXT,
  used_at      TEXT NOT NULL DEFAULT (datetime('now')),
  voided_at    TEXT,                               -- huỷ buổi: ghi đè, không xoá
  voided_by    TEXT REFERENCES spa_staff(id),
  void_reason  TEXT
);
```

### 2.5 Thẻ trả trước (ví khách)

```sql
CREATE TABLE spa_prepaid_value (
  id TEXT PRIMARY KEY, name TEXT NOT NULL,         -- "MEMBER"
  face_value INTEGER NOT NULL, sale_price INTEGER NOT NULL,
  validity_days INTEGER,
  status TEXT NOT NULL DEFAULT 'active'
);

CREATE TABLE spa_prepaid_card (
  id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE,
  customer_id TEXT NOT NULL REFERENCES spa_customer(id),
  value_id    TEXT NOT NULL REFERENCES spa_prepaid_value(id),
  order_id    TEXT REFERENCES spa_order(id),
  face_value  INTEGER NOT NULL, paid INTEGER NOT NULL DEFAULT 0,
  balance     INTEGER NOT NULL,                    -- số dư khả dụng
  expires_at  TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','used_up','expired','revoked'))
);

CREATE TABLE spa_prepaid_txn (
  id TEXT PRIMARY KEY,
  card_id TEXT NOT NULL REFERENCES spa_prepaid_card(id),
  amount  INTEGER NOT NULL,                        -- âm = tiêu, dương = nạp/hoàn
  order_id TEXT REFERENCES spa_order(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
```

### 2.6 Đơn hàng & tiền

```sql
CREATE TABLE spa_order (
  id            TEXT PRIMARY KEY,
  code          TEXT NOT NULL UNIQUE,              -- ĐH-124
  customer_id   TEXT REFERENCES spa_customer(id),  -- NULL = khách lẻ
  walkin_name   TEXT, walkin_phone TEXT,
  branch_id     TEXT REFERENCES spa_branch(id),
  kind          TEXT NOT NULL DEFAULT 'ban' CHECK (kind IN ('ban','tru_buoi')),
  subtotal      INTEGER NOT NULL DEFAULT 0,
  discount      INTEGER NOT NULL DEFAULT 0,
  service_charge INTEGER NOT NULL DEFAULT 0,
  vat           INTEGER NOT NULL DEFAULT 0,
  total         INTEGER NOT NULL DEFAULT 0,
  paid          INTEGER NOT NULL DEFAULT 0,
  debt          INTEGER NOT NULL DEFAULT 0,        -- total - paid, cache cho báo cáo
  status        TEXT NOT NULL DEFAULT 'cho_thanh_toan'
                CHECK (status IN ('nhap','cho_thanh_toan','ghi_no','da_thanh_toan','huy')),
  promo_code    TEXT,
  room_bed      TEXT,
  signature_url TEXT,
  note          TEXT,
  created_by    TEXT NOT NULL REFERENCES spa_staff(id),
  ordered_at    TEXT NOT NULL,                     -- giờ bán, sửa được nếu có quyền
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  legacy_id     TEXT
);
CREATE INDEX spa_order_cust_idx ON spa_order(customer_id, ordered_at DESC);
CREATE INDEX spa_order_debt_idx ON spa_order(debt) WHERE debt > 0;

CREATE TABLE spa_order_line (
  id           TEXT PRIMARY KEY,
  order_id     TEXT NOT NULL REFERENCES spa_order(id) ON DELETE CASCADE,
  kind         TEXT NOT NULL CHECK (kind IN ('dich_vu','san_pham','goi_lieu_trinh','the_tra_truoc','tru_buoi')),
  service_id   TEXT REFERENCES spa_service(id),
  product_id   TEXT REFERENCES spa_product(id),
  package_id   TEXT REFERENCES spa_package(id),
  card_item_id TEXT REFERENCES spa_card_item(id),  -- chỉ khi kind = 'tru_buoi'
  name_snapshot TEXT NOT NULL,                     -- tên tại thời điểm bán
  unit_price   INTEGER NOT NULL DEFAULT 0,
  qty          REAL NOT NULL DEFAULT 1,
  discount     INTEGER NOT NULL DEFAULT 0,
  amount       INTEGER NOT NULL DEFAULT 0,         -- unit_price*qty - discount
  staff_id     TEXT REFERENCES spa_staff(id),      -- KTV thực hiện
  note         TEXT
);

CREATE TABLE spa_payment (
  id         TEXT PRIMARY KEY,
  code       TEXT NOT NULL UNIQUE,                 -- #0000144
  order_id   TEXT REFERENCES spa_order(id),
  card_id    TEXT REFERENCES spa_card(id),         -- thu cho thẻ liệu trình
  method     TEXT NOT NULL CHECK (method IN
             ('tien_mat','chuyen_khoan','the_atm','visa_master','momo','mpos',
              'payon_qr','payoo','payoo_qr','tk_thuong','tk_tra_truoc','khac')),
  amount     INTEGER NOT NULL,                     -- âm = hoàn tiền
  paid_at    TEXT NOT NULL,
  created_by TEXT NOT NULL REFERENCES spa_staff(id),
  note       TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE spa_commission (
  id        TEXT PRIMARY KEY,
  order_id  TEXT NOT NULL REFERENCES spa_order(id),
  line_id   TEXT REFERENCES spa_order_line(id),
  staff_id  TEXT NOT NULL REFERENCES spa_staff(id),
  role      TEXT NOT NULL CHECK (role IN ('ke_toan','ktv','marketing','tu_van')),
  basis     TEXT NOT NULL CHECK (basis IN ('tien_tour','phan_tram')),
  rate      REAL NOT NULL DEFAULT 0,
  revenue   INTEGER NOT NULL DEFAULT 0,
  amount    INTEGER NOT NULL,
  paid_at   TEXT
);
```

### 2.7 Lịch hẹn

```sql
CREATE TABLE spa_appointment (
  id          TEXT PRIMARY KEY,
  code        TEXT NOT NULL UNIQUE,                -- UWH9
  customer_id TEXT REFERENCES spa_customer(id),
  walkin_name TEXT, walkin_phone TEXT,
  branch_id   TEXT REFERENCES spa_branch(id),
  kind        TEXT NOT NULL CHECK (kind IN ('cham_soc','lieu_trinh','dieu_tri','mac_dinh')),
  start_at    TEXT NOT NULL,
  end_at      TEXT NOT NULL,                       -- tính từ tổng duration_min dịch vụ
  status      TEXT NOT NULL DEFAULT 'chua_xac_nhan'
              CHECK (status IN ('chua_xac_nhan','xac_nhan','da_den','khong_den','huy','dat_online')),
  source      TEXT NOT NULL DEFAULT 'nhan_vien' CHECK (source IN ('nhan_vien','online','zalo','sms')),
  repeat_rule TEXT,                                -- RRULE rút gọn, NULL = không lặp
  order_id    TEXT REFERENCES spa_order(id),       -- đơn sinh từ lịch
  note        TEXT,
  created_by  TEXT REFERENCES spa_staff(id),
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  legacy_id   TEXT
);
CREATE INDEX spa_appt_time_idx ON spa_appointment(start_at);

CREATE TABLE spa_appointment_service (
  appointment_id TEXT NOT NULL REFERENCES spa_appointment(id) ON DELETE CASCADE,
  service_id     TEXT NOT NULL REFERENCES spa_service(id),
  card_item_id   TEXT REFERENCES spa_card_item(id),  -- nếu buổi này trừ thẻ
  PRIMARY KEY (appointment_id, service_id)
);

CREATE TABLE spa_appointment_staff (
  appointment_id TEXT NOT NULL REFERENCES spa_appointment(id) ON DELETE CASCADE,
  staff_id       TEXT NOT NULL REFERENCES spa_staff(id),
  PRIMARY KEY (appointment_id, staff_id)
);
```

### 2.8 Đội ngũ & quyền

```sql
CREATE TABLE spa_staff (
  id          TEXT PRIMARY KEY,
  code        TEXT NOT NULL UNIQUE,                -- NV-00001
  user_id     TEXT,                                -- liên kết tài khoản AIOS
  full_name   TEXT NOT NULL,
  nickname    TEXT,
  phone       TEXT NOT NULL,
  email       TEXT NOT NULL,
  birthday    TEXT, gender TEXT,
  id_number   TEXT, id_issued_at TEXT, id_issued_by TEXT,
  address     TEXT, province TEXT,
  branch_id   TEXT REFERENCES spa_branch(id),
  hourly_rate INTEGER, shift_rate INTEGER,
  can_login   INTEGER NOT NULL DEFAULT 1,
  bookable    INTEGER NOT NULL DEFAULT 1,          -- cho khách chọn khi đặt online
  status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','blocked')),
  joined_at   TEXT NOT NULL,
  legacy_id   TEXT
);

CREATE TABLE spa_role (
  id   TEXT PRIMARY KEY,
  name TEXT NOT NULL,                              -- Admin, Quản lý, Tư vấn viên, KTV, Marketing, Kế toán
  kind TEXT NOT NULL CHECK (kind IN ('quan_tri','nhan_vien','khach_hang')),
  status TEXT NOT NULL DEFAULT 'active'
);
CREATE TABLE spa_permission      (key TEXT PRIMARY KEY, group_key TEXT NOT NULL, label TEXT NOT NULL, sensitive INTEGER DEFAULT 0);
CREATE TABLE spa_role_permission (role_id TEXT NOT NULL, perm_key TEXT NOT NULL, PRIMARY KEY (role_id, perm_key));
CREATE TABLE spa_staff_role      (staff_id TEXT NOT NULL, role_id TEXT NOT NULL, PRIMARY KEY (staff_id, role_id));

-- hoa hồng cấu hình theo dịch vụ/sản phẩm cho từng vai trò
CREATE TABLE spa_commission_rule (
  id         TEXT PRIMARY KEY,
  target     TEXT NOT NULL CHECK (target IN ('service','product','package')),
  target_id  TEXT NOT NULL,
  role       TEXT NOT NULL CHECK (role IN ('ke_toan','ktv','marketing','tu_van')),
  basis      TEXT NOT NULL CHECK (basis IN ('tien_tour','phan_tram')),
  amount     INTEGER NOT NULL DEFAULT 0,           -- tiền tour
  rate       REAL NOT NULL DEFAULT 0,              -- %
  UNIQUE (target, target_id, role)
);
```

### 2.9 Thu chi, ảnh, nhật ký

```sql
CREATE TABLE spa_cash_category (id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT CHECK (kind IN ('thu','chi')));

CREATE TABLE spa_cash_entry (
  id           TEXT PRIMARY KEY,
  code         TEXT NOT NULL UNIQUE,
  kind         TEXT NOT NULL CHECK (kind IN ('thu','chi')),
  category_id  TEXT REFERENCES spa_cash_category(id),
  amount       INTEGER NOT NULL,
  method       TEXT NOT NULL,
  partner_name TEXT, partner_phone TEXT,
  payment_id   TEXT REFERENCES spa_payment(id),    -- phiếu sinh từ bán hàng
  reason       TEXT,
  branch_id    TEXT,
  created_by   TEXT NOT NULL REFERENCES spa_staff(id),
  entry_at     TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE spa_photo (
  id          TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES spa_customer(id),
  card_usage_id TEXT REFERENCES spa_card_usage(id),  -- gắn vào đúng buổi
  phase       TEXT CHECK (phase IN ('truoc','sau')),
  region      TEXT,                                  -- vùng da đầu
  url         TEXT NOT NULL,
  taken_at    TEXT NOT NULL,
  created_by  TEXT REFERENCES spa_staff(id)
);

CREATE TABLE spa_audit_log (
  id         TEXT PRIMARY KEY,
  entity     TEXT NOT NULL,                        -- spa_order, spa_card_usage, spa_payment...
  entity_id  TEXT NOT NULL,
  action     TEXT NOT NULL,                        -- create|update|void|delete|post
  before_json TEXT,
  after_json  TEXT,
  actor_id   TEXT NOT NULL,
  ip         TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX spa_audit_entity_idx ON spa_audit_log(entity, entity_id, created_at DESC);
```

## 3. Quy ước mã

| Thực thể | Mẫu | Sinh bởi |
|---|---|---|
| Khách hàng | `KH-00035` | chuỗi tăng dần, giữ nguyên mã cũ khi di trú |
| Đơn hàng | `ĐH-124` | chuỗi tăng dần theo chi nhánh |
| Phiếu thu | `#0000144` | chuỗi tăng dần toàn hệ thống |
| Thẻ liệu trình | `THE-LT-141` | chuỗi tăng dần |
| Dịch vụ / Sản phẩm | `DV-00075` / `SP-00071` | chuỗi tăng dần |
| Nhân viên | `NV-00001` | chuỗi tăng dần |
| Lịch hẹn | 4 ký tự `[A-Z0-9]` (`UWH9`) | ngẫu nhiên, dễ đọc qua điện thoại |

## 4. Các giá trị liệt kê (enum)

```ts
// packages/shared/src/spa/enums.ts
export const ORDER_STATUS = ['nhap','cho_thanh_toan','ghi_no','da_thanh_toan','huy'] as const
export const APPT_STATUS  = ['chua_xac_nhan','xac_nhan','da_den','khong_den','huy','dat_online'] as const
export const APPT_KIND    = ['cham_soc','lieu_trinh','dieu_tri','mac_dinh'] as const
export const PAY_METHOD   = ['tien_mat','chuyen_khoan','the_atm','visa_master','momo','mpos',
                             'payon_qr','payoo','payoo_qr','tk_thuong','tk_tra_truoc','khac'] as const
export const PRODUCT_KIND = ['ban','tieu_hao','thuoc'] as const
export const UNIT         = ['hop','chai','lo','cai','vien','ml','mg','lit','kg','typ'] as const
export const STAFF_ROLE   = ['ke_toan','ktv','marketing','tu_van'] as const
export const CARD_STATUS  = ['active','done','expired','revoked'] as const
```

Mỗi enum có bản dịch trong `apps/web/src/i18n/spa.ts`, không hard-code chuỗi tiếng Việt trong component.
