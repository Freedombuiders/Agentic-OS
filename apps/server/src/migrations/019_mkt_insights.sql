-- Số đo bài / media / số kênh theo ngày, lấy từ Facebook qua Composio.
CREATE TABLE mkt_post_metrics (
  post_id     TEXT NOT NULL,
  captured_at TEXT NOT NULL,
  age_hours   REAL,
  milestone   TEXT,
  views       INTEGER,
  reach       INTEGER,
  reactions   INTEGER,
  comments    INTEGER,
  shares      INTEGER,
  raw_json    TEXT,
  PRIMARY KEY (post_id, captured_at)
);
CREATE INDEX idx_mkt_post_metrics_post ON mkt_post_metrics (post_id, captured_at);

CREATE TABLE mkt_post_media (
  post_id          TEXT PRIMARY KEY,
  external_ref     TEXT,
  is_vertical      INTEGER NOT NULL DEFAULT 0,
  length_s         REAL,
  thumb_file       TEXT,
  thumb_source_url TEXT,
  updated_at       TEXT
);

CREATE TABLE mkt_channel_daily (
  channel_id    TEXT NOT NULL,
  day           TEXT NOT NULL,
  followers     INTEGER,
  follows_gained INTEGER,
  views         INTEGER,
  reach         INTEGER,
  engagements   INTEGER,
  PRIMARY KEY (channel_id, day)
);

CREATE TABLE mkt_fb_page_accounts (
  page_id              TEXT PRIMARY KEY,
  connected_account_id TEXT,
  page_name            TEXT,
  checked_at           TEXT
);
