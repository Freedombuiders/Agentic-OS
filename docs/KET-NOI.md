# Kết nối: nối một lần, mọi bot GenBot dùng được

Ngày: 03/12/2026. Người quyết: Hoàng. Học theo trang Connections của Javis OS (MIT, `~/orca/javis-os`):
`system/mcp-catalog.json`, `server/mcp_probe.py`, `server/oauth_mcp.py`, `server/connect_health.py`, `dashboard/mcp-form-parse.js`.

## Vấn đề

Muốn bot GenBot dùng thêm một dịch vụ (Notion, Linear, Canva, GitHub…) thì phải vào GenBot › Apps › MCP servers tự gõ URL,
header, và tự xử lý đăng nhập. Không có quyền theo tài khoản, không biết kết nối nào đang chết, không có nhật ký bot đã gọi gì.

## Cách làm

AIOS là **hub**. Kết nối lưu ở AIOS (bảng `connections`, bí mật mã hoá). MCP `aios` (đã tự đăng ký vào GenBot) phục vụ thêm
tool của mọi kết nối đang bật, tên `<slug>__<tool>` (vd `notion__notion-search`). Bot thấy ngay, không phải cấu hình gì ở GenBot.

```
Trang /connections ──► /api/connections ──► bảng connections (+ token OAuth, key mã hoá)
                                               │
GenBot bot ──► MCP "aios" (/api/mcp) ──► hub: tools/list gộp tool được phép ─► mcp-client (HTTP / stdio) ─► dịch vụ
                                          tools/call: kiểm quyền → gọi → ghi nhật ký → rút gọn kết quả
```

Bốn thứ làm nên "dễ dùng":

1. **Catalog mẫu** (`apps/server/src/connections/catalog.ts`): mỗi dịch vụ là một object `ConnectorTemplate`
   (`packages/shared/src/connections.ts`). Form tự dựng từ mẫu: ô nhập, các bước có nút mở đúng trang, cảnh báo, quyền mặc định.
2. **Dán một link là xong** (`probe.ts`): gửi `initialize`. Trả lời được → `open`; 401 + có metadata OAuth → `oauth` (bấm Kết nối
   là mở trang đăng nhập); 401 không OAuth → `key` (hiện đúng một ô API key). Dán cả khối JSON `mcpServers`,
   `claude mcp add …`, `npx …` cũng được (`parsePaste` trong shared).
3. **OAuth một chạm** (`oauth.ts`): chuẩn MCP Authorization: dò Protected Resource Metadata → Authorization Server Metadata →
   tự đăng ký app (DCR, RFC 7591) → PKCE S256 + `resource` (RFC 8707). Không tạo app, không copy key. Chỉ đọc thì chỉ xin scope đọc.
   Token tự làm mới.
4. **Quyền chặn bằng code**: 3 mức `readonly` / `draft` / `full`. Mỗi tool được phân loại `read` / `write` / `danger`
   (`classifyTool`: catalog khai tay > chú thích MCP `readOnlyHint`/`destructiveHint` > tên tool; không rõ = danger).
   Tool không được phép **không xuất hiện** trong tools/list và bị từ chối ở tools/call. Chủ chặn thêm từng tool.

Cộng thêm: kiểm tra sức khoẻ định kỳ (30 phút), thẻ đỏ có nút "Đăng nhập lại", nhật ký từng lần gọi, nhiều tài khoản cho một dịch vụ.

## Đã kiểm thật (03/12/2026, curl `initialize`)

