CREATE TABLE mkt_post_analysis (
  post_id      TEXT PRIMARY KEY,
  text_hash    TEXT,
  status       TEXT,
  hook         TEXT,
  hook_type    TEXT,
  formula      TEXT,
  pillar       INTEGER,
  format4a     TEXT,
  cta          TEXT,
  hook_score   REAL,
  reason       TEXT,
  checks_json  TEXT,
  verdict      TEXT,
  error        TEXT,
  analyzed_at  TEXT
);
