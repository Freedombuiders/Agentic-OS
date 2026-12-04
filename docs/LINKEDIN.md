# Đăng LinkedIn

Bot GenBot đăng được bài chữ lên LinkedIn cá nhân của chủ, qua kết nối LinkedIn trên Composio của chủ.

## Nối tài khoản

AIOS › Cài đặt › Composio › nút **LinkedIn** (auth do Composio quản lý, quyền `w_member_social`). Có nhiều kết nối
cùng một người thì AIOS giữ kết nối mới nhất. Kết nối hết hạn bị bỏ qua.

## Công cụ MCP "aios"

| Tool | Việc |
|---|---|
| `linkedin_accounts` | Tài khoản đang nối (id `ca_…`, tên, link hồ sơ), tài khoản mặc định, 10 bài AIOS đăng gần nhất |
| `linkedin_post` | Đăng ngay. Bắt buộc `ownerApproved: true` (chủ đã duyệt nguyên văn). `contentId` → AIOS tự ghi permalink và trạng thái đã đăng vào Kho nội dung; `kaneJobId` → tự ghi publication `linkedin` cho việc Kane |
| `linkedin_delete_post` | Xoá bài do AIOS đăng (có trong `linkedin_posts`) |

Hướng dẫn MCP (`INSTRUCTIONS`), `system_map` và lời giao việc `kane-publish` (khi có nền tảng linkedin) đều nhắc các tool này.

## Giới hạn

- Chỉ bài chữ, tối đa 3000 ký tự. Lệnh `LINKEDIN_CREATE_LINKED_IN_POST` của Composio không nhận ảnh/video; link dán thẳng trong bài.
- Chỉ trang cá nhân. Trang công ty cần quyền `w_organization_social`, kết nối hiện tại không có.
- Không đọc lại được bài hay số đo: quyền hiện tại chỉ cho đăng/xoá (`GET /rest/posts` báo `ACCESS_DENIED`).
- Commentary là "little text" của LinkedIn: AIOS thoát `\ | { } [ ] ( ) < > * _ ~ @` để bài không bị cắt; giữ `#` cho hashtag.
- LinkedIn từ chối bài trùng nguyên văn bài đã có: AIOS trả `existingUrl`, bot không đăng lại.

## Dữ liệu

Bảng `linkedin_posts` (migration 043): mã bài `urn:li:share:…`, link, tài khoản, nguyên văn, trạng thái `posted | failed | deleted`,
nội dung/việc Kane liên quan. Mã nguồn: `apps/server/src/linkedin/`.
