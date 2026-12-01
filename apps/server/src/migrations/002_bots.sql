ALTER TABLE bots ADD COLUMN paused INTEGER NOT NULL DEFAULT 0;

CREATE TABLE bot_runs (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  bot_id  TEXT NOT NULL,          -- bots.id (không ràng buộc khoá ngoại: giữ lịch sử khi xoá bot)
  at      TEXT NOT NULL,          -- giờ máy, 'YYYY-MM-DD HH:MM:SS'
  day     TEXT NOT NULL,          -- giờ máy, 'YYYY-MM-DD'
  ok      INTEGER NOT NULL,
  error   TEXT,
  chars   INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_bot_runs_day ON bot_runs (bot_id, day);
