-- Thư viện nhân vật dùng lại giữa các video AI (Video Studio › Characters). docs/CAST.md
-- Ảnh tham chiếu nằm ở data/cast/<id>.<ext> (tải lên hoặc Codex vẽ). Không tạo nhân vật trên Google Flow.
CREATE TABLE cast_characters (
  id            TEXT PRIMARY KEY,          -- ch_<12 hex>
  name          TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT '',
  look          TEXT NOT NULL DEFAULT '',  -- ngoại hình, tiếng Anh
  personality   TEXT NOT NULL DEFAULT '',
  voice_base    TEXT NOT NULL DEFAULT '',  -- giọng gốc Flow (Achernar…)
  voice_style   TEXT NOT NULL DEFAULT '',  -- mô tả giọng, tiếng Anh
  voice_sample  TEXT NOT NULL DEFAULT '',
  notes         TEXT NOT NULL DEFAULT '',
  image_file    TEXT,                      -- tên file trong data/cast
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);
CREATE UNIQUE INDEX idx_cast_characters_name ON cast_characters (name);
