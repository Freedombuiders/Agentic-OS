-- Bình luận AI: cài đặt theo Page và sổ bình luận. Mặc định mọi Page TẮT và ở chế độ Duyệt.
CREATE TABLE mkt_comment_settings (
  channel_id    TEXT PRIMARY KEY,            -- mkt_channels.id
  enabled       INTEGER NOT NULL DEFAULT 0,
  mode          TEXT NOT NULL DEFAULT 'review',  -- 'review' (duyệt) | 'auto' (tự động)
  enabled_since TEXT,                        -- ISO; bình luận cũ hơn mốc này không bao giờ được trả lời
  config        TEXT NOT NULL DEFAULT '{}'   -- JSON: từ khoá, mẫu, ngưỡng, giới hạn, bot
);

CREATE TABLE mkt_comments (
  id            TEXT PRIMARY KEY,            -- mã bình luận Facebook (mỗi bình luận một dòng: không trả lời hai lần)
  channel_id    TEXT NOT NULL,
  post_id       TEXT NOT NULL,
  author_id     TEXT NOT NULL DEFAULT '',
  author_name   TEXT NOT NULL DEFAULT '',
  text          TEXT NOT NULL DEFAULT '',
  created_at    TEXT NOT NULL,               -- ISO, giờ bình luận
  status        TEXT NOT NULL,               -- new | draft | needs_review | skipped | sending | sent | failed | discarded
  step          TEXT,                        -- spam | complaint | template | agent | skip
  reason        TEXT,
  rule_label    TEXT,
  reply_text    TEXT,
  error         TEXT,
  seen_at       TEXT NOT NULL,
  decided_at    TEXT,
  sent_at       TEXT
);
CREATE INDEX idx_mkt_comments_status ON mkt_comments (channel_id, status);
CREATE INDEX idx_mkt_comments_author ON mkt_comments (channel_id, post_id, author_id);
