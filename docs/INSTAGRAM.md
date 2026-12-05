# Đăng Instagram

Bot GenBot đăng được Reel, ảnh và story lên tài khoản Instagram Business/Creator của chủ, qua kết nối Instagram trên
Composio mà AIOS đã có (cùng khoá dùng để đồng bộ số đo ở Social). Khoá Composio nằm mã hoá ở server AIOS; bot chỉ gọi
tool MCP "aios", không bao giờ cần hay được xin khoá.

## Nối tài khoản

AIOS › Cài đặt › Composio › nút **Instagram**, rồi đồng bộ ở Social để AIOS ghi tài khoản vào `mkt_ig_accounts`.
Nhiều kết nối cùng một tài khoản IG thì AIOS gộp theo `ig_user_id`. Kết nối không còn `ACTIVE` thì không đăng được.

## Công cụ MCP "aios"

| Tool | Việc |
|---|---|
| `instagram_accounts` | Tài khoản (channelId `instagram:<id>`, username, trạng thái kết nối) và 10 lần đăng gần nhất |
| `instagram_post` | Đăng ngay. Bắt buộc `ownerApproved: true`. `file` (đường dẫn tuyệt đối .mp4/.mov/.jpg trên máy) hoặc `url` https công khai; `kind` reel/image/story (tự đoán theo đuôi file); `account` bắt buộc khi có nhiều tài khoản. `contentId` → AIOS tự ghi permalink + đã đăng vào Kho nội dung; `kaneJobId` → tự ghi publication `instagram` của việc Kane |
| `instagram_post_status` | Chờ tiếp một lần đăng `igp_…` còn `running` (tối đa ~100 giây mỗi lần gọi) |

Hướng dẫn MCP (`INSTRUCTIONS`), `system_map`, SOUL Video Studio và lời giao việc `kane-publish` (khi có nền tảng instagram) đều nhắc các tool này.

## Cách chạy

Chạy nền theo ba bước, ghi ở cột `step`:

1. `upload`: file trên máy đưa lên kho file của Composio (`POST /files/upload/request` → PUT vào URL đã ký). Meta chỉ tải
   được link công khai, AIOS chạy ở 127.0.0.1 nên không cho Meta tải trực tiếp được.
2. `container`: `INSTAGRAM_POST_IG_USER_MEDIA` (`media_type: REELS` cho Reel, `STORIES` cho story, bỏ trống cho ảnh) tạo bản nháp.
3. `publish`: `INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH` tự chờ container xử lý xong (tối đa 240 giây với video) rồi đăng.
   Chưa xong thì thử lại tối đa 4 lần với **cùng** container: một container chỉ đăng được một lần nên không sinh bài trùng.
   Báo lỗi mà bài đã lên (mạng ngắt giữa chừng) thì AIOS tìm bài mới nhất trùng caption và ghép vào.

Xong thì AIOS đọc lại bài (`INSTAGRAM_GET_IG_MEDIA`) lấy permalink, so caption (khác thì cảnh báo: API không cho sửa caption),
ghi ngay một dòng `mkt_posts` để bài hiện ở Social (lượt đồng bộ sau bổ sung ảnh + số đo).

## Chặn đăng nhầm

- `ownerApproved: true` bắt buộc; mô tả tool yêu cầu chủ duyệt file + nguyên văn caption trước.
- Cùng tài khoản + file (đường dẫn, cỡ, giờ sửa) hoặc link + caption + loại bài: lần đăng đang chạy hoặc đã lên trong 24 giờ
  được trả lại (`duplicate`), không đăng lần hai. Lần lỗi không chặn đăng lại.
- Server khởi động lại giữa lúc đăng: lần đó thành `failed` với lời nhắc kiểm Instagram trước khi đăng lại.

## Giới hạn

- Chỉ tài khoản Business/Creator. Hạn mức của Instagram: 50 bài/24 giờ mỗi tài khoản (`INSTAGRAM_GET_IG_USER_CONTENT_PUBLISHING_LIMIT`).
- Video .mp4/.mov tối đa 1 GB; ảnh chỉ JPEG tối đa 8 MB (PNG đổi sang JPG trước). Caption tối đa 2200 ký tự, 30 hashtag, 20 @nhắc tên.
- Chưa có carousel (nhiều ảnh), lên lịch hẹn giờ, xoá bài.

## Dữ liệu

Bảng `instagram_posts` (migration 044): trạng thái `running | posted | failed`, bước, tài khoản, file/link, caption, mã container,
mã bài, permalink, lỗi, cảnh báo, nội dung/việc Kane liên quan. Mã nguồn: `apps/server/src/marketing/instagram/publish.ts`, `tools.ts`.
