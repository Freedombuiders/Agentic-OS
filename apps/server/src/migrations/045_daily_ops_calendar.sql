-- Daily Ops › Lịch chung: Google Calendar làm gốc, Telegram để nhập lịch và nhắc. docs/DAILY-OPS.md mục 5.
-- Bảng này là bản sao cục bộ để nhắc, đưa vào check-in và báo cáo; pending = 1 nghĩa là còn thay đổi chưa đẩy lên Google.
CREATE TABLE dops_events (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  google_id    TEXT,                             -- id sự kiện trên Google Calendar (NULL = chưa đẩy lên)
  kind         TEXT NOT NULL DEFAULT 'khac',      -- DOPS_EVENT_KINDS
  title        TEXT NOT NULL,
  start_at     TEXT NOT NULL,                    -- ISO UTC; lịch cả ngày = nửa đêm giờ địa phương
  end_at       TEXT NOT NULL,                    -- ISO UTC; lịch cả ngày = nửa đêm sau ngày cuối
  all_day      INTEGER NOT NULL DEFAULT 0,
  location     TEXT NOT NULL DEFAULT '',
  description  TEXT NOT NULL DEFAULT '',
  attendees    TEXT NOT NULL DEFAULT '[]',       -- JSON mã nhân sự
  guests       TEXT NOT NULL DEFAULT '[]',       -- JSON email ngoài đội
  created_by   TEXT,                             -- mã nhân sự tạo (NULL = tạo trên web hoặc trên Google)
  source       TEXT NOT NULL DEFAULT 'telegram', -- telegram | web | google
  status       TEXT NOT NULL DEFAULT 'confirmed',-- confirmed | cancelled
  html_link    TEXT,
  pending      INTEGER NOT NULL DEFAULT 1,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);
CREATE UNIQUE INDEX idx_dops_events_google ON dops_events (google_id) WHERE google_id IS NOT NULL;
CREATE INDEX idx_dops_events_start ON dops_events (start_at);
CREATE INDEX idx_dops_events_pending ON dops_events (pending) WHERE pending = 1;

-- Việc chuẩn bị cho một lịch: vào check-in của người phụ trách; tick xong ở Telegram thì cập nhật ở đây.
CREATE TABLE dops_event_prep (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id  INTEGER NOT NULL REFERENCES dops_events(id) ON DELETE CASCADE,
  label     TEXT NOT NULL,
  owner_id  TEXT REFERENCES dops_staff(id) ON DELETE SET NULL,
  done      INTEGER NOT NULL DEFAULT 0,
  done_at   TEXT,
  sort      INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_dops_event_prep_event ON dops_event_prep (event_id);
CREATE INDEX idx_dops_event_prep_owner ON dops_event_prep (owner_id, done);
