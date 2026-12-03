-- Việc giao cho bot GenBot từ một màn hình AIOS (vd Dream 100 › Clone video này).
CREATE TABLE agent_tasks (
  id            TEXT PRIMARY KEY,
  kind          TEXT NOT NULL,              -- dream-clone
  subject_id    TEXT NOT NULL,              -- đối tượng gốc (id video Dream 100…)
  bot_id        TEXT NOT NULL,              -- bots.id
  genbot_bot_id TEXT NOT NULL,              -- id bot bên GenBot
  bot_name      TEXT NOT NULL,
  thread        TEXT,                       -- luồng GenBot; null khi gửi lỗi
  status        TEXT NOT NULL,              -- sent | needs_approval | done | error
  note          TEXT NOT NULL DEFAULT '',
  error         TEXT,
  content_id    TEXT,                       -- mkt_content.id khi đã xong
  message       TEXT NOT NULL,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);
CREATE INDEX idx_agent_tasks_subject ON agent_tasks (kind, subject_id, created_at);
