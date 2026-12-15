# Kênh Pancake trong Chăm sóc khách hàng

Nối tin nhắn Facebook, Instagram, Zalo OA, TikTok… (mọi page đã gắn vào Pancake) vào hộp thư **Chăm sóc**, dùng chung
bot GenBot, quy tắc, nháp và chuyển người thật với nick Zalo. Mã ở `apps/server/src/pancake/`, giao diện ở
`apps/web/src/features/care/pancake-pages.tsx`. Tài liệu API: https://developer.pancake.biz/ (bản máy đọc
`/openapi/openapi.yaml`, `/openapi/webhook.yaml`).

Trong một hội thoại đã đồng bộ, bấm **CRM** để chọn khách có sẵn hoặc tạo khách mới. Từ hồ sơ khách có thể xem
thẻ, người phụ trách, nguồn quảng cáo và mở lại hội thoại. Xem [cách liên kết CRM với Pancake](CRM-SME.md#liên-kết-crm-với-pancake).

## Cách hoạt động

- Mỗi page Pancake là một "nick" trong `zalo_accounts` (`channel='pancake'`, id `pk:<page_id>`), thêm bảng `pancake_pages`
  (token mã hoá bằng `AIOS_ENCRYPTION_KEY`, mã bí mật webhook, mốc quét). Hội thoại/tin dùng chung `zalo_threads`,
  `zalo_messages`, `care_*`. `ZaloManager` chuyển việc gửi của nick `pk:` sang `PancakeService` (`setExternalChannel`).
- Tin về theo ba đường, đều đọc lại tin qua API bằng token (không tin nội dung webhook, vì Pancake không ký webhook):
  1. **Webhook** `POST /api/hooks/pancake/<mã bí mật>`: báo có tin, server đọc lại hội thoại đó (gom 1,5 giây).
  2. **Quét bù** mỗi 2 phút: hội thoại cập nhật sau lần quét trước (tin lọt khi máy tắt, tunnel rớt, webhook bị treo).
  3. **Đồng bộ lần đầu**: hội thoại 30 ngày gần nhất (tối đa 600), mỗi hội thoại 30 tin cuối, ghi như lịch sử.
- Tin khách mới (≤ 30 phút) chạy bot như tin Zalo; tin cũ hơn ghi như lịch sử. Nhân viên trả lời trong Pancake thì
  ghi là "của mình", bot nhường. Tin bot gửi quay về qua API không bị ghi trùng.
- Giới hạn Pancake: 5 lần gọi/giây/page. Mọi lần gọi của một page đi qua một hàng cách nhau 230 ms; gặp 429 thì chờ
  1-2-4-8 giây rồi thử lại.
- Chỉ xử lý tin nhắn (INBOX). Bình luận và livestream chưa làm.
- Chưa hỗ trợ: sticker, thả cảm xúc, thu hồi, "đang soạn tin". Ảnh gửi đi tối đa 500 KB (giới hạn Pancake), ảnh lớn
  hơn tự thu nhỏ bằng `sips` của macOS.

## Hai loại token

| | Token page (`page_access_token`) | Token tài khoản (`PANCAKE_USER_ACCESS_TOKEN`) |
|---|---|---|
| Lấy ở | Pancake › page › Cài đặt › Công cụ › Public API access token (cần admin page) | Token đăng nhập của tài khoản Pancake (pages.fm), hết hạn theo trường `exp` |
| API | Public API `pages.fm/api/public_api/v1|v2` (có tài liệu) | API của web Pancake `pages.fm/api/v1` (phần lớn không có tài liệu) |
| Phạm vi | Một page | Mọi page tài khoản có quyền, kể cả quyền `EDIT_PROFILE` |
| Đọc hội thoại, tin, thẻ, mẫu, nhân viên | Có | Có (đã thử thật 14/12/2026) |
| Gửi tin, gắn thẻ, gán người | Có | Gọi cùng đường trên API web. **Chưa thử với tin thật**; nếu Pancake từ chối, AIOS báo lỗi và tin lưu thành nháp |

Đề xuất: nối bằng token tài khoản để đồng bộ nhanh mọi page, rồi với page cần gửi tin/gắn thẻ ổn định thì bấm **Đổi token**
và dán token page (page chuyển sang chế độ token page, dữ liệu giữ nguyên). Không tự gọi `generate_page_access_token`:
lệnh đó làm token page cũ (Botcake, tích hợp khác đang dùng) hết hiệu lực.

Khác biệt API web cần nhớ: danh sách hội thoại phân trang bằng `current_count` (không có `since`, AIOS tự dừng khi gặp
hội thoại cũ hơn mốc); đọc tin bắt buộc `customer_id` = `conversation.customers[0].id`; thẻ và mẫu trả lời nhanh nằm trong
`GET /pages/{id}/settings` (`settings.tags`, `settings.quick_replies`, `settings.quick_reply_types`); `/tags`,
`/quick_replies` chỉ có ở Public API (API web trả trang HTML).

## Dữ liệu (migration `047_pancake.sql và 048_care_agents.sql`)

Hội thoại và tin vẫn ở `zalo_threads` / `zalo_messages` / `care_conversations` như mọi kênh. Phần thêm:

| Bảng | Một hàng là | Cột chính |
|---|---|---|
| `care_tags` | Thẻ của một nick/page | `account_id`, `source` (`pancake` / `local`), `ext_id` (id thẻ Pancake), `name`, `color`, `archived`, `position` |
| `care_thread_tags` | Thẻ gắn vào hội thoại | `thread_id` → `zalo_threads`, `tag_id` → `care_tags` |
| `care_quick_replies` | Mẫu trả lời nhanh | `account_id` (NULL = mọi nick), `source`, `ext_id`, `shortcut`, `topic`, `topic_color`, `text`, `parts_json` (các khối chữ + ảnh/tệp) |
| `pancake_threads` | Phần riêng Pancake của hội thoại | `conversation_id`, `customer_id` (uuid khách Pancake), `psid`, `assignee_ids`, `unread_count`, `seen`, `last_sent_by`, `has_phone`, `post_id`, `ad_ids`, `raw_tag_ids`, `version` |
| `pancake_staff` | Nhân viên của page | `user_id`, `name`, `role`, `status` (để hiện tên người được gán) |
| `pancake_pages` (thêm cột) | | `auth_mode` (`page`/`user`), `page_name`, `role_in_page`, `meta_synced_at`, `meta_error` |

Đồng bộ:
- Thẻ, mẫu, nhân viên: lúc thêm page, rồi mỗi 30 phút, hoặc bấm **Đồng bộ thẻ & mẫu**. Thẻ/mẫu bị xoá trên Pancake thì xoá ở AIOS;
  thẻ/mẫu tạo trong AIOS (`local`) không bị đụng.
- Thẻ và người được gán của từng hội thoại: mỗi vòng quét (2 phút) ghi lại cả khi không có tin mới; webhook `conversation`
  ghi ngay, bỏ bản có `version` cũ hơn. Id thẻ âm (thẻ hệ thống Pancake) chỉ giữ trong `raw_tag_ids`, không hiện.
- Đổi thẻ trong AIOS: gắn/gỡ trên Pancake trước (`POST /conversations/{id}/tags`), Pancake từ chối thì không đổi gì.
- Mở hội thoại trong AIOS thì đánh dấu đã đọc trên Pancake luôn.

Agent ngoài (Vercel AI SDK, Transbot…) đọc/gửi qua cổng REST + webhook: `docs/CARE-AGENT-API.md`.

## Cài đặt

0. Cách nhanh: **Chăm sóc › Tài khoản › Page Pancake › Nối bằng token tài khoản** (để trống ô token thì dùng
   `PANCAKE_USER_ACCESS_TOKEN` trong `.env`), tải danh sách, chọn page, bấm Nối. Hoặc nối từng page bằng token page:
1. Pancake › page › **Cài đặt › Công cụ › Public API access token**: chép token (cần quyền admin page).
2. AIOS › **Chăm sóc › Tài khoản › Page Pancake › Thêm page Pancake**: dán mã page và token. App thử đọc page bằng
   token trước khi lưu. Page mới thêm thì **bot tắt**; xem hội thoại đồng bộ về, ghép bot, rồi bật ở tab **Bot**.
3. Webhook (không bắt buộc; không có thì tin về chậm tối đa 2 phút):
   - Cần địa chỉ công khai. Cách an toàn: thêm một public hostname trong Cloudflare Tunnel
     chỉ cho đường `/api/hooks/pancake/*`, trỏ về `http://127.0.0.1:4580`, rồi đặt `PANCAKE_WEBHOOK_BASE_URL=https://<hostname>`
     trong `.env`. Nếu AIOS đã mở qua `AIOS_PUBLIC_URL` thì không cần biến này.
   - Chép **URL webhook** trên thẻ page, dán vào Pancake › Cài đặt page › Công cụ › Webhook. Bật webhook tốn thêm 1
     slot kết nối trong gói Pancake.
   - Pancake gửi từ IP `203.171.22.6`. Pancake tự treo webhook nếu lỗi > 80% và ≥ 300 lần trong 30 phút; khi đó bật lại
     trong Pancake (quét bù vẫn chạy trong lúc treo).

## Lưu ý

- Facebook/Instagram chỉ cho trả lời trong 24 giờ kể từ tin cuối của khách; Zalo OA có luật riêng. Pancake từ chối thì
  tin lưu thành nháp, lý do ghi ở tab Hoạt động.
- Không nối cùng một nick Zalo cá nhân vừa qua zca-js trong AIOS vừa qua Pancake (`pzl_`): một nick hai nơi dễ bị khoá.
- Gỡ page chỉ xoá dữ liệu đã đồng bộ trong AIOS, không xoá gì trên Pancake.
- Đổi token trên Pancake (tạo lại) thì token cũ hết hiệu lực: bấm **Đổi token** trên thẻ page.