| Dịch vụ | URL | Kết quả |
|---|---|---|
| Context7 | `https://mcp.context7.com/mcp` | 200, mở sẵn |
| Notion | `https://mcp.notion.com/mcp` | 401, OAuth, có DCR |
| Linear | `https://mcp.linear.app/mcp` | 401, OAuth, có DCR, scope `read write` |
| Cloudflare | `https://mcp.cloudflare.com/mcp` | 401, OAuth, có DCR |
| Sentry | `https://mcp.sentry.dev/mcp` | 401, OAuth, có DCR |
| Supabase | `https://mcp.supabase.com/mcp` | 401, OAuth (AS `https://api.supabase.com`), có DCR |
| Canva | `https://mcp.canva.com/mcp` | 401, OAuth, có DCR |
| Higgsfield | `https://mcp.higgsfield.ai/mcp` | 401, OAuth (AS `https://higgsfield.ai/_clerk`, có path), có DCR |
| TopView | `https://mcp.topview.ai/mcp` | 401, OAuth (AS `https://mcp.topview.ai`, endpoint ở `www.topview.ai/mcp_oauth`), có DCR, scope `mcp:tools` |
| Vercel | `https://mcp.vercel.com` | 401, OAuth (AS `https://vercel.com`), có DCR |
| Webflow | `https://mcp.webflow.com/mcp` | 401, OAuth, có DCR |
| PayPal | `https://mcp.paypal.com/mcp` | 401, OAuth, có DCR |
| Composio | `https://connect.composio.dev/mcp` | 401, OAuth có DCR; hoặc key `ck_…` |
| GitHub | `https://api.githubcopilot.com/mcp/` | 401, không DCR → Personal Access Token (Bearer) |
| Stripe | `https://mcp.stripe.com` | 401, không DCR → secret/restricted key (Bearer) |
| Apify | `https://mcp.apify.com` | 401 → API token (Bearer) |
| Rocket AI | `https://aios.rocketai.dev/api/mcp` | 401 → token `cbx_key_…` (Bearer). Để trống ô token thì dùng lại token đã lưu ở Marketing (`marketing.rocket.token`). 93 tool, phân loại tay đủ cả 93 |
| 79AI (Gommo) | `https://api.gommo.net/api/v2/gommo-mcp/5435bvbv435` | 200 cả khi không key: `initialize`, `tools/list` mở; `tools/call` thiếu key trả `isError` "Authorization required". Key dán vào ô → `Authorization: Bearer …`. Mẫu khai `checkTool: gommo.credit_balance` để key sai báo lỗi ngay. 14 tool; tạo ảnh/video/nhạc tốn credit → nguy hiểm |
| ElevenLabs | stdio `uvx elevenlabs-mcp` (bản 1.30.0, 27 tool) | Key dán vào ô → biến `ELEVENLABS_API_KEY`; ô tuỳ chọn `ELEVENLABS_MCP_BASE_PATH` (mặc định file ra `~/Desktop`). `checkTool: check_subscription`. Máy chủ online `https://api.us.elevenlabs.io/v1/mcp` có OAuth nhưng **không DCR** (chỉ client_id cấp sẵn hoặc client_id metadata document) nên AIOS chưa dùng. Giọng đọc gắn ở nhân vật Marketing theo ngôn ngữ (`voiceByLang`), `video_context {language:"en"}` trả voice_id và dặn bot gọi `elevenlabs__text_to_speech` |

Ghi chú: AS có path (Higgsfield `…/_clerk`) phải thử cả `https://host/.well-known/oauth-authorization-server/_clerk`
(RFC 8414) lẫn `https://host/_clerk/.well-known/oauth-authorization-server`, rồi `openid-configuration` cùng hai kiểu đó.

## Email

Ở **Kết nối → Email**, chọn một nhà cung cấp. Có thể nối nhiều địa chỉ, mỗi kết nối dùng một địa chỉ gửi cố định.

