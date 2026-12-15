-- Vòng lặp tự học gọn cho GenBot: phản hồi sửa nháp / từ chối duyệt và hàng chờ đề xuất cập nhật SOP / Bộ nhớ / tắt MCP thừa.

CREATE TABLE IF NOT EXISTS bot_feedback_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  area TEXT NOT NULL CHECK (area IN ('care', 'ads', 'content', 'other')),
  action TEXT NOT NULL CHECK (action IN ('edited', 'discarded', 'rejected')),
  bot_id TEXT,
  source_ref TEXT,
  context_summary TEXT,
  original_text TEXT NOT NULL,
  final_text TEXT,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'processed', 'dismissed')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_bot_feedback_status_created
  ON bot_feedback_events (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bot_feedback_area_created
  ON bot_feedback_events (area, created_at DESC);

CREATE TABLE IF NOT EXISTS bot_learning_proposals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK (kind IN ('brain_note', 'memory', 'mcp_retire', 'brain_hygiene')),
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  target_folder TEXT,
  target_path TEXT,
  target_connection_id TEXT,
  memory_type TEXT,
  proposed_content TEXT,
  evidence_json TEXT NOT NULL DEFAULT '[]',
  dedupe_key TEXT,
  proposed_by TEXT NOT NULL DEFAULT 'system',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'applied', 'dismissed')),
  error TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  decided_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_bot_learning_proposals_status
  ON bot_learning_proposals (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bot_learning_proposals_dedupe
  ON bot_learning_proposals (dedupe_key, status);
