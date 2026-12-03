-- CRM thông thường: công ty, khách (người liên hệ), cơ hội bán, hợp đồng + đợt thanh toán, hoạt động, việc cần làm.
-- Tiền lưu số nguyên VND. Thời gian ISO (UTC) hoặc ngày YYYY-MM-DD. Xoá = xoá mềm (deleted_at).
-- tags/custom lưu JSON. external_id: mã nguồn ngoài khi nhập (vd "10X-CUS-000001") để nhập lại không bị trùng.

CREATE TABLE crm_companies (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  tax_code    TEXT NOT NULL DEFAULT '',
  industry    TEXT NOT NULL DEFAULT '',
  size        TEXT NOT NULL DEFAULT '',
  website     TEXT NOT NULL DEFAULT '',
  phone       TEXT NOT NULL DEFAULT '',
  email       TEXT NOT NULL DEFAULT '',
  address     TEXT NOT NULL DEFAULT '',
  owner       TEXT NOT NULL DEFAULT '',
  tags        TEXT NOT NULL DEFAULT '[]',
  notes       TEXT NOT NULL DEFAULT '',
  custom      TEXT NOT NULL DEFAULT '{}',
  external_id TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at  TEXT
);
CREATE UNIQUE INDEX crm_companies_ext ON crm_companies(external_id) WHERE external_id IS NOT NULL;

CREATE TABLE crm_contacts (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  phone       TEXT NOT NULL DEFAULT '',
  -- chỉ chữ số, 84… → 0…; dùng tìm trùng
  phone_norm  TEXT NOT NULL DEFAULT '',
  email       TEXT NOT NULL DEFAULT '',
  zalo        TEXT NOT NULL DEFAULT '',
  company_id  INTEGER REFERENCES crm_companies(id) ON DELETE SET NULL,
  position    TEXT NOT NULL DEFAULT '',
  -- lead | tiem-nang | khach-hang | khach-cu | ngung
  lifecycle   TEXT NOT NULL DEFAULT 'lead',
  source      TEXT NOT NULL DEFAULT '',
  owner       TEXT NOT NULL DEFAULT '',
  tags        TEXT NOT NULL DEFAULT '[]',
  address     TEXT NOT NULL DEFAULT '',
  birthday    TEXT NOT NULL DEFAULT '',
  gender      TEXT NOT NULL DEFAULT '',
  website     TEXT NOT NULL DEFAULT '',
  notes       TEXT NOT NULL DEFAULT '',
  custom      TEXT NOT NULL DEFAULT '{}',
  external_id TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at  TEXT
);
CREATE INDEX crm_contacts_company ON crm_contacts(company_id);
CREATE INDEX crm_contacts_phone ON crm_contacts(phone_norm);
CREATE INDEX crm_contacts_lifecycle ON crm_contacts(lifecycle);
CREATE UNIQUE INDEX crm_contacts_ext ON crm_contacts(external_id) WHERE external_id IS NOT NULL;

-- Một khách có thể có nhiều kênh (Zalo, Facebook…): nối với hội thoại ở Chăm sóc.
CREATE TABLE crm_contact_links (
  contact_id INTEGER NOT NULL REFERENCES crm_contacts(id) ON DELETE CASCADE,
  channel    TEXT NOT NULL,          -- zalo | facebook | …
  account_id TEXT NOT NULL DEFAULT '',
  peer_id    TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (channel, account_id, peer_id)
);
CREATE INDEX crm_contact_links_contact ON crm_contact_links(contact_id);

CREATE TABLE crm_deals (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  title          TEXT NOT NULL,
  contact_id     INTEGER REFERENCES crm_contacts(id) ON DELETE SET NULL,
  company_id     INTEGER REFERENCES crm_companies(id) ON DELETE SET NULL,
  -- id giai đoạn trong cài đặt (mặc định: moi, da-lien-he, tu-van, bao-gia, dam-phan, thang, thua)
  stage          TEXT NOT NULL DEFAULT 'moi',
  value_vnd      INTEGER,
  expected_close TEXT NOT NULL DEFAULT '',
  -- slug sản phẩm trong "Sản phẩm & dịch vụ" hoặc chữ tự do
  product        TEXT NOT NULL DEFAULT '',
  source         TEXT NOT NULL DEFAULT '',
  owner          TEXT NOT NULL DEFAULT '',
  lost_reason    TEXT NOT NULL DEFAULT '',
  closed_at      TEXT,
  notes          TEXT NOT NULL DEFAULT '',
  -- thứ tự thẻ trong cột Kanban
  position       REAL NOT NULL DEFAULT 0,
  external_id    TEXT,
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at     TEXT
);
CREATE INDEX crm_deals_stage ON crm_deals(stage);
CREATE INDEX crm_deals_contact ON crm_deals(contact_id);
CREATE UNIQUE INDEX crm_deals_ext ON crm_deals(external_id) WHERE external_id IS NOT NULL;

