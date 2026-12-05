-- Phòng Bluewind: khoá sản phẩm (Product Lock) + video quảng cáo theo công thức 8 bước. docs/BLUEWIND.md
-- File: data/bluewind/photos/<productId>/<file>; data/bluewind/videos/<videoId>/{clips,keyframes,qc,final.mp4}
CREATE TABLE bw_products (
  id          TEXT PRIMARY KEY,                 -- bwp_<12 hex>
  slug        TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'draft',    -- draft | verified | retired
  json        TEXT NOT NULL,                    -- BwProductInput (đầy đủ, gồm cả name/status)
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE bw_videos (
  id             TEXT PRIMARY KEY,              -- bwv_<12 hex>
  title          TEXT NOT NULL,
  product_id     TEXT NOT NULL REFERENCES bw_products(id),
  color_id       TEXT NOT NULL,
  concept_id     TEXT NOT NULL,                 -- K1..K10 hoặc mã tự đặt
  voice_mode     TEXT NOT NULL,                 -- direct | narration
  brief          TEXT NOT NULL DEFAULT '',
  status         TEXT NOT NULL DEFAULT 'brief', -- brief | script | clips | edit | qc | done | failed
  scenes_json    TEXT NOT NULL DEFAULT '[]',    -- BwScene[]
  clips_json     TEXT NOT NULL DEFAULT '[]',    -- BwClip[]
  final_file     TEXT,                          -- phim đã nối (chưa phụ đề), đường dẫn tuyệt đối
  captioned_file TEXT,
  qc_json        TEXT,                          -- BwQcReport
  lint_json      TEXT,                          -- BwLintResult của lần lưu kịch bản gần nhất
  note           TEXT NOT NULL DEFAULT '',
  task_id        TEXT,                          -- agent_tasks.id lần giao gần nhất
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL
);
CREATE INDEX idx_bw_videos_product ON bw_videos(product_id, created_at);
