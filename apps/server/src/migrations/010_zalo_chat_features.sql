-- Tính năng chat kiểu Zalo Web: trả lời (trích dẫn), cảm xúc, thu hồi, ảnh/tệp/sticker xem được. Chỉ thêm, không xoá.
ALTER TABLE zalo_messages ADD COLUMN cli_msg_id TEXT;
ALTER TABLE zalo_messages ADD COLUMN msg_type TEXT;
ALTER TABLE zalo_messages ADD COLUMN ts_ms INTEGER;
ALTER TABLE zalo_messages ADD COLUMN ttl INTEGER;
ALTER TABLE zalo_messages ADD COLUMN content_json TEXT;
ALTER TABLE zalo_messages ADD COLUMN quote_json TEXT;
ALTER TABLE zalo_messages ADD COLUMN media_json TEXT;
ALTER TABLE zalo_messages ADD COLUMN urgency INTEGER NOT NULL DEFAULT 0;
ALTER TABLE zalo_messages ADD COLUMN recalled INTEGER NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS zalo_reactions (
  account_id TEXT NOT NULL,
  message_id INTEGER NOT NULL,
  reactor_uid TEXT NOT NULL,
  emoji TEXT NOT NULL,
  at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (message_id, reactor_uid)
);
CREATE INDEX IF NOT EXISTS idx_zalo_messages_cli ON zalo_messages (account_id, cli_msg_id);
