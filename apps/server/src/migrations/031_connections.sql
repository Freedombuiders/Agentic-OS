-- Kết nối MCP (docs/KET-NOI.md): mỗi dòng một tài khoản chủ đã nối. Bí mật (key, header, env, token OAuth) mã hoá AES-GCM.
CREATE TABLE connections (
  id             TEXT PRIMARY KEY,             -- cn_<12 hex>
  connector_id   TEXT,                         -- id mẫu trong catalog; NULL = tự thêm
  name           TEXT NOT NULL,
  account_label  TEXT,                         -- email/workspace/serverInfo tự nhận diện
  slug           TEXT NOT NULL UNIQUE,         -- tiền tố tool trong hub
  transport      TEXT NOT NULL,                -- http | stdio
  url            TEXT,
  command        TEXT,
  args_json      TEXT NOT NULL DEFAULT '[]',
  auth_type      TEXT NOT NULL,                -- none | apikey | oauth
  secret_enc     TEXT,                         -- {fields:{}, headers:{}, env:{}} đã mã hoá
  oauth_enc      TEXT,                         -- OAuthBlob đã mã hoá
  perm           TEXT NOT NULL DEFAULT 'readonly',
  enabled        INTEGER NOT NULL DEFAULT 1,
  is_default     INTEGER NOT NULL DEFAULT 0,
  blocked_json   TEXT NOT NULL DEFAULT '[]',
  status         TEXT NOT NULL DEFAULT 'unknown', -- ok | needs_signin | error | unknown
  last_error     TEXT,
  checked_at     TEXT,
  tools_json     TEXT NOT NULL DEFAULT '[]',   -- bản chụp tools/list: [{name,title,description,inputSchema,annotations}]
  expires_at     TEXT,
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL
);

-- Nhật ký gọi tool qua hub (cả lượt bị chặn). Giữ 2000 dòng mới nhất mỗi kết nối.
CREATE TABLE connection_calls (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  connection_id  TEXT NOT NULL REFERENCES connections(id) ON DELETE CASCADE,
  tool           TEXT NOT NULL,
  cls            TEXT NOT NULL,                -- read | write | danger
  allowed        INTEGER NOT NULL,
  ok             INTEGER NOT NULL,
  error          TEXT,
  ms             INTEGER NOT NULL DEFAULT 0,
  by             TEXT NOT NULL DEFAULT 'bot',  -- bot | owner
  at             TEXT NOT NULL
);
CREATE INDEX idx_connection_calls_conn ON connection_calls (connection_id, id DESC);
