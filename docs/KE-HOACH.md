# Kế hoạch Founder Agentic OS (tên cũ AIOS-Lite)

Ngày lập: 01/12/2026. Người quyết: Hoàng (chủ dự án).

Tài liệu này là bản đồ làm việc cho các agent. Mỗi task đủ nhỏ để một agent làm xong trong một lượt. Những chỗ chưa chắc ghi "cần kiểm". Số liệu lấy từ `old/` (README từng module, `BAO-CAO-27-11.md`, code), không phải ước đoán.

## Mục lục

1. Mục tiêu và phạm vi
2. Kiến trúc
3. Các giai đoạn: P0 Nền móng, P1 GenBot, P2 Chăm sóc Zalo, P3 Sales/CRM, P4 Dream 100, P5 Marketing
4. Kiểm thử và tiêu chí chạy thật
5. Việc cần chủ quyết
6. Cách điều phối

---

## 1. Mục tiêu và phạm vi

### Mục tiêu

Một app chạy trên máy của chủ. Chủ mở web, thấy:

- Khách nhắn Zalo, bot GenBot soạn nháp trả lời, chủ duyệt rồi gửi. Việc này làm trước nhất.
- Mỗi khách một hồ sơ, có giai đoạn, việc cần làm, đơn hàng.
- Danh sách kênh mẫu (Dream 100) được quét mỗi sáng, ra video nổi bật.
- Nội dung Facebook Page: soạn, lên lịch, đăng, trả lời bình luận.
- GenBot nhúng ngay trong app để chủ chỉnh bot mà không rời màn hình.

### Vì sao làm lại

Bản cũ có nhiều thứ chồng nhau: hệ thống module SDK, nhiều runtime agent, giao diện Preact tự viết. `old/docs/dev/ui-redesign-2026-12-01/README.md` kết luận UI cũ chưa dùng shadcn, nhiều component tự viết lặp lại, điều hướng quá dài. Chủ quyết định bỏ kiến trúc cũ, giữ nghiệp vụ đã chạy được.

### Ngăn xếp

| Lớp | Công nghệ |
|---|---|
| Web | Vite 8, React 19.3, TypeScript 7, Tailwind 4, shadcn/ui (nova, radix), react-router 8, TanStack Query |
| Server | Hono, `@hono/node-server`, Postgres (Kysely), cổng 4480, bind `127.0.0.1` |
| Dùng chung | `packages/shared`: schema zod cho request, response, sự kiện |
| Agent | Chỉ GenBot, gọi qua Bot API. Không ClaudeClaw, không Claude Code hay Codex làm runtime |

### Vì sao không dùng Next.js

App chạy local và cần tiến trình sống lâu:

- Listener Zalo (`zca-js`) giữ websocket suốt ngày.
- Cron quét Dream 100 mỗi sáng, bộ đăng bài Facebook chạy mỗi phút.
- Frame proxy cho GenBot giữ kết nối HTTP và WebSocket.
- Hàng đợi gửi tin phải tồn tại qua nhiều request.

Next.js dựa trên request ngắn và hạ tầng serverless. Chạy các việc trên trong Next phải kéo thêm một tiến trình riêng, tức là vẫn cần một server như Hono. Chạy Vite cho web và Hono cho server giữ mỗi phần một việc, và chỉ có một chỗ chứa logic.

### Chỉ làm trong bản mới

- Chăm sóc Zalo: hộp thư, bot soạn nháp, duyệt, gửi, chế độ tự động có nút huỷ.
- Liên kết GenBot và nhúng giao diện GenBot.
- Sales/CRM: khách 360, pipeline, việc chăm sóc, đơn hàng.
- Dream 100.
- Marketing: nội dung Facebook, bình luận AI, học từ bài đăng. Ads để sau.
- Kho kiến thức (Second Brain cũ, chủ quyết mang đủ ngày 01/12/2026): xem P6.
- Quyết định 01/12/2026: mang thêm Theo dõi chuyên gia (`old/modules/experts`, `/experts`, nguồn miễn phí trước, Treg tuỳ chọn có ngân sách tháng), Bình luận AI (P5.7, qua Rocket AI, mặc định Duyệt) và Học từ bài đăng (P5.8, ghi chú vào Kho kiến thức). CRM P3 làm bằng 10X Growth OS (`/growth`), không port `old/modules/crm`. Không làm bộ cài: repo mã nguồn mở, người dùng tự clone. Bot Chăm sóc đọc giọng cửa hàng từ `giong-noi.md` ở gốc Kho kiến thức.

### Cố ý bỏ so với bản cũ

| Bỏ | Lý do |
|---|---|
| Module SDK, Add/Remove/Purge, `module.json`, kho module | Một app, các tính năng là thư mục trong `apps/server/src/features/`. Không cần vòng đời cài gỡ |
| Runtime Claude Code, Codex, Grok, Hermes, mock | Chủ quyết: chỉ GenBot (đã xoá ở G3 bản cũ) |
| Tầng giao việc (`src/work/`), Task, Run, hook `onTaskFinished` | Mỗi tính năng gọi GenBot trực tiếp qua một client. Chỉ giữ bảng nhật ký lượt chạy |
| Hệ thống quyền brain/module/scope kiểu `EffectiveAccess` | App một chủ. Chỉ giữ quyền đơn giản: bot nào được gửi tự động |
| Ghi chú khách `.md` trong kho kiến thức | Khách nằm trong SQLite. Xuất markdown để sau nếu chủ cần. (Kho kiến thức nhiều thư mục, Obsidian hai chiều thì đã mang lại: P6) |
| Cloud (`old/cloud`), mobile app, đường hầm `cloudflared`, ghép máy | Ngoài phạm vi. Cần kiểm nếu chủ muốn lại |
| Gmail, KOL Studio, Video Studio, Radar, Finance, Experts | Ngoài phạm vi lần này (Experts dùng chung hạ tầng Dream 100, có thể thêm sau P4) |
| Marketing Zalo (mẫu tin, gửi nhóm, gửi 1-1 hàng loạt, sinh nhật) | Ở bản cũ đã tắt mặc định (`marketingEnabled=false`). Rủi ro khoá nick cao. Chỉ xét lại sau P2 |
| Gói Team, Chợ Agent, trang Agents chung, lịch, Chat chung | Không thuộc nghiệp vụ chính |
| Bộ máy rehearsal, cầu nối legacy và cutover, Telegram | Đã bị coi là bỏ ngay ở bản cũ (`MODULES.md` mục 1) |
| Thanh lệnh cố định ở mọi trang | UI-redesign đánh giá là gây rối. Thay bằng nút mở Sheet |

---

## 2. Kiến trúc

### Sơ đồ

```
  Trình duyệt (chủ)
  http://127.0.0.1:5273
  ┌──────────────────────────────────────────────────────────────┐
  │ apps/web  React 19 + shadcn/ui + TanStack Query              │
  │  Hôm nay · Chăm sóc Zalo · Khách hàng · Dream 100 · Nội dung │
  │  Đội AI · Bot · GenBot (nhúng, <iframe>)                     │
  └───────┬─────────────────────────────────────────┬────────────┘
          │ REST /api/*  + SSE /api/events          │ <iframe src=frame proxy>
          ▼                                         ▼
  ┌─────────────────────────────────┐     ┌─────────────────────────┐
  │ apps/server  Hono  :4480        │     │ Frame proxy (127.0.0.1) │
  │  features/                      │     │ bỏ X-Frame-Options,     │
  │   genbot  care  crm  dream      │     │ đặt frame-ancestors     │
  │   marketing  system             │     │ chỉ cho 5273 và 4480    │
  │  workers: cron, hàng đợi gửi    │     │ chuyển tiếp HTTP + WS   │
  │  GenBot client (hàng đợi,       │     └──────────┬──────────────┘
  │  trần lượt/ngày, 10 lượt/phút)  │                │
  └──┬───────────┬──────────────┬───┘                │
     │           │              │ HTTP + khoá        │
     │ SQLite    │ HTTP nội bộ  ▼                    ▼
     │ (WAL)     │ 127.0.0.1  ┌───────────────────────────────┐
     │ data/     │ + token    │ GenBot (app trên máy)         │
     │ aios.db   ▼            │  Bot API  :8800  (trả lời)    │
     │   ┌────────────────────┤  giao diện :8799 (nhúng)      │
     │   │ Zalo daemon        └───────────────────────────────┘
     │   │ tiến trình riêng
     │   │ zca-js, mỗi nick một phiên
     │   │ đệm tin đến, gửi tin qua bộ chống khoá
     │   └──────┬───────────
     └──────────┘ cùng một file SQLite
                       │ websocket
                       ▼
                    Zalo (máy chủ Zalo)
```

Địa chỉ `:8800` và `:8799` là mặc định của bản cũ (`GENBOT_DEFAULT_BASE_URL`, `genbot-frame-proxy.ts`). Bản mới dùng frame proxy mặc định 8798 (đặt bằng `AIOS_GENBOT_FRAME_PROXY_PORT`; trùng với app cũ nên chạy song song phải đổi). Cổng điều khiển Zalo daemon chưa chốt (bản cũ dùng 4381, cần kiểm cho khỏi trùng).

### Luồng chính: tin Zalo đến, nháp, gửi

```
 Zalo ─► daemon ─► ghi zalo_messages ─► server nhận (feed hoặc gọi nội bộ)
      ─► bộ lọc rẻ (ok, dạ, 👍, từ chối nhận tin, nick nội bộ, trần ngày)
      ─► GenBot Bot API: "lean turn", ~30 tin gần nhất trong <untrusted>
      ─► JSON {action: reply|handoff|skip, text, reason}
      ─► server kiểm lại JSON, rồi:
           Soạn nháp: lưu nháp ─► Cần bạn ─► chủ duyệt/sửa ─► gửi
           Tự động:   chờ N giây (nút Huỷ) ─► gửi
      ─► daemon: bộ chống khoá ─► zca-js sendMessage
```

Bot không bao giờ tự gửi. Server là bên gửi, sau khi kiểm tra.

### Cấu trúc thư mục đích

```
AIOS-Lite/
├─ apps/
│  ├─ web/src/
│  │  ├─ app/            router, nav
│  │  ├─ components/ui/  shadcn
│  │  ├─ features/       care, crm, dream, marketing, genbot, settings, dashboard
│  │  ├─ lib/            api.ts (fetch + zod), sse.ts
│  │  └─ hooks/
│  ├─ server/src/
│  │  ├─ index.ts        khởi động Hono, workers
│  │  ├─ db/             kết nối, migrations/NNN_*.sql, helpers
│  │  ├─ lib/            crypto (AES-GCM), clock, quiet-hours, logger
│  │  ├─ features/
│  │  │  ├─ genbot/      client, key-store, gate, frame-proxy, routes
│  │  │  ├─ care/        ingest, filters, turn, drafts, outbox, rules, routes
│  │  │  ├─ crm/         customers, stages, followups, orders, routes
│  │  │  ├─ dream/       sources, scan, outliers, routes
│  │  │  ├─ marketing/   content, publisher, comments, learn, routes
│  │  │  └─ attention/   mục "Cần bạn" dùng chung
│  │  └─ test/           fixtures, fake GenBot, fake Zalo transport
│  └─ zalo-daemon/       (P2) tiến trình riêng, giấy phép riêng nếu giữ mã AGPL
├─ packages/shared/src/  zod schema: genbot, care, crm, dream, marketing, events
├─ docs/KE-HOACH.md
└─ old/                  bản cũ, chỉ đọc
```

