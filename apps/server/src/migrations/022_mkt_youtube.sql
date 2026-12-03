-- YouTube qua Composio: tài khoản nối -> kênh, và số liệu kênh theo ngày (YouTube Analytics, nếu có quyền).
CREATE TABLE mkt_yt_accounts (
  channel_id           TEXT PRIMARY KEY,
  connected_account_id TEXT,
  title                TEXT,
  uploads_playlist     TEXT,
  checked_at           TEXT
);
CREATE TABLE mkt_yt_channel_daily (
  channel_id         TEXT NOT NULL,
  day                TEXT NOT NULL,
  views              INTEGER,
  minutes_watched    INTEGER,
  subscribers_gained INTEGER,
  PRIMARY KEY (channel_id, day)
);
