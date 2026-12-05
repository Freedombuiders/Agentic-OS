# Phòng Bluewind (department GenBot `bluewind`)

Ngày: 04/12/2026. Người quyết: Hoàng. Mục tiêu: hệ thống content tự động cho thương hiệu giày nữ **Bluewind**
(bluewind.vn là site thương hiệu; bán chủ yếu trên **Shopee** `shopee.vn/bluewind.official` và **Facebook** `facebook.com/bluewind.vn`,
có TikTok `@bluewind.official`). Một department riêng trong GenBot với 8 bot, một trang `/bluewind` trong app.

## Công thức video giày

Lấy từ playbook "Bluewind German Trainer" của Freedom OS (máy freedom-mac-mini, `~/Github/freedom_os/docs/crew/research/bluewind-ads/`,
10 video K1–K10 đã làm + K11). Bản chữ đầy đủ chép ở `data/bluewind/seed/playbook.txt` (gitignore, không nằm trong git).

8 bước: Brief & concept → Kịch bản 5 cảnh → Full prompt từng cảnh → Tạo clip ~10 s → Xử lý lỗi → Cắt 9,5 s & nối → QC → Giao.
Điểm cốt lõi code đã cứng hoá:

- **Khoá sản phẩm (Product Lock)**: ảnh thật là chuẩn duy nhất cho hình dáng giày; khối mô tả tiếng Anh chép nguyên văn vào mọi prompt, chỉ đổi màu (`{{COLORWAY}}`).
- **Prompt 7 khối** do code dựng, không để bot tự viết lại (`bluewind/prompt.ts`): hành động · khoá sản phẩm · khung đầu · định dạng · cấm chữ trên hình · khoá tỷ lệ cơ thể · voice + thoại.
- **Nối cảnh bằng keyframe**: AIOS tự trích khung cuối clip khi bot báo clip xong (`bluewind_clip_report`), làm khung đầu cho cảnh sau.
- **Dựng** (`bluewind/media.ts`): cắt 9,5 s/đoạn, clip ngang thì nền mờ (không kéo giãn), concat + mã hoá lại (không `-c copy`), tăng tốc 1,05–1,11 giữ cao độ.
- **QC trên chính file final**: thời lượng 40–60 s, 720×1280, có tiếng, H.264/AAC, âm lượng, đứng hình ≥ 0,8 s, trích khung để bot Read. Máy không soi được hình: bot phải xem từng khung.
- **Kiểm luật thương hiệu** (`bluewind/lint.ts`, luật ở `BW_BRAND_RULES`): không "giày độn đế", không overclaim, không bịa khuyến mãi/bảo hành, giá và chính sách phải khớp khoá sản phẩm, không dẫn truyện trong thoại.

## Dữ liệu

- Bảng `bw_products`, `bw_videos` (migration `047_bluewind.sql`). Ảnh sản phẩm ở `data/bluewind/photos/<bwp_…>/`; video ở `data/bluewind/videos/<bwv_…>/{clips,keyframes,qc,final.mp4}`.
- Kiểu dữ liệu, 10 concept (K1–K10), 5 trụ nội dung, luật: `packages/shared/src/bluewind.ts` (nguồn chuẩn).
- **Sản phẩm mẫu** (nút "Nạp sản phẩm mẫu" hoặc `POST /api/bluewind/seed`, chạy lại không tạo trùng):
  - `german-trainer` (699.000đ, Be + Hồng, 9 ảnh thật từ playbook) và `compavo` (429.000đ, theo site, chưa có ảnh).
  - Cả hai ở trạng thái `draft` kèm **mâu thuẫn nguồn chưa giải quyết**: site chỉ hiện Compavo 429k trong khi playbook làm German Trainer 699k;
    đổi size ghi 7 ngày (banner) và 30 ngày (trang chính sách); bảo hành site ghi 3 tháng còn playbook ghi chưa xác nhận; 8 màu vs "+28 màu".
    Chủ chốt từng điểm rồi bấm "Đã giải quyết"; bot được dặn không nói giá/chính sách khi còn mâu thuẫn.

## Đội bot (department `bluewind`)

