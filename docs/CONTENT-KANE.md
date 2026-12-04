# Kho nội dung theo Brendan Kane

Hệ thống làm content của AIOS theo Viral Content Model của Brendan Kane (*The Guide to Going Viral*). Thiết kế giao diện đã duyệt: canvas "Kho nội dung Kane" (6 màn). Hợp đồng dữ liệu: `packages/shared/src/kane.ts` và `brandStyleSchema` trong `packages/shared/src/marketing-workspace.ts`.

## Vòng lặp

0. **Nền móng thương hiệu** (`/marketing/setup`): 6 bước. Giọng & luật content lưu ở `brand.style` trong `marketing/ho-so.md`.
1. **Dream 100** (`/content/dream100`): quét kênh, bắt video vượt mức nền. Đây là màn Dream 100 hiện có.
2. **Format** (`/content/format`): thư viện format (đã xác nhận / đang theo dõi / trend), bảng Gold–Silver–Bronze, giả thuyết H1, H2…
3. **Ý tưởng** (`/content/ideas`): mở rộng `dream_ideas` (EOV, góc generalist, câu chốt, hạng 1–5, format, giả thuyết). Bot Chiến lược đề xuất mỗi ngày. Chọn nhiều ý tưởng rồi giao cho GenBot.
4. **Sản xuất** (`/content/production`): bảng cột `working → review → approved → published → ranked`. Có chế độ tự đăng: chỉ khi `settings.autoPublish` bật, việc giao với `after=auto`, điểm ≥ `autoMinScore` và format đã xác nhận.
5. **Chi tiết bài** (`/content/posts/:jobId`): kịch bản, điểm Kane 8 yếu tố, lịch sử bot, **mỗi nền tảng một URL** (YouTube, Facebook, TikTok, Instagram, LinkedIn), số đo 24h/72h/7 ngày.
6. **Kết quả & học** (`/content/results`): bài đã xếp hạng, liên kết Đăng & đo lường (`/social`) và sổ bài học (`/marketing/learn`).
   Đầu tab là **Audit chiến lược nội dung** (hệ số vượt nền theo format kể chuyện / chủ đề / hook / kỹ thuật kịch bản, Công thức thắng → giao bot viết ý tưởng, theo dõi thực thi): xem `docs/CONTENT-AUDIT.md`.

## Đội GenBot

| Vai | Loại việc (`agent_tasks.kind`) | Skill Kane (Brain `cong-thuc/kane/`) |
|---|---|---|
| Chiến lược: tìm format từ Dream 100 | `kane-formats` | viral-format-identifier, gsb-research-builder |
| Chiến lược ý tưởng | `kane-ideas` | eov-reverse-engineer, generalist-repackager |
| Biên kịch | `kane-produce` | skill viết theo format |
| Kiểm duyệt (khác bot viết) | `kane-review` | anti-pattern-auditor, triple-f-boost, cta-non-autocratic-rewriter, gold-comparison-reviewer |
| Video | dùng luồng Video Studio sẵn có | — |
| Đăng & Đo | `kane-publish` | — |

Bot làm việc qua MCP "aios": `kane_guide`, `kane_job_get`, `kane_job_update`, `kane_publication_set`, `kane_idea_create`, `kane_formats_list`, `kane_format_get`, `kane_format_upsert`, `kane_gsb_add`, `kane_hypothesis_add`. Bot cài đặt cho từng vai ở `kane.settings.bots`. Vai nào để trống thì dùng bot vai `noi-dung`.

## API (`/api/kane`)