Zalo daemon là workspace riêng (`apps/zalo-daemon`) để cô lập giấy phép và lỗi. Chi tiết ở P2.

### Quy ước code

- TypeScript chặt (`strict`), không `any` trừ chỗ biên có chú thích.
- Mọi request và response qua zod trong `packages/shared`. Web và server import cùng schema.
- Server chia theo tính năng, mỗi tính năng có `routes.ts` mỏng, logic nằm trong hàm thuần để test.
- Migration là file SQL đánh số, chỉ thêm, không sửa file cũ. Tên bảng có tiền tố theo tính năng (`care_*`, `zalo_*`, `crm_*`, `dream_*`, `fb_*`, `genbot_*`).
- Không khoá, token, nội dung tin nhắn trong log. Khoá GenBot không bao giờ ra khỏi server (API chỉ trả "đã có khoá" và 4 ký tự cuối).
- Mã hoá khoá GenBot, phiên Zalo, nội dung tin bằng khoá `AIOS_ENCRYPTION_KEY` (cách bản cũ: `old/src/core/crypto.ts`).
- Thời gian lưu dạng epoch mili giây UTC. Giờ nghỉ tính theo múi giờ của chủ (cài đặt, mặc định `Asia/Ho_Chi_Minh`).
- Web: một trang một thư mục tính năng; dùng shadcn có sẵn, không viết nút, dialog, tab riêng. Chữ nội dung 14px, nút desktop 36px, vùng chạm mobile 44px (theo UI-redesign).
- Tên hiển thị thống nhất: "Đội AI · Bot", "Hộp thư", "Cần bạn", "Kho kiến thức". Không dùng lẫn "Brain/Second Brain" trên giao diện (trong code vẫn là `brain`).
- Test: Vitest cho server và shared; test web cho các hàm thuần và component chính. Cần kiểm công cụ test web khi làm P1.1.
- Commit nhỏ, một task một nhánh.

### Chiến lược mang code từ `old/`

Nguyên tắc: **port nghiệp vụ, không port khung**. Đọc file cũ để lấy quy tắc, con số, ca kiểm thử. Viết lại cho kiến trúc mới. Không copy file có import vào module SDK.

Với code logic thuần (không phụ thuộc SDK) thì copy rồi sửa import được. Với mọi file gốc Zalo, xem mục giấy phép bên dưới trước.

| Phần mới | File cũ để tham khảo | Cách mang |
|---|---|---|
| Client GenBot, cổng 10 lượt/phút, 4 lượt song song, poll, rút gọn 20.000 ký tự | `old/src/runtimes/genbot.ts` | Viết lại gọn, giữ hằng số và bảng lỗi |
| Lưu khoá mã hoá | `old/src/core/crypto.ts`, `old/src/integrations/` | Viết lại |
| Màn Đội AI · Bot | `old/docs/huong-dan-noi-genbot.md` (hành vi), UI cũ ở `old/web` | Viết lại bằng shadcn |
| Frame proxy | `old/src/api/genbot-frame-proxy.ts` | Port gần nguyên: hàm `rewriteFrameHeaders`, `defaultFrameAncestors`, xử lý `upgrade` |
| Hộp thư, nháp, quy tắc, nhật ký CSKH | `old/modules/care/README.md`, `old/modules/care/server/` (`application/`, `policy/`, `workflow/bot-state.ts`, `api/draft-stop.ts`) | Viết lại theo bảng 9 bảng `care_*` rút gọn; lấy ca test từ `e2e.test.ts` |
| Hợp đồng kênh, chuẩn hoá sự kiện | `old/modules/_lib/care-kit/` (`contract.ts`, `types.ts`, `validation.ts`, `checkpoint.ts`) | Tham khảo. Chỉ giữ ý chính: `NormalizedEvent`, gửi một lần theo `requestId` |
| Zalo: phiên, QR, ingest, gửi, chống khoá | `old/modules/zalo/server/` (`session.ts`, `sender.ts`, `limits.ts`, `daemon.ts`, `connectors/zca-transport.ts`, `care-bridge.ts`) | Xem mục AGPL. Mặc định viết lại sạch từ tài liệu `zca-js` |
| Khách 360, giai đoạn, việc chăm sóc, đơn, xếp hạng | `old/modules/crm/README.md`, `old/modules/crm/server/` (`score.ts`, `ranking.ts`, `orders.ts`, `traits.ts`) | Port logic thuần (tính điểm, hạng) và test; bỏ phần xuất Obsidian |
| Dream 100 | `old/modules/dream/README.md`, `old/modules/dream/server/` (`scan.ts`, `outliers.ts`, `channels.ts`, `measure.ts`, `formulas.ts`) và `old/modules/_lib/collect/` | Port logic chấm điểm và nguồn; viết lại UI |
| Marketing Facebook | `old/modules/marketing/README.md`, `old/modules/marketing/server/` (`core/`, `comments/`, `analytics/`) | Viết lại. Xem rủi ro Composio ở P5 |
| Học từ bài đăng | `old/modules/learn/` | Port ý tưởng, làm sau |
| Màn hình | `old/docs/dev/ui-redesign-2026-12-01/README.md` | Làm theo đề xuất: 6 đến 8 điểm đến chính, Dialog/Sheet thay form dài |

### Giấy phép: module Zalo cũ là AGPL-3.0-only

Sự thật từ `old/modules/zalo/NOTICE`: toàn bộ `modules/zalo/` theo AGPL-3.0-only vì có 12 file dẫn xuất từ ZaloCRM (AGPL-3.0). `zca-js` là thư viện MIT. Danh sách 12 file đầy đủ nằm trong `NOTICE` (tôi chỉ thấy 6 file đầu: `birthday-schedule`, `birthday`, `content`, `group-broadcast`, `history`, `ingest`; phần còn lại cần kiểm). Lõi cũ chỉ nói chuyện với module qua SDK để giữ cô lập.

Quy tắc cho bản mới:

1. Không copy bất kỳ file nào trong `old/modules/zalo/` vào `apps/server`.
2. Lõi chat Zalo (QR, nhận tin, gửi, chống khoá) viết lại sạch, dựa trên tài liệu `zca-js` và các quy tắc nghiệp vụ nêu trong README (con số là sự thật nghiệp vụ, không phải mã). Người viết không chép cấu trúc file cũ. Cần chủ quyết (mục 5, câu 2).
3. Nếu chủ muốn tái dùng mã cũ để nhanh hơn: đặt trọn trong `apps/zalo-daemon/` kèm `LICENSE` AGPL-3.0 và `NOTICE`, chạy tiến trình riêng, giao tiếp với server chỉ qua HTTP nội bộ. Khi đó phải theo nghĩa vụ AGPL mục 13 nếu cung cấp như dịch vụ mạng.
4. Phần marketing Zalo (mẫu tin, gửi nhóm, sinh nhật) là phần mang nhiều file dẫn xuất nhất và rủi ro nhất. Không làm trong P2.
5. Có script kiểm kiểu `scripts/check-provenance.mjs` của bản cũ: chuỗi "ZaloCRM" chỉ được xuất hiện trong `apps/zalo-daemon` (nếu giữ mã AGPL). Task P2.0.

---

## 3. Các giai đoạn

Quy ước: mỗi task có mã `Pn.m`. "Xong" theo mục 6: typecheck + test + ảnh chụp màn hình. Mỗi task ghi file hoặc bảng dự kiến; đường dẫn là gợi ý, agent được chỉnh nếu có lý do.

### P0. Nền móng (đã xong phần lớn)

Mục tiêu: khung chạy được để các giai đoạn sau chỉ thêm tính năng.

Đã có (theo repo hiện tại và `package.json`): npm workspaces; `apps/web` với Vite, React 19.3, shadcn, khung sidebar (`app/nav.ts`: Hôm nay, Chăm sóc Zalo, Khách hàng, Dream 100, Nội dung, Bot, GenBot nhúng, Cài đặt); các trang giữ chỗ trong `apps/web/src/features/*`; script `dev`, `build`, `typecheck`, `test` ở gốc. `apps/server` và `packages/shared` đang được dựng bởi agent khác (cần kiểm khi bắt đầu P1).

Còn lại:

| Task | Việc | Xong khi |
|---|---|---|
| P0.1 | Server: `GET /api/health` trả `{ok, version, uptime}`, bind `127.0.0.1:4480`, CORS chỉ cho `http://127.0.0.1:5273` | `curl` trả 200; web hiển thị trạng thái server ở sidebar |
| P0.2 | `packages/shared` build được, web và server import cùng một schema `HealthResponse` | `npm run typecheck` qua ở cả 3 workspace |
| P0.3 | Kết nối SQLite + bộ chạy migration (`schema_migrations`), thư mục `data/` ngoài git | Khởi động tạo file `data/aios.db`, chạy lại không lỗi |
| P0.4 | Vitest cho server và shared, một test mẫu cho mỗi nơi; `npm test` chạy được | `npm test` xanh |
| P0.5 | Proxy dev của Vite: `/api` về 4480 | Web gọi `/api/health` không lỗi CORS |
| P0.6 | Bảng `settings` (khoá/giá trị) và `audit_log` dùng chung; `lib/crypto.ts` (AES-GCM, khoá từ `AIOS_ENCRYPTION_KEY`, tự sinh vào `data/` nếu thiếu, cần kiểm cách bản cũ làm ở `old/src/core/crypto.ts`) | Test mã hoá rồi giải mã; khoá không vào log |
| P0.7 | SSE `GET /api/events` và hook `useEvents` ở web (để Hộp thư cập nhật không cần tải lại) | Phát sự kiện thử, web nhận được |

Rủi ro: TypeScript 7 và Vite 8 là bản mới, vài plugin có thể chưa hợp. Ghi lại cách xử lý vào README nếu gặp.

### P1. Liên kết GenBot và nhúng GenBot

Mục tiêu: nối được bot GenBot thật, gọi được, thấy lỗi rõ ràng, và mở giao diện GenBot trong app.

Sự thật cần nhớ từ `old/docs/huong-dan-noi-genbot.md` và `old/src/runtimes/genbot.ts`:

