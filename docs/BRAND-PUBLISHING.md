# Brand → Kênh → Đăng

Luật chung của AIOS khi đăng bài lên mạng xã hội. Bot không đăng thẳng lên kênh. Mọi bài đi qua Founder OS trước, Founder OS
mới gọi Rocket AI hoặc Composio bằng khoá của mình.

```
Bot GenBot ──► Founder OS MCP (aios) ──► Rocket AI / Composio ──► Kênh
               kiểm: brand có thật,       khoá do AIOS giữ;         Facebook, Instagram,
               kênh thuộc brand,          bot không gọi được         YouTube, Shorts
               bài đã duyệt, kênh có
               đường đăng; ghi nhật ký
```

## 1. Khai báo brand trước

Màn **Marketing › Thương hiệu** (`/brands`, đường cũ `/marketing/setup` tự chuyển sang). Mỗi brand có 7 bước:

| Bước | Nội dung | Bot dùng ở đâu |
|---|---|---|
| 1 Định vị | Tên, định vị, trụ cột, CTA, ngách nghiên cứu theo dõi | Mọi lời giao việc; `dream_outliers` |
| 2 Khán giả | Người đọc, nỗi đau | Viết kịch bản |
| 3 Giọng | Xưng hô, năng lượng | Viết kịch bản |
| 4 Nhân vật | Người dẫn video, giọng đọc | Dựng video |
| 5 **Tài sản** | Sản phẩm của brand, ảnh của chủ / sản phẩm, clip B-roll, thư mục trên máy | `brand_products`, `brand_assets` |
| 6 **Kênh & đường đăng** | Gán kênh cho brand, xem kênh đăng qua đường nào, nhật ký đăng | `brand_targets`, `brand_publish` |
| 7 Luật Kane | Mức độ thương hiệu, lỗi cần tránh | Kane duyệt bài |

Hồ sơ brand nằm ở ghi chú Brain `40 THƯƠNG HIỆU/40 Hồ sơ thương hiệu.md` (frontmatter `ho_so`). Brand giữ danh sách kênh
(`brand.channelIds`). Mỗi kênh chỉ thuộc một brand chính.

## 2. Tài sản của brand (bước 5)

`brand.library` (schema `brandLibrarySchema` trong `packages/shared/src/marketing-workspace.ts`):

- `photos`: ảnh trong Brain (tải lên hoặc dán đường dẫn Brain), tối đa 300.
- `broll`: clip MP4/MOV trong Brain, tối đa 250 MB mỗi clip, tối đa 500 clip.
- `folders`: thư mục trên máy (đường dẫn tuyệt đối, cho phép `~/`), mỗi thư mục có loại `photo | broll | music | other`.
  AIOS liệt kê tệp media bên trong, sâu tối đa 4 cấp, tối đa 2000 tệp, bỏ tệp ẩn và symlink. Tệp nằm nguyên chỗ cũ, không chép.
  Kho footage lớn thì khai báo thư mục thay vì tải lên.

Bot đọc bằng `brand_assets {brandId, kind?, q?}`, nhận đường dẫn tuyệt đối để đưa thẳng vào HyperFrames, LumReels, ghost-editor.
Bot không dùng tài sản của brand khác.

Giao diện xem trước tệp qua `GET /api/brands/:id/asset-file?path=`. Route này chỉ trả tệp nằm trong thư mục đã khai báo của
brand đó (so sau khi giải symlink), không đọc được tệp ngoài.

## 3. Đường đăng của từng kênh

Tính trong `apps/server/src/publish/service.ts` (`routeOf`):

| Kênh | Đường | Sẵn sàng khi |
|---|---|---|
| Có `social_account_id` (Page Facebook, Instagram, YouTube đã nối trong Rocket AI) | `rocket` | Rocket AI đã nối ở Marketing › Kết nối dịch vụ, kênh `active` và `can_publish` |
| Instagram chưa có trong Rocket | `composio-instagram` | Có API key Composio ở Cài đặt › Composio |
| Còn lại | `none` | Chưa đăng được; nhãn "Chưa có đường đăng" ghi cách sửa |

YouTube và Shorts đi qua Rocket (`schedule_post`, `postType` `video` hoặc `reel`). Kênh YouTube chưa nối trong Rocket AI thì
vào Rocket AI › Integrations nối kênh, rồi bấm Đồng bộ ở Marketing.

Màn **Kênh** (`/channels`) có cột "Đường đăng". Kênh chưa gắn brand hiện "Gán brand trước": kênh đó không đăng được qua cổng brand.

## 4. Công cụ MCP cho bot

Năm công cụ đứng đầu danh sách của server MCP `aios` (`apps/server/src/publish/tools.ts`):

| Công cụ | Việc |
|---|---|
| `brands_list` | Các brand và số kênh, số sản phẩm, số tài sản, ngách nghiên cứu |
| `brand_products {brandId}` | Sản phẩm đang bán của brand: giá theo tiền tệ, link cửa hàng, nội dung bán hàng (`docs/NICHES.md`) |
| `brand_targets {brandId}` | Kênh của brand, thị trường và ngôn ngữ từng kênh, đường đăng, sẵn sàng chưa, lý do |
| `brand_assets {brandId, kind?, q?}` | Ảnh, B-roll, nhạc của brand (đường dẫn tuyệt đối) |
| `brand_publish {...}` | Đăng hoặc hẹn giờ lên các kênh của brand |
| `brand_publish_status {requestId? \| brandId?}` | Trạng thái bài đã gửi (đang gửi, đã hẹn, đang xử lý, đã đăng, lỗi) |

