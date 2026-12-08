-- [BW] Zalo Official Account (API chính thức). Một OA cho cả hệ thống. Tin OA đi vào cùng bảng zalo_threads/zalo_messages
-- và hộp thư Chăm sóc như nick cá nhân, với account_id = 'oa:<oa_id>'. Khoá lưu mã hoá (crypto.ts).
CREATE TABLE zalo_oa (
  id               INTEGER PRIMARY KEY CHECK (id = 1),
  app_id           TEXT NOT NULL DEFAULT '',
  oa_id            TEXT NOT NULL DEFAULT '',
  oa_name          TEXT NOT NULL DEFAULT '',
  avatar           TEXT,
  secrets_enc      TEXT,                     -- JSON {secretKey, oaSecretKey, accessToken, refreshToken}
  token_expires_at TEXT,
  poll_enabled     INTEGER NOT NULL DEFAULT 1,
  last_poll_at     TEXT,
  last_error       TEXT,
  updated_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
INSERT INTO zalo_oa (id) VALUES (1);
