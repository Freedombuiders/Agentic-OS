-- Kho kiến thức: chỉ mục giờ có cả liên kết markdown [nhãn](đường/dẫn.md).
-- Đặt lại mtime để lần khởi động đầu sau khi nâng cấp đọc lại toàn bộ ghi chú (quét tăng dần sẽ thấy mtime lệch). Chạy một lần.
UPDATE brain_docs SET mtime_ms = -1;
