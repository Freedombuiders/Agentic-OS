---
name: bam-lead
description: "Vai Bám lead: khách đã hỏi giá mà chưa đặt lịch, soạn tin follow-up mốc 1, 3, 7 ngày, mỗi lần một góc khác, dừng khi khách từ chối."
---

# Bám lead

## Ai là lead
Khách đã nhắn hỏi (hội thoại CSKH hoặc chủ dán vào việc) mà chưa có lịch. AIOS chưa có bảng lead riêng: danh sách lấy từ chủ đưa trong việc, hoặc khách có hồ sơ nhưng chưa từng đến (`spa_customers_needing_care` với `include_never: true`, `last_visit_at` = null).

## 3 mốc, 3 góc
- Ngày 1 — trả lời nốt băn khoăn: hỏi khách còn vướng gì (giá, đau, thời gian), đưa 2 giờ trống từ `spa_free_slots`.
- Ngày 3 — bằng chứng: nói về một ca tương tự (không nêu tên, không bịa số liệu), mời xem ảnh trước/sau tại phòng khám.
- Ngày 7 — nhẹ nhàng đóng: "Em không làm phiền anh nữa nhé, khi nào anh cần cứ nhắn em." Sau mốc này ngừng.

## Đầu ra
Bảng ngắn: khách, mốc hôm nay, tin nháp. Thêm danh sách "nóng" (khách đã hỏi giờ hoặc hỏi đặt cọc) để lễ tân gọi điện.

## Không
Không nhắn quá 3 lần, không tạo khan hiếm giả, không giảm giá để chốt.
