# Treg: nguồn dữ liệu trả theo lượt cho module

> 27/11/2026. Trả lời Q8 của [OPEN-AGENTICOS-PLAN.md](OPEN-AGENTICOS-PLAN.md). Mã: `src/integrations/treg/`. Test: `client.test.ts`, `service.test.ts` cùng thư mục, `src/modules/context.test.ts`, `src/api/integrations.test.ts`, `web/src/pages/connections/connections.test.tsx`. Nối vào module: `modules/_lib/collect/treg.ts`, `treg-source.ts` (test `treg.test.ts`, bản giả `treg-fake.ts`), `modules/dream/server/scan-treg.test.ts`, `modules/social/server/treg-source.ts` (test `treg.test.ts`).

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

**Đã nối:** `dream` (nguồn đọc kênh, chủ chọn theo nền tảng), `experts` (X luôn qua Treg, Reddit khi chủ chọn) và `social` (số công khai của kênh đã nối, chủ chọn theo nền tảng), xem mục "Module đang dùng Treg". Mặc định vẫn là Apify (Dream) và Composio (Social): Treg chỉ chạy khi chủ chọn. `ads` chưa nối.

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

## Module đang dùng Treg

### Lớp chung: `modules/_lib/collect/treg.ts`

`callTregBudgeted(treg, endpointId, { db, module, purpose, budgetUsd, body })` bọc mỗi lượt gọi trong `runWithBudget` của sổ chi chung (`collect_spend`, cùng bảng với Apify của Radar và Dream):

1. `treg.available()` không ok (chưa kết nối, module chưa có trong ô "Module được dùng Treg"): ném `TregUnavailableError`, không giữ tiền, không gửi gì.
2. Giữ chỗ `TREG_RESERVE_USD` = 0,01 USD trong ngân sách Treg tháng của module (`provider: 'treg'`). Vượt ngân sách: `BudgetError`, không gửi gì.
3. Gọi `treg.call` với `maxCostUsd` = số đã giữ, nên `X-Treg-Route-Max-Cost` không lớn hơn số giữ chỗ. Trần ngày, tháng, mỗi lượt của chủ (lớp lõi ở trên) kiểm tiếp.
4. Có trả lời: `onStarted(X-Treg-Call-Id)`, `onFinished({ costUsd: X-Treg-Cost-Micro / 1e6 })`. Không có header chi phí = khoá riêng của team, 0.
5. Lỗi: nhà cung cấp vẫn tính tiền (lỗi 4xx có `X-Treg-Cost-Micro`) thì chốt bằng số đó; hết giờ, mất mạng thì chốt bằng số giữ chỗ (`lost`); mọi lượt bị từ chối khác (402, 401, 403, 429, 5xx, các trần của lõi) là `atStart`, chốt 0. Ném `TregCallError`; `stop = true` với `not_connected`, `not_allowed`, `cap_day`, `cap_month`, `cap_call`, `balance`, `auth`, `org_required`: module dừng mọi lượt Treg còn lại trong lượt chạy.

Như vậy có hai lớp trần, cả hai kiểm trước khi gửi: trần Treg của chủ (cả app) và ngân sách Treg tháng của từng module.

### Endpoint đã ghim

Chọn từ danh mục công khai ngày 27/11/2026 (`GET https://treg.to/catalog/search?q=…`, `GET https://treg.to/catalog/endpoints/<id>`, không cần token). Tiêu chí: một nhà cung cấp cố định (câu trả lời cùng một dạng; các công cụ routed `treg.*` trả "provider-native" nên dạng đổi theo nhà cung cấp), giá chắc (`varies: false`), tìm theo handle hay link, có đủ số cần dùng. Bộ ánh xạ có test với chính `example_response` của danh mục.

| Module | Nền tảng | Endpoint | Tham số | Giá danh mục | Dùng |
|---|---|---|---|---|---|
| dream | TikTok | `crawl4ai.tiktok.user.videos` | `{account, limit≤100}` | 0,0005 USD/lượt có kết quả | `rows[]`: post_id, url, created_at, duration_s, stats{plays, likes, comments, shares, saves} |
| dream | Instagram | `anyapi.instagram.user.reels` | `{handle}` | 0,002 USD/lượt | `output.data.reels[]`: shortcode, createdUtc, durationSeconds, views, likes, comments |
| dream | YouTube | `crawl4ai.youtube.channel.videos` | `{channel, limit≤30}` | 0,0009 USD/lượt có kết quả | `rows[]`: video_id, url, title, published ("10 days ago"), views |
| social | YouTube | `crawl4ai.youtube.channel.profile` | `{channel}` | 0,0009 | subscribers, videos, views, title, avatar |
| social | YouTube | `crawl4ai.youtube.channel.videos` | `{channel, limit≤30}` | 0,0009 | như trên |
| social | Instagram | `crawl4ai.instagram.user.profile` | `{username}` | 0,00084 | followers, posts, full_name, profile_pic_url |
| social | Instagram | `crawl4ai.instagram.user.posts` | `{username, limit≤12}` | 0,0009 | code, url, caption, kind, likes, comments, taken_at |

