-- Lenxy SMP — mã lịch hẹn tuần tự (11-backend-postgres-s3.md mục 6.4).
-- Trước đây mã lịch là 4 ký tự ngẫu nhiên (ABC…Z23…9), sinh rồi kiểm-rồi-chèn — chỉ an toàn nhờ SQLite ghi tuần tự.
-- Từ nay mã là LH-<số> cấp từ bộ đếm spa_seq 'appointment' (appointment/repo.ts apptSeqCode, nextCode) trong cùng
-- transaction ghi. Mã cũ không có dấu '-' nên tiền tố LH- không đụng mã cũ; mã cũ giữ nguyên.
--
-- Bộ đếm 'appointment' đã có từ 060 (next = 1, chưa dùng). Đặt = lớn nhất của: số hiện tại, và (số LH- lớn nhất) + 1 —
-- phòng trường hợp đã có mã LH- (vd nạp lại dữ liệu). Không bao giờ lùi.

INSERT OR IGNORE INTO spa_seq (name, next) VALUES ('appointment', 1);

UPDATE spa_seq SET next = MAX(
  next,
  COALESCE((SELECT MAX(CAST(substr(code, 4) AS INTEGER)) FROM spa_appointment
            WHERE code LIKE 'LH-%' AND substr(code, 4) <> '' AND substr(code, 4) NOT GLOB '*[^0-9]*'), 0) + 1
) WHERE name = 'appointment';
