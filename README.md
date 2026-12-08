> **Bluewind Agentic OS** · bản riêng cho thương hiệu giày nữ Bluewind, dựng từ Founder Agentic OS.
> Chạy `npm install && npm run dev` → web http://localhost:5373, server :4580. Phần riêng của Bluewind (bán hàng đa kênh, tồn kho theo size,
> Zalo OA, Brand Guard, tài liệu thương hiệu, giao diện): xem [docs/BLUEWIND.md](docs/BLUEWIND.md). Phần dưới là README gốc của Founder.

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
| `apps/server` | API: Hono, better-sqlite3, cổng 4480, chỉ bind `127.0.0.1` |
| `packages/shared` | Schema zod dùng chung giữa web và server |
| `docs/KE-HOACH.md` | Kế hoạch chi tiết theo giai đoạn |
| `old/` | Bản cũ |

## Chạy

Cần Node.js 22 trở lên. Backend là Node.js (Hono, `apps/server`). Có hai cách chạy.

### Máy mới (macOS hoặc Windows)

Cho AI agent (Claude Code, Codex…) cài giúp: bảo nó *"Đọc [INSTALLATION-GUIDE.md](INSTALLATION-GUIDE.md) và cài cho tôi"*. Tự cài tay:

1. Cài app GenBot: [macOS Apple silicon](https://github.com/Freedombuiders/genbot-releases/releases/latest/download/GenBot-arm64.dmg) hoặc
   [Windows x64](https://github.com/Freedombuiders/genbot-releases/releases/latest/download/GenBot-setup.exe)
   (SmartScreen: More info → Run anyway). AIOS tự bật GenBot chạy nền khi app chưa mở.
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

- Web: http://localhost:5273 (proxy `/api` sang server `127.0.0.1:4480`)
- Server: http://127.0.0.1:4480

### 2. Chạy thật, một lệnh, một cổng

```bash
npm run setup   # gồm npm install và build
npm start
```

Mở http://127.0.0.1:4480. Server phục vụ luôn `apps/web/dist`.

### Biến môi trường

Đọc từ `.env` ở gốc.

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `AIOS_ENCRYPTION_KEY` | | Khoá mã hoá dữ liệu nhạy cảm |
| `AIOS_PORT` | 4480 | Cổng server |
| `GENBOT_BASE_URL` | `http://127.0.0.1:8800` | Địa chỉ Bot API của GenBot |
| `AIOS_GENBOT_FRAME_PROXY_PORT` | 8798 | Cổng frame proxy nhúng GenBot |
| `AIOS_GENBOT_UI_URL` | | Địa chỉ giao diện GenBot |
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
