# Video Studio

Ngày: 02/12/2026. Người quyết: Hoàng ("lấy hết LumReels về rồi dựng video studio, tạo agent bên GenBot dùng được với nó").

## Là gì

Màn **Marketing › Video Studio** (`/studio`): thư viện mẫu video có sẵn → bấm mẫu → nhập nội dung → **Giao bot dựng video**.
AIOS lưu việc, gửi lời giao việc cho bot GenBot qua Bot API (luồng chat riêng), bot dựng bằng bộ dựng LumReels và
báo tiến độ, MP4, bản ghi Kho nội dung về lại AIOS.

Hai loại mẫu:

| Loại | Số mẫu | Bot nhận | Bộ dựng |
|---|---|---|---|
| Video đồ hoạ (`motion`) | 143 (không người dẫn 38, quảng cáo 64, đa phong cách 24, Việt Nam 17) | `video-studio` | AI viết cảnh HTML/SVG/WebGL theo bản mô tả mẫu → HyperFrames render MP4 → nhạc, tiếng động, giọng VieNeu |
| Edit video tự quay (`edit`) | 14 kiểu (review sản phẩm, chốt đơn livestream, kể chuyện…) | `video-studio-edit` | Whisper chép lời, cắt ngập ngừng, phụ đề từng chữ, zoom, đồ hoạ, nhạc tự hạ |
| Talking Head Editor (`ghost`) | 19 kiểu + 7 preset (Clean OS, Whiteboard, Caption News, Step Deck…) | `video-studio-ghost` | Skill `ghost-editor` (vendor/ghost-editor, MIT): chọn take tốt nhất, cắt khoảng lặng, phụ đề tránh mặt, cảnh động theo lời, SFX, QA; bot chờ chủ duyệt bản xem thử |

## Thành phần

```
apps/web/src/features/studio/        màn Video Studio (Mẫu · Việc đang làm · Cài đặt)
apps/server/src/studio/              API /api/studio/*, giám sát bộ dựng, giao việc, theo dõi job, công cụ MCP studio_*
packages/shared/src/studio.ts        hợp đồng dữ liệu
migrations/028_studio_jobs.sql       bảng studio_jobs (mỗi dòng một video; nhiều mẫu cùng lần chung batch_id + chung luồng bot)
vendor/lumreels/                     LumReels (MIT, github.com/lumtekvn/lumreels, commit trong UPSTREAM_COMMIT)
docs/studio/soul-*.md                SOUL của 2 bot GenBot
```

- **Bộ dựng**: AIOS tự bật `vendor/lumreels/server/server.mjs` ở `127.0.0.1:4400` (đổi bằng `AIOS_LUMREELS_PORT`), dữ liệu người
  dùng ở `data/lumreels/` (`LUMREELS_HOME`), job ở `vendor/lumreels/jobs/`. Đã chạy sẵn thì dùng lại.
- **Giọng đọc**: đã sửa LumReels (`engine/audio/vieneu-http.mjs`, chỗ sửa có ghi `[AIOS]`) để đọc qua VieNeu chạy trên máy
  `http://127.0.0.1:8000` (`AIOS_VIENEU_URL`, để trống thì tắt): giọng "Hoàng" và 25 giọng có sẵn. Server VieNeu không tự bật.
- **MCP cho bot**: AIOS đăng ký vào GenBot (Apps › MCP servers) server stdio `lumreels` (`node vendor/lumreels/mcp/server.mjs`).
  Bot dùng `mcp__lumreels__*` để dựng và `mcp__aios__studio_*` để đọc việc, báo tiến độ.
- **Xem trước + nhãn bot/skill ở màn Mẫu** (03/12/2026): mỗi mẫu có `previewUrl` và `skill` (`StudioTemplate`). Video demo chỉ
  có cho 143 mẫu motion gốc: `npm run studio:demos` tải từ reels.lumtek.net vào `vendor/lumreels/site/dist/media/` (chỗ bộ dựng
  cũng đọc), AIOS phát qua `/api/studio/preview` (có Range); chưa tải thì link thẳng site LumReels. Kiểu edit và Talking Head Editor
  chỉ có ảnh (tác giả ghost-editor không cho dùng lại clip demo). Nhãn skill: motion `MCP lumreels › create_video · guidance/<id>.md`,
  edit `MCP lumreels › edit_video · edit-styles/<id>.md`, ghost `ghost-editor › recipes/<x>` hoặc `styles/<preset>.json`; nhãn bot
  lấy từ Cài đặt › Bot theo loại mẫu.

## Luồng một việc

```
Studio: chọn mẫu + nội dung + thời lượng/tỉ lệ/nhạc/giọng + thương hiệu → POST /api/studio/jobs
  → studio_jobs (queued) → agent_tasks kind "studio-video" → Bot API GenBot (luồng mới) → sent
Bot: studio_job_get → video_context → lumreels.rewrite_script → lumreels.create_video (mode agent|auto)
  → studio_job_update {engineJobId, working} → submit_scene → preview_job (tự kiểm 16 khung) → render_job
  → studio_job_update {done, outputPath} → content_create {source: studio-job} → studio_job_update {contentId}
AIOS: 10 giây một lần hỏi LumReels trạng thái job; xong thì tự gắn MP4 + ảnh xem thử; tự ghép Kho nội dung theo source.
Chủ: xem video, "Yêu cầu sửa" (nhắn tiếp vào đúng luồng bot), mở chat GenBot.
```

"Ai viết cảnh": `agent` (mặc định) = bot GenBot tự viết HTML theo PROMPT của mẫu; `auto` = LumReels tự viết bằng Claude Code trên máy.

