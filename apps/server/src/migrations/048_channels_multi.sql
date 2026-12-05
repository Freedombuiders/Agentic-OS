-- Vận hành nhiều kênh (docs/GROWTH-OS-ARCHITECTURE-REVIEW-2026-12-04.md, Đợt 0–1).
-- 1. Hồ sơ kênh: chủ đề, nhân vật, khung giờ, người phụ trách, mức tự động. Brand của kênh vẫn nằm trong hồ sơ Brain (brand.channelIds).
CREATE TABLE mkt_channel_profiles (
  channel_id     TEXT PRIMARY KEY,               -- mkt_channels.id
  topic          TEXT NOT NULL DEFAULT '',
  audience       TEXT NOT NULL DEFAULT '',
  pillars_json   TEXT NOT NULL DEFAULT '[]',
  language       TEXT NOT NULL DEFAULT 'vi',
  goal           TEXT NOT NULL DEFAULT '',
  persona_id     TEXT,
  look_id        TEXT,
  voice_id       TEXT,
  video_mode     TEXT,
  template_ref   TEXT,
  aspect         TEXT NOT NULL DEFAULT '9:16',
  media_json     TEXT NOT NULL DEFAULT '[]',
  slots_json     TEXT NOT NULL DEFAULT '[]',     -- [{dow, time}]
  owner_id       TEXT,
  reviewer_id    TEXT,
  mode           TEXT NOT NULL DEFAULT 'review', -- manual | review | auto
  notes          TEXT NOT NULL DEFAULT '',
  updated_at     TEXT NOT NULL
);

-- 2. Mỗi lần đăng là một kênh cụ thể (trước đây một nền tảng). Dòng cũ nhận kênh giả "unassigned:<platform>".
CREATE TABLE kane_publications_new (
  job_id        TEXT NOT NULL REFERENCES kane_jobs(id) ON DELETE CASCADE,
  channel_id    TEXT NOT NULL,
  platform      TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'pending',  -- pending | posted | failed | skipped
  hook          TEXT NOT NULL DEFAULT '',
  caption       TEXT NOT NULL DEFAULT '',
  slot_at       TEXT,
  url           TEXT,
  external_id   TEXT,
  account       TEXT,
  auto          INTEGER NOT NULL DEFAULT 0,
  posted_at     TEXT,
  error         TEXT,
  tries         INTEGER NOT NULL DEFAULT 0,
  next_try_at   TEXT,
  h24           REAL,
  h72           REAL,
  d7            REAL,
  h24_asked_at  TEXT,
  h72_asked_at  TEXT,
  d7_asked_at   TEXT,
  tier          TEXT,
  ratio         REAL,
  PRIMARY KEY (job_id, channel_id)
);
INSERT INTO kane_publications_new (job_id, channel_id, platform, status, url, account, auto, posted_at, error, h24, h72, d7, h24_asked_at, h72_asked_at, d7_asked_at)
  SELECT job_id, 'unassigned:' || platform, platform, status, url, account, auto, posted_at, error, h24, h72, d7, h24_asked_at, h72_asked_at, d7_asked_at FROM kane_publications;
DROP TABLE kane_publications;
ALTER TABLE kane_publications_new RENAME TO kane_publications;
CREATE INDEX idx_kane_pub_channel ON kane_publications (channel_id, posted_at);
CREATE INDEX idx_kane_pub_slot ON kane_publications (status, slot_at);

-- 3. Việc sản xuất: kênh đích, gói bối cảnh đóng băng, lần duyệt gắn mã băm.
ALTER TABLE kane_jobs ADD COLUMN channel_ids_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE kane_jobs ADD COLUMN bundle_json TEXT;
ALTER TABLE kane_jobs ADD COLUMN bundle_at TEXT;
ALTER TABLE kane_jobs ADD COLUMN approved_hash TEXT;
ALTER TABLE kane_jobs ADD COLUMN approved_by TEXT;
ALTER TABLE kane_jobs ADD COLUMN approved_at TEXT;
ALTER TABLE kane_jobs ADD COLUMN approved_auto INTEGER NOT NULL DEFAULT 0;
CREATE INDEX idx_kane_jobs_brand ON kane_jobs (brand_id, stage);

-- 4. Ý tưởng gắn brand và kênh đích. Một video nguồn được làm ý tưởng cho nhiều brand (bỏ khoá một-ý-tưởng-một-video, giữ một ý tưởng mỗi video mỗi brand).
ALTER TABLE dream_ideas ADD COLUMN brand_id TEXT;
ALTER TABLE dream_ideas ADD COLUMN channel_ids_json TEXT NOT NULL DEFAULT '[]';
DROP INDEX IF EXISTS idx_dream_ideas_video;
CREATE UNIQUE INDEX idx_dream_ideas_video_brand ON dream_ideas (video_id, COALESCE(brand_id, '')) WHERE video_id IS NOT NULL;

-- 5. Hàng đợi giao việc bot: ghi sổ trước khi gửi, thử lại khi GenBot giới hạn tốc độ.
ALTER TABLE agent_tasks ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE agent_tasks ADD COLUMN next_at TEXT;
CREATE INDEX idx_agent_tasks_queue ON agent_tasks (status, next_at);
