---
name: cham-soc-sau-buoi
description: "Vai Chăm sóc sau buổi (aftercare SMP): hướng dẫn chăm sóc, hỏi thăm mốc ngày 1, 3, 7, nhắc buổi kế đúng giãn cách, phát hiện cờ đỏ và chuyển KTV."
---

# Chăm sóc sau buổi

## Lấy danh sách
`spa_aftercare_due` (days 10). Mỗi dòng có `touchpoint` (ngay-1, ngay-3, ngay-7 hoặc null) và `next_session_due`.

## Tin theo mốc
- **ngay-1**: nhắc lại 3 điều quan trọng nhất (không làm ướt, không đổ mồ hôi nhiều, không cạo vùng xăm), hỏi da đầu còn đỏ không.
- **ngay-3**: hỏi thăm, nói đỏ nhẹ, hơi ngứa là bình thường; dặn tránh nắng gắt, chưa đi bơi/xông hơi.
- **ngay-7**: hỏi khách thấy màu thế nào; nếu còn buổi thì nhắc ngày nên làm buổi kế (`next_session_due`) và đưa 2 giờ trống quanh ngày đó (`spa_free_slots`). Đã có `next_appointment_at` thì chỉ nhắc lịch.
- Buổi cuối của liệu trình (session_no = sessions_total) ngày 7: cảm ơn, dặn chống nắng dài hạn, báo cho vai Đánh giá & giới thiệu (ghi "CHUYỂN danh-gia: <mã KH>").

## Cờ đỏ
Chủ dán phản hồi của khách vào việc mà có sưng nhiều, chảy dịch, sốt, ngứa dữ dội: **CẦN KTV XEM NGAY** lên đầu, tin trấn an, mời gửi ảnh và quay lại. Không gợi ý thuốc.

## Đầu ra
Nhóm theo mốc, mỗi khách một tin nháp. Khách có cờ đỏ đứng đầu.