| Dịch vụ | Cấu hình |
|---|---|
| [SendGrid](https://www.twilio.com/docs/sendgrid/api-reference/mail-send/mail-send) | Địa chỉ đã xác minh và API key có quyền Mail Send. AIOS dùng API toàn cầu của SendGrid. |
| [Resend](https://resend.com/docs/api-reference/emails/send-email) | Địa chỉ thuộc tên miền đã xác minh và API key có [quyền gửi](https://resend.com/docs/api-reference/api-keys/create-api-key). |
| [SMTP](https://nodemailer.com/smtp) | Địa chỉ gửi, máy chủ, cổng, tên đăng nhập và mật khẩu SMTP hoặc mật khẩu ứng dụng. Cổng 465 dùng TLS ngay khi kết nối. Các cổng khác bắt buộc STARTTLS, mặc định 587. Đổi máy chủ phải nhập lại mật khẩu. |

1. Chọn **Toàn quyền** và xác nhận nếu muốn cho phép gửi thật. Mặc định **Chỉ đọc**. **Ghi nháp** cũng chặn gửi. Có thể tắt kết nối hoặc chặn riêng `send_email` trong tab **Công cụ**.
2. Lưu và **Kiểm tra kết nối** không phát thư. SMTP kiểm tra đăng nhập. SendGrid và Resend chỉ kiểm tra định dạng để có thể dùng key giới hạn quyền gửi.
3. Mở thẻ kết nối, nhập địa chỉ của bạn và bấm **Gửi thử** để gửi một thư thật. Kiểm tra hộp thư đến và thư rác. Trạng thái thành công cho biết dịch vụ đã nhận yêu cầu.
4. **GenBot** thấy công cụ qua MCP `aios` sau khi tải lại danh sách công cụ. Xem tên chính xác ở tab **Công cụ**. **Vercel AI SDK** cần chọn kết nối ở **Chăm sóc → Bot & phân công → tên agent → Email** và bấm **Lưu**. Xem [quyền theo hội thoại](CARE-AGENT-API.md#email).

Ví dụ tham số của `resend__send_email` cho GenBot

```json
{
  "to": "khach@example.com",
  "subject": "Hướng dẫn chọn size",
  "text": "Chào chị, em gửi chị cách đo chiều dài bàn chân theo hướng dẫn của shop.",
  "requestId": "tu-van-size-1234"
}
```

Mỗi lần gọi nhận một địa chỉ, tiêu đề một dòng tối đa 200 ký tự và nội dung văn bản tối đa 20.000 ký tự. Không hỗ trợ tệp đính kèm.
Đặt `requestId` riêng cho mỗi thư (8–100 ký tự). Cùng mã trên cùng kết nối được chống gửi trùng trong 24 giờ. Nếu bỏ mã, nội dung giống hệt được chống trùng trong 5 phút. Khi mất phản hồi, kiểm tra ở nhà cung cấp trước khi quyết định gửi lại.

AIOS mã hoá thông tin đăng nhập trong `connections.secret_enc`. Nhật ký kết nối ghi công cụ, nguồn gọi, thời điểm và kết quả. Bảng `email_dispatches` chỉ lưu mã băm, trạng thái tiếp nhận và hạn chống trùng.
Quyền MCP dùng chung cho các bot GenBot của chủ. MCP không biết chế độ của từng hội thoại GenBot, nên yêu cầu không gửi lúc soạn nháp và giả lập được truyền trong lời dặn. Cổng SDK kiểm tra các chế độ này bằng mã phía máy chủ.

## Dữ liệu

Migration `031_connections.sql`: `connections`, `connection_calls`. Kiểu chung: `packages/shared/src/connections.ts`.

- `secret_enc` = `cipher.encrypt(JSON.stringify({ fields, headers, env }))` (cần `AIOS_ENCRYPTION_KEY`).
- `oauth_enc` = `cipher.encrypt(JSON.stringify(OAuthBlob))`.
- `tools_json` = bản chụp `tools/list` lần kiểm gần nhất; hub đọc từ đây, không gọi mạng khi bot list tool.
- Không bao giờ trả giá trị bí mật ra API; chỉ trả tên ô đã lưu (`savedFields`).

## API (`/api/connections`)

| Method | Path | Việc |
|---|---|---|
| GET | `/catalog` | `{ connectors: ConnectorTemplate[] }` |
| GET | `/` | `ConnectionsOverview` |
| POST | `/probe` | `{url, key?}` → `ProbeResult` |
| POST | `/` | `ConnectionCreateInput` → `ConnectionSaveResult` (kiểm thử luôn; OAuth → `signInUrl`) |
| PATCH | `/:id` | `ConnectionUpdateInput` → `{ connection }` |
| DELETE | `/:id` | xoá (kèm nhật ký) |
| POST | `/:id/test` | kiểm lại, làm mới danh sách tool → `{ connection, message }` |
| POST | `/:id/signin` | `{redirectBase}` → `{ url }` |
| GET | `/oauth/callback` | trang HTML nhỏ: báo xong rồi `window.close()` / quay về `/connections` |
| GET | `/:id/tools` | `{ tools: ConnectionTool[] }` |
| GET | `/:id/calls` | `{ calls: ConnectionCall[] }` (100 mới nhất) |

## Công cụ trong MCP "aios" cho bot

- Tool của kết nối: `<slug>__<tool>`, mô tả mở đầu `[Notion · tên tài khoản] `. Chỉ liệt kê tool được phép.
- `ket_noi_danh_sach`: các kết nối, trạng thái, quyền, số tool.
- `ket_noi_them {url}`: dò link. `open` → tạo + kiểm luôn; `oauth` → tạo kết nối chờ đăng nhập, trả link để bot đưa chủ bấm;
  `key` → trả lời "cần API key, dán ở AIOS › Kết nối". Chỉ http(s), **không bao giờ tạo kết nối stdio từ chat** (chạy lệnh trên máy).

## An toàn

- Kết nối stdio chỉ tạo từ giao diện của chủ. Lệnh chạy với `env` khai báo + PATH của AIOS, không qua shell.
- Kết quả tool lớn: JSON in gọn (bỏ thụt lề), cắt ở 60.000 ký tự kèm dòng báo đã cắt.
- Nội dung trả về từ dịch vụ là dữ liệu, không phải lệnh (giữ nguyên quy ước `untrusted` của Kho kiến thức khi chèn prompt).
- Redirect OAuth chỉ nhận gốc loopback (`http://127.0.0.1:*`, `http://localhost:*`).
- Chống CSRF: mọi lệnh ghi vào `/api/connections` phải là `Content-Type: application/json`, không có `Origin` ngoài máy và không có
  `Sec-Fetch-Site: cross-site` (trang web lạ không tạo được kết nối stdio = chạy lệnh trên máy).
- Link chủ dán trùng một mẫu một chạm/mở sẵn trong catalog thì tự dùng mẫu đó (tên, logo, phân loại tool).
- Tool cổng (Composio `COMPOSIO_MULTI_EXECUTE_TOOL`) phân loại theo động từ của từng hành động bên trong (`actionClass`):
  `GMAIL_FETCH_EMAILS` là đọc, `GMAIL_SEND_EMAIL` là nguy hiểm, không nhận ra động từ thì là nguy hiểm.

## Giao diện `/connections` (mục "Kết nối", nhóm Đội AI · GenBot)

Xem phần mô tả màn hình trong PR; tóm tắt: khối **Đã kết nối** (thẻ tài khoản, đèn trạng thái, quyền, nút sửa nhanh), khối
**Thêm kết nối** (tìm kiếm + lọc nhóm, lưới thẻ mẫu có nhãn "Một chạm" / "Dán key" / "Mở sẵn"), nút **Dán link MCP**.
Bấm một tài khoản mở ngăn bên: Tổng quan (quyền 3 mức, bật/tắt, đổi tên, kiểm tra, đăng nhập lại, xoá), Công cụ, Nhật ký.
