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
| GET | `/ideas?status=&formatId=&brandId=&channelId=` | → `KaneIdea[]` (hạng tăng dần, chưa chấm xuống cuối, mới trước; ý tưởng mang `brandId` và `channelIds` đích) |
| POST | `/ideas` | `KaneIdeaCreate` → `KaneIdea` |
| PATCH | `/ideas/:id` | `kaneIdeaPatchSchema` → `KaneIdea` |
| POST | `/ideas/generate` | `{brandId?, channelIds?, count?}` → `AgentTask`. Có kênh/brand: `dispatchChannelIdeas` (mỗi kênh `count` ý tưởng, mặc định 3, tin nhắn kèm hồ sơ từng kênh; 409 nếu kênh không có brand hoặc thuộc nhiều brand). Không có: giao cho mọi format đã xác nhận (chưa có thì format đang theo dõi; không có format nào thì 409) |
| POST | `/formats/discover` | `{videoIds?, minRatio? (3), limit? (20)}` → `AgentTask` (giao `kane-formats` cho bot Chiến lược) |
| GET | `/tasks?kind=kane-formats\|kane-ideas` | → `AgentTask[]` (việc mới nhất, giao diện hỏi lại mỗi 10 giây khi `sent`) |
| GET | `/health` | → `{roles: Record<vai, {ok, error?, botId?}>}` (vai nào chưa có bot dùng được) |
| GET | `/board` | → `KaneBoard` |
| POST | `/jobs/dispatch` | `KaneDispatch` (bắt buộc `brandId` có trong Brain và `channelIds` thuộc brand đó, sai thì 409) → `{ jobs: KaneJob[], errors: string[] }` |
| GET / PATCH | `/jobs/:id` | `kaneJobPatchSchema` → `KaneJob`. `stage` chỉ nhận review→approved, approved→review, (chưa ranked)→discarded, published→ranked kèm `tier`; bước khác 409 |
| GET | `/jobs/:id/bundle` | → `KaneBundle` (gói bối cảnh đã đóng băng; việc cũ chưa có thì dựng và lưu) |
| POST | `/jobs/:id/approve` | → `KaneJob` (review → approved: cần script khác rỗng và `steps.video` là `off`/`done`; ghi mã băm, người duyệt; xếp khung giờ từng kênh) |
| POST | `/jobs/bulk-approve`, `/jobs/bulk-discard` | `{ids}` → `{ jobs, errors }` (từng việc riêng, việc lỗi vào `errors`) |
| POST | `/jobs/:id/redo` | `{message}` → `KaneJob` (nhắn tiếp luồng bot, stage → working, bỏ duyệt) |
| POST | `/jobs/:id/publish` | → `KaneJob` (giao `kane-publish` cho bot Đăng & Đo với các kênh chưa đăng; từ chối nếu mã băm không còn khớp lần duyệt) |
| POST | `/jobs/:id/remix` | `{channelIds, note?}` → `KaneIdea[]` (một ý tưởng `shortlist`, tiêu đề "Remix: …", cùng format/ý đồ, mang các kênh đã chọn của cùng brand) |
| PUT | `/jobs/:id/channels/:channelId` | `KanePublicationInput` (hook, caption, slotAt, url, status, metrics…) → `KaneJob` |
| PUT | `/jobs/:id/publications/:platform` | như trên, đường cũ: khớp kênh duy nhất của nền tảng đó, không có thì dòng `unassigned:<nền tảng>`, nhiều kênh thì 409 đòi `channelId` |
| GET | `/calendar?from=&to=&brandId=&ownerId=` | → `KaneCalendar` (mỗi kênh có brand hoặc khung giờ một dòng; mục: đã đăng, đã xếp giờ, chờ duyệt, lỗi, bài đồng bộ, khung giờ trống; tối đa 62 ngày, mặc định 14 ngày từ hôm nay) |
| GET | `/growth?brandId=&channelId=&days=7` | → `KaneGrowth` (bài ≥ 3× mức nền của chính kênh kèm kênh gợi ý nhân bài; bảng xếp hạng một dòng mỗi kênh) |
| GET / PUT | `/settings` | `KaneSettings` |

Lỗi trả `{ error: string }` tiếng Việt, cùng kiểu các route khác.

