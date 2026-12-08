# Bluewind Agentic OS

Bản sao của Founder Agentic OS dành riêng cho thương hiệu giày nữ **Bluewind** (sản phẩm chủ lực: Giày German Trainer nữ retro, 699.000đ, size 35–40, màu Be/Hồng). Giữ nguyên toàn bộ tính năng gốc (GenBot, Chăm sóc Zalo, CRM, Kho kiến thức, Marketing, Video Studio, Kế toán, MCP…) và thêm phần bán hàng đa kênh, Zalo OA, Brand Guard, giao diện theo brand guideline Bluewind.

Mọi chỗ sửa trong mã gốc có ghi `[BW]` để dễ so với bản Founder khi cập nhật.

## Chạy

```bash
npm install
npm run dev        # web http://localhost:5373 · server http://127.0.0.1:4580
```

Cổng khác bản Founder (5273/4480) để hai bản chạy song song trên một máy. Đổi cổng: `AIOS_PORT` (server), `apps/web/vite.config.ts` (web).

Lần chạy đầu server tự:

- tạo `AIOS_ENCRYPTION_KEY` trong `.env` (mã hoá khoá sàn, token Zalo OA);
- chép tài liệu thương hiệu vào Kho kiến thức (`data/brain`): DNA, 7 quy tắc cứng R1–R7, chân dung khách & size, khoá sản phẩm & prompt video, playbook video, giọng CSKH, ảnh sản phẩm. File chủ đã sửa không bị ghi đè (`apps/server/src/bluewind/seed-brain/`);
- tạo danh mục sản phẩm German Trainer (`trang_thai: dang-ban`) để bot Zalo tư vấn, báo giá được ngay.

## Màn hình mới

| Màn | Đường dẫn | Làm gì |
|---|---|---|
| Hub › Hôm nay | `/` | Sản phẩm chủ lực, doanh thu hôm nay, đơn cần xử lý, size sắp hết, Zalo chờ trả lời; sơ đồ 12 nhân sự AI mô phỏng |
| Đơn hàng & tồn kho › Tổng quan | `/sales` | KPI, doanh thu theo kênh, việc cần làm, size/màu bán chạy, tỉnh mua nhiều |
| › Đơn hàng | `/sales?tab=orders` | Lọc theo trạng thái/kênh, tìm theo mã/tên/số, xem chi tiết, nối khách CRM |
| › Tồn kho | `/sales?tab=inventory` | Ma trận màu × size 35–40, ngày còn bán, nhập/kiểm kho, điểm đặt hàng lại |
| › Kênh bán | `/sales?tab=channels` | Khoá API TikTok Shop / Shopee / Lazada, đồng bộ, nhập CSV, Zalo OA |
| Brand Guard | `/brand-guard` | Dán caption/kịch bản/tin nhắn, báo vi phạm R1–R7 và cách sửa |

Chưa có dữ liệu thật thì bấm **Nạp dữ liệu mẫu** ở màn Bán hàng (60 ngày đơn giả, số điện thoại dạng `0000…` không có thật). Xoá bằng nút **Xoá dữ liệu mẫu**; đơn thật không bị đụng.

### Menu theo phòng ban

Thanh bên sắp theo phòng ban (kiểu ERP): khối đầu **Tổng quan**, **Chờ duyệt**; rồi **Bán hàng**, **Marketing**, **Thương hiệu**,
**Đội AI**, **Quản trị** (chỉ quản trị thấy). Trang trùng việc gộp vào một mục; mỗi trang là một mục con, và ở đầu trang có thanh tab
để qua lại (`components/section-tabs.tsx`). Link cũ vẫn mở được, không đổi đường dẫn.