Thiết lập một lần ở trang Bluewind › Đội bot › "Thiết lập đội" (hoặc `POST /api/bluewind/team/setup`, chạy lại an toàn): tạo 8 bot trong GenBot,
gom vào department `bluewind`, ghi bối cảnh chung của department, liên kết Bot API, bật "Acts as me", cài skill `bluewind-video`.

| Vai | Bot | Việc |
|---|---|---|
| Trưởng phòng | `bluewind-truong-phong` | Kế hoạch tuần (concept × trụ × màu), duyệt bản cuối, báo cáo |
| Biên kịch | `bluewind-kich-ban` | Kịch bản 5 cảnh + caption Facebook/Reels/TikTok/Shopee, tự kiểm luật |
| Tạo video | `bluewind-video-flow` | Bước 3–5: prompt → Flow → clip → xử lý lỗi |
| Dựng & QC | `bluewind-dung-qc` | Bước 6–8: nối, phụ đề, QC, giao |
| Facebook & IG | `bluewind-facebook` | Soạn/đăng/lên lịch (Rocket Connector, `instagram_post`) sau khi chủ duyệt |
| CSKH | `bluewind-cskh` | Inbox + comment: nạp khoá sản phẩm vào knowledge vault, câu trả lời mẫu |
| Quảng cáo | `bluewind-ads` | `ads_overview` hằng ngày, đề xuất `ads_propose`, biến video thắng thành brief |
| Shopee | `bluewind-shopee` | **Chỉ soạn nháp** (tiêu đề, mô tả, trả lời đánh giá/chat): chưa có kết nối Shopee |

Giao việc: trang Đội bot › Giao việc (`POST /api/bluewind/team/ask`, chỉ quản trị) hoặc chat thẳng với bot trong GenBot.
Luật chung của mọi bot: giá/size/chính sách chỉ lấy từ `bluewind_product_get`; việc tốn tiền hoặc ra công chúng (đăng bài, chạy quảng cáo, tạo clip tốn credit Flow) chỉ làm khi anh Hoàng đồng ý rõ cho đúng việc đó.

## Công cụ MCP "aios"

`bluewind_guide` (gọi đầu tiên), `bluewind_product_list`, `bluewind_product_get`, `bluewind_video_create`, `bluewind_video_get`, `bluewind_video_list`,
`bluewind_script_save` (tự kiểm luật), `bluewind_lint`, `bluewind_prompt_build`, `bluewind_clip_report`, `bluewind_assemble`, `bluewind_qc`, `bluewind_video_update`.
Tạo clip bằng MCP `flow` có sẵn (`flow_generate`, `flow_wait`…); đăng Facebook bằng MCP `rocketconnector`.

## API (`/api/bluewind`)

`GET /guide` · `GET|POST /products` · `GET|PATCH|DELETE /products/:id` · `PUT /products/:id/photos/:colorId?role=&label=` (body = ảnh) ·
`DELETE /products/:id/photos/:colorId/:file` · `GET /products/:id/photo/:file` · `GET /products/:id/lock/:colorId` · `POST /seed` ·
`GET|POST /videos` · `GET|PATCH|DELETE /videos/:id` · `GET /videos/:id/file?path=` · `POST /videos/:id/prompt/:n` · `POST /lint` ·
`GET /team` · `POST /team/setup` · `POST /team/ask`. Route tạo bot và giao việc chỉ quản trị (`auth/policy.ts`).

## Chưa làm (đã chốt thứ tự)

1. **Shopee**: chưa có kết nối. Bước A: nhập file xuất từ Seller Centre (sản phẩm, đơn, doanh thu). Bước B: Shopee Open Platform (OAuth theo shop, ký request, làm mới token), tool `shopee_*`, đọc trước, ghi chờ duyệt. Chưa xác nhận thời gian Shopee duyệt app và Composio có toolkit Shopee không.
2. **TikTok**: chưa có module đăng bài.
3. **Vòng học** Facebook/Shopee → format thắng → brief mới (đã có khung `content_create`/`content_update` dùng chung).
4. Chủ cần chốt: sản phẩm nào đang bán (Compavo 429k hay German Trainer 699k), thời hạn đổi size, bảo hành; gửi ảnh thật + khối lock cho sản phẩm thứ hai.