CREATE TABLE crm_contracts (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  -- số hợp đồng tự đặt hoặc tự sinh (HD-2026-0001)
  code        TEXT NOT NULL DEFAULT '',
  title       TEXT NOT NULL DEFAULT '',
  contact_id  INTEGER REFERENCES crm_contacts(id) ON DELETE SET NULL,
  company_id  INTEGER REFERENCES crm_companies(id) ON DELETE SET NULL,
  deal_id     INTEGER REFERENCES crm_deals(id) ON DELETE SET NULL,
  seller      TEXT NOT NULL DEFAULT '',  -- pháp nhân bán (vd Freedom Builders, Rocket Global Technology)
  signed_at   TEXT NOT NULL DEFAULT '',
  start_at    TEXT NOT NULL DEFAULT '',
  end_at      TEXT NOT NULL DEFAULT '',
  value_vnd   INTEGER,
  discount_vnd INTEGER NOT NULL DEFAULT 0,
  -- nhap | da-ky | dang-thuc-hien | hoan-thanh | huy
  status      TEXT NOT NULL DEFAULT 'nhap',
  notes       TEXT NOT NULL DEFAULT '',
  external_id TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at  TEXT
);
CREATE INDEX crm_contracts_contact ON crm_contracts(contact_id);
CREATE UNIQUE INDEX crm_contracts_ext ON crm_contracts(external_id) WHERE external_id IS NOT NULL;

-- Đợt thanh toán. Hợp đồng không chia đợt = một đợt.
CREATE TABLE crm_payments (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  contract_id INTEGER NOT NULL REFERENCES crm_contracts(id) ON DELETE CASCADE,
  label       TEXT NOT NULL DEFAULT '',
  due_date    TEXT NOT NULL DEFAULT '',
  amount_vnd  INTEGER NOT NULL DEFAULT 0,
  paid_at     TEXT,
  paid_vnd    INTEGER,
  note        TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX crm_payments_contract ON crm_payments(contract_id);

-- Dòng thời gian: ghi chú, gọi, tin nhắn, email, gặp mặt; "he-thong" = máy ghi (đổi giai đoạn, tạo hợp đồng…).
CREATE TABLE crm_activities (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  type        TEXT NOT NULL DEFAULT 'ghi-chu',
  body        TEXT NOT NULL DEFAULT '',
  at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  by          TEXT NOT NULL DEFAULT '',
  contact_id  INTEGER REFERENCES crm_contacts(id) ON DELETE CASCADE,
  company_id  INTEGER REFERENCES crm_companies(id) ON DELETE CASCADE,
  deal_id     INTEGER REFERENCES crm_deals(id) ON DELETE CASCADE,
  contract_id INTEGER REFERENCES crm_contracts(id) ON DELETE CASCADE,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX crm_activities_contact ON crm_activities(contact_id, at);
CREATE INDEX crm_activities_company ON crm_activities(company_id, at);
CREATE INDEX crm_activities_deal ON crm_activities(deal_id, at);

CREATE TABLE crm_tasks (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  title       TEXT NOT NULL,
  -- YYYY-MM-DD hoặc YYYY-MM-DDTHH:MM (giờ máy)
  due_at      TEXT NOT NULL DEFAULT '',
  done_at     TEXT,
  owner       TEXT NOT NULL DEFAULT '',
  notes       TEXT NOT NULL DEFAULT '',
  contact_id  INTEGER REFERENCES crm_contacts(id) ON DELETE CASCADE,
  company_id  INTEGER REFERENCES crm_companies(id) ON DELETE CASCADE,
  deal_id     INTEGER REFERENCES crm_deals(id) ON DELETE CASCADE,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX crm_tasks_due ON crm_tasks(done_at, due_at);
CREATE INDEX crm_tasks_contact ON crm_tasks(contact_id);

-- Cài đặt CRM (giai đoạn, nguồn, nhãn, người phụ trách, trường riêng): key → JSON.
CREATE TABLE crm_settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
