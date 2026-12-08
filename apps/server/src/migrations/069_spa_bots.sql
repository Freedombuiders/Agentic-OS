-- Lenxy SMP — Đội bot Spa (docs/lenxy-smp/10-doi-bot-spa.md).
-- Cài đặt một hàng JSON (giống kt_settings): bot gán cho từng vai, lịch chạy GenBot đã tạo, kênh, người nhận chuyển tiếp.
CREATE TABLE spa_bot_settings (
  id   INTEGER PRIMARY KEY CHECK (id = 1),
  json TEXT NOT NULL
);

INSERT INTO spa_permission (key, group_key, label, sensitive, sort) VALUES
  ('bot.view',     'bot', 'Xem đội bot AI', 0, 1100),
  ('bot.assign',   'bot', 'Giao việc cho bot AI', 0, 1110),
  ('bot.settings', 'bot', 'Gán bot cho vai, bật tắt lịch chạy của bot', 1, 1120);

INSERT INTO spa_role_permission (role_id, perm_key) VALUES
  ('role_admin', 'bot.view'),
  ('role_admin', 'bot.assign'),
  ('role_admin', 'bot.settings'),
  ('role_manager', 'bot.view'),
  ('role_manager', 'bot.assign');
