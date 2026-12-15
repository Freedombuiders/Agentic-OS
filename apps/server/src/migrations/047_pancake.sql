-- Kênh Pancake (pages.fm): mỗi page Pancake (fanpage Facebook, Instagram, Zalo OA, TikTok…) là một "tài khoản" trong
-- hộp thư Chăm sóc, dùng chung bảng hội thoại/tin nhắn/bot với nick Zalo. zalo_accounts.channel phân biệt hai loại.
ALTER TABLE zalo_accounts ADD COLUMN channel TEXT NOT NULL DEFAULT 'zalo';

CREATE TABLE pancake_pages (
  account_id      TEXT PRIMARY KEY REFERENCES zalo_accounts(id) ON DELETE CASCADE, -- 'pk:' + page_id
  page_id         TEXT NOT NULL UNIQUE,
  platform        TEXT NOT NULL DEFAULT 'facebook',   -- suy từ tiền tố page_id (igo_, zl_, pzl_, tt_…)
  token_enc       TEXT NOT NULL,                      -- page_access_token, mã hoá bằng AIOS_ENCRYPTION_KEY
  webhook_secret  TEXT NOT NULL,                      -- phần bí mật trong URL webhook
  sweep_since_s   INTEGER,                            -- mốc (giây UTC) của lần quét hội thoại gần nhất
  backfill_state  TEXT NOT NULL DEFAULT 'pending' CHECK (backfill_state IN ('pending','running','done','error')),
  last_webhook_at TEXT,
  connect_status  TEXT,                               -- connected / disconnected (sự kiện connect_status)
  last_error      TEXT,
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
