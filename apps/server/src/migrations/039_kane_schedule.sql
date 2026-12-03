-- Lịch tự đăng và nhắc số đo của Kane (kane/schedule.ts).
-- publish_error_at/publish_tries: lần thử tự đăng gần nhất và số lần (chặn giao trùng, lùi 30 phút, tối đa 3 lần).
ALTER TABLE kane_jobs ADD COLUMN publish_error_at TEXT;
ALTER TABLE kane_jobs ADD COLUMN publish_tries INTEGER NOT NULL DEFAULT 0;
-- Đã nhắc bot báo số đo mốc nào (mỗi mốc nhắc một lần).
ALTER TABLE kane_publications ADD COLUMN h24_asked_at TEXT;
ALTER TABLE kane_publications ADD COLUMN h72_asked_at TEXT;
ALTER TABLE kane_publications ADD COLUMN d7_asked_at TEXT;
