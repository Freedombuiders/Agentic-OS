-- Đăng nhập bằng GenBot (GB-SSO): phiên AIOS và trạng thái đang chờ callback. AIOS không có bảng người dùng hay mật khẩu.
CREATE TABLE IF NOT EXISTS auth_sessions (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash   TEXT NOT NULL UNIQUE,         -- sha256(cookie aios_session); không lưu token gốc
  kind         TEXT NOT NULL,                -- owner | person
  email        TEXT,
  name         TEXT,
  role         TEXT NOT NULL,                -- admin | member (theo GenBot, cập nhật mỗi lần hỏi lại)
  sso_handle   TEXT NOT NULL,                -- handle GenBot cấp, dùng hỏi lại phiên / đăng xuất
  created_at   INTEGER NOT NULL,             -- ms
  last_seen_at INTEGER NOT NULL,
  expires_at   INTEGER NOT NULL,             -- hết hạn trượt 30 ngày
  checked_at   INTEGER NOT NULL,             -- lần gần nhất GenBot xác nhận phiên còn hiệu lực
  ip           TEXT,
  user_agent   TEXT
);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_expires ON auth_sessions(expires_at);

CREATE TABLE IF NOT EXISTS auth_pending (
  state        TEXT PRIMARY KEY,
  verifier     TEXT NOT NULL,                -- PKCE code_verifier
  next         TEXT NOT NULL,                -- đường dẫn tương đối sau khi đăng nhập
  redirect_uri TEXT NOT NULL,
  genbot_base  TEXT NOT NULL,
  created_at   INTEGER NOT NULL
);