| Nhóm | Mục | Gộp những trang |
|---|---|---|
| — | Tổng quan | Hôm nay `/` · Điều hành `/mission-control` · Command Center `/bluewind/center` |
| — | Chờ duyệt | `/approvals` |
| Bán hàng | Đơn hàng & tồn kho · Sản phẩm · Chăm sóc Zalo · Khách hàng (CRM) | |
| Marketing | Radar & ý tưởng | Video win `/bluewind/radar` · Dream 100 · Định dạng · Ý tưởng |
| | Nội dung & lịch đăng | Sản xuất · Lịch đăng · Kết quả · Audit |
| | Xưởng Video | Mẫu video · Tác vụ · Flow · Xưởng video AI `/bluewind/factory` · Thumbnail AI · Chuẩn bị video · Cài đặt |
| | Quảng cáo | Facebook Ads `/marketing/ads` · Ads & Doanh thu `/bluewind/ads` |
| Thương hiệu | Brand DNA | DNA thương hiệu `/bluewind/brand` · Thiết lập thương hiệu (nhân vật, kênh đăng, nguồn kiến thức) |
| | Brand Guard · Kho kiến thức | |
| Đội AI | Đội bot | Danh sách bot `/genbot` · Thành phố Bot · Đội nhân sự AI `/bluewind/team` |
| | Thư viện Kỹ năng · Lịch & lượt chạy | Lịch chạy `/routines` · Lượt chạy `/runs` |
| Quản trị | Kế toán · Kết nối · Cài đặt | |

### Màn trực quan lấy từ bản demo (số liệu mô phỏng)

6 màn ở `/bluewind/*` lấy nguyên từ bản demo `agentic-os-bluewind`, giao diện than ấm ngả rượu vang (luôn tối, kể cả khi AIOS đang ở
chế độ Sáng), xếp vào đúng phòng ban như bảng trên. Mã ở `apps/web/src/features/bluewind-studio/`, ảnh và video AI ở
`apps/web/public/media/`. Trên menu có nhãn **Demo**, trên thanh tab có nhãn **Mô phỏng**.

Số liệu là **mô phỏng 61 ngày** (seed cố định, mọi màn khớp số với nhau). Số thật nằm ở Đơn hàng & tồn kho, Khách hàng (CRM),
Chăm sóc Zalo. Chat ở Đội nhân sự AI trả lời mô phỏng theo Brand Brain; giao việc thật cho bot ở **Đội bot › Danh sách bot** (GenBot).
Màn Kênh & Kết nối và Skills Library của bản demo không chép sang vì AIOS đã có bản thật (Đơn hàng & tồn kho › Kênh bán,
Thư viện Kỹ năng).

## Nối sàn (đơn hàng → tồn kho → CRM)

Vào **Bán hàng › Kênh bán › Kết nối** (chỉ quản trị). Khoá mã hoá trên máy, không gửi đi đâu ngoài API của sàn.

| Sàn | Cần | Lấy ở đâu |
|---|---|---|
| TikTok Shop | App key, App secret, Access token, Refresh token, Shop cipher (tự lấy nếu bỏ trống) | partner.tiktokshop.com › App & Service |
| Shopee | Partner ID, Partner key, Shop ID, Access token, Refresh token | open.shopee.com › App List |
| Lazada | App key, App secret, Access token, Refresh token | open.lazada.com › App Console |

Sau khi lưu: **Kiểm** để thử khoá, **Đồng bộ** để kéo đơn 30 ngày. Bật **Tự đồng bộ** thì 10 phút kéo một lần (chồng 15 phút để không sót). Mỗi đơn:

1. ghép SKU theo seller SKU (`GT-HONG-37`), không có thì đoán theo tên/màu/size và nhớ cho lần sau;
2. trừ tồn kho khi đơn vào trạng thái đang xử lý, cộng lại khi huỷ/hoàn;
3. tạo hoặc cập nhật khách trong CRM theo số điện thoại (số bị sàn che `*` thì bỏ qua), ghi hoạt động "Đơn …".

Kênh không có API (website, Facebook, cửa hàng): **Nhập CSV** (nhận file xuất từ Shopee/TikTok/Lazada/Pancake/Sapo/KiotViet, tự nhận cột tiếng Việt/Anh, dấu phẩy/chấm phẩy/tab).

> Các adapter sàn viết theo tài liệu công khai, **chưa chạy thử với shop thật**. Lần đầu nối, bấm Kiểm và xem Nhật ký đồng bộ; báo lỗi thì gửi dòng lỗi để sửa.

## Zalo OA vào hộp thư Chăm sóc

