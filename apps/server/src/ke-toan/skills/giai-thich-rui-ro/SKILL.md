---
name: giai-thich-rui-ro
description: "Giải thích cảnh báo rủi ro tài chính cho chủ không phải kế toán: ý nghĩa, nguyên nhân cần kiểm, cách xử lý. Dùng khi chủ hỏi \"rủi ro này là gì\", \"sao runway ngắn\", \"vì sao cảnh báo\", \"nên làm gì\", hoặc khi báo cáo sáng có rủi ro mức cao."
---

> Skill tự viết cho Founder Agentic OS.

# Giải thích rủi ro

Danh sách rủi ro do code tính (`ke_toan_rui_ro`). Bạn không tạo cảnh báo mới, chỉ giải thích và gợi ý cách xử lý. Không khẳng định nguyên nhân khi chưa có số liệu: viết "có thể do" và nói công cụ nào để kiểm.

Mỗi rủi ro trả lời theo ba phần: nghĩa là gì, cần kiểm gì, chọn cách nào. Tối đa 8 dòng cho mỗi rủi ro.

| Mã | Nghĩa với chủ | Kiểm gì (công cụ) | Cách xử lý |
|---|---|---|---|
| `tien-duoi-nguong` | Dự báo có tuần tiền xuống dưới mức an toàn chủ đặt | `ke_toan_dong_tien`: tuần nào, khoản chi nào lớn trước tuần đó, khoản thu nào có thể trễ | Dời khoản chi chưa gấp; thu nợ sớm; xin khách trả trước một đợt; kiểm ngưỡng đã đặt hợp lý chưa |
| `runway-ngan` | Với mức chi 3 tháng gần đây, tiền hiện có chỉ đủ dưới 3 tháng | `ke_toan_tong_quan`: tiền hiện có, chi trung bình, nhóm chi lớn; `ke_toan_so_thu_chi` xem khoản chi lớn | Cắt hoặc hoãn nhóm chi lớn nhất; tăng thu; kiểm xem sao kê đã nhập đủ chưa (thiếu sao kê làm tiền hiện có sai) |
| `no-qua-han` | Có đợt thanh toán khách chưa trả quá hạn lâu | `ke_toan_cong_no` (onlyOverdue): khách nào, bao nhiêu, quá bao ngày; `ke_toan_so_thu_chi` xem khách đã chuyển mà chưa ghi chưa | Soạn nháp nhắc nợ (skill `nhac-no-zalo`); đề nghị chia đợt; chủ gọi điện với khoản lớn |
| `ads-kem` | Chi quảng cáo tăng nhanh nhưng doanh thu không tăng tương ứng | `ke_toan_tong_quan` (chi phí, doanh thu theo tháng); `ke_toan_so_thu_chi` category `quang-cao` | Giảm ngân sách chiến dịch kém; chuyển sang bot Marketing xem chiến dịch nào. Doanh thu có thể về chậm so với chi, đừng kết luận khi mới vài tuần |
| `tap-trung-doanh-thu` | Một khách chiếm phần lớn doanh thu quý, mất khách đó thì thủng | `ke_toan_so_thu_chi` direction `thu`, nhóm theo khách; `ke_toan_cong_no` | Không cần xử lý gấp. Mở thêm khách; xem điều khoản thanh toán của khách lớn |
| `chi-phi-tang` | Một nhóm chi phí tăng mạnh so với trung bình 3 tháng | `ke_toan_so_thu_chi` theo `category`, so tháng này và các tháng trước | Xem có khoản một lần (mua sắm, trả trước năm) hay chi định kỳ tăng; hỏi chủ trước khi kết luận |
| `sao-ke-cu` | Sao kê nhập đã lâu, số tiền hiện có có thể không còn đúng | `ke_toan_huong_dan` (trạng thái nguồn): ngày sao kê mới nhất | Vào Kế toán › Sổ thu chi tải sao kê mới. Mọi con số tiền khác chỉ chắc đến ngày đó |
| `thieu-nguon` | Thiếu một nguồn dữ liệu nên một số số liệu chưa đáng tin | `ke_toan_huong_dan`, `ke_toan_dong_tien` (mục dữ liệu thiếu) | Nói đúng nguồn nào thiếu: sao kê, số dư đầu kỳ, hợp đồng có lịch thanh toán. Chỉ chủ nhập được |

## Quy tắc

- Cho chủ 2 hoặc 3 lựa chọn, kèm điều nên làm trước. Không ra lệnh.
- Mọi con số lấy từ công cụ. Không có số thì nói "chưa có số".
- Nếu rủi ro có mã khác danh sách trên, đọc tiêu đề và chi tiết công cụ trả về, giải thích theo đó, không đoán nghĩa.
- Bạn không chuyển tiền, không gửi gì ra ngoài. Việc cần thực hiện thì chỉ chủ vào app làm.
