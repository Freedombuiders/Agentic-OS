-- Dream 100 · daily channel scan (T16): channel state, every video seen on a channel, its numbers by age, the runs.

-- channel state for the scan
ALTER TABLE dream_channels ADD COLUMN status TEXT NOT NULL DEFAULT 'active';   -- active | paused | error
ALTER TABLE dream_channels ADD COLUMN source TEXT;                              -- rss | apify | none | … (last source used)
ALTER TABLE dream_channels ADD COLUMN last_error TEXT;
ALTER TABLE dream_channels ADD COLUMN fail_days INTEGER NOT NULL DEFAULT 0;     -- consecutive days the scan failed
ALTER TABLE dream_channels ADD COLUMN last_fail_day TEXT;                       -- so a second failure on one day is not counted twice
ALTER TABLE dream_channels ADD COLUMN last_scan_at INTEGER;
ALTER TABLE dream_channels ADD COLUMN last_scan_day TEXT;
ALTER TABLE dream_channels ADD COLUMN median_views INTEGER;                     -- shown; per-age medians in medians_json
ALTER TABLE dream_channels ADD COLUMN medians_json TEXT;

-- every video the scan saw on a channel; only outliers are downloaded and analysed (dream_videos)
CREATE TABLE IF NOT EXISTS dream_tracked (
  id                 TEXT PRIMARY KEY,
  channel_id         TEXT NOT NULL,
  native_id          TEXT NOT NULL,
  url                TEXT NOT NULL,
  title              TEXT,                         -- from the network: shown, never put in a prompt
  posted_at          INTEGER,
  duration_s         REAL,
  views              INTEGER,                      -- latest numbers
  likes              INTEGER,
  comments           INTEGER,
  shares             INTEGER,
  saves              INTEGER,
  captured_at        INTEGER,                      -- when the latest numbers were read
  age_h              REAL,                         -- age of the video then, hours (NULL when posted_at is unknown)
  ratio              REAL,                         -- views / median of same-age videos of the channel, at the last scoring
  median_views       INTEGER,                      -- that median
  age_bucket         TEXT,                         -- which age group the ratio compared within
  picked_day         TEXT,                         -- day it was picked as an outlier
  analysis_id        TEXT,                         -- dream_videos.id of its analysis
  first_seen_at      INTEGER NOT NULL,
  UNIQUE (channel_id, native_id)
);
CREATE INDEX IF NOT EXISTS dream_tracked_channel ON dream_tracked(channel_id, posted_at);

-- numbers of a video by age: the latest reading inside each age group, with when it was read and how old the video was.
-- Medians compare readings of the same age group, so a video last read when it was two days old is not compared with
-- one read at thirty days.
CREATE TABLE IF NOT EXISTS dream_metrics (
  video_id     TEXT NOT NULL,                      -- dream_tracked.id
  age_bucket   TEXT NOT NULL,                      -- 2-4d | 4-10d | 10-30d | 30d+
  captured_at  INTEGER NOT NULL,
  age_h        REAL NOT NULL,
  views        INTEGER,
  likes        INTEGER,
  comments     INTEGER,
  shares       INTEGER,
  saves        INTEGER,
  PRIMARY KEY (video_id, age_bucket)
);

-- one run per day (the unique day is the guard against a second run, also across restarts)
CREATE TABLE IF NOT EXISTS dream_runs (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  day           TEXT NOT NULL UNIQUE,              -- YYYY-MM-DD in the scan's timezone
  trigger       TEXT NOT NULL,                     -- schedule | manual
  status        TEXT NOT NULL CHECK (status IN ('running', 'ok', 'partial', 'budget', 'failed', 'interrupted')),
  channels      INTEGER NOT NULL DEFAULT 0,        -- active channels at start
  scanned       INTEGER NOT NULL DEFAULT 0,
  failed        INTEGER NOT NULL DEFAULT 0,
  skipped       INTEGER NOT NULL DEFAULT 0,        -- not scanned (budget reached, stopped)
  new_videos    INTEGER NOT NULL DEFAULT 0,
  outliers      INTEGER NOT NULL DEFAULT 0,
  cost_usd      REAL NOT NULL DEFAULT 0,           -- charged in the spend ledger for this run
  cost_unknown  INTEGER NOT NULL DEFAULT 0,        -- paid calls whose cost Apify did not report (counted at the reservation)
  log           TEXT,                              -- Vietnamese lines
  started_at    INTEGER NOT NULL,
  finished_at   INTEGER
);

-- the analysis of a scan outlier knows where it came from
ALTER TABLE dream_videos ADD COLUMN tracked_id TEXT;
ALTER TABLE dream_videos ADD COLUMN ratio REAL;
ALTER TABLE dream_videos ADD COLUMN median_views INTEGER;