Công cụ MCP "aios" của Kane: `kane_guide`, `job_bundle_get {jobId}` (bot gọi đầu tiên), `kane_job_get`, `kane_job_update`, `kane_variant_set {id, channelId, hook?, caption?}` (bản riêng từng kênh), `kane_publication_set {id, channelId | platform, …}` (ưu tiên `channelId`; `platform` chỉ cho việc một kênh mỗi nền tảng hoặc việc cũ), `kane_idea_create` (kèm `brandId`, `channelIds`), `kane_task_done {kind, taskId?, note?}` (có `taskId` thì đóng đúng việc đó), cùng nhóm format/GSB/giả thuyết.

## Nhiều kênh: giao việc, gói bối cảnh, duyệt, khung giờ

- **Giao việc** (`dispatchJobs`): bắt buộc `brandId` và `channelIds`. Server kiểm brand có trong hồ sơ Brain (`safeCatalog`) và mọi kênh thuộc `brand.channelIds`, sai thì 409. Không còn đường "bot tự chọn brand". Mỗi kênh một dòng `kane_publications` (khoá `(job_id, channel_id)`, nền tảng lấy từ `mkt_channels.platform`; `zalo`/`other` bị bỏ qua). Việc cũ giữ kênh giả `unassigned:<nền tảng>`. `videoMode` mặc định = của hồ sơ kênh đầu tiên, nếu trống thì theo lệnh giao. Brand và kênh cũng được lưu vào ý tưởng. `job.platforms` suy từ kênh, `job.ownerId` = người phụ trách của kênh đầu.
- **Gói bối cảnh** (`kane/bundle.ts`): dựng lúc giao rồi đóng băng vào `kane_jobs.bundle_json` / `bundle_at` (sha256). Lớp ưu tiên brand > kênh (hồ sơ kênh + nhân vật/diện mạo/giọng + mức nền) > bài học (giả thuyết `da-kiem-chung` của format, công thức thắng từ audit nội dung của kênh) > format (nhịp, video Gold) > đề bài. Thiếu chủ đề, nhân vật, audit… vào `warnings`. Bot đọc bằng `job_bundle_get`; lời giao việc produce/review/publish/redo đều bảo gọi nó trước và viết bản riêng từng kênh bằng `kane_variant_set`.
- **Duyệt gắn bản sửa**: duyệt ghi `approved_hash` = sha256(script + `assetUrl` + các cặp `channelId|hook|caption` đã sắp xếp), `approved_by` (người đăng nhập, mặc định `owner`), `approved_at`, `approved_auto` (1 khi nhánh tự duyệt của `finalize` duyệt). Sửa script, thành phẩm, hook hoặc caption khi việc đang `approved` thì bỏ duyệt, về `review`, ghi sự kiện "Đã sửa sau khi duyệt, cần duyệt lại". `publishJob` và lịch từ chối khi mã băm không còn khớp (việc về `review`). Việc đã đăng một phần mà nội dung kênh chưa đăng bị sửa thì bỏ duyệt (vẫn `published`) và duyệt lại bằng `/approve`.
- **Khung giờ**: khi duyệt, mỗi publication `pending` chưa có `slotAt` nhận khung kế tiếp của kênh (`nextSlots(profile.slots, now, …)`) chưa bị bài khác của cùng kênh chiếm; kênh không có khung dùng `publishTime`. `job.scheduledAt` = khung sớm nhất. Bỏ duyệt xoá khung chưa đăng.
- **Lịch tự đăng** theo từng publication: việc `approved`/`published`, publication `pending`, `slot_at` ≤ bây giờ, `tries` < 3, `next_try_at` rỗng hoặc đã qua. Gom theo việc, gọi `publishJob(ctx, id, deps, channelIds)` cho đúng các kênh đó. Giao xong đặt `next_try_at` = mốc xa ("chờ bot báo", không giao lại); lỗi thì `tries + 1`, `next_try_at` = +30 phút. Bot báo `posted` thì xoá mốc; báo `failed` thì `tries + 1` và thử lại sau 30 phút. Nhánh tự duyệt: kênh không có khung giờ riêng đăng ngay, kênh có khung chờ lịch.
- **Số đo và hạng theo kênh**: `composioViews` khớp `mkt_posts` (Facebook, Instagram, YouTube) theo link hoặc mã bài, ưu tiên đúng kênh, và lưu `external_id` lên publication. Mức nền của kênh (`kane/ranking.ts`) = trung vị d7 của 30 bài Kane đã đăng gần nhất của kênh (≥ 5), nếu chưa đủ thì trung vị lượt xem mốc `7d` của bài đồng bộ (≥ 5), không thì không có hạng. Mỗi publication có d7 nhận `ratio` và `tier` (`tierFromRatio`: Gold ≥ 3×, Bronze < 1×). Hạng việc = hạng tốt nhất, `ratio` = lớn nhất; việc thành `ranked` khi không còn publication `pending` và mọi bài đã đăng đều có d7 và hạng (hoặc chủ chọn hạng).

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
- `finished:true`: nếu `after=auto`, `settings.autoPublish` bật, điểm ≥ `autoMinScore` và format `confirmed` thì tự duyệt (cần script khác rỗng và video xong, ghi `approved_auto`), chuyển `approved` rồi giao `kane-publish` cho kênh không có khung giờ riêng. Ngược lại chuyển `review`.
- Có ít nhất một publication `posted` thì chuyển `published`, ghi `publishedAt`.
- Mỗi publication đã đăng có số `d7` được so với mức nền của chính kênh đó (xem mục Nhiều kênh). Mọi bài đã đăng có hạng và không còn kênh chờ đăng thì chuyển `ranked`. Kênh chưa đủ dữ liệu làm mức nền thì chủ tự chọn hạng.
- Lịch (`kane/schedule.ts`, chạy mỗi phút):
  - Tự đăng: theo từng kênh, xem mục Nhiều kênh. Lỗi ghi vào dòng sự kiện, thử lại sau 30 phút, tối đa 3 lần mỗi kênh (cột `tries`, `next_try_at` của publication), hết 3 lần thì chờ chủ bấm "Đăng ngay". Publication không có `slot_at` không bao giờ tự đăng.
  - Số đo: bài đã đăng tới mốc 24h, 72h, 7 ngày kể từ `postedAt` mà thiếu `h24`/`h72`/`d7` thì server tìm trong số đo Composio đã đồng bộ (`mkt_post_metrics`, Facebook/Instagram/YouTube, khớp theo link hoặc mã bài). Có số thì ghi như bot ghi (chạy luôn luật xếp hạng). Không có thì nhắc bot Đăng & Đo trong luồng `kane-publish`, mỗi mốc nhắc đúng một lần (cột `h24_asked_at`, `h72_asked_at`, `d7_asked_at`). Bot trả lời bằng `kane_publication_set`.
  - Khi một việc thành `ranked` (tự tính hoặc chủ chọn hạng) và có format, server ghi một dòng "bài của mình" vào bảng Gold/Silver/Bronze của format (`video_id = own:<jobId>`, mỗi việc một dòng, hạng đổi thì cập nhật) rồi tính lại ngưỡng format.

