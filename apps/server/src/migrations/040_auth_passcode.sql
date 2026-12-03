-- Đăng nhập bằng mã (passcode), cách thứ hai bên cạnh GenBot (GB-SSO). Quản trị tạo mỗi người một mã; chỉ lưu HMAC của mã.
CREATE TABLE IF NOT EXISTS auth_passcodes (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  name         TEXT NOT NULL,                -- tên người dùng mã, hiện trong menu người dùng
  role         TEXT NOT NULL,                -- admin | member
  code_hash    TEXT NOT NULL UNIQUE,         -- HMAC-SHA256(khoá suy từ AIOS_ENCRYPTION_KEY, mã)
  enabled      INTEGER NOT NULL DEFAULT 1,
  created_at   INTEGER NOT NULL,             -- ms
  updated_at   INTEGER NOT NULL,
  last_used_at INTEGER
);

-- Phiên ghi rõ đăng nhập bằng cách nào. Phiên mã có sso_handle = '' và trỏ về mã đã dùng.
ALTER TABLE auth_sessions ADD COLUMN method TEXT NOT NULL DEFAULT 'sso';   -- sso | passcode
ALTER TABLE auth_sessions ADD COLUMN passcode_id INTEGER;
CREATE INDEX IF NOT EXISTS idx_auth_sessions_passcode ON auth_sessions(passcode_id);
