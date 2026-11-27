# Treg: nguồn dữ liệu trả theo lượt cho module

> 27/11/2026. Trả lời Q8 của [OPEN-AGENTICOS-PLAN.md](OPEN-AGENTICOS-PLAN.md). Mã: `src/integrations/treg/`. Test: `client.test.ts`, `service.test.ts` cùng thư mục, `src/modules/context.test.ts`, `src/api/integrations.test.ts`, `web/src/pages/connections/connections.test.tsx`.

## Treg là gì

[treg.to](https://treg.to) là "OpenRouter cho công cụ và dữ liệu của agent": một địa chỉ và một token gọi được khoảng 4.200 endpoint của 140 nhà cung cấp (SEO, số liệu YouTube, Instagram, TikTok, X, Reddit, LinkedIn, quảng cáo Meta, Google, TikTok, thư viện quảng cáo Meta, Apify, tìm email…). Treg giữ khoá của nhà cung cấp phía máy chủ. Mỗi lượt gọi trừ vào số dư nạp trước, giá hiện trong danh mục; tài khoản mới được 1 USD. Lượt chạy bằng khoá riêng của team (BYOK) không bị tính tiền.

Dùng thêm, không thay Composio (đăng bài, tài khoản của chính shop) hay Apify trong Radar.

## Đã làm

| Phần | Ở đâu |
|---|---|
| Client REST: `GET /home` (team, số dư, miễn phí), `GET /catalog/search`, `GET /catalog/endpoints/{id}`, `POST|GET /call/{id}` | `treg/client.ts` |
| Token header `X-Treg-Token`; `X-Treg-Org` khi là token cá nhân; `X-Treg-Meta: app=aios, module=<id>`; `X-Treg-Route-Max-Cost` mỗi lượt; `Idempotency-Key` khi module đưa | `client.ts` |
| Đọc `X-Treg-Cost-Micro`, `X-Treg-Call-Id` mỗi lượt; lỗi tiếng Việt (401 token sai, 402 hết số dư, 402 `route_max_cost`, 400 cần org, 429, 5xx, hết giờ). Không bao giờ chuyển nguyên thân lỗi của treg (có số dư, link nạp tiền) | `client.ts` |
| Trần chi ngày, tháng, mỗi lượt do chủ đặt; kiểm **trước** khi gọi | `treg/service.ts`, `treg/settings.ts` |
| Sổ chi: bảng `integration_treg_calls` (tạo lúc dùng lần đầu) + một dòng `integration_calls` + một dòng `audit_log` mỗi lượt | `treg/ledger.ts` |
| Danh sách module được dùng, do chủ ghi ở Kết nối › Treg | ô `modules` của integration |
| Agent và bot không bao giờ dùng được | `moduleOnly` trong `IntegrationDefinition` |
| Màn Kết nối: thẻ Treg, ô nhập, nút Lưu & kiểm tra (gọi `/home`), số dư, thanh chi ngày/tháng, lượt gọi gần đây | `web/src/pages/connections/TregPanel.tsx` |
| `GET /api/integrations/treg/overview` (chỉ đọc, không có token) | `src/api/routes/integrations.ts` |

**Chưa nối vào module nào.** `dream`, `social` (marketing) và `ads` đang được viết lại ở nhánh khác. Mục "Cách nối" bên dưới là việc của các nhánh đó.

## Quyền: chỉ module, chủ duyệt

- Định nghĩa có `moduleOnly: true` và `commands: []`. `parseGrantsBody` từ chối mọi mức quyền khác `off` cho `treg` (API trả 400). Runner từ chối cả khi ai đó sửa tay `agent.yaml` (`runner.call`, `executeApproved`), và `tools()` không liệt kê. Trang Quyền của agent không hiện Treg.
- `ctx.integrations.values('treg')` trả `null`: token không rời lõi, kể cả sang code module. Module chỉ có `ctx.integrations.treg()`.
- Chủ cho phép bằng cách ghi id module vào ô **Module được dùng Treg** (ví dụ `dream, social, ads`). Đường lưu (`PUT /api/integrations/treg`) nằm trong `OWNER_ROUTES` như mọi khoá integration. Mỗi lần gọi đọc lại cài đặt, nên bỏ tên module là có hiệu lực ngay.

## Trần chi

Ba ô, đơn vị USD, để trống thì dùng mặc định:

| Ô | Mặc định | Ý nghĩa |
|---|---|---|
| Trần chi mỗi ngày | 1 | Theo ngày giờ của máy chủ |
| Trần chi mỗi tháng | 10 | Từ ngày 1 của tháng |
| Trần mỗi lượt gọi | 0,1 | Cũng là giá giả định khi danh mục không cho giá chắc |

Trước mỗi lượt gọi:

1. Lấy giá từ `GET /catalog/endpoints/{id}` (miễn phí, nhớ 1 giờ). Giá "chắc" khi `cost.type` là `per_call`, `per_success` hoặc miễn phí và `varies` không bật; `per_result` theo `row` thì nhân theo `limit` (danh mục tính trang 20 dòng). Còn lại (công cụ routed, giá theo domain, không đọc được danh mục) là **chưa rõ giá** và được tính bằng trần mỗi lượt.
2. Giá chắc mà cao hơn trần mỗi lượt: từ chối (`cap_call`).
3. Đã chi + đang giữ chỗ + giá ước lớn hơn trần ngày hoặc tháng: từ chối (`cap_day`, `cap_month`). Không có yêu cầu nào rời máy.
4. Gửi kèm `X-Treg-Route-Max-Cost` = min(trần mỗi lượt, phần còn lại của ngày, của tháng). Treg tự từ chối (402, không trừ tiền) lượt nào giữ chỗ vượt mức này, nên kể cả khi giá trong danh mục sai, lượt gọi không vượt được trần.
5. Mức trần đó được giữ chỗ trong lúc lượt gọi chạy, để hai lượt song song không cùng vượt trần.
6. Xong: ghi chi phí thật từ `X-Treg-Cost-Micro` (không có header = khoá riêng của team, 0 đồng). Hết giờ hay mất mạng: không biết nhà cung cấp đã tính tiền chưa, nên ghi **cả mức trần** của lượt đó, đánh dấu `uncertain`. Chủ đối soát bằng mã lượt gọi trên treg.to.

Giới hạn: số chi nằm trên máy này. Lượt gọi từ máy khác hay từ CLI `treg` dùng chung token không được trừ vào trần ở đây. Muốn trần cứng phía treg thì đặt thêm hạn mức cho token trên treg.to.

## Giao diện cho module

```ts
// trong module, phía máy chủ
const treg = ctx.integrations.treg();
const ok = treg.available();            // { ok: true } | { ok: false, code: 'not_connected' | 'not_allowed', reason }
if (!ok.ok) return markSkipped(ok.reason);

const tools = await treg.search('youtube channel videos', { limit: 5 });   // miễn phí
const info = await treg.endpoint(tools[0].id);                             // miễn phí: tham số, giá
const res = await treg.call<MyShape>(tools[0].id, {
  body: { handle: '@abc', limit: 10 },  // hoặc query: { ... }
  purpose: 'dream: quét kênh @abc',     // vài chữ cho sổ chi; không ghi dữ liệu khách
  idempotencyKey,                       // tuỳ chọn: lặp lại lượt hết giờ mà không trả tiền hai lần
  signal,                               // tuỳ chọn
});
res.data;     // câu trả lời gốc của nhà cung cấp: dữ liệu không đáng tin, bọc untrusted() trước khi vào prompt
res.costUsd;  // tiền đã trừ
res.callId;   // mã lượt gọi trên treg.to
treg.spend(); // { dayMicro, monthMicro, capDayMicro, capMonthMicro, capCallMicro }
```

Kiểu (`TregModuleClient`, `TregCallRequest`, `TregCallResult`, `TregEndpointSummary`, `TregEndpointInfo`, `TregSpend`) và lớp lỗi `TregError` được export từ `src/modules/sdk.ts`. `TregError.code` là một trong: `not_connected`, `not_allowed`, `cap_day`, `cap_month`, `cap_call`, `balance`, `max_cost`, `auth`, `org_required`, `forbidden`, `rate_limited`, `not_found`, `bad_request`, `upstream`, `timeout`, `network`, `bad_response`. `message` là tiếng Việt, hiện được cho chủ, không có token hay thân lỗi của treg.

Module nên:

- Kiểm `available()` trước, và hiện `reason` trên màn của mình thay vì báo lỗi.
- Gặp `cap_day`, `cap_month`: dừng cả lượt quét, nêu một mục Cần bạn ("Treg chạm trần chi hôm nay"). Đừng thử endpoint khác.
- Gặp `balance`, `auth`: dừng, nêu mục Cần bạn trỏ về `/connections?service=treg`.
- Ghim id endpoint đã chọn vào cài đặt của module. Đừng `search` mỗi lần quét; danh mục đổi và kết quả tìm không cố định.
- Không đặt endpoint id hay tham số theo lời agent. Code chọn, agent không chọn.

## Cách nối sau này

### Dream: một `ChannelSource` nữa

Khung ở mục 5.7.3 của bản kế hoạch không đổi. Nhánh `dream` thêm một file, ví dụ `modules/_lib/collect/treg-source.ts` (hoặc trong `modules/dream/server/`):

```ts
export function tregChannelSource(ctx: ModuleContext, endpoints: Partial<Record<ChannelPlatform, string>>): ChannelSource {
  return {
    id: 'treg',
    supports: (p) => !!endpoints[p] && ctx.integrations.treg().available().ok,
    async listRecent(channel, limit, signal) {
      const res = await ctx.integrations.treg().call(endpoints[channel.platform]!, {
        body: { handle: channel.handle, url: channel.url, limit }, // đúng tên tham số theo treg.endpoint(id).input
        purpose: `dream: ${channel.platform} ${channel.handle}`,
        signal,
      });
      return toRawItems(channel, res.data); // hàm ánh xạ riêng cho từng endpoint, có test với câu trả lời mẫu
    },
  };
}
```

- `endpoints` là cài đặt của module `dream`: chủ (hoặc màn cài đặt, dùng `treg.search`) chọn một id cho mỗi nền tảng. Gợi ý id routed như `treg.tiktok.user.profile` cho hồ sơ; danh sách video thì tìm bằng `search('tiktok user posts')`, `search('youtube channel videos')`.
- Thứ tự nguồn: RSS cho YouTube (miễn phí) trước, Treg sau, Apify cuối. Dream tự chọn nguồn đầu tiên `supports()` được.
- `dream_runs.cost_usd` cộng `res.costUsd` của các lượt. Trần chi riêng của Dream (mục 5.7.9) vẫn giữ; trần Treg là lớp ngoài cùng.
- Đúng như SUA-SAU-PHAN-BIEN (T16–T18): giữ chỗ ngân sách trước khi chạy đã có sẵn trong Treg (bước 4, 5 ở trên), không cần đối soát lượt dở như Apify.

### Social (marketing): số liệu công khai của kênh đối thủ hoặc của kênh không qua Composio

Composio chỉ đọc được kênh của chính shop. Treg đọc được số công khai của mọi kênh YouTube, TikTok, Instagram. Nhánh `social` thêm một bộ đọc chạy theo `ctx.schedule.every`, gọi `ctx.integrations.treg().call(id, …)` cho từng kênh theo dõi và ghi vào bảng số liệu của nó (`social_account_daily`, `social_video_stats`). Ghi rõ trên màn: số liệu này từ Treg, là số công khai, có tốn tiền.

### Ads: thư viện quảng cáo Meta và số liệu quảng cáo

- Thư viện quảng cáo Meta (quảng cáo của đối thủ): chỉ đọc, hợp với Treg. Nhánh `ads` gọi từ một đường đọc của module hoặc một việc theo lịch, lưu kết quả vào bảng của nó.
- Đọc số liệu tài khoản quảng cáo của chính shop: tiếp tục qua Graph API/Composio như hiện tại.
- **Ghi lên Meta (tạm dừng, đổi ngân sách) không đi qua Treg.** Treg có công cụ quản lý chiến dịch, nhưng rào cứng của mục 5.5.2 (chủ bấm từng lần, đọc lại trước khi ghi, trần 20%) nằm ở đường áp dụng của `ads`. Muốn dùng Treg để ghi thì phải đi qua đúng đường đó, và phải được chủ dự án duyệt riêng.

## Còn lại

- Bảng `integration_treg_calls` đang tạo lúc dùng lần đầu (`CREATE TABLE IF NOT EXISTS`) để không chiếm số migration lõi khi các nhánh khác cũng đang thêm. Khi ghép, có thể chuyển câu lệnh sang một migration lõi; câu lệnh chạy lại được.
- Chưa có màn đối soát với `GET /orgs/{id}/usage/by-tag` của treg (cần token quản trị).
- MCP của treg (`https://treg.to/mcp/`) không dùng: agent không được chạm Treg.