## Video của việc sản xuất (kane/video.ts)

Bot viết chỉ viết kịch bản. Khi bài đạt kiểm duyệt (bot Kiểm duyệt riêng chấm đạt, bot tự chấm đạt, hoặc tắt kiểm duyệt và viết xong), AIOS tự tạo việc Video Studio (`studio_jobs`, `source {kind:"kane-job", ref:<jobId>}`, nội dung = `script`), lưu `kane_jobs.studio_job_id` (migration 039) và đặt `steps.video = doing`.
- Kịch bản đưa nguyên cho Video Studio (giới hạn nội dung 20000 ký tự; dài hơn thì cắt và ghi chú gọi `kane_job_get`). Mặc định của kênh đầu tiên: `templateRef`, `aspect` (khi Studio hỗ trợ), nhân vật (`personaId`), ngôn ngữ; diện mạo và giọng ghi vào lời dặn bot. Mẫu của kênh không dùng được cho loại video thì rơi về mẫu AIOS chọn.
- Loại video theo `videoMode`: `studio`→motion, `flow`→flow, `viral`→viral, `ghost`/`self-shot`→Talking Head Editor (cần footage). Mẫu: AIOS chọn mẫu đầu danh sách của loại đó (Flow: mẫu không đòi đầu vào bắt buộc); chủ đổi bằng `templateRef`.
- Tự quay / ghost: `waitingFor = "Chờ chủ tải footage tự quay"`, thẻ Video ở trang việc có nút tải footage (`POST /jobs/:id/footage?name=…`, thân là file thô) → tạo việc ghost.
- `POST /jobs/:id/video {kind?, templateRef?}`: dựng / dựng lại (việc studio cũ còn chạy bị huỷ).
- Studio xong → `assetUrl = /api/studio/jobs/<id>/video`, `steps.video = done`, rồi mới sang Chờ duyệt (hoặc tự duyệt). Studio lỗi/huỷ → sự kiện + `waitingFor`, bấm Dựng lại.
- Luật chốt: còn video chưa xong thì `finished:true` của bot không đẩy việc sang review. Ngoại lệ: điểm thấp sau khi hết lượt viết lại vẫn sang review kèm cờ, video giữ nguyên trạng thái để chủ dựng tay.

