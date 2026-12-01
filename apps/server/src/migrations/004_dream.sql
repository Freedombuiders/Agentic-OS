CREATE TABLE dream_channels (
  id           TEXT PRIMARY KEY,            -- '<nền tảng>:<khoá>' (YouTube: mã UC…, TikTok: @user viết thường)
  platform     TEXT NOT NULL,
  handle       TEXT NOT NULL,
  name         TEXT NOT NULL,
  url          TEXT NOT NULL,
  enabled      INTEGER NOT NULL DEFAULT 1,
  median_views INTEGER,
  median_bucket TEXT,
  last_scan_at TEXT,
  last_error   TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE dream_videos (
  id          TEXT PRIMARY KEY,             -- '<nền tảng>:<mã video>'
  channel_id  TEXT NOT NULL REFERENCES dream_channels(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  url         TEXT NOT NULL,
  thumbnail   TEXT,
  posted_at   INTEGER,                      -- ms
  views       INTEGER,
  likes       INTEGER,
  comments    INTEGER,
  captured_at INTEGER NOT NULL,             -- ms, lần đo gần nhất
  ratio       REAL,
  median      INTEGER,
  age_bucket  TEXT
);
CREATE INDEX idx_dream_videos_channel ON dream_videos (channel_id);
CREATE INDEX idx_dream_videos_ratio ON dream_videos (ratio DESC);

-- Mỗi video giữ số đo mới nhất trong từng nhóm tuổi (để trung vị so cùng độ tuổi).
CREATE TABLE dream_readings (
  video_id TEXT NOT NULL REFERENCES dream_videos(id) ON DELETE CASCADE,
  bucket   TEXT NOT NULL,
  views    INTEGER NOT NULL,
  PRIMARY KEY (video_id, bucket)
);

CREATE TABLE dream_scan_runs (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  trigger       TEXT NOT NULL,
  started_at    TEXT NOT NULL,
  finished_at   TEXT,
  status        TEXT NOT NULL,              -- running | ok | partial | error
  channels_total INTEGER NOT NULL DEFAULT 0,
  channels_done  INTEGER NOT NULL DEFAULT 0,
  channels_ok    INTEGER NOT NULL DEFAULT 0,
  videos_seen    INTEGER NOT NULL DEFAULT 0,
  errors_json    TEXT NOT NULL DEFAULT '[]'
);
