-- Theo dõi chuyên gia: people, their accounts on GitHub / Reddit / X, every post the scan saw, the runs, the reports.

CREATE TABLE IF NOT EXISTS experts_people (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  why         TEXT,                                  -- the owner's note: why follow this person
  created_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS experts_accounts (
  id             TEXT PRIMARY KEY,
  person_id      TEXT NOT NULL REFERENCES experts_people(id) ON DELETE CASCADE,
  platform       TEXT NOT NULL,                      -- github | reddit | x
  handle         TEXT NOT NULL,                      -- lower-case, no @ or u/
  status         TEXT NOT NULL DEFAULT 'active',     -- active | paused | error
  source         TEXT,                               -- api | treg | rss (last source used)
  last_error     TEXT,
  fail_days      INTEGER NOT NULL DEFAULT 0,
  last_fail_day  TEXT,
  last_scan_at   INTEGER,
  last_scan_day  TEXT,
  median         REAL,                               -- median engagement of the account's recent scored posts
  created_at     INTEGER NOT NULL,
  UNIQUE (platform, handle)
);

-- Every post the scan saw. Text and titles come from the network: shown, and put in the report prompt only inside
-- an untrusted block.
CREATE TABLE IF NOT EXISTS experts_posts (
  id            TEXT PRIMARY KEY,
  account_id    TEXT NOT NULL REFERENCES experts_accounts(id) ON DELETE CASCADE,
  person_id     TEXT NOT NULL,
  platform      TEXT NOT NULL,
  native_id     TEXT NOT NULL,
  kind          TEXT NOT NULL,                       -- post | repost | repo | release | star
  url           TEXT NOT NULL,
  title         TEXT,
  text          TEXT,
  ref           TEXT,                                -- GitHub: owner/repo the event is about (stars across experts)
  posted_at     INTEGER,
  engagement    INTEGER,                             -- one number per platform (score.ts), NULL when unknown
  metrics_json  TEXT,
  captured_at   INTEGER NOT NULL,                    -- latest reading
  first_seen    INTEGER NOT NULL,
  ratio         REAL,                                -- engagement / account median, at the last scoring
  outlier_day   TEXT,                                -- day the scan picked it as an outlier (once)
  sent_to_dream INTEGER NOT NULL DEFAULT 0,
  UNIQUE (account_id, native_id)
);
CREATE INDEX IF NOT EXISTS experts_posts_account ON experts_posts (account_id, posted_at);
CREATE INDEX IF NOT EXISTS experts_posts_outlier ON experts_posts (outlier_day);
CREATE INDEX IF NOT EXISTS experts_posts_ref ON experts_posts (ref);

CREATE TABLE IF NOT EXISTS experts_runs (
  day          TEXT PRIMARY KEY,                     -- one run per local day
  trigger      TEXT NOT NULL,                        -- schedule | manual
  status       TEXT NOT NULL,                        -- running | ok | partial | budget | failed | interrupted
  accounts     INTEGER NOT NULL DEFAULT 0,
  scanned      INTEGER NOT NULL DEFAULT 0,
  failed       INTEGER NOT NULL DEFAULT 0,
  skipped      INTEGER NOT NULL DEFAULT 0,
  new_posts    INTEGER NOT NULL DEFAULT 0,
  outliers     INTEGER NOT NULL DEFAULT 0,
  cost_usd     REAL NOT NULL DEFAULT 0,
  log          TEXT,
  started_at   INTEGER NOT NULL,
  finished_at  INTEGER
);

CREATE TABLE IF NOT EXISTS experts_reports (
  day         TEXT PRIMARY KEY,
  status      TEXT NOT NULL,                         -- running | done | failed | empty
  title       TEXT,
  body_md     TEXT,                                  -- the rendered report
  data_json   TEXT,                                  -- validated agent answer + the signals it was given
  reason      TEXT,
  agent_id    TEXT,
  task_id     INTEGER,
  note_path   TEXT,
  created_at  INTEGER NOT NULL,
  finished_at INTEGER
);
