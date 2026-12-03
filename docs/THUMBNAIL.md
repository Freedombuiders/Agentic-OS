# AI Thumbnail Studio

Màn `/thumbnails`, làm theo skill **mkt-thumbnail-youtube** (công thức Kallaway, cách làm THEO KHUÔN; skill ở Kho kiến thức
`skills/mkt-thumbnail-youtube`, bản gốc trong tony-brain `.claude/skills/`). Bot GenBot **thumbnail** viết cảnh, ảnh do
**Codex image_gen** (gói ChatGPT của chủ) vẽ trọn cả hình lẫn chữ, qua MCP của AIOS. Ảnh hiện ở tab **Thư viện**.

## Đầu vào (khung phải)

- **Khuôn**: 6 khuôn Kallaway (tab "Khuôn Kallaway", mỗi khuôn kèm bản Tony đã duyệt v02) và/hoặc một thumbnail Dream 100.
  Không chọn thì bot tự chọn theo vòng mong muốn. Mỗi bản một khuôn.
- **Tiêu đề video** (chữ trên ảnh không lặp tiêu đề).
- **Vòng mong muốn**: nỗi đau · lời giải · niềm tin sai video đập đi. Trống thì bot tự viết.
- **Chữ trên ảnh** (2–5 từ, tự đủ nghĩa, không nhãn chương). Trống thì bot đề xuất.
- **Ảnh tham chiếu**: kéo thả / chọn / dán tối đa 4 ảnh (png/jpg/webp ≤ 15 MB), mỗi ảnh ghi "dùng để làm gì".
- Chi tiết thêm: câu mở đầu 30 giây, mô tả thêm. Tỉ lệ, số bản (1–6, mặc định 4), dùng mặt.

## Luồng

1. `POST /api/thumbnails/uploads?name=` (thân = file ảnh) → `up_…`; `POST /api/thumbnails/jobs` chép ảnh tham chiếu vào
   `data/thumbnails/<th_…>/ref-N.*`, tải thumbnail Dream 100 về `mau.*`, giao bot qua Bot API (`agent_tasks` kind `thumbnail`).
2. Bot: `thumbnail_job_get` (đóng gói, khuôn + cảnh mẫu, đường dẫn skill, ảnh tham chiếu) → đọc skill → vòng mong muốn →
   chọn khuôn → viết cảnh → `thumbnail_generate {template, prompt, text, references?}` → `thumbnail_wait` → soi chữ/dấu/mặt → báo a/b/c.
3. `thumbnail_generate` ghép **prompt nền theo khuôn** của skill (`prompts/khuon-mau.md`) + cảnh của bot, gửi Codex đúng thứ tự:
   ảnh 1 = chân dung đã duyệt của nhân vật mặc định (Brain › `marketing/ho-so.md`), ảnh 2 = ô khuôn (`k01`–`k06` hoặc `source`),
   rồi tối đa 3 ảnh thêm. Ảnh 1536×1024 cắt giữa về 1536×864 (giữ bản `-goc.png`), xuất JPG 1280×720 ≤ 2 MB bằng `sips`.
4. Có ảnh `done` → việc `done` (cả trong Runs). Nhắn sửa ở thẻ việc → `POST /jobs/:id/follow-up`, cùng luồng chat.

Tối đa 2 ảnh cùng lúc; mỗi ảnh 2–4 phút, quá 6 phút báo lỗi. Máy chủ khởi động lại thì ảnh đang tạo dở chuyển `error`.

## Bot

Khung phải › **Tạo bot thumbnail**: tạo bot `thumbnail` (Sonnet 5.5) bên GenBot, ghi SOUL, bật Bot API + "Acts as me",
cài skill `mkt-thumbnail-youtube` vào bot (`skill-template`, source = thư mục skill). Chọn bot khác cũng tự cài skill.
Cài đặt ở `settings` khoá `thumbnails.bot_id`.

## Cần trên máy

- `codex login` (gói ChatGPT) hoặc `OPENAI_API_KEY`. Đổi model: `AIOS_CODEX_IMAGE_MODEL`; đổi lệnh: `AIOS_CODEX_BIN`.
- Skill `mkt-thumbnail-youtube` trong một thư mục Kho kiến thức (`skills/` hoặc `.claude/skills/`).
- Nhân vật của brand có ảnh chân dung đã duyệt nếu muốn dùng mặt.

## Mã

- Server: `apps/server/src/thumbnails/` (service, skill, bot, message, tools, routes), runner Codex dùng chung
  `apps/server/src/codex/image.ts` (ảnh bìa Sản phẩm cũng dùng). Bảng `thumbnail_jobs`, `thumbnail_images` (migration 035–037).
- Web: `apps/web/src/features/thumbnails/`. Kiểu dữ liệu: `packages/shared/src/thumbnails.ts`.
