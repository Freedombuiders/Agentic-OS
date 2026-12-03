-- Số đo phụ của bài (click, xem 3 giây, thời gian xem TB…) lấy trực tiếp từ Graph bằng Page token (không lưu token) + nhận xét Analyst theo kênh.
CREATE TABLE mkt_post_metrics_extra (
  post_id     TEXT NOT NULL,
  captured_at TEXT NOT NULL,
  clicks      INTEGER,
  views_3s    INTEGER,
  avg_watch_s REAL,
  plays       INTEGER,
  follows     INTEGER,
  raw_json    TEXT,
  PRIMARY KEY (post_id, captured_at)
);

CREATE TABLE mkt_channel_insight (
  channel_id   TEXT NOT NULL,
  days         INTEGER NOT NULL,
  created_at   TEXT NOT NULL,
  summary_json TEXT NOT NULL,
  actions_json TEXT NOT NULL,
  PRIMARY KEY (channel_id, days, created_at)
);
