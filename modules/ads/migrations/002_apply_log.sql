-- Every attempt to apply a recommendation to Meta (one owner click), successful or not.
-- The apply guards read it back (at most one budget increase per ad set every 3 days).
CREATE TABLE IF NOT EXISTS fb_ads_actions (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id  TEXT NOT NULL,
      rec_id      INTEGER,
      level       TEXT NOT NULL,
      object_id   TEXT NOT NULL,
      kind        TEXT NOT NULL,
      before_json TEXT NOT NULL DEFAULT '{}',
      after_json  TEXT NOT NULL DEFAULT '{}',
      ok          INTEGER NOT NULL DEFAULT 0,
      error       TEXT NOT NULL DEFAULT '',
      actor       TEXT NOT NULL DEFAULT 'owner',
      created_at  INTEGER NOT NULL
    );

CREATE INDEX IF NOT EXISTS idx_fb_ads_actions_object ON fb_ads_actions(object_id, kind, created_at);
