-- Bộ nhớ của bot (docs/BO-NHO.md): biên nhận mỗi lần thay đổi + dấu vân tay điều chủ đã bảo quên (không lưu nội dung).
CREATE TABLE memory_events (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  folder_id   TEXT NOT NULL,
  path        TEXT NOT NULL,
  action      TEXT NOT NULL,
  title       TEXT NOT NULL,
  before_text TEXT,
  after_text  TEXT,
  by          TEXT NOT NULL,
  at          TEXT NOT NULL,
  undone_at   TEXT
);
CREATE INDEX idx_memory_events_path ON memory_events (folder_id, path, id);
CREATE INDEX idx_memory_events_at ON memory_events (id DESC);

CREATE TABLE memory_forgotten (
  fingerprint TEXT PRIMARY KEY,
  at          TEXT NOT NULL
);
