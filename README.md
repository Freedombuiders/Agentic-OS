> **Bluewind Agentic OS** · bản riêng cho thương hiệu giày nữ Bluewind, dựng từ Founder Agentic OS.
> Muốn cài cả bộ não và 16 bot, xem [Brain OS Starter](template/brain-os/README.md). Phần riêng của Bluewind (bán hàng đa kênh, tồn kho theo size,
> Zalo OA, Brand Guard, tài liệu thương hiệu, giao diện) được mô tả trong [docs/BLUEWIND.md](docs/BLUEWIND.md).

<p align="center">
  <img src="docs/assets/agentic-os-banner.jpg" alt="Founder Agentic OS: hệ điều hành nơi con người và AI Agents cùng làm việc" width="100%">
</p>

<h1 align="center">Founder Agentic OS</h1>

<p align="center">
  <b>Agent Stack OS giúp founder tăng trưởng gấp 10 lần</b><br>
  bằng cách tạo ra hàng loạt agent và điều phối chúng làm việc cùng nhau.
</p>

<p align="center">
  🚀 <b>Build</b> your AI Workforce &nbsp;·&nbsp; ⚙️ <b>Automate</b> your operations &nbsp;·&nbsp; 📈 <b>Scale</b> your business
</p>

## Cài nhanh Brain OS Starter và 16 bot

Bản mẫu nằm trong [template/brain-os/](template/brain-os/). Bạn có thể tải **Code → Download ZIP** từ nhánh `main`, giải nén rồi mở Terminal tại thư mục có `package.json`. Nếu dùng Git, chạy hai lệnh đầu bên dưới. Nếu đã tải ZIP, bắt đầu từ `npm run brain:setup`.