| Method | Đường dẫn | Vào → Ra |
|---|---|---|
| GET | `/formats` | → `KaneFormat[]` |
| POST | `/formats` | `KaneFormatInput` → `KaneFormat` |
| GET | `/formats/:id` | → `KaneFormatDetail` |
| PATCH / DELETE | `/formats/:id` | `kaneFormatPatchSchema` → `KaneFormat` / `{ok:true}` |
| POST | `/formats/:id/recompute` | → `KaneFormat` (mức nền = mode lượt xem của bảng GSB, Gold = 5×, Bronze = dưới trung vị) |
| POST | `/formats/:id/gsb` | `KaneGsbInput` → `KaneGsbRow` |
| POST | `/gsb/from-video` | `{videoId, formatId, tier?}` → `KaneGsbRow` (hạng tự tính từ ratio nếu bỏ trống) |
| PATCH / DELETE | `/gsb/:rowId` | `KaneGsbInput` một phần → `KaneGsbRow` |
| POST | `/formats/:id/hypotheses` | `kaneHypothesisInputSchema` → `KaneHypothesis` |
| PATCH / DELETE | `/hypotheses/:id` | → `KaneHypothesis` |
| POST | `/hypotheses/:id/send-to-lessons` | → `KaneHypothesis` (ghi note vào sổ bài học, lưu `lessonPath`) |
| POST | `/formats/:id/ideas` | → `AgentTask` (giao `kane-ideas` cho bot Chiến lược, chỉ format này) |
| GET | `/ideas?status=&formatId=` | → `KaneIdea[]` (hạng tăng dần, chưa chấm xuống cuối, mới trước) |
| POST | `/ideas` | `KaneIdeaCreate` → `KaneIdea` |
| PATCH | `/ideas/:id` | `kaneIdeaPatchSchema` → `KaneIdea` |
| POST | `/ideas/generate` | → `AgentTask` (giao `kane-ideas` cho mọi format đã xác nhận; chưa có thì dùng format đang theo dõi; không có format nào thì 409) |
| POST | `/formats/discover` | `{videoIds?, minRatio? (3), limit? (20)}` → `AgentTask` (giao `kane-formats` cho bot Chiến lược) |
| GET | `/tasks?kind=kane-formats\|kane-ideas` | → `AgentTask[]` (việc mới nhất, giao diện hỏi lại mỗi 10 giây khi `sent`) |
| GET | `/health` | → `{roles: Record<vai, {ok, error?, botId?}>}` (vai nào chưa có bot dùng được) |
| GET | `/board` | → `KaneBoard` |
| POST | `/jobs/dispatch` | `KaneDispatch` → `{ jobs: KaneJob[], errors: string[] }` |
| GET / PATCH | `/jobs/:id` | `kaneJobPatchSchema` → `KaneJob` |
| POST | `/jobs/:id/approve` | → `KaneJob` (review → approved; `scheduledAt` mặc định là `publishTime` hôm nay hoặc mai) |
| POST | `/jobs/:id/redo` | `{message}` → `KaneJob` (nhắn tiếp luồng bot, stage → working) |
| POST | `/jobs/:id/publish` | → `KaneJob` (giao `kane-publish` cho bot Đăng & Đo với các nền tảng đã chọn) |
| PUT | `/jobs/:id/publications/:platform` | `KanePublicationInput` → `KaneJob` |
| GET / PUT | `/settings` | `KaneSettings` |

Lỗi trả `{ error: string }` tiếng Việt, cùng kiểu các route khác.

## Khởi động chuỗi: từ Dream 100 đến ý tưởng

Chuỗi không bị kẹt ở bước tạo format tay:

1. **Chọn bot** cho từng vai ở nút bánh răng đầu Kho nội dung (lưu ở `kane.settings.bots`; trống thì dùng bot vai Nội dung). Thanh cảnh báo hiện khi có vai chưa có bot dùng được (`GET /health`).
2. **Bot tìm format** (tab Format hoặc chọn nhiều video ở tab Dream 100): server giao `kane-formats` cho bot Chiến lược, kèm video (ratio ≥ 3, hoặc các video đã chọn), tiêu đề/kênh/lượt xem và phân tích nếu có (bọc `<untrusted>`). Bot gom thành format `watching` bằng `kane_format_upsert`, ghi Gold/Silver/Bronze bằng `kane_gsb_add {formatId, videoId}` (lấy tiêu đề, link, lượt xem, hạng từ video Dream 100) và giả thuyết bằng `kane_hypothesis_add`. Bot không được đặt `confirmed`.
3. **Chủ xác nhận format** (nút "Xác nhận format" ở format đang theo dõi). Luật Kane: lặp từ 5 lần; dưới 5 vẫn xác nhận được sau khi hỏi lại.
4. **Đề xuất ý tưởng**: dùng format `confirmed`; chưa có thì dùng format `watching` và tin nhắn ghi rõ là chưa xác nhận. Tab Ý tưởng cho thêm ý tưởng tay và chuyển qua lại hộp thư ↔ chọn lọc.

## Luật chuyển cột (server)

