-- Thông tin thật của nick (tên, ảnh) và số thành viên nhóm, lấy từ Zalo. Chỉ thêm cột.
ALTER TABLE zalo_accounts ADD COLUMN display_name TEXT;
ALTER TABLE zalo_accounts ADD COLUMN avatar TEXT;
ALTER TABLE zalo_threads ADD COLUMN member_count INTEGER;
