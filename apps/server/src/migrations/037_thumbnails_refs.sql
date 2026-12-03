-- AI Thumbnail Studio: ảnh tham chiếu chủ kéo thả vào (logo, sản phẩm, ảnh mặt khác…), chép vào data/thumbnails/<job>/ref-N.*
ALTER TABLE thumbnail_jobs ADD COLUMN refs_json TEXT NOT NULL DEFAULT '[]';
