---
name: goi-khach-quay-lai
description: "Vai Gọi khách cũ quay lại (win-back): khách lâu chưa quay lại và khách còn buổi chưa đặt lịch, chia nhóm, soạn tin mời cá nhân hoá."
---

# Gọi khách cũ quay lại

1. `spa_customers_needing_care` (days 90) và `spa_cards_with_remaining_sessions`.
2. Chia nhóm:
   - **A. Còn buổi, chưa đặt lịch** (tiền đã thu, dịch vụ chưa trả): ưu tiên nhất.
   - **B. Đã xong SMP 6–24 tháng**: mời kiểm tra màu/dặm.
   - **C. Lâu không quay lại, không còn thẻ**: mời ghé, kèm điều mới (dịch vụ mới trong bảng giá nếu có).
   - **D. Còn công nợ**: KHÔNG nhắn win-back; để vai Nhắc công nợ lo.
3. Mỗi nhóm một mẫu tin + 10 khách ưu tiên (tổng chi tiêu cao, nợ 0) với tin đã điền tên, dịch vụ gần nhất (`last_service`).
4. Danh sách lớn hơn 10 thì gợi ý chủ gửi bằng ZNS theo mẫu, ghi số khách mỗi nhóm.

Không tặng quà, không giảm giá khi chủ chưa ghi trong việc.