Cài **Node.js 24**, **Claude Code CLI** (`claude`), **Codex CLI** (`codex`), **Docker** (Docker Desktop / OrbStack — dùng cho máy tính ảo / CUA của GenBot) và **GenBot** cho [macOS Apple silicon](https://github.com/Freedombuiders/genbot-releases/releases/latest/download/GenBot-arm64.dmg) hoặc [Windows x64](https://github.com/Freedombuiders/genbot-releases/releases/latest/download/GenBot-setup.exe) trước:

```bash
# macOS (Windows PowerShell dùng: irm https://claude.ai/install.ps1 | iex && npm.cmd install -g @openai/codex)
curl -fsSL https://claude.ai/install.sh | bash
npm install -g @openai/codex
```

Sau khi đăng nhập `claude` và `codex login`, clone repo và chạy:

```bash
git clone --branch main --single-branch https://github.com/Freedombuiders/Agentic-OS.git
cd Agentic-OS
npm run brain:setup
npm start
```

1. Mở [GenBot riêng của dự án](http://127.0.0.1:9799) và kết nối tài khoản AI, chọn mô hình cho bot.
2. Vào [Bot City](http://127.0.0.1:4580/bot-city) xem nhóm **Brain OS**. Thử hỏi Jarvis “Đội video có ai và ai duyệt cuối? Chỉ lập kế hoạch.”
3. Mở [Kho kiến thức](http://127.0.0.1:4580/brain) để xem 7 tầng của **Brain OS · Não công ty**. Các đội dùng chung tầng 6, kể cả mục **00 Nháp**. Để dùng 14 plugin, mở `data/brain-os/` bằng **Obsidian → Open folder as vault** và đọc **START HERE**.

Lần sau chỉ cần `npm start`. Bản cài tạo 16 bot và gắn 50 skill video. [Cài đặt từng bước](INSTALLATION-GUIDE.md).

### Cài Google Flow MCP

Khi cài AIOS kèm Google Flow, agent lấy mã từ repo GitHub riêng và build trước khi chạy AIOS. Chạy từ thư mục gốc của AIOS. Nếu `vendor/flow-mcp` đã có một bản cài, dùng hai lệnh npm để build lại. [Repo GTAI-1/flow-mcp](https://github.com/GTAI-1/flow-mcp)

```bash
git clone --depth 1 https://github.com/GTAI-1/flow-mcp.git vendor/flow-mcp
npm --prefix vendor/flow-mcp ci --include=dev
npm --prefix vendor/flow-mcp run build
```

AIOS đăng ký MCP `flow` với GenBot khi khởi động. Mở **Video Studio › Flow Studio › Kết nối** để kiểm tra và đăng nhập Google. [Hướng dẫn Flow MCP](docs/FLOW.md#cài-một-lần)

## Tính năng

| | |
|---|---|
| 🤖 **AI Workforce** | Mỗi agent là một bot GenBot có vai trò riêng: chăm sóc khách, nội dung, trợ lý |
| ⚡ **Workflows & Automation** | Quy tắc tự động, lịch quét mỗi sáng, hàng đợi việc cho agent |
| 🧠 **Knowledge & Memory** | Kho hook, ý tưởng, phân tích video, giọng thương hiệu của chính bạn |
| 📊 **Business Operations** | Chăm sóc Zalo, khách hàng (CRM), Dream 100, Marketing |
| 🧩 **Apps & Integrations** | GenBot, Zalo, YouTube, TikTok, Facebook |

---

Ứng dụng chạy trên máy cá nhân: chăm sóc khách qua Zalo, quản lý khách (CRM), theo dõi kênh mẫu (Dream 100), làm nội dung marketing. Mọi agent AI là bot GenBot, gọi qua Bot API.

Đây là bản làm lại từ đầu (React 19 + Hono + SQLite). Code cũ (Preact, kiến trúc module SDK) nằm ở `old/`, giữ làm tài liệu tham khảo.

## Cấu trúc

| Thư mục | Nội dung |
|---|---|
| `apps/web` | Giao diện: Vite, React, TypeScript, Tailwind 4, shadcn/ui, react-router, TanStack Query |
| `apps/server` | API: Hono, better-sqlite3, cổng 4580, chỉ bind `127.0.0.1` |
| `template/brain-os/vault` | Vault mẫu CIRCLE, JD, plugin và skill. Bản làm việc ở `data/brain-os/` |
| `packages/shared` | Schema zod dùng chung giữa web và server |
| `vendor/flow-mcp` | Thư mục clone repo Google Flow MCP trên máy cài |
| `docs/KE-HOACH.md` | Kế hoạch chi tiết theo giai đoạn |
| `old/` | Bản cũ |

## Chạy

Khuyên dùng Node.js 24. Các lệnh dưới đây chạy ứng dụng cơ bản. Nếu đã cài thư viện, dùng `npm run brain:sync` để thêm vault và đội 16 bot mà không cần cài lại.

### Máy mới (macOS hoặc Windows)

Cho AI agent (Claude Code, Codex…) làm tự động từ A–Z:
- **Cài mới trọn bộ:** *"Đọc [setup.md](setup.md) và tự động cài đặt Founder Agentic OS trên máy tôi từ A đến Z."*
- **Gán domain Cloudflare (HTTPS):** *"Đọc [docs/CLOUDFLARE-DOMAIN.md](docs/CLOUDFLARE-DOMAIN.md) và tự động gán domain tenmien.vn bằng cloudflared CLI."*
- **Cập nhật bản mới (giữ nguyên code tự vibe-coding):** *"Đọc [docs/UPDATE.md](docs/UPDATE.md) và tự động cập nhật bản mới từ origin/main, sao lưu và giữ nguyên toàn bộ code tôi đã vibe-coding."*

Hoặc tự cài tay (chi tiết trong [INSTALLATION-GUIDE.md](INSTALLATION-GUIDE.md)):

1. Cài app GenBot: [macOS Apple silicon](https://github.com/Freedombuiders/genbot-releases/releases/latest/download/GenBot-arm64.dmg) hoặc
   [Windows x64](https://github.com/Freedombuiders/genbot-releases/releases/latest/download/GenBot-setup.exe)
   vào vị trí mặc định. AIOS dùng bản server đi kèm app với dữ liệu riêng của dự án.
2. `git clone` repo, rồi `npm install` (tự build `packages/shared`) và `npm run dev`.
3. Lần chạy đầu server tự tạo `AIOS_ENCRYPTION_KEY` trong `.env`. Giữ file này: mất khoá thì các khoá đã lưu (bot, Zalo,
   Composio) phải nhập lại. Chuyển dữ liệu từ máy cũ thì chép cả `data/` lẫn dòng khoá trong `.env`.
4. Các phần thêm của Video Studio (Talking Head Editor chỉ chạy trên macOS Apple silicon, LumReels, mẫu mua) xem
   `CLAUDE.md` mục "Cài thêm sau khi clone".

### 1. Dev

```bash
npm install
npm run dev
```

- Web: http://localhost:5373 (proxy `/api` sang server `127.0.0.1:4580`)
- Server: http://127.0.0.1:4580

### 2. Chạy thật, một lệnh, một cổng

```bash
npm run setup   # gồm npm install và build
npm start
```

Mở http://127.0.0.1:4580. Server phục vụ luôn `apps/web/dist`.

### Chăm sóc khách hàng

Mở [hộp thư](http://127.0.0.1:4580/care) để kết nối Zalo hoặc page Pancake, chọn GenBot hay Vercel AI SDK cho từng tài khoản. Cả `npm run dev` và `npm start` đều khởi động agent cục bộ ở cổng 8889. Xem [hướng dẫn SQLite, cấu hình và kiểm thử](docs/CARE-SQLITE.md).

### Gửi email từ agent

Vào [Kết nối › Email](http://127.0.0.1:4580/connections?category=email), chọn **SendGrid**, **Resend** hoặc **SMTP**, nhập thông tin gửi và cấp **Toàn quyền**. Mở kết nối vừa tạo và chọn **Gửi thử** để kiểm tra với hộp thư của bạn.

GenBot dùng công cụ `<kết nối>__send_email` qua MCP `aios`. Với Vercel AI SDK, mở [Bot & phân công](http://127.0.0.1:4580/care?tab=bots), bấm tên agent, vào **Email**, chọn địa chỉ gửi và lưu. Xem [cách cấu hình và giới hạn gửi](docs/KET-NOI.md#email).

### Biến môi trường

Bản cài mới lấy cấu hình từ [.env.example](.env.example) và sinh khoá trong `.env` ở gốc.

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `AIOS_ENCRYPTION_KEY` | | Khoá mã hoá dữ liệu nhạy cảm |
| `AIOS_PORT` | 4580 | Cổng server |
| `GENBOT_BASE_URL` | `http://127.0.0.1:9800` | Địa chỉ Bot API của GenBot |
| `AIOS_GENBOT_FRAME_PROXY_PORT` | 8798 | Cổng frame proxy nhúng GenBot |
| `AIOS_GENBOT_UI_URL` | `http://127.0.0.1:9799` | Địa chỉ giao diện GenBot |
| `AIOS_GENBOT_DATA_DIR` | `data/genbot` | Dữ liệu GenBot của riêng bản cài này |
| `AIOS_GENBOT_SERVER_PORT` / `AIOS_GENBOT_WEBHOOK_PORT` | 9799 / 9800 | Khớp với hai URL GenBot khi đổi cổng |
| `AIOS_GENBOT_FRAME_URL` | | Địa chỉ iframe GenBot tuỳ chọn |
| `AIOS_PUBLIC_URL` | | Địa chỉ công khai của AIOS khi truy cập từ xa qua Cloudflare Tunnel (vd `https://os.congty.vn`). Thiếu thì chỉ dùng được trên máy này. Dùng làm `redirect_uri` đăng nhập và Origin hợp lệ |
| `AIOS_GENBOT_PUBLIC_URL` | | Địa chỉ công khai của GenBot (vd `https://bot.congty.vn`): nơi trình duyệt từ xa đăng nhập và nơi khung GenBot nhúng. GenBot phải khởi động với `--sso-redirect <AIOS_PUBLIC_URL>/api/auth/callback` và `--embed-origin <AIOS_PUBLIC_URL>` |
| `AIOS_LOCAL_TRUST` | bật | `0` = tắt "tin trình duyệt chạy thẳng trên máy này" (kể cả đường hầm SSH): mọi người phải đăng nhập bằng GenBot |
| `AIOS_PASSCODE_LOGIN` | bật | `0` = tắt đăng nhập bằng mã (Cài đặt › Mã đăng nhập). Cần `AIOS_ENCRYPTION_KEY` |
| `AIOS_AUTH_GRACE_HOURS` | 12 | Số giờ giữ phiên khi GenBot không trả lời, tính từ lần GenBot xác nhận gần nhất |
| `AIOS_GENBOT_PEOPLE_URL` | `https://app.genbot.io/account` | Trang quản lý người dùng GenBot, hiện ở menu người dùng của quản trị |

**Đăng nhập (GB-SSO):** AIOS không có bảng người dùng hay mật khẩu; người và vai trò (Quản trị / Thành viên) lấy từ GenBot. Trình duyệt
chạy thẳng trên máy chạy AIOS (127.0.0.1/localhost, không qua proxy) vào thẳng với quyền chủ. Truy cập từ xa qua tunnel thì phải
đặt `AIOS_PUBLIC_URL` + `AIOS_GENBOT_PUBLIC_URL`, bấm "Đăng nhập bằng GenBot". Danh sách việc chỉ quản trị: `apps/server/src/auth/policy.ts`.

App cũ trong `old/` cũng dùng cổng 8798. Chạy song song hai app thì đặt `AIOS_GENBOT_FRAME_PROXY_PORT` khác.

Lệnh khác: `npm run typecheck`, `npm run test`, `npm run build`.

**Cài thêm cho Video Studio** (Talking Head Editor, LumReels edit, giọng VieNeu): không nằm trong `npm install`, xem mục "Cài thêm
sau khi clone" trong [CLAUDE.md](CLAUDE.md).

## Chạy bản cũ

```bash
cd old && npm start
```

## Kế hoạch

Xem [docs/KE-HOACH.md](docs/KE-HOACH.md). Thứ tự làm: nền móng, liên kết và nhúng GenBot, chăm sóc Zalo, Sales/CRM, Dream 100, Marketing.
