-- AI Thumbnail Studio theo skill mkt-thumbnail-youtube: vòng mong muốn + khuôn đã chọn; ảnh ghi khuôn đã dùng và bản JPG 1280×720.
ALTER TABLE thumbnail_jobs ADD COLUMN brief_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE thumbnail_jobs ADD COLUMN templates_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE thumbnail_images ADD COLUMN template TEXT;
ALTER TABLE thumbnail_images ADD COLUMN jpg_file TEXT;
