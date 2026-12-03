-- AI Thumbnail Studio: việc giao bot thumbnail và ảnh Codex tạo ra (file ở data/thumbnails/<job>/).
CREATE TABLE thumbnail_jobs (
  id              TEXT PRIMARY KEY,
  source_video_id TEXT,                      -- dream_videos.id làm mẫu; null khi không có mẫu
  source_title    TEXT,
  source_thumb    TEXT,                      -- URL ảnh mẫu gốc
  source_file     TEXT,                      -- ảnh mẫu đã tải về máy (gửi Codex làm tham chiếu)
  prompt          TEXT NOT NULL,
  use_face        INTEGER NOT NULL DEFAULT 1,
  aspect          TEXT NOT NULL DEFAULT '16:9',
  variants        INTEGER NOT NULL DEFAULT 2,
  task_id         TEXT,                      -- agent_tasks.id
  error           TEXT,
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL
);

CREATE TABLE thumbnail_images (
  id          TEXT PRIMARY KEY,
  job_id      TEXT NOT NULL REFERENCES thumbnail_jobs(id) ON DELETE CASCADE,
  status      TEXT NOT NULL,                 -- running | done | error
  prompt      TEXT NOT NULL,
  aspect      TEXT NOT NULL,
  file        TEXT,                          -- đường dẫn PNG khi xong
  error       TEXT,
  created_at  TEXT NOT NULL,
  finished_at TEXT
);
CREATE INDEX idx_thumbnail_images_job ON thumbnail_images (job_id, created_at);
