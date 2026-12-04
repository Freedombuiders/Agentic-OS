-- Quảng cáo Meta qua Composio (toolkit metaads) và chế độ agent (docs/ADS-AGENT.md).
-- source: 'rocket' (chỉ đọc, cũ) | 'composio' (đọc + ghi: tắt/bật, đổi ngân sách).
ALTER TABLE mkt_ad_accounts ADD COLUMN source TEXT NOT NULL DEFAULT 'rocket';
-- Tài khoản kết nối Composio (ca_…) dùng để đọc/ghi tài khoản quảng cáo này.
ALTER TABLE mkt_ad_accounts ADD COLUMN composio_account_id TEXT;
-- Chế độ agent: manual (chủ tự bấm) | approve (agent đề xuất, chủ duyệt) | auto (agent tự làm trong giới hạn an toàn).
ALTER TABLE mkt_ad_accounts ADD COLUMN agent_mode TEXT NOT NULL DEFAULT 'manual';
-- Bot GenBot phân tích quảng cáo (bots.id). NULL: chỉ dùng luật có sẵn.
ALTER TABLE mkt_ad_accounts ADD COLUMN agent_bot_id TEXT;
-- Giới hạn của chế độ auto: mỗi lần đổi ngân sách tối đa bao nhiêu %, và trần ngân sách ngày (tiền tệ tài khoản).
ALTER TABLE mkt_ad_accounts ADD COLUMN max_step_pct REAL NOT NULL DEFAULT 20;
ALTER TABLE mkt_ad_accounts ADD COLUMN max_daily_budget REAL;
-- Ngày (giờ tài khoản) bot được giao xem quảng cáo lần cuối, để mỗi ngày chỉ giao một lần.
ALTER TABLE mkt_ad_accounts ADD COLUMN agent_last_review_day TEXT;

-- Hàng đợi + nhật ký thao tác lên quảng cáo (tắt, bật, đổi ngân sách).
CREATE TABLE mkt_ad_actions (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id         TEXT NOT NULL,
  level              TEXT NOT NULL,              -- campaign | adset
  entity_external_id TEXT NOT NULL,
  entity_name        TEXT NOT NULL,
  kind               TEXT NOT NULL,              -- pause | resume | budget
  from_budget        REAL,                       -- ngân sách ngày trước khi đổi (tiền tệ tài khoản, đơn vị chính)
  to_budget          REAL,                       -- ngân sách ngày mới (kind = budget)
  reason             TEXT NOT NULL DEFAULT '',
  source             TEXT NOT NULL,              -- owner | rule | bot
  bot_name           TEXT,
  rec_id             INTEGER,                    -- mkt_ad_recs.id khi sinh từ luật
  status             TEXT NOT NULL DEFAULT 'pending', -- pending | applied | failed | rejected
  error              TEXT,
  created_at         TEXT NOT NULL,
  decided_at         TEXT,
  applied_at         TEXT
);
CREATE INDEX idx_mkt_ad_actions_acc ON mkt_ad_actions (account_id, status, created_at);
