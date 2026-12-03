-- Audit chiến lược nội dung (docs/CONTENT-AUDIT.md).
-- Nhãn mới trên phân tích bài: chủ đề (do bot gom cụm, bảng content_topics), format kể chuyện, kỹ thuật kịch bản (JSON mảng mã).
-- tag_v: phiên bản bộ nhãn; bài có tag_v nhỏ hơn bản hiện tại được bot gắn lại.
ALTER TABLE mkt_post_analysis ADD COLUMN topic TEXT;
ALTER TABLE mkt_post_analysis ADD COLUMN story_format TEXT;
ALTER TABLE mkt_post_analysis ADD COLUMN tactics_json TEXT;
ALTER TABLE mkt_post_analysis ADD COLUMN tag_v INTEGER NOT NULL DEFAULT 0;

-- Chủ đề do bot đề xuất (TnT-LLM: sinh bộ phân loại rồi gắn). Giữ mã ổn định giữa các lần audit; không xoá, chỉ 'retired'.
CREATE TABLE content_topics (
  key        TEXT PRIMARY KEY,
  label      TEXT NOT NULL,
  definition TEXT NOT NULL DEFAULT '',
  status     TEXT NOT NULL DEFAULT 'active',  -- active | retired
  created_at TEXT NOT NULL
);

CREATE TABLE content_audits (
  id          TEXT PRIMARY KEY,               -- 'au_<hex>'
  scope       TEXT NOT NULL,                  -- 'all' | channelId
  created_at  TEXT NOT NULL,
  status      TEXT NOT NULL,                  -- computing | writing | done | error
  error       TEXT,
  posts       INTEGER NOT NULL DEFAULT 0,
  data_json   TEXT NOT NULL DEFAULT '{}',     -- phần còn lại của ContentAudit
  previous_id TEXT
);
CREATE INDEX idx_content_audits_scope ON content_audits (scope, created_at);
