// Phones paired with this machine through the mobile gateway (src/mobile/, T23). Only a SHA-256 hash of each device
// token is stored. `used_pair_tickets` burns each cloud pair ticket (its `jti`) on first use. Times are ms since epoch.

export const CORE_MIGRATION_006 = /* sql */ `
CREATE TABLE IF NOT EXISTS devices (
  id            TEXT PRIMARY KEY,
  label         TEXT NOT NULL,
  token_hash    TEXT NOT NULL UNIQUE,
  scopes        TEXT NOT NULL,
  cloud_user_id TEXT NOT NULL,
  push_token    TEXT,
  created_at    INTEGER NOT NULL,
  last_seen_at  INTEGER,
  revoked_at    INTEGER
);
CREATE TABLE IF NOT EXISTS used_pair_tickets (
  jti     TEXT PRIMARY KEY,
  used_at INTEGER NOT NULL
);
`;
