-- Phòng Kế toán (docs/KE-TOAN.md). Tiền là số nguyên đồng. Hợp đồng kiểu: packages/shared/src/ke-toan.ts.

-- Một hàng: JSON theo ktSettingsSchema.
CREATE TABLE kt_settings (
  id   INTEGER PRIMARY KEY CHECK (id = 1),
  json TEXT NOT NULL DEFAULT '{}'
);

-- Khoản thu/chi định kỳ (lương, thuê, phần mềm…): dự báo dòng tiền + phải trả sắp đến hạn.
CREATE TABLE kt_recurring (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  label      TEXT NOT NULL,
  direction  TEXT NOT NULL CHECK (direction IN ('thu','chi')),
  category   TEXT NOT NULL DEFAULT 'chi-khac',
  amount_vnd INTEGER NOT NULL CHECK (amount_vnd > 0),
  cadence    TEXT NOT NULL CHECK (cadence IN ('tuan','thang','quy','nam')),
  day        INTEGER NOT NULL DEFAULT 1,
  start_date TEXT NOT NULL DEFAULT '',
  end_date   TEXT NOT NULL DEFAULT '',
  active     INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at TEXT
);

-- Mỗi lần nhập file. File gốc giữ ở data/ke-toan/imports/<id>-<tên>.
CREATE TABLE kt_imports (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  file_name  TEXT NOT NULL,
  source     TEXT NOT NULL CHECK (source IN ('sao-ke','so-misa')),
  rows       INTEGER NOT NULL DEFAULT 0,
  added      INTEGER NOT NULL DEFAULT 0,
  date_from  TEXT,
  date_to    TEXT,
  mapping    TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Sổ thu chi chuẩn hoá (từ sao kê, sổ MISA hoặc nhập tay).
CREATE TABLE kt_transactions (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  date           TEXT NOT NULL,                       -- YYYY-MM-DD
  direction      TEXT NOT NULL CHECK (direction IN ('thu','chi')),
  amount_vnd     INTEGER NOT NULL CHECK (amount_vnd > 0),
  category       TEXT NOT NULL DEFAULT 'chua-phan-loai',
  counterparty   TEXT NOT NULL DEFAULT '',
  description    TEXT NOT NULL DEFAULT '',
  doc_no         TEXT NOT NULL DEFAULT '',
  account        TEXT NOT NULL DEFAULT '',
  source         TEXT NOT NULL CHECK (source IN ('sao-ke','so-misa','tay')),
  import_id      INTEGER REFERENCES kt_imports(id) ON DELETE CASCADE,
  crm_payment_id INTEGER REFERENCES crm_payments(id) ON DELETE SET NULL,
  -- chống nhập trùng khi tải lại cùng một sao kê: ngày|hướng|số tiền|số chứng từ|diễn giải đã chuẩn hoá
  dedupe_key     TEXT,
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at     TEXT
);
CREATE INDEX kt_transactions_date ON kt_transactions(date);
CREATE INDEX kt_transactions_import ON kt_transactions(import_id);
CREATE UNIQUE INDEX kt_transactions_dedupe ON kt_transactions(dedupe_key) WHERE dedupe_key IS NOT NULL AND deleted_at IS NULL;

-- Nháp tin nhắc nợ (bot Công nợ hoặc chủ soạn). Chủ duyệt → chuyển thành nháp ở Chăm sóc Zalo (care_drafts).
CREATE TABLE kt_reminders (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  payment_id    INTEGER NOT NULL REFERENCES crm_payments(id) ON DELETE CASCADE,
  contact_id    INTEGER REFERENCES crm_contacts(id) ON DELETE SET NULL,
  level         INTEGER NOT NULL DEFAULT 1 CHECK (level IN (1,2,3)),
  text          TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'nhap' CHECK (status IN ('nhap','da-chuyen','bo-qua')),
  care_draft_id INTEGER,
  created_by    TEXT NOT NULL DEFAULT 'chu',
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX kt_reminders_payment ON kt_reminders(payment_id, created_at);
