# Kho video

Biết mỗi video thuộc thương hiệu nào, có KOL nào, đã đăng lên kênh nào và link bài ở đâu.
Màn: **Video Studio › Video đã tạo** (`/studio?tab=videos`, lọc sẵn một KOL: `?kol=ch_…`, một thương hiệu: `?brand=…`).

## Mô hình

```
Thương hiệu ─┐                ┌─ Bài đăng (link) ── Kênh (thuộc thương hiệu hoặc KOL)
             ├── Video ───────┤
KOL (0..n) ──┘                └─ Bài đăng (link) ── Kênh
```

- **Thương hiệu** và **KOL** độc lập. Thương hiệu lấy từ catalog Marketing (`/brands`: màu, font, logo, giọng, CTA, quy tắc).
  KOL là nhân vật trong thư viện nhân vật (`cast_characters`).
- **Video** cần thương hiệu **hoặc** ít nhất một KOL. Một video có thể có nhiều KOL, ghi vai `main` (nói chính), `second`, `extra`.
- **Kênh** (page) thuộc đúng một thương hiệu hoặc một KOL. Nền tảng: YouTube, TikTok, Instagram, Threads, Facebook.
- **Bài đăng** = video × kênh + link (link không trùng). Đăng lên kênh không thuộc thương hiệu/KOL của video thì
  AIOS hỏi lại (lỗi 409 `OWNER_MISMATCH`, gửi lại với `force: true` khi chủ đồng ý).
- **Bot là người ghi chính**: làm xong video thì vào kho, đăng lên kênh nào thì ghi link kênh đó (xem "Bot ghi vào kho"). Màn web để xem và sửa tay.

## Bảng (migration `0013_video_library`)

| Bảng | Nội dung |
|---|---|
| `vl_channels` | `id` (`kn_…`), `platform`, `name`, `handle`, `url`, `owner_kind` (brand/kol), `owner_id` |
| `vl_videos` | `id` (`vd_…`), `title`, `file_path`, `brand_id`, `source` (ugc/studio/kane/upload/other), `source_id` (duy nhất theo source), `note` |
| `vl_video_kols` | `video_id`, `kol_id`, `role`, `position` |
| `vl_posts` | `id` (`po_…`), `video_id`, `channel_id`, `url` (duy nhất), `posted_at`, `views`, `likes`, `comments` |

## Tự vào kho

- **Xưởng UGC**: khi bot báo `done`, AIOS tự tạo video với thương hiệu = `@thuong-hieu/…` và KOL = các `@nhân vật` trong lời giao
  (người đầu là `main`). Gọi lại không tạo trùng (`source='ugc'`, `source_id` = mã việc).
- Video Studio tự ghi khi bot hoặc bộ dựng báo hoàn thành. Migration 0018 nhập các việc Studio và UGC đã hoàn thành có đường dẫn đầu ra. Video tự nhập có thể chưa gắn nhân vật hoặc thương hiệu. Dùng Sửa để bổ sung.
- Với nguồn ngoài hai luồng này, bot gọi `video_register` hoặc thêm tay.
- Bộ lọc ngày dựa trên ngày tạo video. Lọc nền tảng hoặc kênh chọn video có bài khớp. Thẻ cộng số liệu có sẵn trên mọi kênh, mở video để xem từng link và số đo riêng. Dấu gạch ngang biểu thị chưa có số liệu. Sơ đồ đăng bài vẫn lọc theo ngày đăng.

## Bot ghi vào kho

1. Video xong: Xưởng UGC tự ghi (`ugc_job_update` done trả `libraryVideoId`); video làm ở chỗ khác thì bot gọi `video_register`.
2. Đăng qua `brand_publish` (Facebook, Instagram, YouTube của thương hiệu) kèm `videoId`: đăng xong AIOS tự ghi link vào kho,
   kênh Kho video tự tạo và nối với kênh Marketing (`vl_channels.mkt_channel_id`, cột `publish_requests.video_id`, migration `0014_video_publish`).
3. Đăng đường khác (TikTok, Threads, kênh riêng của KOL): sau mỗi kênh bot gọi `video_post_add {videoId, url, platform, handle}`.
   Kênh chưa có thì AIOS tạo, chủ kênh mặc định là thương hiệu của video (không có thì KOL nói chính).
4. Đọc lại lượt xem/thích: `video_post_update {url, views, likes}`. Chỉ cần cho kênh không tự đồng bộ (TikTok, Threads…).

## Số đo tự động

Bài Facebook, Instagram, YouTube có số đo tự đồng bộ ở Marketing (`mkt_posts` + `mkt_post_metrics`, qua Composio). Lúc đọc kho
(`listPosts`), AIOS ghép mỗi bài Kho video với bài Marketing cùng nền tảng (`video-library/metrics.ts`): link chuẩn hoá trước,
rồi mã bài trong link (mã video YouTube, shortcode Instagram, số bài/`pfbid` Facebook, phần sau `_` của mã Page). Kênh Kho video
đã nối kênh Marketing (`mkt_channel_id`) thì chỉ ghép trong kênh đó. Ghép được thì lượt xem, thích (reactions), bình luận,
chia sẻ, tiếp cận lấy từ lần đo mới nhất; chỉ số nào lần đo thiếu thì giữ số ghi tay. Không chép số sang `vl_posts`.
`VlPost.syncedAt` khác null = số đang hiện là số đồng bộ; `mktPostId` = bài Marketing đã ghép.

Luật nằm trong lời dặn chung của MCP AIOS (`mcp/protocol.ts`, mục KHO VIDEO) và bước 7 lời giao Xưởng UGC.

## @ tham chiếu mới

- `@thuong-hieu/<tên>` (alias `@brand/…`): trả hồ sơ thương hiệu (màu, font, logo, giọng, CTA, quy tắc) để bot làm đúng nhận diện.
- `@kenh/<tên>` (alias `@page/…`): kênh sẽ đăng.

## API (`/api/videos`)

`GET /graph` (toàn bộ cho màn phễu) · `POST /` · `PATCH|DELETE /:id` · `GET /:id/file` · `POST /:id/posts` ·
`PATCH|DELETE /posts/:id` · `GET|POST /channels` · `PATCH|DELETE /channels/:id` (xoá kênh khi chưa có bài đăng).

## Công cụ MCP

`video_library_list` (lọc brandId/kolId/platform) · `video_register` · `video_post_add` · `video_post_update`; `brand_publish` nhận thêm `videoId`.

## Mã

`packages/shared/src/video-library.ts`, `apps/server/src/video-library/`, `apps/server/src/refs/providers/{brand,channel}.ts`,
`apps/web/src/features/studio/videos/`, `apps/web/src/i18n/video-library.ts`.

## Chưa làm

- `brand_publish` chưa đăng được TikTok và Threads: bot đăng bằng đường khác rồi ghi bằng `video_post_add`.
- AIOS chưa tự đọc lượt xem/thích từ nền tảng: bot đọc rồi gọi `video_post_update`.
