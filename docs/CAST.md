# Thư viện nhân vật (Video Studio › Characters)

Ngày: 04/12/2026. Người quyết: Hoàng. Nhân vật **tạo và lưu trong Founder OS**; **không tạo nhân vật trên Google Flow**
("đừng tạo trong google flow, tập trung tạo nhân vật ở founder os thôi").

## Để làm gì

Nhân vật dùng lại giữa các video AI (vd series hook "Bố ơi": Ngọc Anh + Bố Hùng). Lần sau lấy ra là dùng được ngay,
không phụ thuộc dự án Flow nào.

Mỗi nhân vật: **ảnh tham chiếu** (data/cast/<id>.<ext>), **look** (ngoại hình tiếng Anh, prompt chép nguyên văn),
**tính cách**, **giọng gốc Flow** (15 giọng) + **mô tả giọng** (tiếng Anh, vào prompt dạng `VOICE: …`),
**câu nghe thử** (≤120 ký tự), ghi chú.

## Dùng thế nào

- **Tab Characters** (`/studio?tab=characters`): tạo/sửa/xoá, kéo thả ảnh, **Vẽ chân dung** (Codex image_gen theo look, gói
  ChatGPT, ~30 s–3 phút; vẽ lại gửi kèm ảnh cũ để giữ mặt), **Chép cho prompt** (look + VOICE).
- **Bot** (MCP "aios"): `cast_list` (nhân vật + đường dẫn ảnh + voiceBlock + howTo), `cast_save` (lưu nhân vật bot thiết kế khi
  chủ duyệt, kèm đường dẫn ảnh). Bot dùng ảnh làm `reference_images`/`first_frame` của flow_generate và chép voiceBlock vào
  prompt; không gọi `flow_character`.

## Mã

`packages/shared/src/cast.ts`, `apps/server/src/cast/` (service, routes `/api/cast`, tools MCP, test), migration
`045_cast_characters.sql`, web `apps/web/src/features/studio/cast/`.
