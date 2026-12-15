# Cổng agent cho hộp thư Chăm sóc

Cho một agent bên ngoài AIOS (Vercel AI SDK, Transbot, n8n, script riêng…) đọc hội thoại và tự trả lời khách trên mọi kênh
của hộp thư Chăm sóc: page Pancake (Facebook, Instagram, Zalo OA, TikTok…) và nick Zalo. Mã: `apps/server/src/care/agent-gateway.ts`.

## Kiến trúc

Mỗi page/nick chọn ai trả lời chat 1-1 (Chăm sóc › Bot & phân công › "Ai trả lời chat cá nhân"):

- **GenBot** (mặc định): bot GenBot của nick trả lời như cũ.
- **Agent ngoài**: AIOS báo webhook cho agent (Vercel AI SDK…), agent trả lời qua REST. GenBot đứng yên. Ca khó chuyển
  GenBot theo hai cách: agent gọi `POST /threads/:id/escalate`, hoặc tin khách chứa từ khoá leo thang của page. Ca đã chuyển
  ở với bot "nhận ca khó" của page trong 24 giờ (`handledBy: "genbot"`), rồi về lại agent.

Bộ lọc chung vẫn áp cho cả hai: giờ nghỉ, bot tắt, đang chờ người thật, người thật vừa trả lời, lời đáp ngắn, khách xin ngừng
nhắn, từ khoá "cần người". Mã: `care/bot.ts` (định tuyến trong `runBotTurn`), `care/agents.ts`, `care/agent-notify.ts`.

Giao thức:

| Chiều | Giao thức |
|---|---|
| AIOS → agent | Webhook HTTPS POST JSON, ký HMAC-SHA256 bằng khoá agent |
| Agent → AIOS | REST JSON `/api/hooks/agent/*`, `Authorization: Bearer <khoá agent>` |
| Agent → dữ liệu | MCP Streamable HTTP (JSON-RPC 2.0) `POST /api/hooks/agent/mcp`, cùng khoá |
| AIOS → GenBot | HTTP bot-api của GenBot (như cũ). GenBot đọc POS qua MCP `aios` (`/api/mcp`) với cùng các công cụ |

## Bật

1. Chăm sóc › Bot & phân công › **Agent ngoài** › Thêm agent: tên + webhook. Khoá hiện **một lần**: dán vào agent làm
   `AIOS_AGENT_KEY`. Đổi khoá: nút "Đổi khoá" (khoá cũ hết hiệu lực ngay).
2. Ở thẻ của page: "Ai trả lời chat cá nhân" → Agent ngoài, chọn agent, bot GenBot nhận ca khó, từ khoá leo thang, cửa hàng POS.
3. Agent chỉ thấy hội thoại của page giao cho nó (hội thoại page khác trả 404).

Khoá cũ trong `.env` vẫn chạy, là "agent mặc định": thấy mọi hội thoại, nhận việc của page chọn Agent ngoài mà để
"Agent mặc định (.env)".

```bash
AIOS_AGENT_API_KEY=<chuỗi ngẫu nhiên ≥ 16 ký tự>
AIOS_AGENT_WEBHOOK_URL=https://agent.example.com/aios
```

Từ bản này AIOS **không** còn báo agent `.env` mọi tin 1-1: chỉ báo tin của page chọn engine Agent ngoài.

## Email

