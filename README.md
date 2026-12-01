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

App cũ trong `old/` cũng dùng cổng 8798. Chạy song song hai app thì đặt `AIOS_GENBOT_FRAME_PROXY_PORT` khác.

Lệnh khác: `npm run typecheck`, `npm run test`, `npm run build`.

## Chạy bản cũ

```bash
cd old && npm start
```

## Kế hoạch

Xem [docs/KE-HOACH.md](docs/KE-HOACH.md). Thứ tự làm: nền móng, liên kết và nhúng GenBot, chăm sóc Zalo, Sales/CRM, Dream 100, Marketing.
