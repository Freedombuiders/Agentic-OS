-- Học từ bài đăng: chỉ mục bài ↔ ghi chú, tổng kết tuần, nhật ký bài học, Chờ duyệt, bộ nhớ kiểu mở đầu.
-- Ghi chú nằm trong Kho kiến thức (file .md); các bảng này chỉ là sổ phụ.
CREATE TABLE learn_post_index (
  folder_id  TEXT NOT NULL,
  post_id    TEXT NOT NULL,          -- id dòng mkt_posts
  rel_path   TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (folder_id, post_id)
);

CREATE TABLE learn_weekly (
  year       INTEGER NOT NULL,
  week       INTEGER NOT NULL,
  folder_id  TEXT NOT NULL,
  rel_path   TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (year, week)
);

CREATE TABLE learn_lesson_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  folder_id  TEXT NOT NULL,
  rel_path   TEXT NOT NULL,
  from_state TEXT,
  to_state   TEXT NOT NULL,
  actor      TEXT NOT NULL,          -- 'owner' | 'system:learn' | 'bot:<id>'
  reason     TEXT NOT NULL DEFAULT '',
  at         INTEGER NOT NULL        -- epoch giây
);
CREATE INDEX idx_learn_lesson_log_path ON learn_lesson_log (folder_id, rel_path, id);

CREATE TABLE learn_proposals (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  kind        TEXT NOT NULL,         -- 'new' | 'transition'
  rel_path    TEXT NOT NULL DEFAULT '',
  title       TEXT NOT NULL,
  from_state  TEXT,
  to_state    TEXT,
  reason      TEXT NOT NULL DEFAULT '',
  payload     TEXT,                  -- JSON của giả thuyết mới (kind = 'new')
  proposed_by TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'open',   -- open | accepted | dismissed
  created_at  INTEGER NOT NULL,
  resolved_at INTEGER
);
CREATE INDEX idx_learn_proposals_status ON learn_proposals (status, id);

CREATE TABLE learn_hook_cache (
  hash       TEXT PRIMARY KEY,
  mo_dau     TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
