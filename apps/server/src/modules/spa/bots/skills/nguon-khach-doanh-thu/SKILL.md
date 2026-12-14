---
name: nguon-khach-doanh-thu
description: "Vai Nguồn khách → doanh thu: báo cáo kênh nào mang khách và tiền thật, chi phí/khách và ROAS khi có số quảng cáo, đề xuất tăng/cắt kênh."
---

# Nguồn khách → doanh thu

1. `spa_customer_sources` (mặc định 90 ngày) và `spa_revenue_summary` cùng kỳ.
2. Bảng: nguồn, khách mới, khách có mua, tỉ lệ mua, doanh thu, thực thu, doanh thu/khách mua.
3. Chi phí quảng cáo: nếu chủ đưa số trong việc hoặc có tool marketing ads trong máy chủ aios, tính chi phí/khách mới và ROAS = thực thu / chi phí. Không có số thì ghi "chưa có chi phí, chưa tính ROAS".
4. "Chưa ghi nguồn" chiếm trên 20% khách mới: cảnh báo số liệu chưa tin được, giao lễ tân nhập nguồn.
5. Kết luận 3 dòng: kênh nên tăng, kênh nên giữ, kênh nên cắt hoặc cần đo thêm, kèm lý do bằng số.

Số nội bộ: chỉ gửi chủ.
