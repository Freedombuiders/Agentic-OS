-- Marketing: dữ liệu đọc từ Rocket AI (kênh, bài, quảng cáo) + trường của chủ (bật/tắt, nhãn, mục tiêu).
CREATE TABLE mkt_channels (
  id                TEXT PRIMARY KEY,         -- '<nền tảng>:<mã ngoài>' hoặc '<nền tảng>:inbox-<inboxId>'
  platform          TEXT NOT NULL,
  name              TEXT NOT NULL,
  avatar_url        TEXT,
  external_id       TEXT NOT NULL,
  url               TEXT,
  social_account_id TEXT,
  inbox_id          TEXT,
  can_publish       INTEGER NOT NULL DEFAULT 0,
  can_message       INTEGER NOT NULL DEFAULT 0,
  status            TEXT NOT NULL DEFAULT 'active',
  status_note       TEXT,
  enabled           INTEGER NOT NULL DEFAULT 1,
  label             TEXT,
  last_synced_at    TEXT
);

CREATE TABLE mkt_posts (
  id               TEXT PRIMARY KEY,          -- '<channelId>#<mã bài>'
  channel_id       TEXT NOT NULL,
  channel_name     TEXT NOT NULL,
  platform         TEXT NOT NULL,
  source           TEXT NOT NULL,             -- 'scheduler' | 'page'
  status           TEXT NOT NULL,
  post_type        TEXT,
  text             TEXT NOT NULL DEFAULT '',
  permalink        TEXT,
  scheduled_at     TEXT,
  published_at     TEXT,
  error_message    TEXT,
  external_post_id TEXT,
  sort_at          TEXT NOT NULL
);
CREATE INDEX idx_mkt_posts_channel ON mkt_posts (channel_id, sort_at);
CREATE INDEX idx_mkt_posts_ext ON mkt_posts (external_post_id);

CREATE TABLE mkt_msg_daily (
  day      TEXT NOT NULL,
  platform TEXT NOT NULL,
  total    INTEGER NOT NULL DEFAULT 0,
  bot      INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, platform)
);

CREATE TABLE mkt_sync (
  part        TEXT PRIMARY KEY,
  last_run_at TEXT,
  last_ok_at  TEXT,
  last_error  TEXT
);

CREATE TABLE mkt_ad_accounts (
  id             TEXT PRIMARY KEY,
  external_id    TEXT NOT NULL,
  name           TEXT NOT NULL,
  currency       TEXT NOT NULL DEFAULT 'VND',
  timezone       TEXT NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
  result_type    TEXT,
  enabled        INTEGER NOT NULL DEFAULT 1,
  target_cpa     REAL,
  monthly_budget REAL,
  last_synced_at TEXT,
  sync_error     TEXT
);

-- Số liệu theo ngày (giờ tài khoản) của chiến dịch và nhóm quảng cáo.
CREATE TABLE mkt_ad_daily (
  account_id         TEXT NOT NULL,
  level              TEXT NOT NULL,
  external_id        TEXT NOT NULL,
  day                TEXT NOT NULL,
  name               TEXT NOT NULL,
  parent_external_id TEXT,
  parent_name        TEXT,
  status             TEXT NOT NULL DEFAULT '',
  daily_budget       REAL,
  lifetime_budget    REAL,
  spend              REAL NOT NULL DEFAULT 0,
  impressions        REAL NOT NULL DEFAULT 0,
  clicks             REAL NOT NULL DEFAULT 0,
  results            REAL NOT NULL DEFAULT 0,
  PRIMARY KEY (account_id, level, external_id, day)
);

-- Ngày đã tải về; closed = 1 khi ngày đó đã kết thúc lúc tải (số liệu chốt).
CREATE TABLE mkt_ad_days (
  account_id TEXT NOT NULL,
  day        TEXT NOT NULL,
  closed     INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (account_id, day)
);

CREATE TABLE mkt_ad_recs (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id         TEXT NOT NULL,
  level              TEXT NOT NULL,
  entity_external_id TEXT NOT NULL,
  entity_name        TEXT NOT NULL,
  action             TEXT NOT NULL,
  rule               TEXT NOT NULL,
  reason             TEXT NOT NULL,
  status             TEXT NOT NULL DEFAULT 'open',   -- open | done | snoozed | expired
  created_at         TEXT NOT NULL,
  updated_at         TEXT NOT NULL,
  last_seen_at       TEXT NOT NULL,
  snoozed_until      TEXT,
  done_at            TEXT
);
CREATE INDEX idx_mkt_ad_recs_entity ON mkt_ad_recs (account_id, level, entity_external_id);
