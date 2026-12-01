-- Kho kiến thức (Second Brain cũ): chỉ mục FTS5, liên kết [[wiki]], lượt dùng của bot, quyền bot theo thư mục.
-- Ghi chú vẫn là file .md trên máy; các bảng này chỉ là chỉ mục dựng lại được từ file (trừ usage và access).
CREATE TABLE brain_docs (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  folder_id  TEXT NOT NULL,
  path       TEXT NOT NULL,
  title      TEXT NOT NULL,
  content    TEXT NOT NULL,
  mtime_ms   INTEGER NOT NULL,
  size       INTEGER NOT NULL DEFAULT 0,
  indexed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (folder_id, path)
);
CREATE VIRTUAL TABLE brain_fts USING fts5(
  title, content, content='brain_docs', content_rowid='id', tokenize='unicode61 remove_diacritics 2'
);
CREATE TRIGGER brain_docs_ai AFTER INSERT ON brain_docs BEGIN
  INSERT INTO brain_fts(rowid, title, content) VALUES (new.id, new.title, new.content);
END;
CREATE TRIGGER brain_docs_ad AFTER DELETE ON brain_docs BEGIN
  INSERT INTO brain_fts(brain_fts, rowid, title, content) VALUES ('delete', old.id, old.title, old.content);
END;
CREATE TRIGGER brain_docs_au AFTER UPDATE ON brain_docs BEGIN
  INSERT INTO brain_fts(brain_fts, rowid, title, content) VALUES ('delete', old.id, old.title, old.content);
  INSERT INTO brain_fts(rowid, title, content) VALUES (new.id, new.title, new.content);
END;

-- [[slug]] / [[slug|nhãn]]: dst_slug viết thường, không đuôi .md
CREATE TABLE brain_links (
  folder_id TEXT NOT NULL,
  src_path  TEXT NOT NULL,
  dst_slug  TEXT NOT NULL,
  PRIMARY KEY (folder_id, src_path, dst_slug)
);
CREATE INDEX idx_brain_links_dst ON brain_links(folder_id, dst_slug);

-- Mỗi ghi chú, bot, ngày một dòng đếm. path '' = bot thiếu kiến thức mà không ghi chú nào gần đúng.
CREATE TABLE brain_usage (
  folder_id TEXT NOT NULL,
  path      TEXT NOT NULL,
  bot_id    TEXT NOT NULL,
  day       TEXT NOT NULL,
  hits      INTEGER NOT NULL DEFAULT 0,
  misses    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (folder_id, path, bot_id, day)
);
CREATE INDEX idx_brain_usage_day ON brain_usage(day, folder_id);

CREATE TABLE brain_misses (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  folder_id TEXT NOT NULL,
  path      TEXT NOT NULL,
  bot_id    TEXT NOT NULL,
  question  TEXT NOT NULL,
  day       TEXT NOT NULL,
  at        TEXT NOT NULL
);
CREATE INDEX idx_brain_misses_note ON brain_misses(folder_id, path, day);
CREATE INDEX idx_brain_misses_day ON brain_misses(day);

-- Bot không có dòng nào = đọc mọi thư mục, không ghi đâu cả. Có dòng = chỉ theo các dòng đó.
CREATE TABLE brain_bot_access (
  bot_id    TEXT NOT NULL,
  folder_id TEXT NOT NULL,
  can_read  INTEGER NOT NULL DEFAULT 0,
  can_write INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (bot_id, folder_id)
);
