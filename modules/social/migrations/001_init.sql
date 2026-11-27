-- T12 · module social: the shop's own YouTube and Instagram accounts, read through Composio.

-- One row per linked channel. status: ACTIVE, EXPIRED (owner must reconnect in Composio), ERROR (last read failed).
CREATE TABLE IF NOT EXISTS social_accounts (
  id              TEXT PRIMARY KEY,
  platform        TEXT NOT NULL CHECK (platform IN ('youtube', 'instagram')),
  external_id     TEXT NOT NULL,
  connection_id   TEXT NOT NULL,
  entity_id       TEXT NOT NULL,
  handle          TEXT NOT NULL DEFAULT '',
  display_name    TEXT NOT NULL DEFAULT '',
  picture_url     TEXT NOT NULL DEFAULT '',
  status          TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'EXPIRED', 'ERROR')),
  last_error      TEXT NOT NULL DEFAULT '',
  followers       INTEGER,
  posts           INTEGER,
  views           INTEGER,
  stats_at        INTEGER,
  last_sync_at    INTEGER,
  timezone        TEXT NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL,
  UNIQUE (platform, external_id)
);

-- Account-level numbers, the last read of each local day. NULL = the platform did not return it.
CREATE TABLE IF NOT EXISTS social_account_daily (
  account_id  TEXT NOT NULL,
  day         TEXT NOT NULL,
  followers   INTEGER,
  posts       INTEGER,
  views       INTEGER,
  captured_at INTEGER NOT NULL,
  PRIMARY KEY (account_id, day)
);

-- The account's own videos / posts as the platform lists them (not only the ones KOL Studio published).
CREATE TABLE IF NOT EXISTS social_posts (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id    TEXT NOT NULL,
  platform      TEXT NOT NULL,
  external_id   TEXT NOT NULL,
  title         TEXT NOT NULL DEFAULT '',
  caption       TEXT NOT NULL DEFAULT '',
  permalink     TEXT NOT NULL DEFAULT '',
  thumb_url     TEXT NOT NULL DEFAULT '',
  format        TEXT NOT NULL DEFAULT '',
  duration_s    INTEGER,
  published_at  INTEGER NOT NULL,
  first_seen_at INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL,
  UNIQUE (platform, external_id)
);
CREATE INDEX IF NOT EXISTS idx_social_posts_account ON social_posts(account_id, published_at);

-- One snapshot per post per milestone (1h, 6h, 24h, 3d, 7d, 28d, same windows as Facebook) plus a rolling
-- 'latest'. reach is NULL on YouTube (it has none); er is (likes + comments + shares) / reach × 100 computed by
-- marketing's metric function, so it is NULL whenever reach is unknown.
CREATE TABLE IF NOT EXISTS social_video_stats (
  post_id     INTEGER NOT NULL,
  milestone   TEXT NOT NULL,
  captured_at INTEGER NOT NULL,
  views       INTEGER,
  likes       INTEGER,
  comments    INTEGER,
  shares      INTEGER,
  saves       INTEGER,
  reach       INTEGER,
  er          REAL,
  PRIMARY KEY (post_id, milestone)
);

-- Durable feed for other modules (learn): 'published' when a post is first seen, 'snapshot' when a fixed
-- milestone is written. Readers keep their own cursor.
CREATE TABLE IF NOT EXISTS social_feed (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  kind      TEXT NOT NULL CHECK (kind IN ('published', 'snapshot')),
  post_id   INTEGER NOT NULL,
  milestone TEXT,
  at        INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS social_state (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