Sau khi [nối dịch vụ email](KET-NOI.md#email) và cấp **Toàn quyền**, quản trị vào **Bot & phân công → tên agent → Email** để chọn địa chỉ gửi. Mỗi agent mặc định tắt email. Chọn **Không gửi email** để gỡ. Xoá kết nối cũng tự gỡ khỏi agent.

Agent Vercel AI SDK có công cụ kết thúc lượt `gui_email` khi khách cung cấp đúng một địa chỉ trong các tin đang chờ trả lời của chat riêng, tối đa 30 tin gần nhất. Chỉ dùng khi khách yêu cầu nhận email. Agent soạn tiêu đề và nội dung. AIOS quyết định địa chỉ gửi và nhận. Ví dụ lời dặn cho agent

> Khi khách yêu cầu nhận bảng size qua email, tra thông tin của shop. Nếu có địa chỉ và đủ thông tin, dùng gui_email. Nếu chưa có địa chỉ, hỏi khách. Không gửi thông tin nội bộ.

- `PATCH /api/care-agents/agents/:id` nhận `emailConnectionId` là ID kết nối email hoặc `null` để gỡ. Chỉ quản trị được sửa.
- `GET /api/hooks/agent/threads/:id` trả thêm `email` bằng `null` hoặc `{ connectionId, messageId, to }`.
- `POST /api/hooks/agent/threads/:id/email` dùng Bearer của agent, gửi đúng ba trường trên kèm `subject` và `text`. Kết quả `{ ok: true, duplicate: boolean }`. Gọi lại cùng yêu cầu cho tin khách đó trong 24 giờ không phát thêm thư.

Máy chủ kiểm tra lại phân công page, quyền gửi của kết nối, trạng thái tài khoản, tin mới nhất và địa chỉ nhận. Tắt gửi, chỉ đọc, nháp, chuyển ca, khách từ chối nhận tin hoặc có tin mới đều chặn yêu cầu cũ. Giả lập không có công cụ gửi email. Agent chỉ báo khách trong chat sau khi dịch vụ tiếp nhận thư.

## Pancake POS và MCP chăm sóc

Chăm sóc › Tài khoản: lưu **token tài khoản Pancake** (mã hoá trong AIOS, thay `PANCAKE_USER_ACCESS_TOKEN` trong `.env`),
rồi **Cửa hàng Pancake POS** › Tải danh sách › chọn shop (hoặc nhập mã shop + API key riêng của shop). Nối shop với page ở
**Bot & phân công → Chi tiết agent → Cài đặt → Quyền POS** hoặc **Phân công → Cửa hàng POS** với GenBot. Quyền mặc định `products` chỉ cho tra sản phẩm, giá và tồn qua
`pos_products` và `GET /api/hooks/agent/products`. Quyền `extended` cho đọc thêm khách, đơn và thanh toán theo hội thoại.
Máy chủ kiểm tra quyền theo page trước mỗi lần tra. Chọn **Không nối** để gỡ quyền POS của page. Mã: `pos/client.ts`, `pos/service.ts`, `care/care-tools.ts`.

Công cụ MCP (agent: `/api/hooks/agent/mcp`; GenBot: MCP `aios`):

| Công cụ | Việc |
|---|---|
| `care_thread {conversationId, limit?}` | Đọc hội thoại |
| `pos_customer {conversationId}` | Hồ sơ khách POS: tên, SĐT, số đơn, tổng đã mua |
| `pos_orders {conversationId, limit?}` | Đơn gần nhất: mã, trạng thái, tiền, sản phẩm, người nhận, mã vận đơn |
| `pos_order {conversationId, orderId}` | Chi tiết một đơn, chỉ khi đơn thuộc khách của hội thoại |
| `pos_products {conversationId, q, limit?}` | Tìm sản phẩm: giá, thuộc tính, tồn kho, ảnh |

- Công cụ nhận `conversationId`, không nhận số điện thoại: AIOS tự tìm khách của hội thoại. Khách không nhờ bot đọc đơn của
  người khác được.
- Khách được nối qua **số điện thoại**: số lưu ở hội thoại, không có thì số khách đã gõ trong tin (`0912.345.678`, `+84…`).
  Chưa có số thì `found: false` kèm lý do (nên hỏi khách SĐT). POS không lọc được đơn theo id hội thoại hay psid (đã thử).
- Chỉ đọc. Lên đơn, huỷ đơn chưa có: làm trong POS.
- Trạng thái đơn đổi từ mã số theo tài liệu POS. Mã lạ hiện "Mã N".
- Page dùng GenBot và có cửa hàng POS: lời giao việc cho GenBot kèm mã hội thoại để bot gọi đúng công cụ.

Vercel AI SDK nối MCP:

```ts
import { experimental_createMCPClient as createMCPClient } from 'ai';
const mcp = await createMCPClient({ transport: { type: 'http', url: `${AIOS}/api/hooks/agent/mcp`, headers: { Authorization: `Bearer ${KEY}` } } });
const tools = { ...(await mcp.tools()), reply, setTags, handoff };
```

## Webhook ra: AIOS báo tin khách mới

Khách nhắn tin 1-1 mới (gom 1,5 giây mỗi hội thoại) → AIOS `POST AIOS_AGENT_WEBHOOK_URL`:

```http
POST /aios HTTP/1.1
content-type: application/json
x-aios-event: message.created
x-aios-signature: sha256=<hex HMAC-SHA256 của thân request, khoá = khoá của agent>

{ "event": "message.created", "id": "<uuid>", "at": "2026-12-14T08:00:00.000Z", "agentId": "ag_…", "conversation": { …như GET /threads/:id, 10 tin cuối… } }
```

Kiểm chữ ký trên thân thô (chưa parse) rồi mới tin nội dung. Trả 2xx nhanh, xử lý nền. Lỗi thì AIOS thử lại 1 lần. Tin
lỡ (agent tắt) thì quét bù bằng `GET /threads?status=reply`.

## REST: `/api/hooks/agent/*`

Mọi lệnh cần header `Authorization: Bearer <khoá agent>`.

| Lệnh | Việc |
|---|---|
| `GET /threads?status=reply\|waiting\|done&account=&tag=&limit=50` | Hội thoại 1-1, mới nhất trước (mỗi cái kèm 1 tin cuối) |
| `GET /threads/:id?limit=30` | Một hội thoại + N tin cuối (cũ → mới) |
| `POST /threads/:id/messages` `{ "text", "requestId" }` | Gửi tin chữ qua kênh gốc. Cùng `requestId` gửi lại không gửi trùng (`duplicate: true`) |
| `PATCH /threads/:id` `{ "status"?, "needsHuman"?, "note"? }` | Đóng hội thoại, chuyển người thật, ghi chú nội bộ |
| `PUT /threads/:id/tags` `{ "tagIds": [..] }` | Đặt lại toàn bộ thẻ (thẻ Pancake được gắn/gỡ trên Pancake trước) |
| `POST /threads/:id/drafts` `{ "text", "reason"?, "quickReplyId"? }` | Lưu nháp chờ duyệt (thay nháp đang mở). Dùng khi `builtinBot.mode` là `draft` ("Soạn nháp chờ duyệt"). Có `quickReplyId`: nháp kèm ảnh của mẫu, duyệt thì gửi chữ rồi ảnh |
| `POST /threads/:id/quick-reply` `{ "quickReplyId", "requestId", "text"? }` | Gửi nguyên một mẫu: chữ (hoặc `text` đã sửa) rồi ảnh của mẫu trong một tin. Mẫu phải thuộc page của hội thoại. Trả `{ ok, images, imageErrors }` |
| `POST /threads/:id/escalate` `{ "reason", "to"?: "genbot"\|"human" }` | Chuyển ca: GenBot trực 24 giờ và trả lời ngay tin đang chờ; `human` = Cần bạn |
| `POST /mcp` | MCP chăm sóc (xem trên) |
| `GET /tags?account=` | Thẻ của page/nick (id dùng cho `tagIds`); agent giới hạn page phải nêu `account` |
| `GET /quick-replies?account=` | Mẫu trả lời nhanh (Pancake + AIOS): `shortcut`, `topic`, `text`, `parts` (chữ + ảnh) |
| `GET /profile` | Hồ sơ agent sửa trên AIOS: `{ profile: null }` (chưa có, agent dùng bộ mặc định của mình) hoặc `{ instructions, restricted, docs: [{ id, title, body }], updatedAt }` |
| `POST /runs` | Ghi lịch sử một lượt chạy AI: `kind` (`live`/`simulate`), `conversationId?`, `action`, `outcome`, `model`, `reason`, `replyText?`, `blocked?`, `template?`, `input` (tin đã đọc), `steps` (`{ tool, input, output }`), `usage?`, `durationMs`, `error?`. Kết quả công cụ dài bị cắt còn ~4.000 ký tự. Giữ 20.000 lượt gần nhất mỗi agent |

Hội thoại trả về:

```json
{
  "id": 42, "accountId": "pk:140842149111483", "accountLabel": "Shop mẫu", "channel": "pancake", "kind": "dm",
  "customer": { "name": "Mai Anh", "phone": null },
  "status": "reply", "needsHuman": false, "note": "", "unread": 2,
  "builtinBot": { "mode": "off", "botName": null },
  "handledBy": "sdk", "escalation": null,
  "tags": [{ "id": 7, "name": "VIP", "color": "#ff7a45" }],
  "pancake": { "conversationId": "1408…_2889…", "assignees": [{ "id": "u-1", "name": "Huyền" }], "unreadOnPancake": 2,
               "lastSentBy": "POS", "hasPhone": true, "postId": null, "adIds": ["120…"] },
  "messages": [{ "id": 901, "from": "customer", "kind": "text", "text": "còn size 3 không", "media": null, "sentAt": "…" }]
}
```

`from`: `customer` (khách), `staff` (người trong app hoặc nhân viên trả lời trên Pancake), `bot` (bot/agent).

Lỗi gửi: `409 PENDING` (tin cùng requestId đang gửi, đừng gửi lại), `422` kèm `code` (`REJECTED`: Pancake/Facebook từ chối,
thường do quá 24 giờ từ tin cuối của khách; `SEND_OFF`: page đang tắt gửi; `OPTOUT`: khách xin ngừng nhắn).

## Ví dụ: agent bằng Vercel AI SDK

```ts
// agent.ts — Node 22, `npm i ai @ai-sdk/anthropic zod hono @hono/node-server`
import crypto from 'node:crypto';
import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { generateText, stepCountIs, tool } from 'ai';
import { anthropic } from '@ai-sdk/anthropic';
import { z } from 'zod';

const AIOS = 'http://127.0.0.1:4580/api/hooks/agent';
const KEY = process.env.AIOS_AGENT_API_KEY!;
const aios = (path: string, init: RequestInit = {}) =>
  fetch(`${AIOS}${path}`, { ...init, headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/json', ...init.headers } }).then((r) => r.json());

async function handle(conversationId: number) {
  const th = await aios(`/threads/${conversationId}?limit=30`);
  if (th.builtinBot.mode === 'on' || th.needsHuman) return;
  const qr = await aios(`/quick-replies?account=${encodeURIComponent(th.accountId)}`);
  const tags = await aios(`/tags?account=${encodeURIComponent(th.accountId)}`);
  await generateText({
    model: anthropic('claude-sonnet-5-5'),
    stopWhen: stepCountIs(6),
    system: [
      `Bạn trực page ${th.accountLabel}. Trả lời ngắn, tự nhiên như nhân viên thật, tiếng Việt.`,
      `Mẫu trả lời nhanh của shop (ưu tiên dùng đúng nội dung):\n${qr.quickReplies.map((q: any) => `/${q.shortcut} [${q.topic}] ${q.text}`).join('\n')}`,
      `Thẻ có thể gắn: ${tags.tags.map((t: any) => `${t.id}=${t.name}`).join(', ')}`,
      'Không chắc thì gọi handoff để chuyển người thật.',
    ].join('\n\n'),
    messages: th.messages.map((m: any) => ({ role: m.from === 'customer' ? 'user' : 'assistant', content: m.text || `[${m.kind}]` })),
    tools: {
      reply: tool({
        description: 'Gửi một tin cho khách',
        inputSchema: z.object({ text: z.string().min(1).max(2000) }),
        execute: async ({ text }) => aios(`/threads/${th.id}/messages`, { method: 'POST', body: JSON.stringify({ text, requestId: crypto.randomUUID() }) }),
      }),
      setTags: tool({
        description: 'Đặt lại thẻ của hội thoại (mảng id thẻ)',
        inputSchema: z.object({ tagIds: z.array(z.number()) }),
        execute: async ({ tagIds }) => aios(`/threads/${th.id}/tags`, { method: 'PUT', body: JSON.stringify({ tagIds }) }),
      }),
      handoff: tool({
        description: 'Chuyển hội thoại cho người thật, kèm lý do',
        inputSchema: z.object({ reason: z.string() }),
        execute: async ({ reason }) => aios(`/threads/${th.id}`, { method: 'PATCH', body: JSON.stringify({ needsHuman: true, note: reason }) }),
      }),
    },
  });
}

const app = new Hono();
app.post('/aios', async (c) => {
  const raw = await c.req.text();
  const want = `sha256=${crypto.createHmac('sha256', KEY).update(raw).digest('hex')}`;
  const got = c.req.header('x-aios-signature') ?? '';
  if (got.length !== want.length || !crypto.timingSafeEqual(Buffer.from(got), Buffer.from(want))) return c.text('bad signature', 401);
  const ev = JSON.parse(raw);
  void handle(ev.conversation.id).catch(console.error);
  return c.json({ ok: true });
});
serve({ fetch: app.fetch, port: 8787 });
```

Transbot hay công cụ khác: dùng cùng hai phía, nhận webhook `message.created` và gọi `POST /threads/:id/messages`.

## Giả lập bằng agent ngoài

Tab Chăm sóc › Giả lập › "Ai trả lời" → chọn agent. AIOS gọi `POST simulate` cạnh webhook, ví dụ webhook `https://x/aios` → `https://x/simulate` (ký như webhook) với
`{ event: "simulate", accountId, accountLabel, kind, messages: [{ from, text, name }] }`. Agent trả
`{ action: "reply"|"handoff"|"skip", text?, reason? }`, không đụng hội thoại thật. Mã: `care/agent-notify.ts` (`simulateAgent`).

## Agent có sẵn: `apps/care-agent` (Vercel AI SDK)

**Nhiều fanpage, mỗi page một agent.** Một tiến trình `care-agent` chạy mọi agent "có sẵn":
1. Chăm sóc › Bot & phân công › **Thêm agent** › chọn "Dùng agent có sẵn của AIOS". Không cần code, không cần chép khoá.
2. Bấm **Hồ sơ**: viết lời dặn (shop bán gì, giọng, luật), thêm mục kiến thức, nhóm hàng không tự chăm.
3. Ở thẻ của page: "Ai trả lời chat cá nhân" = Agent ngoài, chọn agent đó, chọn **Cửa hàng POS** của page, chế độ trả lời.

Webhook của agent có sẵn là `http://127.0.0.1:8889/a/<id>/aios` (đổi gốc bằng `CARE_AGENT_RUNNER_URL`). Tiến trình agent đọc danh
sách agent và khoá từ AIOS (`GET /api/hooks/runner/agents`, xác thực bằng mã bí mật AIOS tự tạo ở `data/.care-runner-secret`,
quyền 600, đã gitignore), đọc lại mỗi 30 giây và ngay khi gặp agent mới. Agent tắt hoặc xoá thì thôi chạy.
Sản phẩm: agent không có bộ dữ liệu đã cào thì `tim_san_pham` tra thẳng kho Pancake POS của page (`GET /api/hooks/agent/products?account=&q=`,
chỉ page được giao cho agent). Bộ dữ liệu đã cào (`CARE_AGENT_DATA_DIR`) chỉ gắn cho agent có khoá `CARE_AGENT_KEY`.
Giả lập và nạp mặc định gọi `simulate`, `defaults` cạnh webhook (tương đối theo URL webhook: `…/a/<id>/simulate`).

Chạy cùng `npm run dev` (cổng 8889) hoặc `npm run dev:agent`. Biến trong `.env` gốc:

| Biến | Ý nghĩa |
|---|---|
| `CARE_AGENT_KEY` | Khoá agent do AIOS cấp khi tạo agent |
| `ANTHROPIC_API_KEY`, `OPENROUTER_API_KEY` | Key mô hình. Có cả hai: Anthropic trước, lỗi trước khi chạy thì sang OpenRouter |
| `CARE_AGENT_MODELS` | Tuỳ chọn, ví dụ `anthropic:claude-sonnet-5-5,openrouter:anthropic/claude-sonnet-5.5` |
| `CARE_AGENT_DATA_DIR` | Bộ dữ liệu shop đã cào (mặc định `data/care-agent`) |
| `CARE_AGENT_POLICY` | Chính sách nhóm hàng không tự chăm (mặc định `apps/care-agent/policies/default.json`) |

Dữ liệu: ưu tiên local. Hội thoại và mẫu trả lời nhanh đọc từ AIOS (đã đồng bộ từ Pancake), page chưa có mẫu thì dùng
`quick_replies.md` đã cào. Sản phẩm tra `catalog_clean.json` (`tim_san_pham`); chỉ khi không thấy hoặc cần tồn hiện tại mới
gọi Pancake POS trực tiếp (`tra_kho_pancake`, qua MCP `pos_products`). Mục kiến thức đọc theo đoạn `###` khớp từ khoá (`doc_kien_thuc`).

**Hồ sơ sửa trên AIOS** (Chăm sóc › Bot & phân công › agent › **Hồ sơ**), giống Rocket chat:
- *Lời dặn*: phần của shop trong system prompt (giọng, luật, khi nào chuyển người). Phần cách dùng công cụ và cách kết thúc lượt
  nằm cố định trong `buildSystem` (`src/agent.ts`), không sửa trên giao diện để sửa lời dặn không làm hỏng vòng lặp.
- *Kiến thức*: các mục (sổ tay, chính sách…). Agent thấy danh sách mục trong lời dặn, đọc mục cần bằng `doc_kien_thuc`.
- *Nhóm chặn*: danh mục POS và từ khoá (xem dưới). Agent cũng được dặn không nhắc tới các nhóm này.
- *Lịch sử chạy*: mọi lượt (thật và giả lập): tin đã đọc, từng công cụ với đầu vào/kết quả, câu trả lời, lý do, việc đã làm
  (gửi, lưu nháp, chuyển người), mô hình, token, thời gian, lỗi (kể cả lần thử mô hình lỗi trước khi sang mô hình dự phòng).

Agent đọc hồ sơ qua `GET /profile` (lưu đệm 1 phút: sửa xong có hiệu lực ≤ 1 phút, không khởi động lại). Chưa có hồ sơ thì dùng
bộ mặc định đóng gói (`defaultInstructions`, sổ tay `so-tay/*.md`, `policies/*.json`). Nút "Nạp bộ mặc định của agent" gọi
`POST <gốc webhook>/defaults` (có chữ ký) để chép bộ đó vào AIOS rồi sửa tiếp; "Về bộ mặc định" xoá hồ sơ.

Mỗi lượt kết thúc bằng một công cụ: `gui_mau` (gửi nguyên mẫu của shop kèm ảnh, sửa chữ nếu phải đổi giá), `tra_loi`, `chuyen_nguoi`, `bo_qua`.
Shop dùng mẫu là chính nên agent ưu tiên `gui_mau` khi có mẫu khớp. Mẫu chỉ có ở bộ đã cào (chưa đồng bộ về AIOS) thì chỉ gửi được chữ.
Ảnh mẫu Pancake lưu dạng URL; AIOS tải về lúc gửi (`care/quick-reply-media.ts`), xem qua `GET /api/care/quick-replies/:id/images/:n`. Page "Bật" thì gửi thẳng; "Soạn nháp chờ duyệt"
thì lưu nháp.

**Nhóm hàng bot không tự chăm** (mặc định: sức khoẻ, TPCN, vitamin, thuốc). Gặp là im lặng: không nhắn khách, không lưu
nháp, chuyển hội thoại cho sale (`escalate to: human` → "Cần bạn"; bot đứng yên tới khi người thật tiếp nhận). Chặn bằng mã ở
ba chốt, không dựa vào mô hình:
1. Trước mô hình: tin khách chưa trả lời có từ khoá nhóm cấm (triệu chứng, thuốc, liều, tên dòng TPCN…). Không gọi mô hình.
2. Trong lúc tra: sản phẩm đứng đầu kết quả thuộc nhóm cấm (theo danh mục POS hoặc tên) → dừng vòng lặp, không đưa dữ liệu
   cho mô hình. Sản phẩm cấm lẫn ở dưới thì bị lọc bỏ.
3. Sau mô hình: câu sắp gửi nhắc từ khoá nhóm cấm → bỏ câu.

Từ khoá so theo nguyên từ, có dấu; bản không dấu chỉ dùng cho từ khoá dài hoặc nhiều chữ (tránh "kẽm"/"kem", "ho"/"hở").
Sửa ở Hồ sơ › Nhóm chặn (hoặc `policies/default.json` khi chưa nạp hồ sơ, rồi khởi động lại agent).

## Bảo mật

- Cổng nằm dưới `/api/hooks/` (bỏ qua đăng nhập AIOS), chỉ khoá Bearer bảo vệ. Agent chạy trên máy khác thì mở riêng đường
  `/api/hooks/agent/*` qua tunnel có HTTPS; đừng mở cả AIOS.
- Đổi khoá: nút "Đổi khoá" của agent (khoá `.env`: sửa rồi khởi động lại). Khoá cũ hết hiệu lực ngay.
- Khoá agent, token tài khoản Pancake và API key POS lưu mã hoá (`AIOS_ENCRYPTION_KEY`); quản lý ở `/api/care-agents` (chỉ quản trị).
- Facebook/Instagram chỉ cho trả lời trong 24 giờ từ tin cuối của khách. Tin agent gửi được ghi là của bot (`from: "bot"`),
  không tính là người thật trả lời.