Vào **Bán hàng › Kênh bán › Chăm sóc khách › Kết nối OA**:

1. Tạo ứng dụng ở developers.zalo.me, liên kết với OA Bluewind, lấy **App ID** và **Secret key**.
2. Ở API Explorer lấy **OA access token** + **refresh token**, dán vào.
3. AIOS đọc thông tin OA, tạo "nick" `Zalo OA · <tên OA>` trong hộp thư Chăm sóc.

AIOS hỏi Zalo 20 giây một lần (không cần địa chỉ công khai). Tin khách vào hộp thư như Zalo cá nhân: bot trả lời theo danh mục sản phẩm + giọng CSKH, nhân viên trả lời tay được. Token tự gia hạn bằng refresh token. Khách chia sẻ số điện thoại thì được nối với khách CRM cùng số (thấy luôn đơn đã mua trên sàn).

Webhook (tuỳ chọn, nếu máy có địa chỉ công khai, ví dụ Cloudflare Tunnel): `POST /api/zalo-oa/webhook`, điền thêm **OA secret key** để kiểm chữ ký `X-ZEvent-Signature`.

Giới hạn: Zalo cho gửi tin tư vấn trong 7 ngày kể từ tin cuối của khách (48 giờ đầu miễn phí, sau đó tính phí); tin quá 2.000 ký tự
tự chia thành nhiều tin; AIOS mới gửi tin chữ (ảnh gửi từ trang quản lý OA).

Đối chiếu tài liệu chính thức (12/2026, chưa chạy thử với tài khoản thật):
- Đã khớp: cách ký TikTok 202309 / Shopee v2 / Lazada (hex hoa, bỏ tham số rỗng), ngày giờ Lazada dạng "YYYY-MM-DD HH:mm:ss +0700",
  giá Shopee khi mua combo (model_discounted_price = 0 thì lấy giá gốc), token Zalo OA 25 giờ + refresh token dùng một lần,
  mã người dùng / mã tin Zalo vượt 2^53 (giữ dạng chuỗi), chữ ký webhook Zalo sha256(appId + body + timestamp + OA secret key).
- Chưa chắc, cần thử với tài khoản thật: tiền tố "mac=" trong header webhook Zalo (AIOS nhận cả hai dạng), listrecentchat trả một
  hay nhiều tin mỗi hội thoại (AIOS đọc thêm cả hội thoại khi có tin mới), thời hạn token và tên trạng thái đơn Lazada.

## Công cụ cho bot (MCP "aios")

| Công cụ | Dùng khi |
|---|---|
| `bluewind_tra_don` | Khách hỏi đơn tới đâu: tra theo số điện thoại khách đưa |
| `bluewind_ton_kho` | "Size 37 hồng còn không": tra theo màu/size |
| `bluewind_kiem_cau_chu` | Trước khi giao caption, kịch bản, bài KOC, tin nhắn: kiểm R1–R7 |
| `bluewind_ban_hang_hom_nay` | Báo cáo sáng/tối (Đức, chuyên viên báo cáo) |

## Giao diện

Token màu ở `apps/web/src/index.css`: nền giấy `#F8F4EE`, hồng `#E7BEC5`, hồng đậm `#B77F8A`, vàng da `#D4B7AD`, đỏ rượu `#5B2B33` (màu chính), xanh lá xám `#4F7A5C` (trạng thái tốt). Tiêu đề Playfair Display, chữ Inter. Lớp `violet-*` / `fuchsia-*` của mã gốc được đổi sang thang màu Bluewind trong `@theme`, nên màn cũ tự theo tông mới.

## Chưa làm / cần anh xác nhận

- Bảng quy đổi cm theo size German Trainer: điền ở Kho › `30 SẢN PHẨM & OFFER/31 Danh mục sản phẩm/german-trainer-nu-retro/bang-size.md`. Khi còn trống, bot xin số đo rồi chuyển nhân viên.
- Phần mềm quản lý đơn đang dùng (Pancake, Sapo, Haravan, KiotViet…): nếu có API, nối thêm một adapter thay cho nhập CSV.
- Chạy thử adapter sàn và Zalo OA với khoá thật.