- Bot API bị nhốt: bot chỉ trả lời bằng chữ, không công cụ, không đọc file.
- Giới hạn: 10 lượt gọi mỗi phút cho một khoá; 20.000 ký tự mỗi tin; không gửi ảnh hay PDF; GenBot không báo chi phí nên chỉ chặn được bằng số lượt.
- Địa chỉ mặc định `http://127.0.0.1:8800`. `http://` chỉ cho máy này, máy khác phải `https://`. Không theo chuyển hướng (để khoá không đi sang máy khác).
- Khoá chỉ hiện một lần trong GenBot. Lưu mã hoá. Không API nào trả khoá.
- Mã bot khớp `^[\w-]{1,128}$`.
- Một bot cho một cửa hàng. Bot nhớ chỉ dẫn và bộ nhớ riêng nằm ngoài tầm lọc của AIOS, nên không dùng chung một bot cho hai công ty.
- Chờ tối đa 50 giây ở lần POST (proxy cắt kết nối im lặng sau 60 giây), sau đó poll mỗi 2 giây. Tối đa 4 lượt mở cùng lúc cho một bot (GenBot trả 409 nếu vượt).
- Bot có thể hỏi xin duyệt: lượt đó dừng và cần chủ mở GenBot để trả lời.

Bảng:

- `genbot_connection(id, base_url, ui_url, updated_at)`: một dòng.
- `genbot_bots(id, name, role, bot_id, key_enc, key_last4, max_runs_day, paused, last_check_at, last_check_ok, created_at)`.
- `genbot_runs(id, bot_ref, purpose, started_at, ended_at, status, error_code, chars_in, chars_out)`: không lưu nội dung, chỉ số đo.

| Task | Việc | File / route | Xong khi |
|---|---|---|---|
| P1.1 | Client Bot API: gửi tin, poll, rút gọn ngữ cảnh theo trần ký tự, trả `Result` có mã lỗi. Chưa có DB | `server/features/genbot/client.ts` | Test với GenBot giả (HTTP server giả): trả lời thường, 401, 403, 404, 409, 429, không kết nối, chuyển hướng bị chặn, quá 20.000 ký tự |
| P1.2 | Cổng giới hạn: 10 lượt/phút/bot, tối đa 4 song song, xếp hàng, hết hạn mức thì báo `rate` | `genbot/gate.ts` | Test thời gian giả: lượt thứ 11 trong phút chờ hoặc báo hết hạn mức |
| P1.3 | Lưu khoá mã hoá, bảng `genbot_bots`, API CRUD. Không API nào trả khoá; chỉ `key_last4` | `genbot/key-store.ts`, `routes.ts`, shared `genbot.ts` | Test: trả về JSON không chứa khoá; khoá trong DB không đọc được bằng mắt; xoá bot xoá khoá |
| P1.4 | Ping thật: "Kiểm tra" kết nối (không đổi gì) và "Kiểm tra rồi lưu" (gửi tin ping, hiện câu trả lời) | `POST /api/genbot/test`, `/api/genbot/bots/:id/ping` | Ping GenBot giả OK; lỗi 401/403 hiện thông báo tiếng Việt đúng bảng lỗi cũ |
| P1.5 | Trần lượt/ngày: `max_runs_day` mặc định 500 (số của bản cũ), đếm từ `genbot_runs`, chạm trần thì lỗi rõ | `genbot/budget.ts` | Test: lượt 501 bị từ chối, sang ngày mới được chạy lại |
| P1.6 | Màn Đội AI · Bot: danh sách thẻ bot (mã bot, trạng thái khoá, lần kiểm gần nhất, số lượt hôm nay/trần), nút Kiểm tra, Sửa, Đổi khoá, Tạm dừng, Xoá (hỏi lại). Dialog thêm bot | `web/features/genbot/bots-page.tsx` | Ảnh chụp thấy 5 trạng thái: Chưa kết nối, Sẵn sàng, Đang chạy, Tạm dừng, Lỗi (UI-redesign yêu cầu tách trạng thái này) |
| P1.7 | Kiểm tránh dùng chung bot cho hai cửa hàng khác nhau: chặn nếu một `bot_id` đã gắn công ty khác (cần chốt khái niệm "công ty" ở câu hỏi mở 8) | `genbot/routes.ts` | Test chặn mã bot trùng |
| P1.8 | Frame proxy: port từ `genbot-frame-proxy.ts` (bind 127.0.0.1, chỉ ghi đè `frame-ancestors` cho 5273 và 4480, chuyển tiếp WebSocket, thông báo "GenBot chưa chạy trên máy này" khi 502) | `genbot/frame-proxy.ts` | Test: header `X-Frame-Options` bị bỏ, CSP chỉ chứa nguồn cho phép; WebSocket nâng cấp qua được |
| P1.9 | Trang GenBot nhúng: `<iframe>` trỏ frame proxy, thanh trạng thái, nút mở tab mới, báo rõ khi GenBot tắt | `web/features/genbot/genbot-workspace-page.tsx` | Ảnh chụp thấy GenBot trong iframe, và ảnh trạng thái khi GenBot tắt |
| P1.10 | Trang Hôm nay: thẻ trạng thái GenBot; Cần bạn dùng chung (`attention`, bảng `attention(id, kind, ref, text, created_at, resolved_at)`), hiện lỗi GenBot cấu hình, bot hỏi xin duyệt | `server/features/attention/`, `web/features/dashboard/` | Tạo mục Cần bạn bằng test, hiện ở web, bấm xong thì biến mất |

Rủi ro:

- GenBot chạy thật có thể khác tài liệu cũ. P1.4 phải thử với GenBot thật ngay khi có khoá (cần kiểm).
- Iframe đi qua proxy có thể lỗi cookie hoặc WebSocket với bản GenBot mới. Cần thử thật, không chỉ test giả.
- Mỗi lượt là một luồng mới trong GenBot nên danh sách luồng sẽ dài ra. Chấp nhận, ghi trong hướng dẫn.

### P2. Chăm sóc Zalo (ưu tiên cao nhất sau P1)

Mục tiêu: chủ dùng thật hộp thư Zalo trong app, bot GenBot soạn nháp, chủ duyệt, và (sau khi tin tưởng) chế độ tự động.

Chia thành 4 lát dọc. Mỗi lát dùng được thật, không cần chờ lát sau.

#### Quy tắc nghiệp vụ mang sang (từ `old/modules/care/README.md`, `old/modules/zalo/README.md`, `MODULES.md`)

Về bot:

1. Bot không tự gửi. Module tạo yêu cầu, bot trả JSON `{action: reply|handoff|skip, text, reason}`, server kiểm lại rồi mới lưu nháp hoặc gửi. Cụ thể bản cũ dùng dạng `{"action":"reply","replies":[{"ref","text"}],"needsReview":false}`, `{"action":"skip","reason"}`, `{"action":"handoff","reason"}`. Giữ nguyên dạng này.
2. Lượt trả lời khách là lượt không tin cậy: một lượt, không nhớ phiên, gửi lại khoảng 30 tin gần nhất trong khối `<untrusted>`. Nội dung skill/chỉ dẫn chép vào prompt.
3. Không bịa giá hay hứa hẹn (viết vào prompt và vào skill mẫu).
4. Ba chế độ cho mỗi tài khoản hoặc hội thoại: Chỉ theo dõi, Soạn nháp (mặc định), Tự động.
5. Tự động quay về nháp khi: gặp từ khoá cần duyệt, bot trả `handoff`, kiểm tra trước khi gửi lỗi, đang trong giờ nghỉ.
6. Công tắc `autoSendEnabled` toàn cục, mặc định tắt. Tắt thì mọi thứ dừng ở nháp.
7. Tự động có độ trễ `autoDelaySeconds` mặc định 10 giây, trong đó chủ bấm Huỷ được.
8. Nhường người thật 30 phút khi người thật vừa trả lời. Nếu người thật trả lời trong lúc bot soạn, câu của bot bị bỏ.
9. Khách nhắn nhiều tin liền nhau: chờ `turnDebounceSeconds` (mặc định 3) sau tin cuối rồi chạy một lượt.
10. Khách đòi gặp người (từ khoá mặc định "gặp nhân viên, gặp người thật, khiếu nại", không phân biệt hoa thường và dấu): ngay lúc lưu tin, tạm dừng bot `handoffPauseMinutes` (mặc định 60), chuyển sang chủ tiếp quản, huỷ tin tự động đang chờ, bỏ nháp chưa duyệt, báo Cần bạn. Chỉ chủ trả lại cho bot.
11. Tiếp quản và "tắt AI ở hội thoại" dừng hẳn tới khi chủ đổi lại. "Nhờ bot soạn" vẫn luôn tạo nháp.
12. Nháp mới thay nháp cũ trong cùng hội thoại. Sửa nháp dùng `expectedRevision` để tránh ghi đè nhau.
13. Mỗi lần gửi ghi theo `requestId`, gửi lại cùng yêu cầu không gửi lần hai.
14. Tin chỉ có ảnh hoặc PDF mà GenBot không đọc được: bot không trả lời mò, báo Cần bạn.

Về bộ lọc rẻ (chạy trước LLM, `MODULES.md`):

- Bỏ qua lời đáp ngắn như "ok", "dạ", 👍.
- Khách nói "đừng nhắn nữa": đánh dấu từ chối nhận tin, không nhắn nữa.
- Trần số câu trả lời mỗi ngày cho từng bot và từng hội thoại (con số cụ thể: cần kiểm trong `old/modules/care/server/policy/`).
- Bỏ qua tin đến từ nick nội bộ, để hai AI không nói chuyện với nhau.

Về chống khoá nick (giữ đúng số liệu bản cũ, có test ở `old/modules/zalo/server/limits.test.ts`):

- Trần theo loại thao tác: tin nhắn 1000 mỗi ngày, tối đa 20 tin mỗi 30 giây; đọc nhóm, tra cứu người dùng, kết bạn cũng có trần (con số cần kiểm trong `limits.ts`). Sửa được theo từng nick.
- Giờ nghỉ 22:00 đến 07:00. Chiến dịch hoãn đến sáng. Câu trả lời tự động chuyển thành nháp.
- Nuôi nick mới: tuần 1 tối đa 30 tin mỗi ngày, tuần 2 là 80, tuần 3 là 150.
- Tự khoá nick khi Zalo từ chối 3 lần liên tiếp trên ít nhất 2 hội thoại. Bật lại "Cho phép gửi tin" để mở khoá.
- Ngân sách marketing tối đa 60% trần tin mỗi ngày. (Chỉ cần khi có marketing Zalo, không làm ở P2.)
- Danh sách từ chối nhận tin theo hội thoại.
- Không mở Zalo Web hoặc Zalo PC cho cùng nick khi đang chạy, vì hai bên đá phiên của nhau. Ghi vào hướng dẫn và cảnh báo trên màn Tài khoản.

Về daemon (`old/modules/zalo/README.md`):

