-- Dream 100 mở rộng: phân tích sâu, kho hook, ý tưởng, quy tắc tự động, kịch bản, bộ lọc đã lưu.

-- Kênh: số người theo dõi (lọc theo cỡ kênh), nhóm (ví dụ "Marketing"), kênh ẩn cho video dán tay.
ALTER TABLE dream_channels ADD COLUMN followers INTEGER;
ALTER TABLE dream_channels ADD COLUMN grp TEXT;
ALTER TABLE dream_channels ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0;

-- Video: nền tảng riêng (video dán tay nằm dưới kênh ẩn '_manual'), số chia sẻ, chú thích, thời lượng.
ALTER TABLE dream_videos ADD COLUMN platform TEXT;
ALTER TABLE dream_videos ADD COLUMN shares INTEGER;
ALTER TABLE dream_videos ADD COLUMN description TEXT;
ALTER TABLE dream_videos ADD COLUMN duration_s INTEGER;
ALTER TABLE dream_videos ADD COLUMN manual INTEGER NOT NULL DEFAULT 0;

-- Kênh ẩn chứa video dán link tay (không hiện ở danh sách kênh, không tính vào giới hạn 100).
INSERT OR IGNORE INTO dream_channels (id, platform, handle, name, url, enabled, hidden)
VALUES ('_manual', 'youtube', '_manual', 'Video dán tay', '', 0, 1);

CREATE TABLE dream_analyses (
  video_id          TEXT PRIMARY KEY REFERENCES dream_videos(id) ON DELETE CASCADE,
  status            TEXT NOT NULL,          -- queued | running | done | error
  trigger           TEXT NOT NULL DEFAULT 'manual', -- manual | auto
  step              TEXT,                   -- bước đang làm (hiện cho người dùng)
  error             TEXT,
  transcript        TEXT,
  transcript_source TEXT,                   -- subtitles | whisper | none
  cuts_json         TEXT,                   -- {"cuts":[giây...],"avgShotS":n,"durationS":n}
  ocr_text          TEXT,                   -- chữ đọc được trên khung hình đầu (tesseract)
  result_json       TEXT,                   -- DreamAnalysisResult (đã kiểm bằng zod)
  bot_name          TEXT,
  queued_at         INTEGER NOT NULL,       -- ms
  started_at        INTEGER,
  finished_at       INTEGER
);
CREATE INDEX idx_dream_analyses_status ON dream_analyses (status);

CREATE TABLE dream_hooks (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  video_id      TEXT REFERENCES dream_videos(id) ON DELETE SET NULL,
  category      TEXT NOT NULL,
  formula       TEXT NOT NULL,              -- công thức có chỗ trống [..]
  example       TEXT NOT NULL,              -- câu hook gốc
  source_handle TEXT,
  source_views  INTEGER,
  created_at    INTEGER NOT NULL
);

CREATE TABLE dream_ideas (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  video_id    TEXT REFERENCES dream_videos(id) ON DELETE SET NULL,
  title       TEXT NOT NULL,
  summary     TEXT NOT NULL DEFAULT '',
  angles_json TEXT NOT NULL DEFAULT '[]',   -- góc khai thác khác nhau (string[])
  notes       TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL DEFAULT 'inbox', -- inbox | shortlist | discarded
  source      TEXT NOT NULL DEFAULT 'manual', -- manual | auto
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);
CREATE UNIQUE INDEX idx_dream_ideas_video ON dream_ideas (video_id) WHERE video_id IS NOT NULL;

CREATE TABLE dream_rules (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  name           TEXT NOT NULL,
  channel_id     TEXT,                      -- NULL = mọi kênh
  min_ratio      REAL NOT NULL DEFAULT 3,
  min_views      INTEGER NOT NULL DEFAULT 1000,
  min_engagement REAL NOT NULL DEFAULT 0,   -- phần trăm, ví dụ 2 = 2%
  max_age_days   INTEGER NOT NULL DEFAULT 30,
  daily_limit    INTEGER NOT NULL DEFAULT 5,
  active         INTEGER NOT NULL DEFAULT 1,
  created_at     INTEGER NOT NULL
);

CREATE TABLE dream_scripts (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  idea_id     INTEGER REFERENCES dream_ideas(id) ON DELETE SET NULL,
  title       TEXT NOT NULL,
  step        TEXT NOT NULL DEFAULT 'topic', -- topic | research | hook | script
  topic       TEXT NOT NULL DEFAULT '',
  research    TEXT NOT NULL DEFAULT '',
  hooks_json  TEXT NOT NULL DEFAULT '[]',   -- DreamScriptHook[]
  chosen_hook TEXT NOT NULL DEFAULT '',
  body        TEXT NOT NULL DEFAULT '',
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);

CREATE TABLE dream_saved_filters (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL,
  query_json TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
