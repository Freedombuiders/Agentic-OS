-- Nhóm & gửi hàng loạt Zalo: danh bạ nhóm, quét thành viên, bạn bè, gửi tin vào nhóm theo lịch, gửi 1-1 / kết bạn hàng loạt.
-- Ý tưởng lấy từ ZaloCRM (chỉ tham khảo tính năng, code viết lại). Chỉ thêm bảng mới, không sửa bảng cũ.

-- Nhóm mà nick đang ở (đồng bộ từ Zalo: getAllGroups + getGroupInfo).
CREATE TABLE zalo_groups (
  account_id   TEXT NOT NULL REFERENCES zalo_accounts(id) ON DELETE CASCADE,
  group_id     TEXT NOT NULL,                 -- id nhóm của Zalo (= zalo_threads.peer_id khi kind='group')
  name         TEXT NOT NULL DEFAULT '',
  avatar       TEXT,
  total_member INTEGER NOT NULL DEFAULT 0,
  is_admin     INTEGER NOT NULL DEFAULT 0,    -- nick là trưởng/phó nhóm
  creator_id   TEXT,
  left_at      TEXT,                          -- nick không còn trong nhóm (lần đồng bộ gần nhất không thấy)
  synced_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (account_id, group_id)
);

-- Bạn bè của nick (đồng bộ getAllFriends). Dùng để đánh dấu "đã là bạn" khi quét nhóm.
CREATE TABLE zalo_friends (
  account_id TEXT NOT NULL REFERENCES zalo_accounts(id) ON DELETE CASCADE,
  uid        TEXT NOT NULL,
  name       TEXT NOT NULL DEFAULT '',
  zalo_name  TEXT NOT NULL DEFAULT '',
  avatar     TEXT,
  phone      TEXT,
  synced_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (account_id, uid)
);

-- Một lần quét thành viên (nhiều nhóm đã vào, hoặc một link mời chưa vào).
CREATE TABLE zalo_group_scans (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id     TEXT NOT NULL REFERENCES zalo_accounts(id) ON DELETE CASCADE,
  source         TEXT NOT NULL CHECK (source IN ('groups','link')),
  group_ids      TEXT NOT NULL DEFAULT '[]', -- JSON: id nhóm (source=groups)
  link           TEXT,                        -- source=link
  state          TEXT NOT NULL DEFAULT 'queued' CHECK (state IN ('queued','running','completed','partial','failed','cancelled')),
  total_groups   INTEGER NOT NULL DEFAULT 0,
  scanned_groups INTEGER NOT NULL DEFAULT 0,
  member_count   INTEGER NOT NULL DEFAULT 0,
  error          TEXT,
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  started_at     TEXT,
  finished_at    TEXT
);
CREATE INDEX idx_zalo_group_scans ON zalo_group_scans(account_id, id DESC);

-- Thành viên quét được. Một người ở nhiều nhóm = nhiều dòng (khác group_id).
CREATE TABLE zalo_scan_members (
  account_id   TEXT NOT NULL REFERENCES zalo_accounts(id) ON DELETE CASCADE,
  group_id     TEXT NOT NULL,
  uid          TEXT NOT NULL,
  name         TEXT NOT NULL DEFAULT '',
  zalo_name    TEXT NOT NULL DEFAULT '',
  avatar       TEXT,
  is_admin     INTEGER NOT NULL DEFAULT 0,
  scan_id      INTEGER,                       -- lần quét gần nhất thấy người này
  first_seen   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  last_seen    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (account_id, group_id, uid)
);
CREATE INDEX idx_zalo_scan_members_uid ON zalo_scan_members(account_id, uid);
-- Tên nhóm của link chưa vào (không có trong zalo_groups).
CREATE TABLE zalo_scan_link_groups (
  account_id TEXT NOT NULL,
  group_id   TEXT NOT NULL,
  name       TEXT NOT NULL DEFAULT '',
  link       TEXT NOT NULL,
  total_member INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (account_id, group_id)
);

