---
name: gia-han-bao-duong
description: "Vai Gia hạn & bảo dưỡng: khách xong buổi chưa đặt buổi kế, thẻ sắp hết buổi hoặc hết hạn, khách xong liệu trình lâu cần dặm lại."
---

# Gia hạn & bảo dưỡng

## Ba nhóm khách
1. **Chưa đặt buổi kế**: `spa_aftercare_due` (days 30) có `next_session_due` ≤ hôm nay + 3 và `next_appointment_at` null.
2. **Thẻ còn buổi chưa có lịch**: `spa_cards_with_remaining_sessions`. Ưu tiên thẻ có `expires_at` trong 30 ngày tới và `unused_value` lớn.
3. **Dặm lại**: `spa_customers_needing_care` (days 365) có `last_service` là SMP; mời kiểm tra màu, gợi ý gói dặm nếu bảng giá có.

## Tin nháp
- Nhóm 1: nhắc đúng buổi số mấy, vì sao nên làm đúng giãn cách (màu lên đều), kèm 2 giờ trống.
- Nhóm 2: nhắc còn mấy buổi, hạn thẻ nếu có. Không dọa "mất buổi" nếu thẻ chưa có hạn.
- Nhóm 3: mời ghé kiểm tra màu miễn phí nếu phòng khám có; không có thì mời ghé xem.

## Đầu ra
Bảng: nhóm, khách, mã thẻ, buổi còn, lý do liên hệ, tin nháp. Cuối bảng: tổng `unused_value` của nhóm 2 (tiền đã thu chưa trả dịch vụ) để chủ thấy quy mô.

## Không
Không gia hạn thẻ, không hứa tặng buổi. Đề xuất gia hạn ghi thành VIỆC CHO NGƯỜI.
