-- Cổng đăng bài theo brand (docs/BRAND-PUBLISHING.md): mỗi lần đăng lên một kênh qua AIOS là một dòng.
-- Bot không đăng thẳng: gọi MCP brand_publish, AIOS kiểm kênh thuộc brand + duyệt rồi gọi Rocket AI/Composio.
CREATE TABLE publish_requests (
  id               TEXT PRIMARY KEY,                 -- pr_<uuid>
  brand_id         TEXT NOT NULL,
  channel_id       TEXT NOT NULL,                    -- mkt_channels.id
  platform         TEXT NOT NULL,
  route            TEXT NOT NULL,                    -- rocket | composio-instagram
  kane_job_id      TEXT,
  content_id       TEXT,
  request_key      TEXT NOT NULL UNIQUE,             -- khoá chống đăng trùng gửi sang Rocket
  status           TEXT NOT NULL DEFAULT 'sending',  -- sending | scheduled | processing | posted | failed
  provider_post_id TEXT,
  permalink        TEXT,
  error            TEXT,
  scheduled_at     TEXT,
  text             TEXT NOT NULL DEFAULT '',
  by_who           TEXT NOT NULL DEFAULT 'bot',
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL
);
CREATE INDEX idx_publish_requests_brand ON publish_requests(brand_id, created_at DESC);
CREATE INDEX idx_publish_requests_job ON publish_requests(kane_job_id);
