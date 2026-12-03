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

## Việc còn để ngỏ

- Edit video tự quay cần cài thêm một lần: `cd vendor/lumreels && node edit/setup.mjs` (Python 3.10–3.12, ~6 GB gồm whisper large-v3).
- Mẫu riêng của Tony Hoang: viết theo `vendor/lumreels/templates/GUIDANCE-SPEC.md`, hoặc tạo từ video bằng `node cli.mjs learn` (LumReels "Tạo mẫu từ video").
- Lọc bớt mẫu quảng cáo của ngành nước ngoài nếu thấy rối.
- Cập nhật LumReels: tải bản mới về thư mục tạm, chép đè `vendor/lumreels` (giữ các chỗ `[AIOS]`), `npm install`, ghi commit vào `UPSTREAM_COMMIT`.
