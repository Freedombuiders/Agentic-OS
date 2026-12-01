-- Theo dõi chuyên gia: người, tài khoản GitHub/Reddit/X, mọi bài lượt quét thấy, các lượt quét, báo cáo ngày, sổ chi Treg.
-- Cài đặt nằm ở bảng settings (khoá 'experts.*'); khoá API (GitHub token, Treg) lưu mã hoá ở đó.

CREATE TABLE experts_people (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  why        TEXT,                                 -- ghi chú của chủ: vì sao theo dõi người này
  created_at INTEGER NOT NULL
);

CREATE TABLE experts_accounts (
  id            TEXT PRIMARY KEY,
  person_id     TEXT NOT NULL REFERENCES experts_people(id) ON DELETE CASCADE,
  platform      TEXT NOT NULL,                     -- github | reddit | x
  handle        TEXT NOT NULL,                     -- viết thường, không có @ hay u/
  status        TEXT NOT NULL DEFAULT 'active',    -- active | paused | error
  source        TEXT,                              -- api | rss | treg (nguồn lần đọc gần nhất)
  last_error    TEXT,
  fail_days     INTEGER NOT NULL DEFAULT 0,
  last_fail_day TEXT,
  last_scan_at  INTEGER,
  last_scan_day TEXT,
  median        REAL,                              -- trung vị tương tác của các bài gần đây đã chấm được
  created_at    INTEGER NOT NULL,
  UNIQUE (platform, handle)
);

-- Mọi bài lượt quét đã thấy. Chữ và tiêu đề đến từ mạng: chỉ hiển thị, và chỉ vào prompt trong khối không đáng tin.
CREATE TABLE experts_posts (
  id            TEXT PRIMARY KEY,
  account_id    TEXT NOT NULL REFERENCES experts_accounts(id) ON DELETE CASCADE,
  person_id     TEXT NOT NULL,
  platform      TEXT NOT NULL,
  native_id     TEXT NOT NULL,
  kind          TEXT NOT NULL,                     -- post | repost | repo | release | star
  url           TEXT NOT NULL,
  title         TEXT,
  text          TEXT,
  ref           TEXT,                              -- GitHub: owner/repo của sự kiện; Reddit: r/subreddit
  posted_at     INTEGER,
  engagement    INTEGER,                           -- một số cho mỗi nền tảng, NULL khi nguồn không có số
  metrics_json  TEXT,
  captured_at   INTEGER NOT NULL,
  first_seen    INTEGER NOT NULL,
  ratio         REAL,                              -- tương tác / trung vị của tài khoản, lần chấm gần nhất
  outlier_day   TEXT,                              -- ngày lượt quét chọn bài này là vượt trội (một lần)
  sent_to_dream INTEGER NOT NULL DEFAULT 0,
  UNIQUE (account_id, native_id)
);
CREATE INDEX experts_posts_account ON experts_posts (account_id, posted_at);
CREATE INDEX experts_posts_outlier ON experts_posts (outlier_day);
CREATE INDEX experts_posts_ref ON experts_posts (ref);

CREATE TABLE experts_runs (
  day         TEXT PRIMARY KEY,                    -- mỗi ngày địa phương một lượt
  trigger     TEXT NOT NULL,                       -- schedule | manual
  status      TEXT NOT NULL,                       -- running | ok | partial | budget | failed | interrupted
  accounts    INTEGER NOT NULL DEFAULT 0,
  scanned     INTEGER NOT NULL DEFAULT 0,
  failed      INTEGER NOT NULL DEFAULT 0,
  skipped     INTEGER NOT NULL DEFAULT 0,
  new_posts   INTEGER NOT NULL DEFAULT 0,
  outliers    INTEGER NOT NULL DEFAULT 0,
  cost_usd    REAL NOT NULL DEFAULT 0,
  log         TEXT,
  started_at  INTEGER NOT NULL,
  finished_at INTEGER
);

CREATE TABLE experts_reports (
  day         TEXT PRIMARY KEY,
  status      TEXT NOT NULL,                       -- running | done | failed | empty
  title       TEXT,
  body_md     TEXT,                                -- báo cáo đã dựng
  data_json   TEXT,                                -- câu trả lời đã kiểm của bot + các tín hiệu đã đưa cho bot
  reason      TEXT,
  bot_name    TEXT,
  note_path   TEXT,
  created_at  INTEGER NOT NULL,
  finished_at INTEGER
);

-- Sổ chi Treg (chỉ chi cho tính năng này). Giữ trước trước khi gọi, chốt sau khi gọi; ngân sách tháng đếm cả khoản đang giữ.
CREATE TABLE experts_treg_spend (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  month        TEXT NOT NULL,                      -- YYYY-MM giờ Hà Nội
  endpoint     TEXT NOT NULL,
  purpose      TEXT NOT NULL,
  reserved_usd REAL NOT NULL,
  charged_usd  REAL,                               -- NULL khi còn đang giữ; số này tính vào ngân sách
  call_id      TEXT,
  status       TEXT NOT NULL,                      -- reserved | done | refused | lost
  created_at   INTEGER NOT NULL,
  finished_at  INTEGER
);
CREATE INDEX experts_treg_spend_month ON experts_treg_spend (month);
