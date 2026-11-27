# Quảng cáo Meta

Module `ads` theo dõi nhiều tài khoản Meta Ads qua kết nối Composio, chạy máy luật R1–R5 và nêu đề xuất. Mặc định module chỉ đọc. Khi chủ bật mức "Áp dụng khi tôi bấm", hai việc được làm trên Meta, mỗi lần một cú bấm của chủ: tạm dừng chiến dịch hoặc nhóm quảng cáo, và tăng 20% ngân sách ngày của nhóm quảng cáo. Yêu cầu `composio`; bổ sung dữ liệu organic từ `marketing` khi module đó đã bật.

## Sử dụng

1. Add module, tạo agent mẫu `ads-analyst` và thêm skill `ads-review`.
2. Mở **Marketing → Quảng cáo Meta** (`/m/ads`). Kết nối hoặc kết nối lại Meta Ads, đồng bộ tài khoản.
3. Bật tài khoản cần theo dõi, chọn loại kết quả, giá mục tiêu và ngân sách tháng.
4. Worker chụp số liệu mỗi giờ. Có thể bấm kéo thủ công (giãn cách hai phút).
5. Bốn cách xem:
   - **Tổng quan**: tám chỉ số (ROAS hiện "chưa tính được" khi chưa có giá trị mua hàng), chi tiêu mỗi ngày, nhịp ngân sách tháng, bảng chiến dịch.
   - **Quản lý**: đề xuất kèm ba nút, mức quyền, mục tiêu, luật có công tắc, nhật ký áp dụng.
   - **Chi tiết**: cây chiến dịch, mẫu quảng cáo, phễu, đối tượng, vị trí hiển thị, nhận xét của agent.
   - **Mọi tài khoản**: số liệu trực tiếp của mọi tài khoản.
6. Mỗi đề xuất có ba nút. Nút chính là "Mở Ads Manager" ở mức chỉ đọc; ở mức áp dụng là "Tắt chiến dịch", "Tắt nhóm quảng cáo" hoặc "Tăng ngân sách 20%", bấm xong phải xác nhận thêm một lần. Hai nút còn lại là "Tôi đã tự xử lý" và "Bỏ qua 24 giờ".
7. Bấm **Đánh giá số liệu** để gọi `ctx.agents.runLean`. Agent cần scope `reports.read`. Agent chỉ đọc, không gọi được lệnh ghi.

## Ghi lên Meta (T13)

- Chỉ một đường gọi được: `POST /api/m/ads/recommendations/:id/apply` (`server/apply.ts`). Lõi chỉ cho chủ qua (`/api/m/ads/*` trong `OWNER_ROUTES`); token lượt chạy của agent bị trả `401`.
- Không có `ModuleAction` hay lệnh integration nào trỏ tới hai lệnh ghi. `apply.guard.test.ts` kiểm điều này trên toàn bộ mã.
- Rào, theo thứ tự: `writeEnabled` bật (mặc định tắt, nếu tắt trả `409` kèm hướng dẫn); đề xuất còn mở và được máy luật xác nhận trong 48 giờ; số liệu làm căn cứ không cũ hơn 2 giờ (nếu cũ thì từ chối và kéo số liệu mới), rồi đọc lại trạng thái thật từ Meta; với ngân sách, tối đa +20% so với ngân sách đang chạy và mỗi nhóm một lần trong 3 ngày (đọc từ `fb_ads_actions` và từ các đề xuất tăng chủ đã đánh dấu tự xử lý); gọi Meta rồi đọc lại để xác nhận; ghi `ctx.audit.log` với giá trị trước và sau, đánh dấu đề xuất đã xử lý.
- Meta báo lỗi: đề xuất vẫn mở, có một dòng lỗi trong `fb_ads_actions` và `audit_log` (`ads.apply.failed`), không báo thành công.
- Không tạo chiến dịch, không sửa đối tượng, không sửa mẫu quảng cáo, không tạm dừng từng quảng cáo lẻ, không đổi ngân sách ở cấp chiến dịch.
- Quyền OAuth: `ads_read,business_management`; thêm `ads_management` cho kết nối mới khi `writeEnabled` bật.

### Thử lần đầu với tài khoản quảng cáo thử (chủ tự làm)

1. Trong Ads Manager, tạo một chiến dịch thử ngân sách nhỏ ở một tài khoản quảng cáo thử và để nó chạy (hoặc ít nhất ở trạng thái Đang bật).
2. Quảng cáo › Quản lý › "Áp dụng khi tôi bấm". Kết nối lại Meta Ads và cấp quyền `ads_management`. Nếu cấu hình xác thực `metaads` trong Composio đã có từ trước, thêm `ads_management` vào scopes của nó trên trang Composio trước khi kết nối lại.
3. Bấm "Kéo số liệu" để số liệu mới hơn 2 giờ, đặt giá mục tiêu thấp để luật Tắt ngay (R1) đề xuất chiến dịch thử.
4. Bấm "Tắt chiến dịch", đọc câu xác nhận, bấm "Xác nhận". Mở Ads Manager: chiến dịch phải ở trạng thái Đã tắt. Trong app, mục "Nhật ký áp dụng" có dòng `ACTIVE → PAUSED`, và Nhật ký chung có `ads.apply`.
5. Xong thì chọn lại "Chỉ đọc và đề xuất" nếu chưa muốn dùng tiếp.

## Ranh giới dữ liệu

- Đọc: năm thao tác `GET` qua `graphProxy`. Ghi: `pauseEntity`, `setDailyBudget` trong `graph-tools.ts`, chỉ `apply.ts` gọi.
- Không import module marketing, không đọc bảng marketing. Organic chỉ lấy qua `ctx.modules.get('marketing')?.topPosts(undefined, 30)`; thiếu marketing thì ẩn cả khối.
- Cung cấp `summary(accountId?)` qua `provides`, trả KPI đã lưu hoặc `null`.
- Bảng sở hữu: `fb_ad_accounts`, `fb_ads_daily`, `fb_ads_placement_daily`, `fb_ads_recommendations`, `fb_ads_actions`.
- Settings: `enabled`, `analyst_agent`, `connection_notices`, `latest_reviews`, `writeEnabled` (mặc định `false`), `minResultsPerWeek` (ngưỡng luật tăng ngân sách, mặc định 10), `rulesDisabled` (JSON, các luật R1–R4 và CLONE đang tắt; R5 luôn bật). Khóa Composio lấy từ `ctx.connections.secret`.
- Remove dừng lịch qua SDK; dữ liệu được giữ lại. Purge chỉ xóa năm bảng đã khai báo.

## Kiểm thử

`npx vitest run modules/ads`: không dùng mạng hay dịch vụ thật; Graph API là bản giả. Gồm quy tắc, chỉ số, ảnh chụp, API, worker, từng rào của nút áp dụng, test kiến trúc, quyền chủ qua HTTP thật, và render web.

`npm run typecheck`.