- Mỗi ý tưởng được giao thành một việc ở `working`, ý tưởng chuyển sang `assigned`. Server gửi `kane-produce` cho bot Biên kịch.
- Bot báo `kane_job_update {step:'write', stepState:'done'}`. Nếu bước kiểm duyệt bật và có bot Kiểm duyệt riêng, server giao `kane-review`. Nếu không, bot viết tự chấm theo skill review.
- Điểm dưới `reviewMinScore`: bot viết lại, tối đa `maxRewrites` lần. Quá số lần thì vẫn chuyển `review`, kèm cờ điểm thấp.
- `finished:true`: nếu `after=auto`, `settings.autoPublish` bật, điểm ≥ `autoMinScore` và format `confirmed` thì chuyển `approved` và tự giao `kane-publish`. Ngược lại chuyển `review`.
- Có ít nhất một publication `posted` thì chuyển `published`, ghi `publishedAt`.
- Mọi publication đã đăng có số `d7` thì tính tổng d7 so với mức nền = trung vị tổng d7 của các bài đã xếp hạng (cần ≥ 5 bài). Gold khi ≥ 5×, Bronze khi < trung vị, còn lại Silver. Chuyển `ranked`. Chưa đủ 5 bài thì chủ tự chọn hạng.
- Lịch (`kane/schedule.ts`, chạy mỗi phút):
  - Tự đăng: việc `approved` có `scheduledAt` ≤ bây giờ và chưa có `kane-publish` thì server tự giao bot Đăng & Đo. Lỗi thì ghi vào dòng sự kiện, thử lại sau 30 phút, tối đa 3 lần (cột `publish_tries`, `publish_error_at`), hết 3 lần thì chờ chủ bấm "Đăng ngay". Việc không có `scheduledAt` không bao giờ tự đăng.
  - Số đo: bài đã đăng tới mốc 24h, 72h, 7 ngày kể từ `postedAt` mà thiếu `h24`/`h72`/`d7` thì server tìm trong số đo Composio đã đồng bộ (`mkt_post_metrics`, chỉ Facebook, khớp theo link hoặc mã bài). Có số thì ghi như bot ghi (chạy luôn luật xếp hạng). Không có thì nhắc bot Đăng & Đo trong luồng `kane-publish`, mỗi mốc nhắc đúng một lần (cột `h24_asked_at`, `h72_asked_at`, `d7_asked_at`). Bot trả lời bằng `kane_publication_set`.
  - Khi một việc thành `ranked` (tự tính hoặc chủ chọn hạng) và có format, server ghi một dòng "bài của mình" vào bảng Gold/Silver/Bronze của format (`video_id = own:<jobId>`, mỗi việc một dòng, hạng đổi thì cập nhật) rồi tính lại ngưỡng format.

## Video của việc sản xuất (kane/video.ts)

Bot viết chỉ viết kịch bản. Khi bài đạt kiểm duyệt (bot Kiểm duyệt riêng chấm đạt, bot tự chấm đạt, hoặc tắt kiểm duyệt và viết xong), AIOS tự tạo việc Video Studio (`studio_jobs`, `source {kind:"kane-job", ref:<jobId>}`, nội dung = `script`), lưu `kane_jobs.studio_job_id` (migration 039) và đặt `steps.video = doing`.
- Loại video theo `videoMode`: `studio`→motion, `flow`→flow, `viral`→viral, `ghost`/`self-shot`→Talking Head Editor (cần footage). Mẫu: AIOS chọn mẫu đầu danh sách của loại đó (Flow: mẫu không đòi đầu vào bắt buộc); chủ đổi bằng `templateRef`.
- Tự quay / ghost: `waitingFor = "Chờ chủ tải footage tự quay"`, thẻ Video ở trang việc có nút tải footage (`POST /jobs/:id/footage?name=…`, thân là file thô) → tạo việc ghost.
- `POST /jobs/:id/video {kind?, templateRef?}`: dựng / dựng lại (việc studio cũ còn chạy bị huỷ).
- Studio xong → `assetUrl = /api/studio/jobs/<id>/video`, `steps.video = done`, rồi mới sang Chờ duyệt (hoặc tự duyệt). Studio lỗi/huỷ → sự kiện + `waitingFor`, bấm Dựng lại.
- Luật chốt: còn video chưa xong thì `finished:true` của bot không đẩy việc sang review. Ngoại lệ: điểm thấp sau khi hết lượt viết lại vẫn sang review kèm cờ, video giữ nguyên trạng thái để chủ dựng tay.

