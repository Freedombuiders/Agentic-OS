-- Kho nội dung: ý đồ lúc tạo (hook, loại kịch bản, trụ cột…) của từng nội dung GenBot tạo qua MCP "aios".
-- Ghép với bài đã đăng (mkt_posts) để vòng Học từ bài đăng so ý đồ với kết quả. Xem docs/MCP-GENBOT.md.
CREATE TABLE mkt_content (
  id               TEXT PRIMARY KEY,           -- 'c_<hex>'
  title            TEXT NOT NULL,
  body             TEXT NOT NULL DEFAULT '',
  status           TEXT NOT NULL DEFAULT 'draft', -- draft | ready | scheduled | published | discarded
  intent_json      TEXT NOT NULL DEFAULT '{}',
  source_json      TEXT,
  channels_json    TEXT NOT NULL DEFAULT '[]',
  assets_json      TEXT NOT NULL DEFAULT '[]',
  tags_json        TEXT NOT NULL DEFAULT '[]',
  folder_id        TEXT,
  note_path        TEXT,
  created_by       TEXT NOT NULL,
  post_id          TEXT,                        -- mkt_posts.id khi đã ghép
  external_post_id TEXT,
  permalink        TEXT,
  channel_id       TEXT,
  scheduled_at     TEXT,
  published_at     TEXT,
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL
);
CREATE INDEX idx_mkt_content_ext ON mkt_content (external_post_id);
CREATE INDEX idx_mkt_content_post ON mkt_content (post_id);
CREATE INDEX idx_mkt_content_status ON mkt_content (status, created_at);
