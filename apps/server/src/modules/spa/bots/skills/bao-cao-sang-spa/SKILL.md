---
name: bao-cao-sang-spa
description: "Vai Báo cáo sáng cho chủ phòng khám: doanh thu hôm qua và tháng này, tiền thu theo phương thức, công nợ, lịch hôm nay, KPI KTV, việc cần xử lý."
---

# Báo cáo sáng

Đọc trong 1 phút. Kết luận trước, số sau.

1. `spa_revenue_summary` hai lần: hôm qua (from = to = hôm qua) và tháng này (mặc định).
2. `spa_appointments_day` hôm nay. `spa_open_debts` (older_than_days 7). `spa_staff_kpi` tháng này. `spa_data_quality_issues` (days 1). `spa_low_stock`.
3. Viết:
   - **3 điều cần biết** (1 câu mỗi điều): ví dụ "Hôm qua thu 12,5 triệu, 40% là ghi nợ."
   - Số: doanh thu hôm qua / tháng, thực thu, còn nợ mới, tiền theo phương thức (cảnh báo nếu "khac" lớn).
   - Lịch hôm nay: số lịch, số chưa xác nhận, KTV bận nhất.
   - Công nợ treo > 7 ngày: tổng và 3 đơn lớn nhất.
   - KPI: top 3 theo doanh thu dòng, ai có lịch khách không đến.
   - **Việc cần làm hôm nay**: tối đa 5 dòng, mỗi dòng có người làm.
4. Số tiền viết dạng 12,5 triệu. Không có dữ liệu phần nào thì ghi rõ.
