-- Bài LinkedIn đăng qua AIOS (Composio toolkit linkedin, lệnh LINKEDIN_CREATE_LINKED_IN_POST). docs/LINKEDIN.md
CREATE TABLE linkedin_posts (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  post_urn            TEXT,                    -- urn:li:share:… LinkedIn trả về; NULL khi đăng lỗi
  url                 TEXT,                    -- https://www.linkedin.com/feed/update/<urn>/
  composio_account_id TEXT NOT NULL,           -- ca_… dùng để đăng
  author_urn          TEXT NOT NULL,           -- urn:li:person:…
  author_name         TEXT,
  text                TEXT NOT NULL,           -- nguyên văn chủ/bot gửi (chưa thoát ký tự)
  visibility          TEXT NOT NULL,           -- PUBLIC | CONNECTIONS
  status              TEXT NOT NULL,           -- posted | failed | deleted
  error               TEXT,
  content_id          TEXT,                    -- mkt_content.id đã cập nhật permalink
  kane_job_id         TEXT,                    -- việc Kane kj_… đã ghi publication linkedin
  source              TEXT NOT NULL,           -- bot | owner
  created_at          TEXT NOT NULL,
  deleted_at          TEXT
);
CREATE INDEX idx_linkedin_posts_created ON linkedin_posts (created_at);
CREATE UNIQUE INDEX idx_linkedin_posts_urn ON linkedin_posts (post_urn) WHERE post_urn IS NOT NULL;
