CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE bots (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  role         TEXT NOT NULL CHECK (role IN ('cskh','noi-dung','tro-ly')),
  bot_id       TEXT NOT NULL,
  base_url     TEXT NOT NULL,
  key_cipher   TEXT,             -- v1:<iv>:<tag>:<data> (AES-256-GCM), null = chưa có khoá
  key_last4    TEXT,
  max_runs_day INTEGER NOT NULL DEFAULT 50,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
