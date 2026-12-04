# Quảng cáo Meta: Composio + chế độ agent

Màn **Quảng cáo** (`/marketing/ads`) đọc số liệu Meta Ads và, với tài khoản nối qua Composio, ghi được: tắt/bật chiến dịch hoặc nhóm quảng cáo, đổi ngân sách ngày. Một agent (bot GenBot) có thể xem số liệu và đề xuất thao tác.

## Nguồn dữ liệu
- **Composio (toolkit `metaads`)**: đọc + ghi. Cần API key Composio (Kết nối › Composio) và một kết nối `metaads` đang ACTIVE. Đồng bộ hằng giờ cùng lịch Marketing: chiến dịch 30 ngày, nhóm quảng cáo 7 ngày, ngày đã kết thúc thì chốt, chỉ tải lại 3 ngày gần nhất. Một lần gọi insights cho cả khoảng ngày.
- **Rocket AI**: chỉ đọc (như cũ). Nếu một tài khoản Rocket trùng mã Meta với tài khoản Composio thì bản Rocket bị bỏ, mục tiêu CPA và ngân sách tháng được chuyển sang bản Composio.
- Chỉ có Composio (không có token Rocket) vẫn đồng bộ được phần quảng cáo.
- Ngân sách Meta trả về ở đơn vị nhỏ (VND, JPY, KRW… chia 1; USD, EUR… chia 100). AIOS luôn lưu và hiển thị đơn vị chính.
- Kết quả (results) lấy theo mục tiêu chiến dịch (lead, mua hàng, bắt đầu hội thoại, lượt xem trang đích/click…); nếu tài khoản đã có loại kết quả (`result_type`) thì ưu tiên nó.

## Chế độ agent (mỗi tài khoản)
| Chế độ | Luật khuyến nghị (R1/R2/R4) | Bot đề xuất (`ads_propose`) |
|---|---|---|
| `manual` | chỉ hiện khuyến nghị, không tạo thao tác | tạo thao tác **chờ duyệt** |
| `approve` | khuyến nghị tắt → thao tác tắt; khuyến nghị tăng → tăng 20% (hoặc giới hạn bước nếu nhỏ hơn); đều **chờ duyệt** | chờ duyệt |
| `auto` | như approve, nhưng **chạy ngay nếu trong giới hạn** | chạy ngay nếu trong giới hạn, ngoài giới hạn thì chờ duyệt |

Chủ thao tác trực tiếp (nút trong màn Quảng cáo) luôn áp dụng ngay, không qua giới hạn. Mọi thao tác ghi vào bảng `mkt_ad_actions` (pending, applied, failed, rejected).

### Giới hạn của chế độ auto
- Tắt (`pause`): luôn được.
- Bật lại (`resume`): **không bao giờ** tự động, luôn chờ duyệt.
- Đổi ngân sách: thay đổi không quá `max_step_pct` % (mặc định 20), ngân sách mới không quá `max_daily_budget` (nếu đặt), mỗi đối tượng tự tăng tối đa 1 lần mỗi 3 ngày.
- Đối tượng đã có thao tác đang chờ duyệt thì không tự chạy thêm.
- AIOS không bao giờ xoá hay lưu trữ (DELETED/ARCHIVED) quảng cáo. Đối tượng không có ngân sách ngày ở cấp đó (ngân sách trọn đời hoặc đặt ở cấp khác) thì báo lỗi, không ghi.

## Bot phân tích
- Chọn bot ở phần Agent (PATCH `/api/marketing/ads/accounts/:id/agent`): AIOS bật "Acts as me" cho bot để bot gọi được MCP `aios`.
- Mỗi ngày một lần (giờ tài khoản), sau lượt đồng bộ, khi chế độ ≠ manual và đã chọn bot, AIOS giao bot việc `ads-review`. Nút "Giao bot xem ngay" (POST `/api/marketing/ads/agent/review`) giao bất kỳ lúc nào.

## Công cụ MCP
- `ads_overview {accountId?, days?}`: không có `accountId` thì danh sách tài khoản; có thì KPI, chiến dịch + nhóm quảng cáo, khuyến nghị đang mở, thao tác chờ duyệt, chế độ và giới hạn.
- `ads_propose {accountId, level, entityExternalId, kind, toBudget?, reason}`: tạo đề xuất; trả `status` pending / applied / failed. Không phải lệnh chắc chắn chạy, chế độ của chủ quyết định.

## API
`GET /api/marketing/ads/accounts` · `PATCH /ads/accounts/:id/agent` · `GET /ads/actions?accountId=&status=` · `POST /ads/actions?accountId=` · `POST /ads/actions/:id/decision` · `POST /ads/agent/review?accountId=`. Các route ghi chỉ quản trị gọi được (`auth/policy.ts`).

## Đổi tài khoản Composio
Kết nối › Composio: ngắt kết nối `metaads` cũ, nối lại bằng tài khoản Meta khác (cần quyền quản lý quảng cáo). Lượt đồng bộ kế tiếp tự lấy các tài khoản quảng cáo của kết nối ACTIVE; tài khoản của kết nối cũ ở lại trong DB nhưng không đồng bộ nữa. Đổi API key Composio thì dùng kết nối thuộc dự án mới.
