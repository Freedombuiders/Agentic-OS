-- Lenxy SMP — báo cáo tình trạng da đầu theo từng buổi điều trị (mỗi lần khách tới check-in trừ buổi).
-- Một buổi = một đơn trừ buổi 0đ (spa_card_usage.order_id); nhiều dịch vụ trừ cùng lần thì chung một báo cáo.
-- Ảnh nằm trên đĩa ở data/spa-session-media/<file>, tách thư mục với ảnh sản phẩm vì đây là ảnh khách hàng.
-- Bản Postgres: modules/spa/db/migrations/0004_session_report.ts.
CREATE TABLE spa_session_report (
  id          TEXT PRIMARY KEY,
  card_id     TEXT NOT NULL REFERENCES spa_card(id),
  customer_id TEXT NOT NULL REFERENCES spa_customer(id),
  order_id    TEXT NOT NULL UNIQUE REFERENCES spa_order(id),
  scan_code   TEXT,                                  -- mã báo cáo trên web máy soi
  scan_score  INTEGER CHECK (scan_score BETWEEN 0 AND 100),
  scan_type   TEXT,                                  -- kiểu da đầu máy soi kết luận, vd DIBL-H
  note        TEXT,
  created_at  TEXT NOT NULL,
  created_by  TEXT,
  updated_at  TEXT NOT NULL,
  updated_by  TEXT
);
CREATE INDEX spa_session_report_card_idx ON spa_session_report(card_id, created_at);
CREATE INDEX spa_session_report_cust_idx ON spa_session_report(customer_id, created_at);

-- Điểm 0–100 cho từng (vùng, chỉ số). 4 vùng × 5 chỉ số; ô chưa đo thì không có hàng.
CREATE TABLE spa_session_metric (
  report_id TEXT NOT NULL REFERENCES spa_session_report(id) ON DELETE CASCADE,
  zone      TEXT NOT NULL CHECK (zone IN ('tran','dinh','trai','phai')),
  metric    TEXT NOT NULL CHECK (metric IN ('ba_nhon','nhay_cam','sac_to','rung_toc','lao_hoa')),
  score     INTEGER NOT NULL CHECK (score BETWEEN 0 AND 100),
  PRIMARY KEY (report_id, zone, metric)
);

-- Ảnh thực tế (zone NULL được) và ảnh soi (bắt buộc có vùng).
CREATE TABLE spa_session_photo (
  id          TEXT PRIMARY KEY,
  report_id   TEXT NOT NULL REFERENCES spa_session_report(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL CHECK (kind IN ('thuc_te','soi')),
  zone        TEXT CHECK (zone IN ('tran','dinh','trai','phai')),
  file        TEXT NOT NULL UNIQUE,
  mime        TEXT NOT NULL,
  size_bytes  INTEGER NOT NULL,
  width       INTEGER,
  height      INTEGER,
  sort        INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL,
  created_by  TEXT,
  CHECK (kind = 'thuc_te' OR zone IS NOT NULL)
);
CREATE INDEX spa_session_photo_report_idx ON spa_session_photo(report_id, kind, zone, sort);
