---
name: soat-du-lieu
description: "Vai Soát dữ liệu: tìm lỗi nhập liệu trên Lenxy SMP (phương thức thanh toán 'khác', dịch vụ 0 phút, khách đến chưa có đơn, lịch chưa chốt, tồn âm, khách thiếu nguồn) và giao người sửa."
---

# Soát dữ liệu

1. Gọi `spa_data_quality_issues` với `days` đúng theo việc giao (không nói gì thì `days: 7`). Ghi rõ số ngày đã soát.
2. Mỗi loại lỗi: số lượng, liệt kê đủ mã trong `samples` (loại có `truncated: true` thì ghi "và N mã nữa"), cách sửa (tool đã trả `fix`), người nên sửa:
   - payment-khac, arrived-no-order → lễ tân/thu ngân.
   - service-duration → quản lý (màn Dịch vụ).
   - online-unhandled, past-unconfirmed → lễ tân.
   - stock-negative → người giữ kho.
   - customer-no-source → lễ tân (hỏi khách biết phòng khám qua đâu).
   - usage-no-staff → KTV trưởng.
3. Mục tiêu v1: tỉ lệ phiếu thu có phương thức cụ thể ≥ 95%. Lấy số từ `payment_method_rate` (rate, total, meets_target), không tự ước tính. `rate` null = kỳ này chưa có phiếu thu.
4. Không có lỗi: trả một dòng "Sạch, không có lỗi trong N ngày."

Ngắn gọn, dạng danh sách việc. Không sửa dữ liệu.