-- Ảnh dùng trong chiến dịch (lưu ở data/zalo-outreach/<id>.<ext>).
CREATE TABLE zalo_outreach_media (
  id         TEXT PRIMARY KEY,                -- uuid
  filename   TEXT NOT NULL,
  mime       TEXT NOT NULL,
  size       INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Gửi tin vào nhiều nhóm, ngay hoặc theo lịch.
CREATE TABLE zalo_group_broadcasts (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT NOT NULL,
  account_id    TEXT NOT NULL REFERENCES zalo_accounts(id) ON DELETE CASCADE,
  text          TEXT NOT NULL DEFAULT '',
  media_ids     TEXT NOT NULL DEFAULT '[]',   -- JSON: id ảnh (zalo_outreach_media), gửi thành 1 album trước chữ
  mention_all   INTEGER NOT NULL DEFAULT 0,   -- thêm "@All" (tag cả nhóm) vào đầu tin
  group_ids     TEXT NOT NULL DEFAULT '[]',   -- JSON: id nhóm Zalo
  group_names   TEXT NOT NULL DEFAULT '{}',   -- JSON {id: tên} lúc lưu
  schedule_kind TEXT NOT NULL DEFAULT 'now' CHECK (schedule_kind IN ('now','once','daily','weekly')),
  run_at        TEXT,                         -- ISO UTC, cho 'once'
  times_of_day  TEXT NOT NULL DEFAULT '[]',   -- JSON ['08:00','20:00'] giờ VN, cho daily/weekly
  days_of_week  TEXT NOT NULL DEFAULT '[]',   -- JSON [0..6] (0=CN), cho weekly
  end_date      TEXT,                         -- YYYY-MM-DD giờ VN, hết hạn lịch lặp
  min_delay_sec INTEGER NOT NULL DEFAULT 20,
  max_delay_sec INTEGER NOT NULL DEFAULT 45,
  state         TEXT NOT NULL DEFAULT 'draft' CHECK (state IN ('draft','active','paused','completed','cancelled')),
  next_run_at   TEXT,                         -- ISO UTC mốc kế tiếp (NULL = không còn)
  last_run_at   TEXT,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE zalo_group_broadcast_runs (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  broadcast_id  INTEGER NOT NULL REFERENCES zalo_group_broadcasts(id) ON DELETE CASCADE,
  scheduled_for TEXT NOT NULL,                -- ISO UTC; khoá chống chạy trùng
  triggered_by  TEXT NOT NULL DEFAULT 'schedule' CHECK (triggered_by IN ('schedule','manual')),
  state         TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','running','completed','partial','failed','skipped','cancelled')),
  total         INTEGER NOT NULL DEFAULT 0,
  sent          INTEGER NOT NULL DEFAULT 0,
  failed        INTEGER NOT NULL DEFAULT 0,
  skip_reason   TEXT,
  started_at    TEXT,
  finished_at   TEXT,
  UNIQUE (broadcast_id, scheduled_for)
);

CREATE TABLE zalo_group_broadcast_targets (
  run_id      INTEGER NOT NULL REFERENCES zalo_group_broadcast_runs(id) ON DELETE CASCADE,
  group_id    TEXT NOT NULL,
  group_name  TEXT NOT NULL DEFAULT '',
  state       TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','sent','failed','skipped')),
  sent_steps  INTEGER NOT NULL DEFAULT 0,     -- 0 = chưa gửi gì; 1 = đã gửi album ảnh; 2 = đã gửi chữ (gửi lại bỏ qua bước đã xong)
  error       TEXT,
  sent_at     TEXT,
  PRIMARY KEY (run_id, group_id)
);

-- Gửi 1-1 hoặc kết bạn hàng loạt cho một danh sách người (uid Zalo hoặc số điện thoại).
CREATE TABLE zalo_campaigns (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  name           TEXT NOT NULL,
  kind           TEXT NOT NULL CHECK (kind IN ('message','friend_request')),
  account_id     TEXT NOT NULL REFERENCES zalo_accounts(id) ON DELETE CASCADE,
  text           TEXT NOT NULL DEFAULT '',    -- mẫu tin / lời mời kết bạn; {ten} = tên người nhận
  media_ids      TEXT NOT NULL DEFAULT '[]',  -- chỉ kind=message
  window_start   TEXT NOT NULL DEFAULT '08:00',
  window_end     TEXT NOT NULL DEFAULT '21:00',
  daily_cap      INTEGER NOT NULL DEFAULT 30,
  min_delay_sec  INTEGER NOT NULL DEFAULT 60,
  max_delay_sec  INTEGER NOT NULL DEFAULT 180,
  skip_friends   INTEGER NOT NULL DEFAULT 1,  -- kết bạn: bỏ người đã là bạn
  state          TEXT NOT NULL DEFAULT 'draft' CHECK (state IN ('draft','active','paused','completed','cancelled')),
  paused_reason  TEXT,
  next_send_at   TEXT,                        -- ISO UTC, sớm nhất được gửi người kế tiếp
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE zalo_campaign_targets (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  campaign_id INTEGER NOT NULL REFERENCES zalo_campaigns(id) ON DELETE CASCADE,
  uid         TEXT,                           -- uid Zalo (từ quét nhóm / bạn bè)
  phone       TEXT,                           -- hoặc SĐT (tra uid lúc gửi)
  name        TEXT NOT NULL DEFAULT '',
  state       TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','sent','failed','skipped')),
  error       TEXT,
  sent_at     TEXT,
  UNIQUE (campaign_id, uid),
  UNIQUE (campaign_id, phone)
);
CREATE INDEX idx_zalo_campaign_targets ON zalo_campaign_targets(campaign_id, state, id);
