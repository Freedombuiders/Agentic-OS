-- Video Studio: mỗi dòng là một video dựng từ một mẫu (LumReels). Nhiều mẫu cùng lần có chung batch_id và chung việc giao bot.
CREATE TABLE studio_jobs (
  id             TEXT PRIMARY KEY,           -- sj_<hex>
  batch_id       TEXT NOT NULL,              -- sb_<hex>
  kind           TEXT NOT NULL,              -- motion | edit
  template_ref   TEXT NOT NULL,
  template_name  TEXT NOT NULL,
  title          TEXT NOT NULL,
  content        TEXT NOT NULL DEFAULT '',
  options_json   TEXT NOT NULL DEFAULT '{}', -- {durationS, ratio, audio, writer, folderId, brandId, personaId}
  source_path    TEXT,                       -- edit: clip đã tải lên
  source_json    TEXT,                       -- nguồn ý tưởng {kind, ref}
  note           TEXT NOT NULL DEFAULT '',
  status         TEXT NOT NULL,              -- queued | sent | working | review | done | error | cancelled
  task_id        TEXT,                       -- agent_tasks.id
  engine_job_id  TEXT,                       -- id job LumReels / id bản edit
  engine_status  TEXT,
  output_path    TEXT,
  preview_path   TEXT,
  bot_note       TEXT NOT NULL DEFAULT '',
  error          TEXT,
  content_id     TEXT,
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL
);
CREATE INDEX idx_studio_jobs_batch ON studio_jobs (batch_id);
CREATE INDEX idx_studio_jobs_created ON studio_jobs (created_at);
