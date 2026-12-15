# Đặc tả sản xuất · Faceless Thắng AI

## Mẫu chuẩn đã duyệt

- Video: `videos/reel/thangaimaker/2026-12-03/AGENT-53-faceless/AGENT-53-thang-ai.mp4`
- Thumbnail: `videos/reel/thangaimaker/2026-12-03/AGENT-53-faceless/thumbnail.png`
- Caption: `videos/reel/thangaimaker/2026-12-03/AGENT-53-faceless/CAPTION.md`
- Nguồn: `videos/reel/thangaimaker/2026-12-03/AGENT-53-faceless/SOURCE.md`
- QC: `videos/reel/thangaimaker/2026-12-03/AGENT-53-faceless/QC.md`
- Composition: `videos/reel/thangaimaker/2026-12-03/AGENT-53-faceless/comp/`
- Beat/lời tham khảo: `videos/reel/thangaimaker/2026-12-03/AGENT-53-faceless/vi/doan.json`

Dùng video này để học hệ hình, nhịp giải thích, cách phân khối và mức QC; không sao chép nguyên nội dung cho video mới.

## Mascot Nhịp v09

Nguồn production:

`docs/crew/research/thang-ai-bot/v09/`

Các asset:

- `thang-bot-master.png`
- `thang-bot-point.png`
- `thang-bot-present.png`
- `thang-bot-think.png`
- `thang-bot-win.png`
- `thang-bot-worried.png`
- `thang-bot-state-working.png`
- `thang-bot-state-done.png`
- `thang-bot-state-idle.png`

Khóa nhận diện: thân viên nhiều lớp màu Ink, mặt kem tối giản, mắt capsule, seam và vòng hover Freedom Orange, đúng hai tay, không chân, không visor, không ăng-ten.

## Chuẩn cảnh

Mỗi cảnh nên làm một việc:

| Loại cảnh | Mục đích | Thành phần |
|---|---|---|
| Hook | Gây dừng lướt | Con số/kết quả lớn + Nhịp |
| Bản đồ | Cho thấy toàn hệ thống | 3–5 khối rõ, icon thật |
| Module | Giải thích một phần | Nhịp chỉ + screenshot/sơ đồ |
| Bằng chứng | Chứng minh tuyên bố | Giao diện thật, số hoặc nguồn |
| Chuyển | Đổi khối nội dung | Một câu nối, chuyển động ngắn |
| CTA | Chốt hành động | Từ khóa lớn + món quà cụ thể |

Tránh dashboard có quá nhiều chữ nhỏ. Nếu cần để tạo cảm giác bằng chứng, vẫn phải lặp ý chính bằng chữ lớn trong vùng an toàn.

## Chuẩn giọng

- Engine: MiniMax TTS đã kết nối trong Freedom OS.
- Voice ID: `thang_current`.
- Model mặc định hiện tại: `speech-2.8-turbo`.
- Language boost: Vietnamese.
- Không hardcode credential.
- Sửa lỗi theo đoạn, không tái tạo toàn bộ vô ích.
- Mọi tên riêng phải được thử đọc trước khi render toàn bài; có thể viết phiên âm ở trường lời đọc nhưng giữ chính tả chuẩn trên hình.

## Ngưỡng kỹ thuật tham chiếu

Video mẫu đạt:

- 1080×1920, 30 fps, H.264 High, yuv420p
- dài 92,225 giây
- AAC 48 kHz stereo
- khoảng −16 LUFS
- true peak −1,4 dBFS
- không có đoạn đen từ 0,2 giây

Đây là chuẩn kỹ thuật, không phải yêu cầu mọi video phải dài 92 giây.

## Caption

Caption gồm:

1. Một câu hỏi/hook.
2. Hai đến ba câu tóm tắt giá trị thật.
3. CTA bình luận đúng từ khóa và đúng món quà.
4. Hashtag vừa đủ, không có công bố AI.

Không dùng một từ khóa chung cho mọi bài. Mỗi bài phải có từ khóa và món quà riêng khớp chủ đề.

## Cổng phát hành

Skill này không tự đăng. Khi chủ ra lệnh đăng:

- QC lại file final, thumbnail và caption.
- Facebook + Instagram + YouTube Shorts + TikTok cùng thời điểm.
- TikTok cần cover đã nằm trong video để chọn frame bìa; không mặc định rằng file thumbnail riêng sẽ được áp dụng.
- Chỉ báo thành công khi đã mở/đọc lại bốn link công khai.
