# 08 — Lộ trình triển khai

Làm theo **luồng tiền**, không làm theo thứ tự menu. Mỗi giai đoạn chỉ tính là xong khi phần đó
dùng được thật, không phải khi màn hình vẽ xong.

| Giai đoạn | Nội dung | Xong khi |
|---|---|---|
| **Tuần 0** — Nền | Migration SQL cho toàn bộ bảng `spa_*`, zod schema trong `packages/shared`, module `spa` gắn vào router + sidebar AIOS, middleware quyền, bảng `spa_audit_log` | Chạy `npm run dev`, mở `/spa` thấy shell và 1 màn trống có kiểm quyền |
| **Tuần 1** — Danh mục & dịch vụ | Danh mục dịch vụ/sản phẩm, nhãn hiệu, dịch vụ (kèm hoa hồng 4 vai trò), sản phẩm | Nhập được 27 dịch vụ và 23 sản phẩm thật, có thời lượng |
| **Tuần 2** — Khách hàng | Danh sách, bộ lọc phân khúc, form tạo (chống trùng số), hồ sơ 360, hồ sơ y tế | Lễ tân tạo hồ sơ mới dưới 15 giây, trùng số bị chặn |
| **Tuần 3** — POS | Giỏ hàng 4 loại mặt hàng, công thức tính tiền, chọn KTV từng dòng | Tổng tiền khớp công thức, test tự động cho 20 tổ hợp giảm giá/VAT |
| **Tuần 4** — Thanh toán & công nợ | Nhiều phiếu thu một đơn, chia phương thức, ghi nợ, hoàn tiền, in hóa đơn, nhật ký | Tạo lại được đúng ĐH-124: tổng 58.030.000đ, thu 25.000.000đ, nợ 33.030.000đ |
| **Tuần 5** — Thẻ liệu trình | Combo, phát hành thẻ từ đơn, trừ buổi, hủy buổi, thẻ Unlimited | Trừ buổi sinh đủ 3 bản ghi, không trừ vượt trần, test bất biến `used` chạy xanh |
| **Tuần 6** — Lịch hẹn | Lịch ngày theo KTV, chặn trùng giờ, lịch đặt online, nhắc lịch, tạo đơn từ lịch | Không đặt được 2 lịch chồng giờ một KTV |
| **Tuần 7** — Kho | Phiếu nhập/xuất, sổ `stock_move`, đơn vị quy đổi, định mức vật tư theo dịch vụ, cân kho | Tồn kho luôn = đầu kỳ + Σ move; làm dịch vụ trừ đúng vật tư |
| **Tuần 8** — Tiền & báo cáo | Thu chi, 9 báo cáo ở `03-api-spec.md`, hoa hồng, xuất Excel | Báo cáo doanh thu 2026 ra đúng 329.452.000 / 255.272.000 / 74.180.000 |
| **Tuần 9** — Đội ngũ & mobile | Nhân viên, 9 nhóm quyền, ma trận quyền, giới hạn phạm vi dữ liệu, app KTV trên điện thoại | KTV đăng nhập điện thoại, xem lịch của mình, trừ buổi, chụp ảnh trước/sau |
| **Tuần 10** — Di trú & cắt chuyển | Theo đúng `07-data-migration.md` | Toàn bộ bảng đối soát khớp, chạy thật |

## Làm song song được

- Tuần 1–2 (danh mục, khách hàng) và tuần 6 (lịch hẹn) không đụng nhau.
- Script trích xuất dữ liệu cũ (`extract/`) viết được ngay từ tuần 0, vì chỉ đọc HTML đã lưu.
- App KTV mobile dùng lại API của tuần 5–6, có thể bắt đầu từ tuần 7.

## Chốt chặn không được bỏ

1. **Không mở POS cho người dùng thật trước khi test bất biến chạy xanh.** Sai tiền khó sửa hơn sai giao diện.
2. **Không bật trừ buổi trước khi có nhật ký hủy buổi.** Trừ nhầm mà không hủy được là tranh chấp với khách.
3. **Không cắt chuyển khi còn một dòng đối soát lệch.**
4. **Không chạy song song hai hệ thống.**

## Sau khi chạy thật (v1.1 trở đi)

Theo thứ tự giá trị, không theo thứ tự dễ làm:

1. Ảnh trước/sau theo vùng da đầu, so sánh theo mốc thời gian — đây là thứ ngách SMP cần mà hệ thống cũ không có.
2. Phác đồ điều trị gắn vào thẻ liệu trình (số buổi, giãn cách, điều kiện chuyển giai đoạn).
3. Agent chăm sóc đọc dữ liệu spa: nhắc khách còn buổi chưa đặt lịch, khách chưa quay lại.
4. Đặt lịch online cho khách (web/Zalo), đẩy vào đúng luồng `dat_online`.
5. Đa chi nhánh thật.
6. Chấm công và tính lương theo giờ/ca (schema đã có sẵn trường).
