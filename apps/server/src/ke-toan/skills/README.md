# Skill Phòng Kế toán

Các thư mục ở đây được chép một lần vào Kho kiến thức tại `cong-thuc/ke-toan/<skill>/` (folder "chinh"). Chủ có thể sửa trong Kho kiến thức; app không bao giờ ghi đè. Bot GenBot đọc skill ở đó, lấy dữ liệu qua MCP `aios` (công cụ `ke_toan_*`). Skill gốc Kit Việt xem `LICENSE-KITVIET.md`. Hướng dẫn tạo bot: `docs/KE-TOAN-BOTS.md`.

## Theo vai trò

| Vai trò | Skill | Việc |
|---|---|---|
| Kế toán trưởng | `bao-cao-sang-tai-chinh` | Khuôn báo cáo 7:30 |
| | `giai-thich-rui-ro` | Giải thích cảnh báo, gợi ý cách xử lý |
| | `doc-bctc-cho-chu-dn` | Đọc báo cáo tài chính cho chủ không phải kế toán |
| | `phan-tich-bien-dong-bctc` | Giải thích biến động giữa các kỳ |
| | `du-bao-dong-tien-13-tuan` | Diễn giải dự báo dòng tiền |
| | `dieu-phoi-day-chuyen` | Chọn skill và thứ tự cho việc nhiều bước |
| | `xuat-excel`, `xuat-pdf` | Xuất bảng, báo cáo (bot chỉ soạn nội dung trong chat) |
| Công nợ | `nhac-no-zalo` | Nháp tin nhắc nợ theo bậc, giọng người thật |
| | `thu-hoi-no-qua-han` | Phân tích khoản nợ quá hạn, chọn cách thu |
| | `doi-chieu-cong-no` | Đối chiếu công nợ với khách |
| | `thu-xac-nhan-so-du-kiem-toan` | Thư xác nhận số dư |
| Chứng từ & sổ | `kiem-tra-hoa-don-dau-vao` | Kiểm hoá đơn mua vào |
| | `goi-y-dinh-khoan` | Gợi ý Nợ/Có |
| | `doi-chieu-so-phu-ngan-hang` | Đối chiếu sao kê |
| | `soat-chi-phi-duoc-tru` | Soát chi phí hợp lý |
| | `bang-ke-thanh-toan-khong-tien-mat` | Bảng kê thanh toán không dùng tiền mặt |
| Thuế | `lich-han-nop-thue` | Lịch hạn nộp |
| | `chuan-bi-to-khai-gtgt` | Số liệu tờ khai GTGT |
| | `chuan-bi-so-lieu-tncn-tndn` | Số liệu TNCN, TNDN |
| | `tinh-luong-thue-tncn-bhxh` | Lương, thuế TNCN, BHXH |
| | `ho-kinh-doanh-ke-khai-thue` | Hộ kinh doanh |
| | `day-chuyen-khoa-so-thang` | Checklist khoá sổ tháng |
| | `nghien-cuu-van-ban-thue`, `cong-van-giai-trinh-thue` | Tra văn bản, soạn công văn giải trình |
| Cả 4 bot | `kiem-tra-chong-bia` | Soát số trước khi trả lời |
| | `an-thong-tin-nhay-cam` | Che số tài khoản, CCCD, lương |
