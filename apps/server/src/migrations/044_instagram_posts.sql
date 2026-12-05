-- Bài Instagram đăng qua AIOS (Composio toolkit instagram: INSTAGRAM_POST_IG_USER_MEDIA → INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH).
-- Mỗi dòng là một lần đăng; chạy nền vì Instagram cần vài phút xử lý video. docs/INSTAGRAM.md
CREATE TABLE instagram_posts (
  id                  TEXT PRIMARY KEY,        -- igp_<12 hex>
  status              TEXT NOT NULL,           -- running | posted | failed
  step                TEXT,                    -- upload | container | publish | done (bước đang/đã chạy)
  ig_user_id          TEXT NOT NULL,
  username            TEXT,
  composio_account_id TEXT NOT NULL,           -- ca_… dùng để đăng
  kind                TEXT NOT NULL,           -- reel | image | story
  file_path           TEXT,                    -- file trên máy (đưa lên Composio)
  media_url           TEXT,                    -- hoặc link công khai Meta tải được
  caption             TEXT NOT NULL,
  share_to_feed       INTEGER,
  fingerprint         TEXT NOT NULL,           -- băm (tài khoản, file/link, caption): chặn đăng trùng khi bot gọi lại
  container_id        TEXT,
  media_id            TEXT,                    -- mã bài Instagram sau khi đăng
  permalink           TEXT,
  error               TEXT,
  warnings            TEXT,                    -- JSON string[]
  content_id          TEXT,                    -- mkt_content.id đã cập nhật permalink
  kane_job_id         TEXT,                    -- việc Kane kj_… đã ghi publication instagram
  source              TEXT NOT NULL,           -- bot | owner
  created_at          TEXT NOT NULL,
  finished_at         TEXT
);
CREATE INDEX idx_instagram_posts_created ON instagram_posts (created_at);
CREATE INDEX idx_instagram_posts_fp ON instagram_posts (fingerprint);