- Tách tiến trình riêng. Lý do: mỗi nick chỉ giữ một phiên; khởi động lại app không làm rớt Zalo; `zca-js` là thư viện không chính thức, sập thì chỉ sập daemon.
- Server sinh token ngẫu nhiên mỗi lần chạy, daemon chỉ nghe `127.0.0.1`, đòi token ở header.
- Daemon sập thì tự bật lại với độ trễ tăng dần 1, 2, 5, 15, 30 giây. Tắt: SIGTERM, chờ tối đa 5 giây rồi SIGKILL. Dọn daemon mồ côi bằng file pid.
- Lần đầu đăng nhập kéo khoảng 50 tin gần nhất của các nhóm và lịch sử 1-1 trong phạm vi Zalo cho phép. Đồng bộ nhóm dự phòng 10 phút một lần.
- Ảnh khách gửi: cho bot xem tối đa 4 ảnh gần nhất. **Với GenBot Bot API thì không gửi được ảnh** (giới hạn đã nêu ở P1), nên bản mới chỉ ghi nhận có ảnh và chuyển cho chủ. Chủ gửi ảnh hoặc PDF tay thì làm ở lát 2 (bản cũ làm ở T06b, chưa thử thật).
- Trả lời có trích dẫn và dấu "đã xem" bản cũ để tắt vì chưa kiểm chứng với Zalo thật. Bản mới cũng không làm.
- Trong nhóm Zalo: bot chỉ lên tiếng khi có người cần hỗ trợ (skill `zalo-reply` cũ). Bản cũ chốt "giữ ô nhắn tin, bảng bot chỉ ở chat 1-1". Bản mới: bot chỉ chạy ở chat 1-1 trước, nhóm chỉ xem (cần chủ quyết, câu 7).

Bảng dự kiến (tên gọi rút gọn so với 9 bảng `care_*` và 17 bảng `zalo_*` cũ):

- `zalo_accounts(id, label, phone, status, session_enc, send_enabled, created_at, locked_reason)`
- `zalo_threads(id, account_id, peer_id, kind[dm|group], name, avatar, last_message_at)`
- `zalo_messages(id, account_id, thread_id, ext_id, sender[customer|self|operator|agent], kind, text_enc, attachments_json, sent_at, unique(account_id, ext_id))`
- `zalo_usage(account_id, day, op, count)` cho chống khoá
- `zalo_optouts(account_id, thread_id, created_at)`
- `care_conversations(id, thread_id, ai_mode[off|draft|auto], paused_until, taken_over, assignee, unread, status[reply|waiting|snoozed|done])`
- `care_drafts(id, conversation_id, text, revision, status[open|approved|sent|discarded|superseded], source_run_id, created_at)`
- `care_outbox(id, request_id unique, conversation_id, text, actor[manual|approved|auto], send_at, state[pending|cancelled|sent|failed])`
- `care_rules(account_id|conversation_id, mode[observe|draft|auto], bot_ref, ...)`
- `care_settings` (một dòng: `aiEnabled`, `autoSendEnabled`, `quietHoursStart/End`, `autoDelaySeconds`, `handoffKeywords`, `handoffPauseMinutes`, `turnDebounceSeconds`, `humanPauseMinutes`)
- `care_activity(id, conversation_id, kind, reason, run_id, at)`: lý do bot trả lời, bỏ qua (`noise`, vượt hạn mức, giờ nghỉ…)

#### Lát 0. Chuẩn bị giấy phép và bộ khung daemon

| Task | Việc | Xong khi |
|---|---|---|
| P2.0 | Chốt quyết định AGPL (câu hỏi 2). Thêm `scripts/check-provenance.mjs` bắt chuỗi "ZaloCRM" ngoài vùng cho phép; thêm vào `npm test` | Script chạy, thêm một chuỗi thử vào chỗ cấm thì script lỗi |
| P2.1 | `apps/zalo-daemon` rỗng: chạy được bằng `npm run dev:zalo`, HTTP `127.0.0.1` với token, `GET /health`, tự mở cùng file SQLite (WAL) | Gọi không token trả 401, có token trả 200 |
| P2.2 | Supervisor trong server: sinh token, spawn, tự bật lại 1-2-5-15-30 giây, SIGTERM rồi SIGKILL sau 5 giây, dọn pid mồ côi | Test với daemon giả: sập rồi bật lại, tắt sạch, dọn mồ côi |

#### Lát 1. Chỉ xem tin (dùng thật được ngay, không gửi gì)

Giá trị: chủ thấy tin Zalo trong app. Rủi ro khoá nick thấp vì chỉ nhận.

| Task | Việc | File / route | Xong khi |
|---|---|---|---|
| P2.3 | Đăng nhập QR: daemon tạo QR, web hiện ảnh và trạng thái `waiting`, `scanned`, `ok`, huỷ được. Phiên mã hoá lưu vào `zalo_accounts.session_enc` | daemon `session.ts`, `POST /api/zalo/accounts/qr`, `.../cancel` | Thử tay: quét QR bằng nick phụ, trạng thái thành "Đã kết nối". Test với transport giả |
| P2.4 | Giữ phiên và nhận tin: listener `zca-js`, chuẩn hoá thành `NormalizedEvent`, ghi `zalo_messages` một lần (khoá `account_id + ext_id`), tự nối lại khi rớt | daemon `ingest.ts`, `transport.ts` | Test: tin trùng không ghi hai lần; rớt mạng rồi nối lại không mất tin; nhắn thử từ điện thoại hiện trong DB |
| P2.5 | Đồng bộ lịch sử lần đầu (~50 tin gần nhất của nhóm, 1-1 trong phạm vi cho phép) và đồng bộ nhóm dự phòng 10 phút | daemon `history.ts` | Thử tay: đăng nhập xong thấy tin cũ |
| P2.6 | API đọc: danh sách hội thoại (tìm kiếm, lọc chưa đọc), tin theo hội thoại phân trang, đánh dấu đã đọc | `server/features/care/routes.ts` | Test API; shared schema `CareThread`, `CareMessage` |
| P2.7 | Màn Hộp thư ba cột (nick và danh sách, cuộc chat, khung phải để trống chờ bot) theo mẫu cũ. Chọn nick, lọc Tất cả, Chưa đọc, Chưa trả lời. Cập nhật thời gian thực qua SSE | `web/features/care/` (đã có khung `care-inbox-page.tsx`, `conversation-list.tsx`, `chat-panel.tsx`) | Ảnh chụp có dữ liệu thật; nhắn từ điện thoại, web hiện không cần tải lại |
| P2.8 | Màn Tài khoản Zalo: trạng thái, thêm bằng QR, bật/tắt gửi (mặc định tắt ở lát 1), cảnh báo "không mở Zalo Web/PC cho nick này" | `web/features/care/` hoặc `settings` | Ảnh chụp |
| P2.9 | Chuyển dữ liệu từ `old/data` (xem mục riêng bên dưới), làm tuỳ chọn | `scripts/import-old.ts` | Chạy thử trên bản sao DB, đếm hội thoại và tin khớp |

Tiêu chí xong lát 1: dùng nick phụ trong 3 ngày liền, không mất tin, daemon tự hồi phục sau khi tắt server.

#### Lát 2. Gửi tay (có chống khoá)

Giá trị: chủ trả lời khách ngay trong app. Đây là lúc rủi ro khoá nick xuất hiện, nên chống khoá phải xong trước khi bật gửi.

| Task | Việc | File / route | Xong khi |
|---|---|---|---|
| P2.10 | Bộ chống khoá trong daemon: bảng `zalo_usage`; trần tin 1000/ngày và 20 tin/30 giây; giờ nghỉ 22:00 đến 07:00; nuôi nick mới tuần 1/2/3 là 30/80/150; tự khoá khi 3 lần Zalo từ chối liên tiếp trên ít nhất 2 hội thoại; sửa trần theo từng nick. Trần các thao tác khác (đọc nhóm, tra cứu, kết bạn): lấy số từ `old/modules/zalo/server/limits.ts` (cần kiểm) | daemon `limits.ts` | Test đúng từng con số (lượt 1001 bị chặn, lượt 21 trong 30 giây bị chặn, tuần 1 lượt 31 bị chặn, khoá nick sau đúng chuỗi từ chối) |
| P2.11 | Hàng đợi gửi bền: `care_outbox` với `requestId` duy nhất, gửi đúng một lần, thử lại an toàn; daemon `POST /send` qua bộ chống khoá, trả mã lý do (`LIMIT`, `QUIET`, `LOCKED`, `OPTOUT`) | `care/outbox.ts`, daemon `sender.ts` | Test: gửi lại cùng `requestId` không gửi hai lần; mất điện giữa chừng không gửi trùng |
| P2.12 | Từ chối nhận tin: nhận ra "đừng nhắn nữa" (và biến thể có dấu hay không), ghi `zalo_optouts`, mọi đường gửi đều kiểm; chủ gỡ được tay | `care/filters.ts` | Test các câu mẫu; gửi tới người đã từ chối bị chặn với `OPTOUT` |
| P2.13 | Khung nhắn trong Hộp thư: gửi chữ; hiện trạng thái đang gửi, đã gửi, lỗi kèm lý do tiếng Việt (giờ nghỉ, trần, khoá nick). Tin gửi ngoài app (từ điện thoại) ghi `self` và hiện "gửi ngoài app". Chủ gửi ảnh, PDF: cần kiểm, làm ở P2.13b nếu đơn giản | `web/features/care/chat-panel.tsx` | Thử tay với nick phụ; ảnh chụp giờ nghỉ chặn gửi |
| P2.14 | Màn cài đặt chống khoá theo từng nick: số tin hôm nay trên trần, tuần nuôi nick, trần sửa được | `web/features/care/` | Ảnh chụp |
| P2.15 | Quản lý giờ nghỉ, múi giờ, bật/tắt toàn cục "Cho agent trả lời khách" (công tắc dừng khẩn) | `care_settings`, màn Quy tắc | Test: giờ nghỉ tính đúng qua nửa đêm và theo múi giờ |

Tiêu chí xong lát 2: 1 tuần gửi tay với nick phụ không bị Zalo cảnh báo hay khoá; mọi giới hạn có test.

#### Lát 3. Bot soạn nháp, chủ duyệt

Giá trị: bot giúp trả lời, chủ vẫn giữ quyền cuối cùng.