`brand_publish` (schema `brandPublishSchema`, `packages/shared/src/publish.ts`):

```jsonc
{
  "brandId": "tony-hoang",
  "channelIds": ["facebook:123", "youtube:UC…"],   // phải thuộc brand.channelIds
  "kaneJobId": "kj_…",            // tuỳ chọn: lấy caption, video, kiểm duyệt từ việc Kane
  "contentId": "c_…",             // tuỳ chọn: tự ghi Kho nội dung là đã đăng
  "text": "…", "textByChannel": { "youtube:UC…": "…" },
  "file": "/đường/dẫn/video.mp4", // hoặc https; bỏ trống thì lấy video của việc Kane
  "title": "…",                   // YouTube
  "postType": "auto",             // auto | text | photo | video | reel (reel = Shorts)
  "scheduledAt": "2026-12-05T08:00:00+07:00",
  "ownerApproved": true,          // bắt buộc: chủ đã duyệt bài này
  "dryRun": false                 // true: chỉ kiểm, không đăng
}
```

Các bước AIOS làm khi nhận `brand_publish`:

1. Brand có thật; mọi kênh nằm trong `brand.channelIds`. Sai thì trả 403 kèm danh sách kênh của brand.
2. Có `kaneJobId` thì việc Kane phải cùng brand, kênh phải nằm trong việc đó, và phải qua `kanePostBlocker` (bản đã duyệt
   khớp `approved_hash`).
3. Chọn chữ theo thứ tự: chữ riêng của kênh, rồi chữ chung, rồi caption/hook của việc Kane.
4. `dryRun` dừng ở đây và trả kết quả kiểm từng kênh.
5. Tải media lên Rocket một lần cho mọi kênh (prepare → PUT → finalize).
6. Mỗi kênh một dòng `publish_requests` với khoá `aios:<kaneJobId|hash>:<channelId>`. Gọi lại cùng bài thì không đăng hai lần.
   Lần trước lỗi thì lần sau được gửi lại (khoá thêm hậu tố `:n`).
7. Rocket: gọi `schedule_post` với `confirm:false` để kiểm, rồi `confirm:true` để đăng, rồi hỏi `get_post` tối đa 3 lần.
   Instagram qua Composio dùng luồng `startIgPublish` sẵn có.
8. Đăng xong: ghi việc Kane (`setPublication`) và Kho nội dung (`updateContent`). Lỗi: ghi lỗi vào việc Kane.

## 5. Chặn đăng thẳng

Hub MCP `aios` vẫn cho bot dùng các công cụ đọc của Rocket AI và Composio (`rocket_ai__list_posts`, `get_post`, số đo…), nhưng
chặn các công cụ đăng:

- Rocket: `publish_page_post`, `schedule_post`, `edit_page_post`, `update_post`, `cancel_post`, `delete_page_post`
  (`ROCKET_DIRECT_PUBLISH_TOOLS`).
- Composio: mọi action đăng của ứng dụng mạng xã hội (`isSocialPublishAction`), kể cả khi gọi gián tiếp qua `tool_slug`.

Các công cụ này không có trong `tools/list`. Bot cố gọi thì nhận `DIRECT_PUBLISH_BLOCKED_MESSAGE` chỉ sang `brand_publish`,
và lượt gọi được ghi `allowed=false`. Màn Kết nối hiện chúng là "Chỉ đăng qua brand_publish", không bật lại được.

Lời dặn bot nằm ở: `INSTRUCTIONS` trong `apps/server/src/mcp/protocol.ts` (dòng "LUẬT BRAND"), `system_map` mục
"Luật Brand → Kênh → Đăng", lời giao việc Kane (`kane/messages.ts`), Video Studio (`studio/message.ts`), SOUL Bluewind
Facebook và `docs/studio/soul-video-studio*.md`. Bot GenBot đọc các chỉ dẫn này từ MCP mỗi lần chạy nên tự theo luật mới;
SOUL Bluewind áp dụng ở lần dựng đội tiếp theo.

Lưu ý: luật này chỉ chặn được những gì đi qua AIOS. Bot nào còn được cài MCP Rocket riêng (`rocketconnector`) ngoài AIOS thì
vẫn gọi được thẳng; gỡ MCP đó khỏi bot để luật có hiệu lực hoàn toàn.

## 6. API cho giao diện

Mount ở `/api/brands` (`apps/server/src/publish/routes.ts`):

| Route | Việc |
|---|---|
| `GET /routes` | Đường đăng của mọi kênh (màn Kênh) |
| `GET /:id/targets` | Kênh và đường đăng của một brand |
| `GET /:id/assets?kind=&q=&limit=` | Tài sản của brand |
| `GET /:id/asset-file?path=` | Xem trước một tệp trong thư mục đã khai báo |
| `GET /:id/publish-log?channelId=&limit=` | Nhật ký đăng |
| `POST /:id/publish` | Đăng từ giao diện (chỉ quản trị) |
| `POST /requests/:rid/refresh` | Hỏi lại trạng thái một bài |

Bảng `publish_requests` (migration `049_publish_requests.sql`) giữ nhật ký: brand, kênh, đường, việc Kane, nội dung, trạng
thái, mã bài phía nhà cung cấp, link, lỗi, người gửi (bot hay chủ).
