-- Kho nội dung theo Brendan Kane (docs/CONTENT-KANE.md): format, bảng Gold/Silver/Bronze, giả thuyết, việc sản xuất, URL đã đăng.
-- Cài đặt Kane nằm ở bảng settings, khoá 'kane.settings'.

CREATE TABLE kane_formats (
  id               TEXT PRIMARY KEY,           -- kf_<hex>
  name             TEXT NOT NULL,
  status           TEXT NOT NULL DEFAULT 'watching', -- confirmed | watching | trend
  media            TEXT NOT NULL DEFAULT 'short',    -- short | long | post
  repeat_count     INTEGER NOT NULL DEFAULT 0,
  sources_json     TEXT NOT NULL DEFAULT '[]',
  beats_json       TEXT NOT NULL DEFAULT '[]',
  core_drivers_json TEXT NOT NULL DEFAULT '[]',
  skill            TEXT NOT NULL DEFAULT '',
  baseline_views   INTEGER,
  gold_threshold   INTEGER,
  bronze_threshold INTEGER,
  notes            TEXT NOT NULL DEFAULT '',
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL
);

CREATE TABLE kane_gsb (
  id         TEXT PRIMARY KEY,                 -- kg_<hex>
  format_id  TEXT NOT NULL REFERENCES kane_formats(id) ON DELETE CASCADE,
  video_id   TEXT,
  title      TEXT NOT NULL,
  url        TEXT NOT NULL DEFAULT '',
  views      INTEGER,
  tier       TEXT NOT NULL,                    -- gold | silver | bronze
  eov        TEXT NOT NULL DEFAULT '',
  tactics    TEXT NOT NULL DEFAULT '',
  up_json    TEXT NOT NULL DEFAULT '[0,0,0,0,0]',
  down_json  TEXT NOT NULL DEFAULT '[0,0,0,0]',
  created_at TEXT NOT NULL
);
CREATE INDEX idx_kane_gsb_format ON kane_gsb (format_id);

CREATE TABLE kane_hypotheses (
  id          TEXT PRIMARY KEY,                -- kh_<hex>
  format_id   TEXT NOT NULL REFERENCES kane_formats(id) ON DELETE CASCADE,
  code        TEXT NOT NULL,                   -- H1, H2…
  text        TEXT NOT NULL,
  evidence    TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL DEFAULT 'gia-thuyet',
  lesson_path TEXT,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
CREATE INDEX idx_kane_hyp_format ON kane_hypotheses (format_id);

CREATE TABLE kane_jobs (
  id             TEXT PRIMARY KEY,             -- kj_<hex>
  title          TEXT NOT NULL,
  idea_id        INTEGER,
  format_id      TEXT,
  brand_id       TEXT,
  media          TEXT NOT NULL,
  skill          TEXT NOT NULL DEFAULT '',
  stage          TEXT NOT NULL DEFAULT 'working', -- working | review | approved | published | ranked | discarded
  steps_json     TEXT NOT NULL DEFAULT '{}',
  video_mode     TEXT NOT NULL DEFAULT 'studio',
  after          TEXT NOT NULL DEFAULT 'review',
  platforms_json TEXT NOT NULL DEFAULT '[]',
  score_json     TEXT,
  script         TEXT NOT NULL DEFAULT '',
  asset_url      TEXT,
  content_id     TEXT,
  agent_task_id  TEXT,                         -- kane-produce
  review_task_id TEXT,                         -- kane-review gần nhất
  publish_task_id TEXT,                        -- kane-publish gần nhất
  bot_name       TEXT,
  waiting_for    TEXT,
  scheduled_at   TEXT,
  published_at   TEXT,
  tier           TEXT,
  ratio          REAL,
  rewrites       INTEGER NOT NULL DEFAULT 0,
  events_json    TEXT NOT NULL DEFAULT '[]',
  intent_json    TEXT NOT NULL DEFAULT '{}',
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL
);
CREATE INDEX idx_kane_jobs_stage ON kane_jobs (stage);
CREATE INDEX idx_kane_jobs_idea ON kane_jobs (idea_id);

CREATE TABLE kane_publications (
  job_id    TEXT NOT NULL REFERENCES kane_jobs(id) ON DELETE CASCADE,
  platform  TEXT NOT NULL,
  status    TEXT NOT NULL DEFAULT 'pending',  -- pending | posted | failed | skipped
  url       TEXT,
  account   TEXT,
  auto      INTEGER NOT NULL DEFAULT 0,
  posted_at TEXT,
  error     TEXT,
  h24       REAL,
  h72       REAL,
  d7        REAL,
  PRIMARY KEY (job_id, platform)
);

-- Ý tưởng Dream mở rộng cho Kane. status còn thêm 'assigned', source còn thêm 'bot'.
ALTER TABLE dream_ideas ADD COLUMN format_id TEXT;
ALTER TABLE dream_ideas ADD COLUMN eov TEXT;
ALTER TABLE dream_ideas ADD COLUMN angle TEXT;
ALTER TABLE dream_ideas ADD COLUMN last_dab TEXT NOT NULL DEFAULT '';
ALTER TABLE dream_ideas ADD COLUMN rank INTEGER;
ALTER TABLE dream_ideas ADD COLUMN hypothesis TEXT NOT NULL DEFAULT '';
ALTER TABLE dream_ideas ADD COLUMN media TEXT;
