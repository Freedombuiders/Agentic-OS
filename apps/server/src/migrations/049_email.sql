-- Chỉ quản trị gán địa chỉ gửi cho từng agent. Gỡ kết nối thì tự thu hồi quyền.
ALTER TABLE care_agents ADD COLUMN email_connection_id TEXT REFERENCES connections(id) ON DELETE SET NULL;

-- Giữ chỗ trước khi gọi dịch vụ, kể cả khi tiến trình dừng hoặc mất phản hồi.
-- Chỉ lưu mã băm, không lưu địa chỉ nhận, tiêu đề hay nội dung thư.
CREATE TABLE email_dispatches (
  request_hash TEXT PRIMARY KEY,
  payload_hash TEXT NOT NULL,
  accepted INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER NOT NULL
);
CREATE INDEX email_dispatches_expiry ON email_dispatches(expires_at);