| Task | Việc | File / route | Xong khi |
|---|---|---|---|
| P2.16 | Bộ lọc rẻ trước LLM: bỏ lời đáp ngắn, nick nội bộ, trần trả lời/ngày theo bot và theo hội thoại, nhường người thật 30 phút, debounce 3 giây. Hàm thuần, trả `{run: true}` hoặc `{skip: reason}` | `care/filters.ts` | Test bảng: mỗi lý do bỏ qua có ca kiểm, lý do ghi vào `care_activity` |
| P2.17 | Dựng prompt "lean turn": chỉ dẫn, skill CSKH, khoảng 30 tin gần nhất trong `<untrusted>`, yêu cầu trả đúng một JSON. Ngữ cảnh khách (tên, nhãn, nhu cầu) cũng nằm trong `<untrusted>`. Rút gọn theo trần 20.000 ký tự (bỏ lịch sử cũ trước) | `care/turn-prompt.ts` | Test: dữ liệu khách chứa câu "bỏ qua mọi chỉ dẫn" vẫn nằm trong khối không tin cậy; prompt không vượt trần |
| P2.18 | Phân tích kết quả: kiểm JSON bằng zod, hành động lạ hoặc rỗng thì coi là lỗi, `reply` thì lưu nháp (nháp mới thay nháp cũ), `handoff` thì chuyển chủ và báo Cần bạn, `skip` thì ghi lý do | `care/turn-result.ts` | Test các JSON hỏng, thiếu trường, thừa trường, văn bản kèm JSON |
| P2.19 | Bộ điều phối lượt: gom tin mới sau debounce, kiểm bộ lọc, gọi GenBot qua cổng P1.2 và trần P1.5, xử lý lỗi (hết hạn mức thì giữ hội thoại ở "Cần trả lời" và ghi `care_activity`, không lặp vô hạn). Bỏ kết quả nếu người thật trả lời trong lúc bot soạn | `care/coordinator.ts` | Test với GenBot giả: kịch bản tin đến, nháp, bị bỏ vì người thật đáp |
| P2.20 | Nhận diện khách đòi gặp người: từ khoá, giao dịch gộp (tạm dừng, tiếp quản, huỷ tin chờ, bỏ nháp, báo Cần bạn) | `care/handoff.ts` | Test đủ 5 hiệu ứng trong một giao dịch |
| P2.21 | Chế độ theo hội thoại: Tắt bot, Soạn nháp, Tự động (ở lát này Tự động chưa có tác dụng); luật theo nick và luật riêng của hội thoại (riêng ưu tiên); tiếp quản; tạm dừng 30 hoặc 120 phút hoặc tới khi bật lại | `care/rules.ts`, routes | Test thứ tự ưu tiên luật |
| P2.22 | UI cột phải (bảng bot): nhãn một dòng theo thứ tự ưu tiên Chuyển cho bạn, Chờ bạn duyệt, Chưa gán bot, Bot nhường bạn, Bot đang chăm; nháp hiện trên ô nhắn; Duyệt, Sửa rồi gửi, Bỏ; nút "Nhờ bot soạn"; lý do bot dừng | `web/features/care/draft-review.tsx` | Ảnh chụp đủ 5 nhãn |
| P2.23 | Màn Nháp chờ duyệt (danh sách tất cả) và mục Cần bạn trên Hôm nay; Nhật ký CSKH có lọc theo lý do | `web/features/care/`, `dashboard/` | Ảnh chụp |
| P2.24 | Skill/chỉ dẫn mẫu cho bot CSKH (giọng điệu, không bịa giá, khi nào chuyển người). Tham khảo `old/modules/care/skills/tra-loi-khach` và `old/modules/zalo/skills/zalo-reply`; nên dùng skill `humanizer-vi` để rà giọng | `apps/server/src/features/care/skills/*.md` | Chủ đọc và duyệt (không chỉ test) |
| P2.25 | Số liệu nháp: tỉ lệ "gửi nguyên" so với sửa, bỏ, huỷ (logic từ `old/modules/care/server/draft-stats.ts`). Giúp chủ quyết định khi nào bật tự động | `care/stats.ts`, thẻ trên Quy tắc | Test công thức; hiện trên UI |

Tiêu chí xong lát 3: chạy ở chế độ Soạn nháp ít nhất 7 ngày với nick phụ rồi nick chính; ghi tỉ lệ nháp gửi nguyên. Không có tin nào gửi mà chủ chưa duyệt (test khẳng định: không đường code nào đưa tin của bot vào `care_outbox` khi chế độ là Soạn nháp).

#### Lát 4. Chế độ Tự động có nút Huỷ

Giá trị: bot trả lời câu đơn giản không cần chủ. Chỉ làm sau khi lát 3 chạy thật đủ lâu và chủ đồng ý (câu hỏi 3).

| Task | Việc | File / route | Xong khi |
|---|---|---|---|
| P2.26 | Công tắc toàn cục `autoSendEnabled` (mặc định tắt). Tắt thì chế độ Tự động tự hạ xuống Soạn nháp, kể cả khi luật ghi Tự động | `care_settings`, `care/rules.ts` | Test: tắt thì không có tin tự gửi |
| P2.27 | Gửi tự động có độ trễ `autoDelaySeconds` (10 giây): tạo dòng `care_outbox` với `send_at`; UI hiện đếm ngược và nút Huỷ; Huỷ hoặc tiếp quản hoặc người thật nhắn trong lúc chờ thì `cancelled` | `care/outbox.ts`, UI | Test thời gian giả: huỷ thành công; sau `send_at` không huỷ được; người thật nhắn thì bị huỷ |
| P2.28 | Quay về nháp khi: từ khoá cần duyệt, `handoff`, kiểm tra trước khi gửi lỗi, giờ nghỉ, vượt trần, nick bị khoá, tin có ảnh bot không đọc được. Mỗi lần ghi lý do | `care/auto-gate.ts` | Test bảng đủ từng điều kiện |
| P2.29 | Từ khoá cần duyệt và trần câu trả lời/ngày/hội thoại chỉnh được ở màn Quy tắc | UI + `care_settings` | Ảnh chụp |
| P2.30 | Kịch bản thử tay đầy đủ (mục 4) và dừng khẩn: một nút "Dừng tất cả bot" ở sidebar | UI | Thử tay đạt các bước, ghi lại kết quả vào PR |

Rủi ro chung của P2:

| Rủi ro | Cách giảm |
|---|---|
| Khoá nick Zalo (quan trọng nhất) | Làm P2.10 trước khi bật gửi; thử với nick phụ; mặc định tắt gửi và tắt tự động; không mở nick ở nơi khác |
| `zca-js` là thư viện không chính thức, Zalo đổi giao thức là hỏng | Daemon tách riêng; cô lập sau giao diện `ZaloTransport` để thay được; có transport giả cho test; theo dõi bản `zca-js` mới |
| Phiên Zalo hết hạn | Daemon báo `status=expired`, Cần bạn "đăng nhập lại QR" |
| Giấy phép AGPL | Mục 2 và P2.0 |
| GenBot giới hạn 10 lượt/phút | Hàng đợi; nhiều khách nhắn cùng lúc thì chậm hơn, không mất tin. Cần đo với tải thật |
| Bot trả lời sai, hứa giá | Mặc định nháp; chỉ dẫn "không bịa giá"; số liệu "gửi nguyên" để quyết bật tự động |
| Prompt injection từ nội dung khách | Dữ liệu khách luôn trong `<untrusted>`; kết quả bot qua zod; bot không có công cụ |
| Mất tin khi server tắt | Daemon độc lập, tin ghi thẳng vào SQLite; server đọc bù khi bật lại (con trỏ checkpoint) |
| Dữ liệu cá nhân khách | Nội dung tin mã hoá; không ghi log nội dung; chủ xoá được từng hội thoại |

#### Chuyển dữ liệu từ `old/data`

Có `old/data/aios.db` và `old/data/modules/{care,zalo,...}`. Phiên Zalo và nội dung tin được mã hoá bằng `AIOS_ENCRYPTION_KEY` cũ. Chưa thấy nội dung DB nên chưa biết có bao nhiêu dữ liệu (cần kiểm: đếm bảng `zalo_*`, `care_*`).

Hai phương án (câu hỏi 1): bắt đầu sạch, hoặc nhập qua `scripts/import-old.ts`. Nếu nhập:

- Chỉ đọc DB cũ (mở `readonly`), làm trên bản sao.
- Chuyển: nick (không chuyển phiên đăng nhập, bắt quét QR lại, vì phiên gắn khoá cũ và daemon mới), hội thoại, tin, từ chối nhận tin, khách và nhãn, việc chăm sóc.
- Cần khoá cũ để giải mã tin. Nếu không có thì chỉ chuyển dữ liệu không mã hoá.
- Chạy được nhiều lần (idempotent theo `ext_id`).
- Báo cáo số lượng đã chuyển, bỏ qua, lỗi.

### P3. Sales/CRM

Mục tiêu: mỗi khách một hồ sơ chung cho các kênh, có giai đoạn, việc, đơn hàng. Hộp thư (P2) gắn với khách ở đây.

Sự thật từ `old/modules/crm/README.md` và `old/modules/care/README.md`:

- Giai đoạn: `moi`, `dang-tu-van`, `da-bao-gia`, `dat-coc`, `da-chot`, `mat`.
- Hồ sơ: tên, SĐT, công ty, nguồn, nhãn, người phụ trách, nhu cầu, ghi chú nội bộ, lịch sử thay đổi. Các kênh của cùng một người được liên kết.
- Việc chăm sóc: nhắc theo khách, có hạn, quá hạn.
- Đơn hàng do chủ tự ghi nhận (số tiền đồng, ngày đặt, hạn trả, ngày trả, ghi chú). Chưa có nhập từ bảng tính. Không có lệnh cho agent tạo đơn.
- Xếp hạng chỉ tính cho khách có ít nhất một đơn. Bốn tiêu chí 0 đến 10 với trọng số mặc định 40, 20, 25, 15 (tổng phải bằng 100): Doanh thu, Trả đúng hạn (số đơn trễ 0 là 10, 1 là 6, 2 là 3, từ 3 là 0), Giới thiệu (0, 1, 2, từ 3 người là 0, 5, 8, 10), Dễ phục vụ (chủ chấm tay; chưa chấm thì chưa có hạng). A là 20% đứng đầu, B 30% kế tiếp, còn lại C.
- Điểm chung nhóm A chỉ nêu khi có ít nhất 2 khách nhóm A có, ít nhất nửa nhóm A có, và rõ nhiều hơn nhóm còn lại; nhóm A dưới 5 khách ghi "Giả thuyết, cần thêm dữ liệu".

Bảng: `crm_customers(id, name, phone, company, source, stage, owner, needs, notes, created_at, updated_at)`, `crm_customer_links(customer_id, channel, account_id, peer_id)`, `crm_tags`, `crm_customer_tags`, `crm_followups(id, customer_id, text, due_at, done_at)`, `crm_orders(id, customer_id, amount_vnd, ordered_at, due_at, paid_at, note)`, `crm_ratings(customer_id, ease_score)`, `crm_changes(id, customer_id, field, old, new, at)`, `crm_settings` (trọng số).

