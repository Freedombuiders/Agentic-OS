# Báo cáo 27/11/2026: làm nốt kế hoạch Open AgenticOS

> Tiếp theo [BAO-CAO-DEM-26-11.md](BAO-CAO-DEM-26-11.md). Chủ dự án bảo "làm tiếp hết đi", nên các task đang hoãn cũng được làm.

## Đã lên `main` (chưa push)

| Việc | Nội dung |
|---|---|
| Sửa | Bộ test xanh hết (lỗi "lệch 1 ngày" của Hồ sơ khách nằm ở test); một bot GenBot chỉ phục vụ một công ty; viết lại hai gói team cũ cho bot chỉ chữ; xoá bộ đọc X của Radar; ảnh đăng bài trên R2 chuyển sang tiền tố `post-media/` |
| T09 | Đơn hàng, xếp hạng, Khách tốt nhất, chân dung nhóm A; `giai_doan` sửa trong Obsidian đi ngược về app, có báo xung đột |
| T11 | Đồ thị brain từ liên kết thật, ba chế độ tô sáng, cột thông tin và Hoàn tác ở màn Tệp (migration lõi `007_brain_usage`) |
| T12 | Module `social`: YouTube, Instagram; thư viện chung `_lib/social-stats`; bài thành ghi chú `bai-dang` |
| T13 | Quảng cáo: nút áp dụng (tắt, tăng ngân sách tối đa 20%), mặc định chỉ đọc, chỉ chủ bấm |
| T16–T18 | Dream 100 quét kênh hằng ngày, giữ chỗ ngân sách trước khi chạy, trung vị theo độ tuổi video, sổ chi dùng chung |
| T06b | Chủ gửi ảnh, PDF trong Hộp thư Zalo, gửi đúng một lần; bot không gửi được tệp |
| T23, T24 | Ghép điện thoại với máy: vé ghép do cloud ký, cổng di động riêng 4382, đường hầm `cloudflared` (migration lõi `006_devices`) |
| T25 | App điện thoại: Cần bạn, Hộp thư Zalo, duyệt nháp, thông báo đẩy không chứa dữ liệu khách |
| T26 | Bộ đo giọng nói và báo cáo `VOICE-SPIKE.md`; **chưa đo model nào** vì máy chưa có khoá |
| T27 | Bảng nguồn gốc code `NGUON-GOC-CODE.md`, gỡ dữ liệu cá nhân, module chỉ đọc khoá tích hợp đã khai báo, Zalo phải đồng ý AGPL mới cài, bản gọn, trình hướng dẫn `/setup`, README mới |
| Treg | Q8 đã trả lời: "treg" là https://treg.to/. Tích hợp chỉ cho module, trần chi do chủ đặt; nguồn tuỳ chọn cho Dream 100 và Mạng xã hội |

Kiểm trên `main` cuối: `typecheck` và `build` qua; 5.177 test qua, 0 hỏng; cloud 123/123; mobile 172/172; `check-provenance` 0 hit.

## Tự quyết

- R2: phương án 2 (tiền tố `post-media/`, luật xoá sau 14 ngày).
- Bảng loại ghi chú của gói dữ liệu: giữ như worker cloud đã chọn.
- Chat nhóm Zalo: giữ ô nhắn tin, bảng bot chỉ ở chat 1-1.
- Thông báo đẩy đi thẳng từ máy, không qua cloud, chỉ ghi "Có việc cần bạn".

## Cần chủ dự án làm hoặc quyết

1. Ký từng dòng `docs/dev/NGUON-GOC-CODE.md`, nhất là các dòng "chưa rõ". **Không phát hành khi chưa ký.**
2. Giấy phép lõi (đang MIT); cách phát hành Zalo (AGPL-3.0-only); phát hành từ kho này hay kho mới không lịch sử (lịch sử còn đường dẫn, email, ảnh cũ).
3. Có đổi tên thực thể Composio `claudeclaw-email` của Gmail không.
4. Địa chỉ liên hệ công khai thay cho email.

## Chưa thử với tài khoản thật

GenBot, Zalo (gồm gửi ảnh), Meta Ads (bước thử ở `modules/ads/README.md`), Composio YouTube/Instagram, Apify, Treg, Google OAuth, deploy Cloudflare (thêm hai luật vòng đời R2 ở `cloud/README.md`), đường hầm và ghép máy (`docs/dev/MOBILE-GATEWAY.md`), app trên điện thoại thật (`mobile/README.md`), đo giọng nói (`docs/dev/VOICE-SPIKE.md` §7).
