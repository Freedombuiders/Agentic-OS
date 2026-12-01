-- crm: orders entered by the owner, ranking, and the limited note -> app sync of `giai_doan`

-- Orders. There is no other source of orders in the app: the owner records them by hand (owner routes only).
CREATE TABLE IF NOT EXISTS crm_orders (
  id           TEXT PRIMARY KEY,
  customer_id  TEXT NOT NULL,
  -- whole đồng
  amount       INTEGER NOT NULL CHECK (amount >= 0),
  ordered_at   INTEGER NOT NULL,
  due_at       INTEGER,
  paid_at      INTEGER,
  note         TEXT,
  revision     INTEGER NOT NULL DEFAULT 1,
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_crm_orders_customer ON crm_orders(customer_id, ordered_at DESC);

-- Owner's "dễ phục vụ" rating and the last computed score of each customer with orders.
CREATE TABLE IF NOT EXISTS crm_scores (
  customer_id  TEXT PRIMARY KEY,
  ease         REAL CHECK (ease IS NULL OR (ease >= 0 AND ease <= 10)),
  revenue      REAL,
  on_time      REAL,
  referral     REAL,
  total        REAL,
  rank         TEXT CHECK (rank IS NULL OR rank IN ('A','B','C')),
  computed_at  INTEGER
);

-- Customers whose note must be written again for a reason outside care's change feed (an order, a new rank).
-- Filled in the same transaction as the change, drained by the exporter.
CREATE TABLE IF NOT EXISTS crm_export_queue (
  customer_id  TEXT PRIMARY KEY,
  queued_at    INTEGER NOT NULL
);

-- Last value both sides agreed on, per note and per synced field (today only giai_doan). Comparing the note's value
-- and the app's value with this one tells which side changed since the last sync.
CREATE TABLE IF NOT EXISTS crm_field_base (
  folder_id    TEXT NOT NULL,
  rel_path     TEXT NOT NULL,
  field        TEXT NOT NULL,
  customer_id  TEXT NOT NULL,
  value        TEXT,
  updated_at   INTEGER NOT NULL,
  PRIMARY KEY (folder_id, rel_path, field)
);

-- Both sides changed the same field to different values. The app keeps its value until the owner picks one.
CREATE TABLE IF NOT EXISTS crm_sync_conflicts (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  folder_id    TEXT NOT NULL,
  rel_path     TEXT NOT NULL,
  customer_id  TEXT NOT NULL,
  field        TEXT NOT NULL,
  note_value   TEXT,
  db_value     TEXT,
  base_value   TEXT,
  at           INTEGER NOT NULL,
  resolved_at  INTEGER,
  -- app: the owner kept the app's value; note: the owner took the note's value; auto: the two sides agreed again
  resolution   TEXT CHECK (resolution IS NULL OR resolution IN ('app','note','auto'))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_crm_conflicts_open ON crm_sync_conflicts(folder_id, rel_path, field) WHERE resolved_at IS NULL;

-- Traits the bot proposed for group A (ids only; the counts are always recomputed by code). One row.
CREATE TABLE IF NOT EXISTS crm_portrait (
  id           INTEGER PRIMARY KEY CHECK (id = 1),
  computed_at  INTEGER NOT NULL,
  agent_id     TEXT,
  -- JSON [{ text, inA: [id], inRest: [id] }]
  bot_traits   TEXT NOT NULL DEFAULT '[]'
);

-- Ranking weights, one row; absent = defaults 40/20/25/15. The database refuses a set that does not add up to 100.
CREATE TABLE IF NOT EXISTS crm_weights (
  id           INTEGER PRIMARY KEY CHECK (id = 1),
  revenue      INTEGER NOT NULL CHECK (revenue BETWEEN 0 AND 100),
  on_time      INTEGER NOT NULL CHECK (on_time BETWEEN 0 AND 100),
  referral     INTEGER NOT NULL CHECK (referral BETWEEN 0 AND 100),
  ease         INTEGER NOT NULL CHECK (ease BETWEEN 0 AND 100),
  updated_at   INTEGER NOT NULL,
  CHECK (revenue + on_time + referral + ease = 100)
);
