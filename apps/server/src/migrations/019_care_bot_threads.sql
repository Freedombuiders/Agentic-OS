-- Một luồng GenBot cho mỗi hội thoại Zalo (nhóm / khách): bot nhớ ngữ cảnh, mỗi lượt chỉ gửi tin mới.
-- Luồng đầy (nhiều lượt, nhiều chữ hoặc quá cũ) thì mở luồng mới, gửi lại lời dặn + lịch sử gần nhất.
CREATE TABLE IF NOT EXISTS care_bot_threads (
  conversation_id INTEGER PRIMARY KEY REFERENCES care_conversations(id) ON DELETE CASCADE,
  bot_db_id       TEXT NOT NULL,            -- bots.id của bot đang giữ luồng
  thread          TEXT NOT NULL,            -- id luồng GenBot trả về
  turns           INTEGER NOT NULL DEFAULT 0,
  chars           INTEGER NOT NULL DEFAULT 0, -- tổng ký tự đã gửi vào luồng
  last_msg_id     INTEGER NOT NULL DEFAULT 0, -- zalo_messages.id mới nhất bot đã thấy trong luồng
  created_ms      INTEGER NOT NULL
);
