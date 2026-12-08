-- Lenxy SMP — Idempotency-Key ràng buộc theo người gọi và nội dung yêu cầu (modules/spa/db/idempotency.ts).
-- Trước đây chỉ lưu (key, scope) → kết quả: cùng khoá nhưng payload khác vẫn trả kết quả cũ, người khác cũng
-- đọc được kết quả của người đặt khoá. status = 0 nghĩa là đang xử lý (đã giữ chỗ, chưa có kết quả).
ALTER TABLE spa_idempotency ADD COLUMN actor_id TEXT;
ALTER TABLE spa_idempotency ADD COLUMN request_hash TEXT;