## Bot GenBot (phòng tony-mkt, Opus 5.5, quyền full, "Acts as me")

| Bot | Việc | Thư mục làm việc |
|---|---|---|
| `video-studio` | dựng video theo mẫu | `data/studio/bots/video-studio` |
| `video-studio-edit` | edit clip tự quay | `data/studio/bots/video-studio-edit` |

SOUL có khối hệ thống AIOS chung (`aios:begin he-thong`). Sửa SOUL: sửa `docs/studio/soul-*.md` rồi áp qua GenBot.
Chọn lại bot ở Video Studio › Cài đặt (AIOS tự bật "Acts as me", cần để bot dùng công cụ khi nhận việc qua Bot API).

## Talking Head Editor (03/12/2026)

Tên hiển thị là **Talking Head Editor** (Hoàng không muốn dùng tên "Ghost Editor"). Mã gốc là ghost-editor của kurbaitaev
(MIT), nên tên thư mục, tên skill `ghost-editor`, loại `ghost` và bot `video-studio-ghost` trong code giữ nguyên.

Thư viện mẫu có hai tab (Hoàng chốt 03/12: talking head và clip tự quay dùng nhiều nhất, Motion video để cuối):
**Talking head & footage** (mặc định, gộp loại `ghost` và `edit`, lọc theo Kiểu / Preset Talking Head Editor / Edit đơn
giản) và **Motion video** (`motion`). Mỗi loại vẫn giao cho bot riêng; chọn nhiều chỉ trong cùng một loại.

Người quyết: Hoàng ("tải ghost-editor về, đưa vào video editor làm template cho bot edit video; user chọn kiểu, đưa input, bấm chuyển sang agent").

- **Mã**: `vendor/ghost-editor` (github.com/kurbaitaev/ghost-editor, MIT, commit trong `UPSTREAM_COMMIT`, bỏ `docs/media`).
  Ảnh xem trước `vendor/ghost-editor/aios-thumbs/*.jpg` cắt từ ảnh lưới demo của tác giả: **chỉ để trên máy** (gitignore), vì
  README nói clip demo "watch, don't reuse". Máy khác không có ảnh thì thẻ hiện ô màu + tên.
- **Danh mục**: `apps/server/src/studio/ghost.ts` (`GHOST_STYLES`: ref, câu gọi kiểu, recipe/preset, cần clip hay không). Vector
  explainer không cần clip, cần kịch bản.
- **Skill cho bot**: AIOS tạo `~/.claude/skills/ghost-editor` → vendor (không ghi đè nếu đã có thứ khác). Chọn bot cho loại
  `ghost` ở Settings thì AIOS cài bản SKILL.md vào bot qua `POST /api/bots/:id/skill-template` của GenBot và bật nó.
- **Việc**: `studio_jobs.kind = 'ghost'`, options có `lang` (vi/en/ru, Whisper) và `projectDir` = `data/studio/ghost/<mã việc>`.
  Không có bộ dựng chạy nền: bot tự báo `review` + MP4 xem thử, rồi `done` + MP4 cuối. Tab Jobs có nút **Approve** (gửi câu
  duyệt vào luồng bot để render bản cuối).
- **Cài đặt**: Settings › Talking Head Editor: "Check this computer" chạy `scripts/doctor.sh` (chỉ kiểm, lưu kết quả ở settings
  `studio.ghost.doctor`); "Hand setup to the bot" giao bot cài phần lõi còn thiếu (agent_tasks kind `studio-setup`), hỏi key
  Gemini. Phần tuỳ chọn (matte, LUT, audio QA) chỉ cài khi chủ bảo.
- **Bot**: `video-studio-ghost` (tony-mkt, Opus 5.5, full, Acts as me, thư mục `data/studio/bots/video-studio-ghost`),
  SOUL ở `docs/studio/soul-video-studio-ghost.md` + khối `aios:begin he-thong`.
- Cập nhật Talking Head Editor: clone bản mới vào thư mục tạm, rsync đè `vendor/ghost-editor` (bỏ `.git`, `docs/media`), ghi
  `UPSTREAM_COMMIT`, chọn lại bot ghost ở Settings để cài lại SKILL.md mới vào bot.
- **Cài đặt trên máy** (03/12 đã cài trên Mac của Hoàng): venv `~/.venvs/media` (Python 3.11 + `scripts/venvs/media.txt`),
  `library_restore.py --licensed-only`. AIOS chạy doctor.sh với `~/.venvs/media/bin` đầu PATH; lời giao việc bảo bot làm vậy.
  `ffmpeg libass` hiện là tuỳ chọn (không script nào dùng). Lệnh cài cho máy mới: CLAUDE.md "Cài thêm sau khi clone".
- Chưa thử Talking Head Editor với tiếng Việt (tác giả thử tiếng Anh và tiếng Nga): Whisper hỗ trợ `vi`, phông chữ phụ đề cần kiểm dấu.

## Việc còn để ngỏ

- Edit video tự quay cần cài thêm một lần: `cd vendor/lumreels && node edit/setup.mjs` (Python 3.10–3.12, ~6 GB gồm whisper large-v3).
- Mẫu riêng của Tony Hoang: viết theo `vendor/lumreels/templates/GUIDANCE-SPEC.md`, hoặc tạo từ video bằng `node cli.mjs learn` (LumReels "Tạo mẫu từ video").
- Lọc bớt mẫu quảng cáo của ngành nước ngoài nếu thấy rối.
- Cập nhật LumReels: tải bản mới về thư mục tạm, chép đè `vendor/lumreels` (giữ các chỗ `[AIOS]`), `npm install`, ghi commit vào `UPSTREAM_COMMIT`.
