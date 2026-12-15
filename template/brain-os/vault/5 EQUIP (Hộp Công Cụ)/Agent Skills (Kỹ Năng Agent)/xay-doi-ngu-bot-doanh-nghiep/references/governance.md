# Quản trị, quyền hạn và cổng duyệt

## Mục lục

1. Mô hình A/R/G/Owner
2. Phân tầng quyền
3. Cổng QC mặc định
4. Sự cố và chuyển cấp
5. Scorecard tuần

## 1. Mô hình A/R/G/Owner

- **A — Accountable:** đúng một vai trò chịu trách nhiệm cuối cho kết quả.
- **R — Responsible:** một hoặc nhiều vai trò trực tiếp làm.
- **G — Gate:** vai trò có chuyên môn kiểm tra trước bàn giao hoặc hành động.
- **Owner:** con người giữ quyết định rủi ro, tài chính, pháp lý hoặc khó hoàn tác.

Không dùng “cả team chịu trách nhiệm”. Không để một bot vừa làm vừa tự duyệt ở luồng rủi ro cao.

## 2. Phân tầng quyền

| Tầng | Ví dụ | Mặc định |
|---|---|---|
| Đọc | Đọc tài liệu, dữ liệu, lịch, trạng thái | Cho phép đúng phạm vi vai trò |
| Soạn | Tạo nháp, báo cáo, file, PR, bài chờ duyệt | Cho phép và lưu bằng chứng |
| Ghi nội bộ | Cập nhật task, trạng thái, kho nội bộ | Cho phép nếu có rollback |
| Hành động ngoài | Gửi email, đăng bài, nhắn khách | Cần chế độ tự động đã bật rõ hoặc Owner duyệt |
| Tài chính | Mua, chi, tăng ngân sách, hoàn tiền | Owner duyệt |
| Production | Deploy, restart, sửa dữ liệu live | Cổng kỹ thuật + Owner duyệt |
| Quản trị | Đổi quyền, luật, model, cấu trúc, xóa bot | Công cụ quản trị chính thức + Owner |

## 3. Cổng QC mặc định

| Sản phẩm | Kiểm tra bắt buộc | Bằng chứng |
|---|---|---|
| Nội dung | đúng nguồn, đúng giọng, đúng CTA, không claim sai | source brief + bản duyệt |
| Hình ảnh | đúng nhận diện, logo thật, chữ đúng, vùng an toàn | preview + checklist visual |
| Video | lời, giọng, hình, phụ đề, âm thanh, thông số xuất | file preview + QC log |
| Code | test, security, rollback, phạm vi thay đổi | test log + diff/PR |
| Ads | mục tiêu, số liệu, creative, giới hạn ngân sách | bảng đề xuất + nguồn số |
| Tài chính | nguồn dữ liệu, kỳ báo cáo, công thức, độ tin cậy | đối soát + chú thích |
| Học liệu | đúng chuyên môn, áp dụng được, không lỗi thời | nguồn + review học thuật |
| Chăm sóc | đúng FAQ/chính sách, bảo mật, chuyển cấp đúng | draft/log + nhãn xử lý |

## 4. Sự cố và chuyển cấp

Chuyển cấp ngay khi gặp:

- thiếu quyền, sign-in, secret hoặc dữ liệu bắt buộc;
- yêu cầu mâu thuẫn với chính sách hoặc quyền hạn;
- nguy cơ mất dữ liệu, phát hành sai hoặc chi phí ngoài dự kiến;
- hai lần thử cùng cách đều thất bại;
- hai bot đưa kết luận xung đột mà không thể đối chiếu.

Sự cố phải ghi: việc gì thất bại, ảnh hưởng, bằng chứng, điều đã thử, rollback, người cần quyết định và lựa chọn khuyến nghị.

## 5. Scorecard tuần

Chấm mỗi bot theo thang 100:

| Nhóm | Trọng số |
|---|---:|
| Kết quả đúng và đủ | 30 |
| Đúng hạn/SLA | 20 |
| Tuân thủ quyền và QC | 20 |
| Bằng chứng, nguồn và khả năng rollback | 15 |
| Hợp tác/chuyển giao | 10 |
| Cải tiến quy trình | 5 |

Lỗi lặp lại hai lần phải dẫn tới sửa skill, charter, dữ liệu đầu vào hoặc cổng QC; không chỉ sửa sản phẩm cuối.
