-- Storyboard Video (/storyboard-video): việc video nhiều cảnh bằng Google Flow, file ở data/storyboard/<job>/. docs/STORYBOARD-VIDEO.md
CREATE TABLE storyboard_jobs (
  id                      TEXT PRIMARY KEY,           -- sb_<12 hex>
  title                   TEXT NOT NULL,
  brief_json              TEXT NOT NULL DEFAULT '{}', -- StoryboardBrief
  step                    TEXT NOT NULL DEFAULT 'brief', -- brief | script | storyboard | generate | edit | done
  doc_json                TEXT,                       -- StoryboardDoc (bot ghi qua storyboard_save, chủ sửa ở bước Script)
  is_template             INTEGER NOT NULL DEFAULT 0, -- việc mẫu cho bot học theo (không giao bot)
  script_approved_at      TEXT,
  storyboard_approved_at  TEXT,
  final_file              TEXT,                       -- phim dựng xong (chưa phụ đề)
  captioned_file          TEXT,
  captions_text           TEXT NOT NULL DEFAULT '',
  task_id                 TEXT,                       -- agent_tasks.id
  error                   TEXT,
  created_at              TEXT NOT NULL,
  updated_at              TEXT NOT NULL
);

CREATE TABLE storyboard_clips (
  job_id        TEXT NOT NULL REFERENCES storyboard_jobs(id) ON DELETE CASCADE,
  clip_id       TEXT NOT NULL,                 -- C1, C2…
  sheet_status  TEXT NOT NULL DEFAULT 'none',  -- none | drawing | done | error
  sheet_file    TEXT,
  sheet_error   TEXT,
  approved_at   TEXT,                          -- chủ duyệt tờ storyboard của clip (bot không duyệt được)
  gen_status    TEXT NOT NULL DEFAULT 'none',  -- none | queued | running | done | failed
  flow_job_id   TEXT,
  video_file    TEXT,
  credits       INTEGER,
  gen_error     TEXT,
  check_json    TEXT,                          -- StoryboardCheck
  verdict       TEXT,                          -- ok | fix | redo (bot ghi sau khi xem khung)
  bot_note      TEXT NOT NULL DEFAULT '',
  fixes_json    TEXT NOT NULL DEFAULT '{}',    -- StoryboardFixes
  updated_at    TEXT NOT NULL,
  PRIMARY KEY (job_id, clip_id)
);
CREATE INDEX idx_storyboard_jobs_updated ON storyboard_jobs (is_template, updated_at);
