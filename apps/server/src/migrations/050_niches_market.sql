-- Ngách nghiên cứu dùng chung cho nhiều brand (docs/NICHES.md) và thị trường của kênh.
-- 1. Ngách: kênh Dream 100, video, phân tích, hook thuộc ngách. Brand theo dõi ngách qua hồ sơ Brain (brand.nicheIds).
CREATE TABLE niches (
  id            TEXT PRIMARY KEY,                -- slug, vd "ai-doanh-nghiep"
  name          TEXT NOT NULL,
  description   TEXT NOT NULL DEFAULT '',
  owner         TEXT NOT NULL DEFAULT '',        -- người phụ trách danh sách Dream 100
  spacing_days  INTEGER NOT NULL DEFAULT 7,      -- giãn cách khi hai brand lấy cùng video gốc
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);
ALTER TABLE dream_channels ADD COLUMN niche_id TEXT;
CREATE INDEX idx_dream_channels_niche ON dream_channels (niche_id);
CREATE INDEX IF NOT EXISTS idx_dream_ideas_video ON dream_ideas (video_id);

-- 2. Thị trường của kênh (VN, US…): bài, giá, link mua theo thị trường. Kênh cũ coi là VN.
ALTER TABLE mkt_channel_profiles ADD COLUMN market TEXT NOT NULL DEFAULT 'VN';
