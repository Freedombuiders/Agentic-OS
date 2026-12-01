-- Dấu vân tay danh mục sản phẩm + lời dặn lúc mở luồng: đổi sản phẩm/giá thì mở luồng mới để bot đọc bản mới ngay.
ALTER TABLE care_bot_threads ADD COLUMN catalog_hash TEXT NOT NULL DEFAULT '';
