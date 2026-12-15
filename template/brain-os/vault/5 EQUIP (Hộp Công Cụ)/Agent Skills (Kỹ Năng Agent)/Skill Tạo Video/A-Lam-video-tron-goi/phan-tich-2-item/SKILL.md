---
name: phan-tich-2-item
description: Use when making a "phân tích 2 item" video (phân tích/so sánh 2 công cụ, khái niệm, sản phẩm, ví dụ AI vs AI Agent, Claude vs Claude Code, hoặc giải thích kiểu "X là gì" như Muse) cho Thắng AI - hoạt hình 2D 16:9, nhân vật Thắng, giọng Thắng VieNeu clone.
source: person-rule
---

# Phân tích 2 item

Anh Tony chốt ngày 14/12/2026: "cố định voice này, nhân vật này, cách edit này, lưu ý các từ đọc sai đã được sửa". Video mẫu chuẩn: bản Muse của Meta.

Tất cả tài nguyên cố định: `/Users/TEN-MAY-CUA-BAN/Github/freedom_os/assets/phan-tich-2-item/`
(video-mau.mp4, nhan-vat/, giong/, build-mau/, logo/). Video dựng bằng Casey (Editor): giao kèm đường dẫn này.

## Rules
1. Giọng cố định: VieNeu clone giọng Thắng, mẫu `giong/mau-thang-25s.wav` (cách thu: `giong/gen.py`, temperature 0.6). Thu từng câu, câu lỗi thu lại. Tốc độ 1.1, nghỉ không quá 0,4 giây. Không dùng giọng khác.
2. Nhân vật cố định: anh Thắng hoạt hình 2D áo cam trong `nhan-vat/` (asset Flow "Thang AI Maker"). Cần tư thế mới thì tạo từ đúng asset này.
3. Xưng "mình", gọi người xem là "bạn". Không có chữ "THẮNG AI" trên góc, chỉ để logo Freedom Builders thật góc trái trên suốt video.
4. Cách edit cố định (theo `video-mau.mp4` và `build-mau/`): ngang 16:9 1920×1080 30fps; hoạt hình minh họa nền sáng, viền đen đậm, màu phẳng; đồng hồ đếm ngược góc phải trên; phụ đề dưới có từ khoá nhấn cam; chữ trên hình tối đa 6 từ, Be Vietnam Pro đậm.
5. Có ảnh giao diện thật và logo thật, đúng app, ghi nguồn; không vẽ lại logo hay giao diện.
6. Nhạc và sound effect lấy từ assets/audio-lib (mẫu: Velocity_of_Thought hạ −15 dB, hạ dưới giọng; pop, whoosh, ding, click). Âm lượng −14 LUFS, đỉnh không quá −1 dB.
7. Từ đọc sai đã sửa: chỉ đổi trong chữ đưa vào máy đọc theo `giong/phat-am.tsv`; chữ trên hình và phụ đề giữ đúng chính tả. Anh Tony chốt: prompt→"phom", Claude→"cờ lót", AI Agent→"ây ai ây truần", web→"quép", Anthropic→"an rô pic", Muse→"miu". Anh sửa thêm từ nào thì thêm vào bảng.
8. Câu nói độ dài (ví dụ "ngồi đây 2 phút") phải khớp độ dài thật của video.
10. Phải có cảnh chụp và hướng dẫn thật, chi tiết: tự thao tác trên công cụ thật, chụp/quay từng bước (mở ở đâu, bấm nút nào, gõ lệnh gì, ra kết quả gì) để người xem làm theo được. Không dùng hình vẽ thay cho bước hướng dẫn; bước nào không làm được thì báo rõ.
9. Số liệu kiểm tra nguồn trước khi đưa lên hình, ghi NGUON.md; QC xong (QC.md) mới gửi anh duyệt. Không tự đăng.

## Giao hàng
Thư mục `videos/explainer/thangaimaker/<ngày>/<TÊN>-16x9/`: bản chính, bản nhẹ gửi chat, KICH-BAN-GOC.md, NGUON.md, QC.md.

## Còn lưu ý
Giọng này vẫn có lúc lệch ở "trí nhớ" (nghe như "chỉ nhớ"), "bảng", tên tiếng Anh (Feed, Goals, Jolly). Nghe lại những chỗ này ở mỗi video.
