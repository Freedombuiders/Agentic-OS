-- Daily Ops: nhân sự check-in/check-out hằng ngày qua bot Telegram, quản lý xem dashboard. docs/DAILY-OPS.md
CREATE TABLE dops_staff (
  id           TEXT PRIMARY KEY,                 -- mã người: thu, quynh, thaolinh…
  name         TEXT NOT NULL,
  title        TEXT NOT NULL DEFAULT '',
  team         TEXT NOT NULL DEFAULT '',
  is_manager   INTEGER NOT NULL DEFAULT 0,       -- 1 = nhận báo cáo sáng/tối, nhận mọi điểm nghẽn
  active       INTEGER NOT NULL DEFAULT 1,
  sort         INTEGER NOT NULL DEFAULT 0,
  tg_user_id   TEXT,                             -- Telegram user id sau khi liên kết
  tg_chat_id   TEXT,                             -- chat riêng với bot
  tg_username  TEXT,
  tg_name      TEXT,
  link_code    TEXT,                             -- mã 6 ký tự để liên kết, xoá khi đã nối
  config       TEXT NOT NULL DEFAULT '{}',       -- JSON DopsStaffConfig: việc hằng ngày, số cần điền, KPI tháng
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX idx_dops_staff_tg ON dops_staff (tg_user_id) WHERE tg_user_id IS NOT NULL;
CREATE UNIQUE INDEX idx_dops_staff_code ON dops_staff (link_code) WHERE link_code IS NOT NULL;

-- Một dòng mỗi người mỗi ngày làm việc (ngày theo giờ Việt Nam).
CREATE TABLE dops_days (
  staff_id     TEXT NOT NULL REFERENCES dops_staff(id) ON DELETE CASCADE,
  date         TEXT NOT NULL,                    -- YYYY-MM-DD
  checkin_at   TEXT,                             -- ISO UTC
  checkout_at  TEXT,
  late_in      INTEGER NOT NULL DEFAULT 0,
  late_out     INTEGER NOT NULL DEFAULT 0,
  plan         TEXT NOT NULL DEFAULT '[]',       -- JSON DopsPlanItem[]
  expected     TEXT NOT NULL DEFAULT '',         -- kết quả dự kiến lúc check-in
  result       TEXT NOT NULL DEFAULT '',         -- kết quả, ghi chú lúc check-out
  carry        TEXT NOT NULL DEFAULT '[]',       -- JSON string[]: việc chuyển sang ngày làm việc sau
  metrics      TEXT NOT NULL DEFAULT '{}',       -- JSON {mã số liệu: số}
  off_reason   TEXT,                             -- khác NULL = nghỉ ngày này
  updated_at   TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (staff_id, date)
);
CREATE INDEX idx_dops_days_date ON dops_days (date);

CREATE TABLE dops_blockers (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  staff_id      TEXT NOT NULL REFERENCES dops_staff(id) ON DELETE CASCADE,
  date          TEXT NOT NULL,
  text          TEXT NOT NULL,
  helper_id     TEXT REFERENCES dops_staff(id) ON DELETE SET NULL,
  status        TEXT NOT NULL DEFAULT 'open',    -- open | resolved
  created_at    TEXT NOT NULL,
  resolved_at   TEXT,
  resolved_by   TEXT,                            -- tên người bấm "Đã xử lý" (hoặc "Quản trị" trên web)
  resolved_note TEXT,
  notified      TEXT NOT NULL DEFAULT '[]'       -- JSON [{chatId, messageId}] các tin đã báo, để sửa khi xử lý xong
);
CREATE INDEX idx_dops_blockers_status ON dops_blockers (status, created_at);

-- Trạng thái hội thoại của từng người với bot (đang ở bước nào của check-in/check-out).
CREATE TABLE dops_sessions (
  tg_user_id  TEXT PRIMARY KEY,
  state       TEXT NOT NULL,
  data        TEXT NOT NULL DEFAULT '{}',
  updated_at  TEXT NOT NULL
);

-- Chống gửi trùng nhắc việc, báo cáo: khoá dạng remind-in:2026-12-08:thu.
CREATE TABLE dops_sent (
  key  TEXT PRIMARY KEY,
  at   TEXT NOT NULL
);

-- Nhật ký thay đổi: liên kết, sửa cấu hình, xử lý nghẽn, sửa ngày.
CREATE TABLE dops_audit (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  at      TEXT NOT NULL,
  actor   TEXT NOT NULL,
  action  TEXT NOT NULL,
  detail  TEXT NOT NULL DEFAULT ''
);
