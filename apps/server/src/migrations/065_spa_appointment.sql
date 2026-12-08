-- Lenxy SMP — lát cắt Lịch hẹn. Theo docs/lenxy-smp/02-data-model.md mục 2.7.
-- Chạy sau 060_spa_core (spa_staff, spa_branch), 061_spa_customer (spa_customer) và các
-- migration 062–064 của lát cắt dịch vụ / đơn hàng / thẻ, nên tham chiếu được spa_service,
-- spa_order, spa_card_item.
-- Thời gian là TEXT ISO 8601 có offset +07:00 (vd 2026-12-08T09:30:00+07:00) để so sánh
-- chuỗi cũng đúng thứ tự thời gian — mọi truy vấn chồng giờ dựa vào tính chất này.

CREATE TABLE spa_appointment (
  id          TEXT PRIMARY KEY,
  code        TEXT NOT NULL UNIQUE,                -- 4 ký tự dễ đọc qua điện thoại: UWH9
  customer_id TEXT REFERENCES spa_customer(id),
  walkin_name TEXT, walkin_phone TEXT,             -- khách lẻ chưa lập hồ sơ
  branch_id   TEXT REFERENCES spa_branch(id),
  kind        TEXT NOT NULL CHECK (kind IN ('cham_soc','lieu_trinh','dieu_tri','mac_dinh')),
  start_at    TEXT NOT NULL,
  end_at      TEXT NOT NULL,                       -- = start_at + Σ duration_min của dịch vụ trong lịch
  status      TEXT NOT NULL DEFAULT 'chua_xac_nhan'
              CHECK (status IN ('chua_xac_nhan','xac_nhan','da_den','khong_den','huy','dat_online')),
  source      TEXT NOT NULL DEFAULT 'nhan_vien' CHECK (source IN ('nhan_vien','online','zalo','sms')),
  repeat_rule TEXT,                                -- RRULE rút gọn: FREQ=WEEKLY;INTERVAL=1 — NULL = không lặp
  -- Hai cột dưới không có trong 02-data-model.md: cần để "sửa một kỳ chỉ ảnh hưởng kỳ đó".
  -- Mỗi kỳ là một hàng độc lập, chỉ dính nhau qua repeat_group_id nên PATCH một hàng không lan sang kỳ khác.
  repeat_group_id TEXT,                            -- id của kỳ đầu chuỗi lặp; NULL = lịch đơn
  repeat_index    INTEGER NOT NULL DEFAULT 0,      -- 0 = kỳ đầu
  order_id    TEXT REFERENCES spa_order(id),       -- đơn sinh từ lịch (nút "Tạo đơn hàng")
  -- Nhắc hẹn: quyền appointment.remind. Cũng là phần thêm ngoài 2.7.
  remind_sms  INTEGER NOT NULL DEFAULT 0,          -- 1 = khách muốn nhận SMS nhắc hẹn
  reminded_at TEXT,                                -- lần gửi nhắc gần nhất
  note        TEXT,
  created_by  TEXT REFERENCES spa_staff(id),
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now')),
  legacy_id   TEXT
);
-- Index chính theo 2.7: màn lịch luôn quét theo khoảng start_at.
CREATE INDEX spa_appt_time_idx ON spa_appointment(start_at);
CREATE INDEX spa_appt_status_time_idx ON spa_appointment(status, start_at);
CREATE INDEX spa_appt_customer_idx ON spa_appointment(customer_id, start_at DESC);
CREATE INDEX spa_appt_repeat_idx ON spa_appointment(repeat_group_id, start_at);
-- Lịch khách tự đặt chưa ai nhận: dải riêng ở đầu màn lịch, phải lấy riêng được.
CREATE INDEX spa_appt_online_idx ON spa_appointment(start_at) WHERE status = 'dat_online';

CREATE TABLE spa_appointment_service (
  appointment_id TEXT NOT NULL REFERENCES spa_appointment(id) ON DELETE CASCADE,
  service_id     TEXT NOT NULL REFERENCES spa_service(id),
  card_item_id   TEXT REFERENCES spa_card_item(id),  -- nếu buổi này trừ thẻ liệu trình
  PRIMARY KEY (appointment_id, service_id)
);
CREATE INDEX spa_appt_service_svc_idx ON spa_appointment_service(service_id);

CREATE TABLE spa_appointment_staff (
  appointment_id TEXT NOT NULL REFERENCES spa_appointment(id) ON DELETE CASCADE,
  staff_id       TEXT NOT NULL REFERENCES spa_staff(id),
  PRIMARY KEY (appointment_id, staff_id)
);
-- Kiểm chồng giờ của một KTV đi từ staff_id ngược về lịch, nên cần index theo chiều này.
CREATE INDEX spa_appt_staff_busy_idx ON spa_appointment_staff(staff_id, appointment_id);
