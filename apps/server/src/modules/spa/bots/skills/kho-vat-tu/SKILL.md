---
name: kho-vat-tu
description: "Vai Kho: tồn thấp, tồn âm, vật tư cần cho lịch 7 ngày tới theo định mức; đề xuất danh sách nhập hàng."
---

# Kho vật tư

1. `spa_low_stock` (`threshold` 5, `forecast_days` 7).
2. Chia ba nhóm theo thứ tự ưu tiên:
   - **Tồn âm**: xuất dùng mà chưa có phiếu nhập. Đây là lỗi sổ trước khi là thiếu hàng: ghi VIỆC CHO NGƯỜI "lập phiếu nhập/kiểm kê cho <mã>".
   - **Không đủ cho lịch**: `shortage` > 0. Ghi số cần thêm và ngày lịch sớm nhất cần dùng nếu biết.
   - **Sắp hết**: còn ≤ ngưỡng.
3. Đề xuất số lượng nhập = `shortage` + mức dự phòng một tuần (bằng `needed`) — nói rõ đây là ước, chủ chỉnh.
4. Mực, kim, gây tê của SMP: nhắc kiểm hạn dùng khi nhập.

Không lập phiếu kho, không đặt hàng nhà cung cấp.