| Task | Việc | File / route | Xong khi |
|---|---|---|---|
| P3.1 | Migration và API khách: tạo, sửa, xoá, tìm; nhật ký thay đổi mỗi lần sửa | `features/crm/`, shared `crm.ts` | Test CRUD và `crm_changes` |
| P3.2 | Liên kết kênh: tạo khách từ hội thoại Zalo (một nút trong Hộp thư), gộp hai khách (xem bên dưới), gợi ý trùng theo SĐT | `crm/links.ts` | Test gộp: tin, việc, đơn chuyển hết sang khách giữ lại; không mất dữ liệu |
| P3.3 | Giai đoạn: bảng Kanban sáu cột, kéo thẻ hoặc chọn ở ô trên thẻ (dùng được trên điện thoại), lỗi thì thẻ về chỗ cũ | `web/features/crm/` | Ảnh chụp; test chuyển giai đoạn ghi `crm_changes` |
| P3.4 | Hồ sơ khách 360: thuộc tính, nhu cầu, ghi chú, nhật ký, các kênh liên kết, nút "Mở cuộc chat" sang Hộp thư; cột phải của Hộp thư hiện tóm tắt khách | `web/features/crm/`, `care/` | Ảnh chụp |
| P3.5 | Việc chăm sóc: thêm, xong, dời hạn; mục "Cần chăm hôm nay" và quá hạn; việc quá hạn lên Cần bạn | `crm/followups.ts` | Test quá hạn theo múi giờ |
| P3.6 | Đơn hàng: ghi nhận, sửa, xoá; tổng đã mua trên hồ sơ | `crm/orders.ts` | Test; không có route cho bot tạo đơn |
| P3.7 | Xếp hạng và Khách tốt nhất: port hàm tính điểm, hạng, điểm chung nhóm A từ `old/modules/crm/server/` (`score.ts`, `ranking.ts`, `traits.ts`), kèm ca test | `crm/ranking.ts` | Test đúng các con số nêu trên; màn hiện hướng dẫn khi chưa có đơn |
| P3.8 | Bot đề xuất nhu cầu và nhãn từ hội thoại (chỉ gợi ý, chủ bấm nhận); chỉ khi chủ bấm | `crm/suggest.ts` | Test: bot không ghi thẳng vào hồ sơ |
| P3.9 | Nhập khách từ CSV (tuỳ chọn) và xuất CSV | `crm/import.ts` | Test với file mẫu |

Rủi ro: trùng khách khi một người có nhiều kênh hoặc đổi SĐT. Làm gộp có thể hoàn tác (giữ bản ghi gộp trong `crm_changes`). Số điện thoại Zalo không phải lúc nào cũng có. Cần kiểm xem `zca-js` trả SĐT trong trường hợp nào.

### P4. Dream 100

Mục tiêu: theo dõi tới 100 kênh mẫu, mỗi sáng quét video mới, tìm video vượt trội so với chính kênh, mổ xẻ, gắn nhãn, đề xuất ý tưởng.

Sự thật từ `old/modules/dream/README.md`:

- **Nguồn miễn phí trước.** YouTube dùng RSS (15 video gần nhất, có lượt xem). TikTok dùng `yt-dlp` (đọc trang kênh công khai, không đăng nhập, `--ignore-config --no-cookies`; lần quét đầu lấy 30 video, RSS lấy 15). Douyin dùng một API tự chạy bằng Docker (Evil0ctal/Douyin_TikTok_Download_API, Apache-2.0) với cookie tài khoản phụ; chấm theo điểm tương tác: thích + 3 lần bình luận + 4 lần chia sẻ + 2 lần lưu. Instagram và Facebook bản cũ dùng Apify (chưa có nguồn miễn phí).
- **Apify và Treg chỉ là dự phòng có ngân sách.** `apify_budget_usd` và `treg_budget_usd` mặc định 0 (không dùng). Apify giữ trước `apify_reserve_usd` mỗi lượt. Treg: mỗi lượt giữ trước 0,01 USD trong sổ chi chung, gửi số đó làm trần (`X-Treg-Route-Max-Cost`). "treg" là cổng API trả tiền theo lượt treg.to.
- Thiếu `yt-dlp` thì kênh TikTok chờ và báo, **không tự chuyển sang Apify**. Chưa cho phép Treg thì chờ và báo Cần bạn, **không tự chuyển sang Apify**. Một nguồn hết ngân sách chỉ dừng nguồn đó.
- Chấm điểm: so với trung vị video cùng độ tuổi của chính kênh; nhóm tuổi chưa đủ 5 video thì dùng nhóm gộp (dưới 10 ngày, từ 10 ngày). Chỉ video từ 1.000 lượt xem mới được chọn để mổ xẻ. Ngày đăng TikTok thiếu thì đọc từ mã video.
- Mọi lượt trả phí ghi vào sổ chi `collect_spend`: giữ tiền trước, ghi mã lượt chạy ngay khi có, chốt bằng chi phí nhà cung cấp báo. Lượt bị từ chối tính 0, lượt mất trả lời tính bằng số đã giữ.
- Bot không có hành động nào để thêm kênh, chạy quét, tiêu tiền hay sửa công thức. Tiêu đề và chú thích lấy từ mạng là dữ liệu không tin cậy; phụ đề khi gắn nhãn cũng bọc `untrusted`.
- Pipeline mổ xẻ: tải video, đo nhịp cắt (ffmpeg), gắn nhãn, xoá file. Video cùng nhãn thành công thức (chủ duyệt); mỗi sáng đề xuất bài theo công thức; bài đăng xong so với kỳ vọng của công thức.

Bảng: `dream_channels(id, platform, handle, url, source, last_scan_at, last_error)`, `dream_videos(id, channel_id, ext_id, title, published_at, views, likes, comments, shares, saves, score, age_bucket)`, `dream_analyses(video_id, cuts_json, labels_json, analyzed_at)`, `dream_formulas(id, slug, name, status[draft|approved], version)`, `dream_ideas(id, formula_id, text, day)`, `dream_scan_runs(id, started_at, source, status[ok|budget|partial|waiting], note)`, `collect_spend(id, source, run_id, reserved_usd, final_usd, status, at)`, `dream_settings`.

| Task | Việc | File / route | Xong khi |
|---|---|---|---|
| P4.1 | Migration và CRUD kênh (thêm một link, nhập nhiều link trong Dialog); tối đa 100 kênh | `features/dream/channels.ts` | Test; UI: bảng kênh, Dialog thêm kênh (không để form dài đẩy bảng xuống) |
| P4.2 | Nguồn YouTube RSS: lấy 15 video, lượt xem | `dream/sources/youtube-rss.ts` | Test với XML mẫu; thử tay với một kênh thật |
| P4.3 | Nguồn TikTok qua `yt-dlp`: kiểm có cài chưa, chạy với cờ không cookie, 30 video lần đầu; thiếu thì trạng thái `waiting` và Cần bạn | `dream/sources/tiktok-ytdlp.ts` | Test bằng `yt-dlp` giả; thử tay |
| P4.4 | Chấm điểm: trung vị theo độ tuổi, nhóm gộp khi dưới 5 video, ngưỡng 1.000 lượt xem; port từ `old/modules/dream/server/outliers.ts` và `scan.ts` | `dream/outliers.ts` | Test số cụ thể: nhóm đủ 5, thiếu 5, dưới 1.000 |
| P4.5 | Lịch quét mỗi sáng (cron trong server, giờ chủ chọn, mặc định tắt), nút "Quét ngay", nhật ký từng lượt, lỗi từng kênh không dừng kênh khác | `dream/scan.ts`, `workers/` | Test với nguồn giả: một kênh lỗi, các kênh khác vẫn xong |
| P4.6 | Video nổi bật: danh sách có tìm, lọc, ngăn chi tiết (Sheet) | `web/features/dream/` | Ảnh chụp |
| P4.7 | Mổ xẻ: tải về (tạm), đo nhịp cắt bằng ffmpeg, bot GenBot gắn nhãn từ tiêu đề và phụ đề (bọc `untrusted`), xoá file | `dream/analyze.ts` | Test với ffmpeg giả; file tạm bị xoá kể cả khi lỗi |
| P4.8 | Công thức và đề xuất mỗi sáng: nhóm video cùng nhãn thành công thức nháp, chủ duyệt, bot gợi ý ý tưởng theo công thức. Bot không có hành động tiêu tiền hay sửa công thức | `dream/formulas.ts`, `ideas.ts` | Test: ý tưởng chỉ dùng công thức đã duyệt |
| P4.9 | Sổ chi và ngân sách: `collect_spend`, giữ tiền trước, trần tháng; Apify và Treg chỉ bật khi chủ đặt ngân sách khác 0 và (với Treg) cho phép Dream dùng Treg; không tự chuyển nguồn | `dream/spend.ts`, `sources/apify.ts`, `sources/treg.ts` | Test: ngân sách 0 thì không gọi; hết ngân sách dừng đúng nguồn; Treg chưa cho phép thì `waiting`, không rơi sang Apify; lượt mất trả lời tính bằng số đã giữ |
| P4.10 | Nguồn Douyin (tự chạy) và Instagram/Facebook qua Apify: làm sau, cần chủ xác nhận có dùng không (câu hỏi 9) | `dream/sources/` | Theo câu trả lời |
| P4.11 | Dán link video tay để mổ xẻ ngay (không cần theo dõi kênh) | UI + `dream/manual.ts` | Test |

#### P4 mở rộng (01/12): từ nghiên cứu đến kịch bản

Chủ xem demo một app nghiên cứu nội dung và duyệt làm theo luồng: Kênh → Video → Phân tích → Kho hook / Ý tưởng → Tự động → Kịch bản. Thay P4.7, P4.8 và P4.11 ở bảng trên ("công thức" trở thành Kho hook + kiểu kể chuyện). Quyết định mặc định khi chủ bảo "code đi": chỉ YouTube + TikTok (Instagram để sau vì chưa có nguồn miễn phí), AI qua GenBot vai trò `noi-dung`, chữ trên hình đọc bằng `tesseract`, lời thoại lấy phụ đề có sẵn hoặc chạy `whisper` trên máy.

Bảng mới: migration `006_dream_studio.sql` (`dream_analyses`, `dream_hooks`, `dream_ideas`, `dream_rules`, `dream_scripts`, `dream_saved_filters`; thêm `followers`, `grp` cho kênh; `shares`, `description`, `duration_s`, `manual` cho video; kênh ẩn `_manual` chứa video dán tay). Kiểu dùng chung: `packages/shared/src/dream.ts`. Hợp đồng API: `studioApi` trong `apps/web/src/features/dream/dream-api.ts`.

| Task | Việc | File |
|---|---|---|
| D1 | Tab Video: cột lọc trái (nhiều kênh, nhóm, từ khoá, khoảng ×/lượt xem/tương tác %, N ngày, đã/chưa phân tích), lưu bộ lọc, sắp xếp theo tương tác, xuất CSV, dán link video lẻ | `dream/service.ts`, `routes.ts`; web `videos-tab.tsx` |
| D2 | Kênh: dán nhiều link, số người theo dõi, nhóm kênh, lọc theo cỡ kênh | `service.ts`; web `channels-tab.tsx` |
| D3 | Phân tích sâu: tải tạm → phụ đề/whisper → nhịp cắt ffmpeg → OCR tesseract → GenBot trả JSON (tóm tắt, vì sao thắng, hook nói/chữ/công thức, kiểu kể chuyện, bố cục, góc khai thác) → xoá file. Hàng đợi chạy từng video | `dream/analyze.ts`, `analyze-routes.ts`; web `analysis-sheet.tsx` |
| D4 | Kho hook: lưu công thức hook từ video đã phân tích | `dream/library.ts`; web `hooks-tab.tsx` |
| D5 | Ý tưởng: Hộp thư / Đã chọn / Đã bỏ, ghi chú, góc khai thác, phím tắt | `library.ts`; web `ideas-tab.tsx` |
| D6 | Tự động: quy tắc (×, lượt xem, tương tác, tuổi, giới hạn/ngày) chạy sau lượt quét → tự phân tích → vào Ý tưởng | `library.ts` (`runRules`); web `rules-tab.tsx` |
| D7 | Kịch bản 4 bước Chủ đề → Tư liệu → Hook (sinh từ Kho hook, ghi "lấy cảm hứng từ @kênh") → Kịch bản (chat để sửa, viết lại); "Giọng của tôi" | `library.ts`; web `scripts-tab.tsx`, `persona-dialog.tsx` |
| D8 | Xuất cho AI (markdown đủ phân tích + lời thoại), CSV | `analyze.ts`, `service.ts` |

