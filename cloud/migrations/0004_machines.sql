-- T23: máy của chủ shop, để điện thoại tìm tới máy qua đường hầm.
-- Cloud chỉ biết máy là của ai, khoá công khai của máy và địa chỉ đường hầm hiện tại.
-- Không dữ liệu nào của shop đi qua cloud.
CREATE TABLE machines (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  label TEXT NOT NULL,
  -- Khoá công khai Ed25519 của máy (base64, 32 byte). Địa chỉ đường hầm phải được ký bằng khoá riêng tương ứng.
  public_key TEXT NOT NULL,
  tunnel_url TEXT,
  -- `ts` của lần báo địa chỉ gần nhất đã nhận: lần báo sau phải mới hơn, nên không phát lại được lần báo cũ.
  tunnel_ts INTEGER,
  last_seen_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX machines_user ON machines (user_id, created_at);
CREATE UNIQUE INDEX machines_user_key ON machines (user_id, public_key);