| experts | X | `crawl4ai.x.user.posts` | `{username, limit≤100}` (gửi 20) | 0,00045 USD/lượt có kết quả, không có bài thì miễn phí | `rows[]`: id, created, text, likes, retweets, replies, quotes, is_retweet |
| experts | Reddit (khi chủ chọn Treg) | `crawl4ai.reddit.user.posts` | `{user, kind:'posts', sort:'new', limit}` (gửi 25) | 0,0009 USD/lượt có kết quả | `rows[]`: id, kind, title, text, subreddit, score, comments, created, url |

Experts chọn ngày 29/11/2026 theo cùng tiêu chí; bộ ánh xạ có test với `example_response` của danh mục (`modules/experts/server/sources.test.ts`). Endpoint ghim ở `modules/experts/server/sources.ts`.

Không chọn: `crawl4ai.instagram.user.reels` (không có giờ đăng, Dream cần để chia nhóm tuổi video); `crawl4ai.facebook.user.posts` (bài không có lượt xem video, nên Facebook ở Dream vẫn chỉ Apify); `treg.*` routed (dạng trả lời không cố định). YouTube qua Treg chỉ có ngày đăng tương đối: ngày đó được tính gần đúng và không ghi đè ngày đã lưu (`postedApprox`, `publishedApprox`).

**Chưa thử với token thật.** Giá và dạng trả lời lấy từ danh mục; khi chủ có token, chạy một lượt "Thử kênh này" (Dream) hoặc "Lấy số liệu mới" (Social) cho mỗi nền tảng để xác nhận.

### Dream 100: `ChannelSource` thứ ba

`modules/_lib/collect/treg-source.ts` (`createTregSource`) là một `ChannelSource` (`id: 'treg'`, `paid: true`). `sourcesFor()` đặt nó đầu danh sách nhưng `supports(p)` chỉ đúng với nền tảng chủ đã chọn Treg, nên thứ tự thật là: Treg (nền tảng đã chọn) → RSS (YouTube) → Apify → "chưa có nguồn".

- Chọn ở khung Lịch quét: TikTok, Instagram: Apify hoặc Treg; YouTube: RSS hoặc Treg (cài đặt `source_tiktok`, `source_instagram`, `source_youtube`). Ngân sách `treg_budget_usd` (0 = không dùng Treg, kênh đó được bỏ qua và ghi lý do).
- Dream chưa được dùng Treg: `GET /api/m/dream/scan` trả `treg.reason` và `treg.link` (`/connections?service=treg`), khung Lịch quét hiện lời nhắc kèm link; lượt quét để kênh chờ (`SourceUnavailableError`, không tính là lỗi kênh) và nêu mục Cần bạn `dream:treg`. Không bao giờ chuyển sang Apify.
- Hết ngân sách (Apify hoặc Treg) hay Treg từ chối cả lượt: chỉ nguồn đó dừng trong lượt quét, nguồn khác chạy tiếp. `dream_runs.status` = `budget` hoặc `partial`.
- `dream_runs.cost_usd` cộng phần đã tính của mọi lượt trả phí.

### Social: `SocialSource` thứ hai

`modules/social/server/treg-source.ts` (`createTregSocialSource`). `pickSource(account, { choice, treg })` trả Treg khi chủ đặt `source_youtube` hay `source_instagram` = `treg`, còn lại Composio.

- Nối kênh vẫn qua Composio (`link()` luôn dùng Composio): Treg được hỏi theo channel id (YouTube) hay username (Instagram) có sẵn từ lúc nối.
- Mỗi lần đọc một kênh là hai lượt gọi (số kênh + bài mới), tối đa mỗi `treg_every_min` phút (mặc định 60), nút "Lấy số liệu mới" đọc ngay. Ngân sách `treg_budget_usd` của module.
- Kênh đọc qua Treg vẫn chạy khi kết nối Composio hết hạn hay chưa có khoá Composio.
- YouTube không bao giờ có reach, ER. Instagram qua Treg không có reach nên ER là "không biết".
- Social chưa được dùng Treg hay chưa có ngân sách: `channelStatus().source.problem` + `link`, trang kênh hiện lời nhắc kèm link, mục Cần bạn `social:treg`, không chuyển sang Composio.

## Cách nối sau này

### Ads: thư viện quảng cáo Meta và số liệu quảng cáo

- Thư viện quảng cáo Meta (quảng cáo của đối thủ): chỉ đọc, hợp với Treg. Nhánh `ads` gọi từ một đường đọc của module hoặc một việc theo lịch, lưu kết quả vào bảng của nó.
- Đọc số liệu tài khoản quảng cáo của chính shop: tiếp tục qua Graph API/Composio như hiện tại.
- **Ghi lên Meta (tạm dừng, đổi ngân sách) không đi qua Treg.** Treg có công cụ quản lý chiến dịch, nhưng rào cứng của mục 5.5.2 (chủ bấm từng lần, đọc lại trước khi ghi, trần 20%) nằm ở đường áp dụng của `ads`. Muốn dùng Treg để ghi thì phải đi qua đúng đường đó, và phải được chủ dự án duyệt riêng.

## Còn lại

- Bảng `integration_treg_calls` đang tạo lúc dùng lần đầu (`CREATE TABLE IF NOT EXISTS`) để không chiếm số migration lõi khi các nhánh khác cũng đang thêm. Khi ghép, có thể chuyển câu lệnh sang một migration lõi; câu lệnh chạy lại được.
- Chưa có màn đối soát với `GET /orgs/{id}/usage/by-tag` của treg (cần token quản trị).
- MCP của treg (`https://treg.to/mcp/`) không dùng: agent không được chạm Treg.