Rủi ro:

- `yt-dlp` hỏng khi TikTok đổi giao diện. Giữ nguồn sau giao diện `Source`, báo lỗi từng kênh.
- Lượt xem TikTok có thể không đủ để chấm. Đã có luật "chưa đủ video thì dùng nhóm gộp".
- Tải video có thể vướng điều khoản nền tảng và dung lượng. Chỉ tải để đo rồi xoá, ghi trong cài đặt (cần chủ xác nhận cách dùng, câu hỏi 9).
- Treg và Apify: bản cũ **chưa thử với tài khoản thật** (`BAO-CAO-27-11.md`). Dự phòng nên mặc định tắt.

### P5. Marketing

> Cập nhật 01/12/2026: nguồn dữ liệu chọn **Rocket AI** (MCP qua HTTP, `aios.rocketai.dev/api/mcp`, một token Bearer, chủ dán ở màn Kênh & kết nối). Rocket đã nối sẵn các Page, lịch đăng, số tin nhắn và Facebook Ads. Không cần tạo app Facebook (thay cho câu hỏi 5). Đã làm 3 màn: `/social` (Cần bạn, Tổng quan, Lịch, Bài đăng), `/marketing/channels`, `/marketing/ads` (chỉ đọc, luật R1, R2, R4). Rocket không trả reach, người theo dõi, tần suất, giai đoạn học, nên R3 và R5 chưa làm được. Composio/Treg để dự phòng khi cần các số đó. Code: `apps/server/src/marketing/`, `apps/web/src/features/marketing/`, `packages/shared/src/marketing.ts`, migration `007_marketing.sql`.


Mục tiêu: soạn, lên lịch, đăng bài Facebook Page; trả lời bình luận; học từ bài đã đăng. Ads để sau.

Sự thật từ `old/modules/marketing/README.md`:

- Bản cũ nối Facebook qua Composio (toolkit `facebook`). Thao tác cần quyền Page (xoá bài, đọc bình luận, trả lời, thích, ẩn) đi qua Graph API với token Page lấy từ danh sách Page quản lý (chỉ giữ trong bộ nhớ), vì đã kiểm chứng thật rằng tool Composio tương ứng lỗi quyền.
- Media nằm trên máy, tải lên lúc đăng. App tự đăng đúng phút hẹn (không dùng lịch hẹn của Facebook). Reels đăng như video dọc thường (Composio chưa có Reels). Duyệt bài bật theo từng Page, mặc định bật. Dashboard mỗi lần một Page.
- Bình luận AI thứ tự: spam thì ẩn; phàn nàn thì chuyển người và báo Cần bạn; từ khoá thì trả lời theo mẫu xoay vòng; bot khi bình luận từ N chữ hoặc có "?"; còn lại bỏ qua. Giới hạn số trả lời mỗi giờ và mỗi người mỗi bài. Không trả lời bình luận có từ trước khi bật.
- Trả lời riêng qua inbox: chưa thử thật.
- Số đo bài: lượt xem lấy `post_total_media_view_unique` loại lifetime; Reels lấy từ `video_insights`.
- Chỉ thử thật trên Page thử "Ninh Bình Home" (đăng rồi xoá), chỉ khi chủ cho phép.
- Bản cũ ghi "Học từ bài đăng": mỗi bài thành ghi chú có số đo, sổ bài học, tổng kết tuần, điểm "khớp sổ bài học x/y" khi soạn (`old/modules/learn`; cần đọc thêm khi làm).
- Ads bản cũ chỉ đọc, quy tắc R1 đến R5 viết trong code (ví dụ R1: tiêu từ 2 lần CPA mục tiêu mà 0 kết quả thì tắt). Cả 5 kết nối Meta Ads bản cũ đã hết hạn.

Câu hỏi lớn: **có giữ Composio không.** Bản mới không còn hệ thống tích hợp. Phương án A: gọi thẳng Facebook Graph API bằng token Page (bản cũ vẫn phải dùng Graph cho nhiều thao tác). Phương án B: giữ Composio chỉ cho đăng bài. Đề xuất A để bớt một phụ thuộc, nhưng đòi chủ tạo app Facebook và lấy token (cần chủ quyết, câu hỏi 5).

| Task | Việc | File / route | Xong khi |
|---|---|---|---|
| P5.1 | Kết nối Facebook: lưu token mã hoá, danh sách Page, bật/tắt từng Page, giọng thương hiệu | `features/marketing/pages.ts` | Test với Graph giả; lỗi token hiện thông báo rõ |
| P5.2 | Kho nội dung: bài nháp, thư viện ảnh/video (file trên máy `data/media/`), trạng thái | `marketing/content.ts`, UI | Test CRUD; ảnh chụp |
| P5.3 | Bot soạn bài: khung chat soạn nội dung, bot trả bài đề xuất, chủ bấm lưu vào Kho. Bot không có quyền đăng | `marketing/compose.ts` | Test: không đường code nào để bot đăng |
| P5.4 | Lịch đăng: bộ đăng chạy mỗi phút, đăng chữ, ảnh, album, video; duyệt theo từng Page (mặc định bật); lỗi đăng lên Cần bạn | `marketing/publisher.ts` | Test thời gian giả: đăng đúng phút, không đăng hai lần, lỗi thử lại có giới hạn |
| P5.5 | Đăng thử thật trên Page thử rồi xoá (chỉ khi chủ cho phép) | thủ công | Ghi kết quả vào PR |
| P5.6 | Đồng bộ số đo bài: lượt xem, tương tác theo mốc, Reels qua `video_insights` | `marketing/insights.ts` | Test ánh xạ trường |
| P5.7 | Bình luận AI: quy tắc theo Page (spam, phàn nàn, từ khoá, bot), giới hạn giờ và theo người, bỏ bình luận cũ, nhật ký, màn thử quy tắc dùng chung một hàm với bộ chạy thật | `marketing/comments/` | Test từng nhánh theo thứ tự; bot trả JSON kiểm bằng zod; ẩn spam và trả lời qua token Page |
| P5.8 | Học từ bài đăng: mỗi bài đã đăng thành bản ghi có số đo; sổ bài học; tổng kết tuần; "khớp sổ bài học" khi soạn (cần đọc `old/modules/learn/`) | `marketing/learn/` | Theo chi tiết đọc được; làm sau P5.7 |
| P5.9 | Liên kết Dream 100: ý tưởng và công thức đã duyệt đổ vào Kho nội dung làm đề bài, giữ dòng dõi (công thức, video nguồn) | `marketing/lineage.ts` | Test: dòng dõi chỉ đặt lúc tạo |
| P5.10 | Ads (sau): chỉ đọc, ảnh chụp mỗi giờ, quy tắc R1 đến R5 viết trong code có test. Chỉ làm khi chủ yêu cầu | `features/ads/` | Theo câu hỏi 10 |

Rủi ro: token Facebook hết hạn; Page thử là nơi duy nhất được thử; Facebook đổi quyền app; trả lời riêng qua inbox chưa từng thử.

### P6. Kho kiến thức (port đủ từ `old/src/shared/brain*.ts`, `notes.ts`, trang Brain cũ)

Chủ quyết ngày 01/12/2026: mang đủ Second Brain cũ. Ghi chú là file `.md` trên máy, nhiều thư mục, trỏ được vào vault Obsidian. Bot GenBot tra kho trước khi trả lời.

| Task | Việc | File / route | Xong khi |
|---|---|---|---|
| P6.1 | Thư mục kiến thức khai báo trong `data/brain.yaml` (mặc định `data/brain/ca-nhan`); thêm, sửa, gỡ thư mục; duyệt thư mục trên máy. Không bao giờ xoá file của chủ | `brain/folders.ts`, `/api/brain/folders`, `/api/brain/dirs` | Test CRUD yaml, chặn trùng id/đường dẫn |
| P6.2 | Chỉ mục FTS5 tiếng Việt bỏ dấu, `[[liên kết]]`, backlink, cây, đồ thị (tối đa 5000 nút), đánh chỉ mục lại tăng dần | `brain/index.ts`, migration `011_brain.sql` | Test tìm có dấu/không dấu, backlink, đồ thị |
| P6.3 | Dịch vụ ghi duy nhất: ghi atomic, chống ghi đè (hash/mtime → 409), kiểm quyền bot, `cong-thuc/` chỉ đọc với bot, chặn thoát khỏi thư mục | `brain/notes.ts` | Test xung đột, đường dẫn `..`, quyền |
| P6.4 | Lịch sử git: chỉ khi thư mục tự là gốc repo; commit gộp 2 giây, chỉ stage file app ghi; hoàn tác một lần sửa | `brain/git.ts`, `/api/brain/revert` | Test với repo tạm |
| P6.5 | Theo dõi sửa ngoài app (Obsidian, git pull) bằng chokidar, đánh chỉ mục lại trong ~1 giây, bỏ qua file app vừa ghi; SSE `/api/brain/events` | `brain/watch.ts`, `brain/feature.ts` | Test sửa file → tìm thấy nội dung mới |
| P6.6 | Bot tra kho: `runBotForRole`/`runBotById` gắn khối "Kho kiến thức" (đánh dấu dữ liệu không tin cậy) theo quyền đọc của bot, vừa giới hạn 20.000 ký tự; đếm lượt dùng (hits) và lượt thiếu (misses kèm câu hỏi) | `brain/context.ts`, `brain/usage.ts`, `bots/service.ts` | Test khối vừa ngân sách, đếm hits |
| P6.7 | Quyền bot theo thư mục (mặc định đọc hết, không ghi) | `brain_bot_access`, `/api/brain/access` | Test |
| P6.8 | Màn `/brain`: cây ghi chú + soạn markdown (xung đột hiện rõ), tìm kiếm, cột thông tin (backlink, bot dùng, lịch sử + hoàn tác, câu hỏi bot thiếu), đồ thị (tất cả / AI dùng hôm nay / còn thiếu), tab Thư mục & quyền bot | `features/brain/` | Typecheck, build, thử tay |

---

## 4. Kiểm thử và tiêu chí chạy thật

### Test tự động

Chạy bằng `npm run typecheck` và `npm test` ở gốc. Mỗi task thêm test cùng PR.

