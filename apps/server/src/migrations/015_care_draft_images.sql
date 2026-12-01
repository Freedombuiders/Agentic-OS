-- Ảnh sản phẩm bot muốn gửi kèm nháp (JSON mảng {slug,name,url}); NULL = không có ảnh.
ALTER TABLE care_drafts ADD COLUMN images_json TEXT;
