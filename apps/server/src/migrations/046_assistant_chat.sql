-- [BW] AI Chat bên phải (thanh Jarvis): mỗi người đăng nhập có luồng chat riêng với bot GenBot, gửi qua Bot API từ server.
-- owner_ref: 'owner' (chủ máy), 'email:<email>' (đăng nhập GenBot), 'passcode:<id>' (đăng nhập bằng mã).
CREATE TABLE IF NOT EXISTS assistant_threads (
  id            TEXT PRIMARY KEY,              -- ac_<hex>, id AIOS đưa cho trình duyệt
  owner_ref     TEXT NOT NULL,
  bot_id        TEXT NOT NULL,                 -- bots.id (bot đã liên kết khoá Bot API)
  genbot_thread TEXT NOT NULL,                 -- id luồng trong GenBot (không đưa ra trình duyệt)
  title         TEXT NOT NULL DEFAULT '',
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_assistant_threads_owner ON assistant_threads (owner_ref, updated_at DESC);
