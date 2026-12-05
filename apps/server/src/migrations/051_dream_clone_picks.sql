-- Đề xuất clone (Dream 100): rule của chủ lọc video → danh sách chờ clone. Xem docs/DREAM-CLONE.md.
CREATE TABLE dream_clone_rules (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  name             TEXT NOT NULL,
  channel_ids      TEXT NOT NULL DEFAULT '[]',   -- JSON mảng mã kênh; [] = mọi kênh
  platforms        TEXT NOT NULL DEFAULT '[]',   -- JSON mảng nền tảng; [] = mọi nền tảng
  min_likes        INTEGER NOT NULL DEFAULT 0,
  min_comments     INTEGER NOT NULL DEFAULT 0,
  min_views        INTEGER NOT NULL DEFAULT 0,   -- chỉ áp cho nền tảng có lượt xem
  min_ratio        REAL NOT NULL DEFAULT 0,      -- 0 = không xét
  min_age_hours    INTEGER NOT NULL DEFAULT 48,
  max_age_days     INTEGER NOT NULL DEFAULT 90,
  video_only       INTEGER NOT NULL DEFAULT 1,
  keywords         TEXT NOT NULL DEFAULT '',
  exclude_keywords TEXT NOT NULL DEFAULT '',
  active           INTEGER NOT NULL DEFAULT 1,
  created_at       TEXT NOT NULL
);

CREATE TABLE dream_clone_picks (
  video_id   TEXT PRIMARY KEY REFERENCES dream_videos(id) ON DELETE CASCADE,
  rule_id    INTEGER REFERENCES dream_clone_rules(id) ON DELETE SET NULL,  -- NULL = chủ tự thêm
  status     TEXT NOT NULL DEFAULT 'suggested',                             -- suggested | cloned | dismissed
  created_at TEXT NOT NULL,
  decided_at TEXT,
  task_id    TEXT
);
CREATE INDEX idx_dream_clone_picks_status ON dream_clone_picks (status, created_at);
