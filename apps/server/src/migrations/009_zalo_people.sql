-- Người gửi trong nhóm: lưu uid Zalo của người gửi, bộ nhớ đệm tên/ảnh theo uid, và thành viên từng nhóm. Chỉ thêm, không xoá.
ALTER TABLE zalo_messages ADD COLUMN sender_uid TEXT NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS zalo_people (
  account_id TEXT NOT NULL,
  uid TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  avatar TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (account_id, uid)
);
CREATE TABLE IF NOT EXISTS zalo_group_members (
  account_id TEXT NOT NULL,
  thread_id INTEGER NOT NULL,
  uid TEXT NOT NULL,
  PRIMARY KEY (account_id, thread_id, uid)
);