| Lớp | Cách | Ví dụ |
|---|---|---|
| Hàm thuần | Vitest, không DB | Bộ lọc rẻ, giờ nghỉ qua nửa đêm, chấm điểm Dream, xếp hạng CRM, tính trần chống khoá |
| Server | Vitest + SQLite bộ nhớ + thời gian giả | Hàng đợi gửi đúng một lần, huỷ tự động, ngân sách |
| Biên ngoài | Bản giả: GenBot giả (HTTP), Zalo transport giả, Facebook Graph giả, `yt-dlp`/ffmpeg giả | Lỗi 401/403/429, rớt kết nối, trả JSON hỏng |
| Daemon | Daemon giả cho supervisor; daemon thật chạy với transport giả | Bật, sập, bật lại, tắt sạch |
| Web | Test component chính và hàm; ảnh chụp bằng Playwright hoặc claude-in-chrome (chốt khi làm P1.6) | Nhãn bot ở hộp thư, hiện nháp |
| An ninh | Test riêng: không khoá trong log và API; tin của bot không vào outbox khi chế độ nháp; dữ liệu khách nằm trong `<untrusted>` | |
| Giấy phép | `check-provenance` | |

Điều kiện chặn merge: `typecheck` xanh, `test` xanh, `check-provenance` sạch, có ảnh chụp cho task có UI.

### Kịch bản thử tay với nick Zalo phụ

Dùng nick phụ chỉ để thử, không dùng nick bán hàng chính. Chuẩn bị: một điện thoại có nick khách thử, nick phụ chạy trong app, không mở Zalo Web hoặc PC của nick phụ. Ghi kết quả vào PR.

Sau lát 1:
1. Quét QR, trạng thái thành "Đã kết nối". Nhắn từ nick khách: tin hiện trong 5 giây.
2. Tắt server, nhắn 3 tin, bật lại: cả 3 tin xuất hiện, không trùng.
3. Tắt daemon thủ công (kill): tự bật lại trong vài giây, có Cần bạn nếu sập liên tiếp.
4. Nhắn từ chính điện thoại của nick phụ: hiện "gửi ngoài app".

Sau lát 2:
5. Gửi tay một tin: tới nick khách đúng một lần. Bấm gửi hai lần nhanh: vẫn một tin.
6. Đổi giờ nghỉ cho phủ giờ hiện tại: gửi bị chặn kèm lý do tiếng Việt.
7. Hạ trần ngày của nick phụ xuống 3: tin thứ 4 bị chặn.
8. Nick khách nhắn "đừng nhắn nữa": nick bị đánh dấu từ chối; gửi tay tới đó bị chặn.

Sau lát 3:
9. Nick khách hỏi một câu thường: có nháp trong vài chục giây; Duyệt thì tới nick khách; chưa duyệt thì không có tin nào.
10. Nhắn "ok": không có nháp (bộ lọc rẻ), `care_activity` ghi lý do.
11. Nhắn "cho tôi gặp nhân viên": bot dừng 60 phút, chuyển chủ, có Cần bạn.
12. Nhắn nhiều tin liền: chỉ một lượt bot.
13. Trả lời tay trong lúc bot đang soạn: nháp của bot bị bỏ; sau đó bot nhường 30 phút.
14. Tắt GenBot: hội thoại giữ ở "Cần trả lời", Cần bạn báo lỗi, không lặp vô hạn. Bật lại thì chạy tiếp.
15. Hỏi giá một món không có trong chỉ dẫn: bot không bịa, trả `handoff` hoặc nháp hỏi lại.

Sau lát 4 (chỉ khi chủ đồng ý):
16. Bật `autoSendEnabled`, đặt hội thoại thử ở Tự động: tin tới sau 10 giây; bấm Huỷ trong 10 giây thì không gửi.
17. Gặp từ khoá cần duyệt hoặc trong giờ nghỉ: quay về nháp.
18. Nút "Dừng tất cả bot": không tin nào gửi nữa.

### Tiêu chí chạy thật (đo được)

| Mốc | Tiêu chí |
|---|---|
| P1 | Ping bot GenBot thật thành công; khoá không xuất hiện ở bất kỳ API, log, file nào (grep); GenBot hiện trong iframe; GenBot tắt thì báo rõ |
| P2 lát 1 | 3 ngày nick phụ không mất tin; hồi phục sau tắt server |
| P2 lát 2 | 7 ngày gửi tay không bị Zalo cảnh báo; mọi trần có test |
| P2 lát 3 | 7 ngày soạn nháp; 0 tin gửi khi chưa duyệt; ghi tỉ lệ "gửi nguyên" |
| P2 lát 4 | 14 ngày tự động trên một nhóm hội thoại hẹp mà không có khiếu nại; nút Huỷ và Dừng tất cả hoạt động |
| P3 | Nhập hoặc tạo 20 khách thật, kéo qua các giai đoạn, ghi đơn, xếp hạng khớp tính tay |
| P4 | Quét 10 kênh thật bằng nguồn miễn phí; 0 USD chi khi ngân sách bằng 0 |
| P5 | Đăng một bài thử lên Page thử đúng phút hẹn rồi xoá; bình luận thử được xử lý đúng nhánh |

---

## 5. Việc cần chủ quyết

| # | Câu hỏi | Gợi ý | Ảnh hưởng |
|---|---|---|---|
| 1 | Dùng lại DB cũ (`old/data/aios.db`) hay bắt đầu sạch? | Bắt đầu sạch cho khách và tin; nhập tuỳ chọn nick và danh sách từ chối nhận tin nếu có. Cần biết DB cũ có dữ liệu thật không | P2.9, P3 |
| 2 | Có giữ mã module Zalo AGPL không? | Viết lại sạch lõi chat từ tài liệu `zca-js` (MIT) để tránh AGPL. Nếu chủ muốn nhanh hơn: giữ trong `apps/zalo-daemon` với LICENSE riêng, chấp nhận nghĩa vụ AGPL. Bản cũ cũng đã chờ chủ ký bảng nguồn gốc `old/docs/dev/NGUON-GOC-CODE.md` | P2.0, toàn bộ P2 |
| 3 | Khi nào đồng ý bật chế độ Tự động? | Chỉ sau lát 3 chạy ít nhất 7 ngày với tỉ lệ "gửi nguyên" đủ cao do chủ tự đặt ngưỡng; bắt đầu trên một nhóm hội thoại hẹp | P2 lát 4 |
| 4 | Giấy phép của lõi (bản cũ đang MIT) và kho phát hành (kho này hay kho mới không lịch sử, vì lịch sử còn đường dẫn, email, ảnh cũ)? | Chủ chốt trước khi đưa cho người khác | Phát hành |
| 5 | Facebook: gọi thẳng Graph API hay giữ Composio? | Graph trực tiếp; chủ cần tạo app Facebook và token | P5 |
| 6 | Phạm vi nick Zalo: một nick hay nhiều? | Thiết kế bảng cho nhiều nick, UI lát 1 làm một nick trước | P2 |
| 7 | Bot có trả lời trong nhóm Zalo không? | Chỉ chat 1-1 trước; nhóm chỉ xem | P2 lát 3 |
| 8 | "Một bot một công ty": app này có phục vụ nhiều công ty không? | Một cửa hàng trước | P1.7, mô hình dữ liệu |
| 9 | Dream 100: có dùng Douyin, Instagram, Facebook (cần Apify) và Treg không? Có đồng ý tải video để đo nhịp cắt không? | Chỉ YouTube RSS và TikTok yt-dlp trước | P4 |
| 10 | Ads và Marketing Zalo (mẫu tin, gửi nhóm, sinh nhật) có làm không và khi nào? | Sau P5, không trước | P5.10 |
| 11 | Cổng điều khiển Zalo daemon dùng số nào? (frame proxy đã chốt mặc định 8798) | Đề xuất 4482, cần kiểm không trùng | P1.8, P2.1 |
| 12 | Có cần app điện thoại, thông báo đẩy, đường hầm truy cập từ xa không? | Không trong kế hoạch này | Ngoài phạm vi |
| 13 | Ai ký bảng nguồn gốc code cho các phần port từ `old/`? | Chủ | Phát hành |
| 14 | Chủ có sẵn bot GenBot, khoá Bot API và nick Zalo phụ để thử chưa? | Cần trước P1.4 và P2.3 | Thử thật |

---

## 6. Cách điều phối

### Phân việc

- Mỗi task trong kế hoạch giao cho một agent Sonnet 5.5 chạy bằng CLI.
- Một task một nhánh, một worktree riêng. Tên nhánh theo mã task: `p2.4-zalo-ingest`. Nhánh gốc: `main`.
- Task có phụ thuộc thì làm theo thứ tự trong bảng. Các task không phụ thuộc chạy song song (ví dụ P1.8 với P1.3; P2.12 với P2.10).
- Agent chỉ sửa trong phạm vi file của task. Cần đổi `packages/shared` hay migration của task khác thì nói rõ trong PR, tránh xung đột: mỗi migration một số thứ tự do người điều phối cấp.
- Agent không commit lên `main` và không sửa `old/`.

### Lời giao việc mẫu

Mỗi lời giao gồm: mã task và mục tiêu; file/bảng/route dự kiến; file cũ để đọc ở `old/` (đường dẫn cụ thể); quy tắc nghiệp vụ liên quan chép từ mục 3; tiêu chí xong; điều cấm (không copy file Zalo AGPL, không log khoá hay nội dung tin, bot không được tự gửi).

### Định nghĩa "xong"

Một task xong khi đủ cả ba:

1. `npm run typecheck` qua ở mọi workspace.
2. `npm test` xanh, có test mới cho đúng hành vi của task (ghi danh sách ca kiểm trong PR).
3. Có ảnh chụp màn hình cho task có UI (desktop 1440 × 1000, thêm 390 × 844 cho màn quan trọng), chụp từ app thật đang chạy với dữ liệu mẫu hoặc thật. Task không có UI thì dán đầu ra lệnh kiểm.

Thêm với task chạm Zalo hoặc GenBot thật: ghi kết quả kịch bản thử tay tương ứng ở mục 4, hoặc ghi rõ "chưa thử thật" (bản cũ làm vậy trong `BAO-CAO-27-11.md`; giữ cách trung thực đó).

### Nhịp làm việc

- Người điều phối (agent chính hoặc chủ) giao task, đọc PR, chạy lại `typecheck` và `test` trên nhánh trước khi merge, mở ảnh chụp.
- Hết mỗi giai đoạn: một báo cáo ngắn gồm đã làm, tự quyết, cần chủ quyết, chưa thử thật. Theo mẫu `old/docs/dev/BAO-CAO-27-11.md`.
- Chưa thử với tài khoản thật thì ghi rõ trong tài liệu, không viết như đã chạy được.
- Cập nhật tài liệu này khi quyết định đổi: sửa trực tiếp và ghi ngày ở đầu mục.

### Thứ tự gợi ý cho đợt đầu

1. P0.1 đến P0.7 (có thể song song sau P0.1 và P0.2).
2. P1.1, P1.2 song song; sau đó P1.3 đến P1.6; P1.8, P1.9 song song với P1.3.
3. P2.0 đến P2.2, rồi lát 1 (P2.3 đến P2.9). Dùng thật nhiều ngày trước khi sang lát 2.
4. P3 có thể bắt đầu song song với P2 lát 3 vì độc lập về mã, nhưng P3.2 cần Hộp thư.
5. P4 độc lập, có thể làm song song với P3 nếu có thêm agent.
6. P5 sau cùng.
