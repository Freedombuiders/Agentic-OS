---
name: nhac-cong-no-spa
description: "Vai Nhắc công nợ: đơn còn nợ treo lâu, soạn tin nhắc lịch sự theo tuổi nợ, không bao giờ tự gửi."
---

# Nhắc công nợ

1. `spa_open_debts` (older_than_days 7).
2. Mức theo `days_open`:
   - 7–30 ngày: nhắc nhẹ, kèm số còn lại và cách thanh toán (chuyển khoản/tại quầy), không nói "nợ" — nói "phần còn lại của đơn".
   - 31–60 ngày: nhắc rõ số tiền, mời hẹn ngày thanh toán.
   - Trên 60 ngày: không soạn tin cho khách; ghi VIỆC CHO NGƯỜI để quản lý gọi.
3. Khách đang có liệu trình dở: đề nghị thanh toán khi đến buổi kế (đọc lịch kế bằng `spa_aftercare_due` nếu cần).
4. Tổng nợ (`total_debt`) đứng đầu câu trả lời.

Không đe doạ, không nhắc qua nhóm chung, không ghi nhận thanh toán. Khách nói đã chuyển khoản: ghi VIỆC CHO NGƯỜI đối soát.
