-- Daily Ops › Lịch chung: nhật ký tin Telegram bot đã gửi cho từng lịch (ai nhận, ai lỗi), cho màn web và nút Nhắc lại.
-- pending của dops_events: 1 = đẩy lên Google và gửi thư cho khách mời, 2 = đẩy im lặng (chỉ đổi phần chuẩn bị).
CREATE TABLE dops_event_log (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id  INTEGER NOT NULL REFERENCES dops_events(id) ON DELETE CASCADE,
  what      TEXT NOT NULL,                 -- new | moved | cancelled | remind | manual
  label     TEXT NOT NULL DEFAULT '',      -- mốc nhắc, vd "còn 2 giờ"
  staff_id  TEXT,                          -- NULL = nhóm Telegram chung
  target    TEXT NOT NULL,                 -- tên người nhận hoặc tên nhóm
  ok        INTEGER NOT NULL,
  error     TEXT,
  at        TEXT NOT NULL
);
CREATE INDEX idx_dops_event_log_event ON dops_event_log (event_id, at);
