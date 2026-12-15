# QC, đăng, nhạc, tự trả lời (bản 30/11/2026)

## QC trước cổng duyệt 2 (ghi vào qc.md, mỗi mục ghi Đạt hoặc Lỗi kèm bằng chứng)
1. ffprobe ra 1080×1920, 30/1 fps, 308 khung, 10,267 s, có track audio im lặng.
2. Thứ tự 4 lệnh và chính tả của lệnh đang gõ khớp `lenh.json`, khớp cả tiêu đề trong tin nhắn riêng.
3. Khung 0 là cảnh đang gõ lệnh. Không có intro, logo hay chữ chèn. Không có logo hay tên OpenAI/ChatGPT. Mock thì ghi rõ là mock.
4. Cả 4 ảnh toàn màn hình đủ đầu, mặt, cằm và vai, không crop mất chủ thể. Khuôn hình lịch sự, mặc đủ quần áo.
5. File đăng không chứa nhạc của người khác. Bản preview có nhạc mẫu chỉ dùng nội bộ.
6. Caption: chính tả đúng, hứa đúng số prompt, không có `{ten}`, hashtag để riêng.
7. Tin nhắn riêng dưới 1.000 ký tự (`soan-tra-loi.mts` báo OK), và prompt gửi khách đã chạy thử `--dm`.
8. Giải mã hết file không lỗi (`ffmpeg -v error -i reel.mp4 -f null -`).

## Đăng lên Facebook Page (chỉ sau khi chủ duyệt)
- Page phải được nối sẵn trong AI Studio (fb comments) thì mới tự trả lời được. Genie Daily = `1366868683181877`.
- Dùng Meta Business Suite, trình đăng reel: `https://business.facebook.com/latest/reels_composer?asset_id=<pageId>`. Trình duyệt phải đăng nhập Facebook bằng tài khoản quản trị Page. Nếu chưa đăng nhập, nhờ chủ đăng nhập; không hỏi mật khẩu.
- Upload `reel-nomusic.mp4`, dán caption, rồi dán hashtag.
- **Nhạc**: thư viện của Page chỉ có Meta Sound Collection, tìm ở ô "Tìm kiếm âm thanh". Không có nhạc thương mại như Runaway của Kanye, và **không chỉnh được giây bắt đầu**. Cách chọn:
  1. Tìm theo thể loại (hip hop, trap, chill beat), lấy khoảng 20–30 bài ứng viên. Mỗi bài nghe thử sẽ tải về một file `.mp4` audio từ fbcdn.
  2. Chạy `do-nhip.py` để lấy bài gần BPM mong muốn, rồi `khop-nhac.py` và xếp hạng theo "điểm tại 0 s", vì Facebook phát nhạc từ đầu đoạn mặc định.
  3. Báo chủ bài đã thay, kèm lý do.
  - Bản 30/11: muốn dùng Runaway (87,6 BPM) nhưng không có, nên đã dùng **Devil (feat. Barbasauce) · Neko Fuzz** (khoảng 82 BPM).
- Chờ dòng kiểm tra bản quyền báo an toàn rồi mới bấm Đăng ngay. Đăng xong lấy link và postId bằng `lay-bai-moi.mts`.
- Instagram: hiện chưa có tự trả lời comment. Nếu đăng IG, dùng caption không có CTA comment.

## Tự trả lời comment từ khoá
- `soan-tra-loi.mts <dự án> <pageId> <postId>` ra 2 file:
  - `mau.json`: từ khoá chế độ `contains` (khớp nguyên từ, không phân biệt hoa thường), 3 câu trả lời công khai xoay vòng, kèm tin nhắn riêng.
  - `luat.json`: luật cho các comment khác trên bài, ví dụ trả lời tiếng Anh, dưới 40 từ, không nhắc giá.
- postId phải ở dạng `pageId_postId`. Mẫu lưu id trần (thiếu phần pageId) sẽ không bao giờ khớp. Mẫu "VIDEO" trên Page Tony đang bị lỗi này.
- `dat-tra-loi.sh <dự án>` gọi các API `POST /api/fb/comments/templates`, `PUT /api/fb/comments/rules` và `POST /api/fb/comments/test` (chấm thử, không gửi gì). Mẫu chỉ hoạt động khi chế độ gửi của Page là tự động. Tin nhắn riêng đi sau khoảng 10–15 phút, theo nhịp kiểm tra của hệ thống.
- Bản 30/11: mẫu id 4. Chấm thử "Prompt", "prompt pls 🙏" và "PROMPTS" đều khớp; "hello" bị bỏ qua. Không tự comment thật để thử, vì đó là hành động công khai.
