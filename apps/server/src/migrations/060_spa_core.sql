-- Lenxy SMP: bảng nền. Mọi bảng spa_* khác tham chiếu tới đây nên file này phải chạy trước.
CREATE TABLE spa_branch (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  address    TEXT,
  phone      TEXT,
  active     INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE spa_staff (
  id          TEXT PRIMARY KEY,
  code        TEXT NOT NULL UNIQUE,
  user_id     TEXT,
  full_name   TEXT NOT NULL,
  nickname    TEXT,
  phone       TEXT NOT NULL,
  email       TEXT NOT NULL,
  birthday    TEXT,
  gender      TEXT CHECK (gender IN ('nam','nu','khac')),
  id_number   TEXT, id_issued_at TEXT, id_issued_by TEXT,
  address     TEXT, province TEXT,
  branch_id   TEXT REFERENCES spa_branch(id),
  hourly_rate INTEGER, shift_rate INTEGER,
  can_login   INTEGER NOT NULL DEFAULT 1,
  bookable    INTEGER NOT NULL DEFAULT 1,
  status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','blocked')),
  joined_at   TEXT NOT NULL,
  legacy_id   TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE spa_role (
  id     TEXT PRIMARY KEY,
  name   TEXT NOT NULL,
  kind   TEXT NOT NULL CHECK (kind IN ('quan_tri','nhan_vien','khach_hang')),
  status TEXT NOT NULL DEFAULT 'active',
  sort   INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE spa_permission (
  key       TEXT PRIMARY KEY,
  group_key TEXT NOT NULL,
  label     TEXT NOT NULL,
  sensitive INTEGER NOT NULL DEFAULT 0,
  sort      INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE spa_role_permission (
  role_id  TEXT NOT NULL REFERENCES spa_role(id) ON DELETE CASCADE,
  perm_key TEXT NOT NULL REFERENCES spa_permission(key) ON DELETE CASCADE,
  PRIMARY KEY (role_id, perm_key)
);

CREATE TABLE spa_staff_role (
  staff_id TEXT NOT NULL REFERENCES spa_staff(id) ON DELETE CASCADE,
  role_id  TEXT NOT NULL REFERENCES spa_role(id) ON DELETE CASCADE,
  PRIMARY KEY (staff_id, role_id)
);

-- Nhật ký bất biến cho mọi thao tác chạm vào tiền hoặc số buổi.
CREATE TABLE spa_audit_log (
  id          TEXT PRIMARY KEY,
  entity      TEXT NOT NULL,
  entity_id   TEXT NOT NULL,
  action      TEXT NOT NULL,
  before_json TEXT,
  after_json  TEXT,
  actor_id    TEXT NOT NULL,
  ip          TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX spa_audit_entity_idx ON spa_audit_log(entity, entity_id, created_at DESC);

-- Bộ đếm sinh mã: KH-00035, ĐH-124, THE-LT-141, #0000144…
CREATE TABLE spa_seq (
  name TEXT PRIMARY KEY,
  next INTEGER NOT NULL
);
INSERT INTO spa_seq (name, next) VALUES
  ('customer', 1), ('order', 1), ('payment', 1), ('card', 1), ('prepaid_card', 1),
  ('service', 1), ('product', 1), ('staff', 1), ('package', 1),
  ('stock_doc_in', 1), ('stock_doc_out', 1), ('cash', 1), ('appointment', 1);

INSERT INTO spa_branch (id, name) VALUES ('br_main', 'Tân Bình · HCM');
INSERT INTO spa_role (id, name, kind, sort) VALUES
  ('role_admin','Admin','quan_tri',1), ('role_manager','Quản lý','quan_tri',2),
  ('role_consultant','Tư vấn viên','nhan_vien',3), ('role_tech','KTV','nhan_vien',4),
  ('role_marketing','Marketing','nhan_vien',5), ('role_accountant','Kế toán','nhan_vien',6),
  ('role_cus_lead','KH tiềm năng','khach_hang',7), ('role_cus_return','Khách trở lại','khach_hang',8),
  ('role_cus_vip','Khách VIP','khach_hang',9);
