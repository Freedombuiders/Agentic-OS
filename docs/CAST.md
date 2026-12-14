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

## Bộ ảnh nhân vật và thư viện bối cảnh (14/12/2026)

Kế hoạch: `docs/KE-HOACH-NHAN-VAT-DONG-NHAT.md`. Chỉ hai model tạo ảnh: **ChatGPT image** (Codex) và **Nano Banana 3** (Flow).

- **Bộ ảnh** (nút "Bộ ảnh" trên thẻ nhân vật): mỗi vai một ô: `front` (ảnh chuẩn), `three_quarter`, `profile`, `full_body`
  (4 vai bắt buộc = "đủ bộ"), `smile`, `neutral`, `outfit`. Bảng `cast_images` (migration `0009_cast_pack_locations`), file ở
  `data/cast/<id>/`. Trạng thái generating → draft → approved / rejected, hoặc failed. Chỉ ảnh approved được bot dùng.
  Ảnh front approved mới nhất = `imagePath` của nhân vật (ảnh tải lên ở hộp Sửa vẫn là front, duyệt luôn; front cũ chuyển rejected).
- **Sinh ảnh**: vai khác front vẽ từ ảnh front đã duyệt (outfit thêm ảnh toàn thân). Model mặc định ở `settings` `cast.image_engine`.
  Mã: `apps/server/src/cast/pack.ts`, `engines.ts`.
- **Chấm độ giống**: ChatGPT (Codex, chỉ trả chữ) so với front + 3/4, điểm 0–10; dưới ngưỡng (`cast.judge_threshold`, mặc định 7)
  thì tự vẽ lại tối đa 2 lần, lỗi lần trước đưa vào prompt. Clip MP4: chấm 3 khung (ffmpeg), lấy điểm thấp nhất. Mã: `cast/judge.ts`.
- **Bối cảnh** (tab Locations, `/studio?tab=locations`): bảng `studio_locations`, ảnh cảnh rộng không người theo tỉ lệ 9:16/16:9
  ở `data/locations/`, mặc định Nano Banana 3. Mã: `cast/locations.ts`.
- **Chọn tham chiếu theo cảnh**: `pickRefs` (`packages/shared/src/cast-refs.ts`): Flow tối đa 3 ảnh = front từng người + góc hợp
  khung + bối cảnh; cảnh ≥ 3 người chuyển sang ChatGPT.
- **Bot** (MCP aios): `cast_list` (thêm `pack`, `packComplete`), `cast_save` (thêm `images`), `cast_refs`, `cast_judge`,
  `cast_pack_generate`, `location_list`, `location_save`. Luật làm video trong lời giao việc Flow/Viral: `CHARACTER_RULES`
  (`studio/message.ts`). Tờ storyboard thêm ảnh góc 3/4 đã duyệt của nhân vật.
- API: `/api/cast/:id/images/*`, `/api/cast/settings`, `/api/cast/locations/*`.
