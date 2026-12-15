# Gán Domain Qua Cloudflare Tunnel Cho Agentic OS & GenBot

Hướng dẫn mở **Founder Agentic OS** và **GenBot Server** ra ngoài internet bằng **tên miền riêng có HTTPS** thông qua **Cloudflare Tunnel** (`cloudflared`) trên cả **macOS** và **Windows**:
- Không cần mở port trên modem/router, không lộ IP thật của máy.
- Cả **app Agentic OS** (`https://os.tenmien.vn`) lẫn **GenBot** (`https://bot.tenmien.vn`) đều truy cập được trực tiếp từ mọi thiết bị (máy tính, điện thoại).
- Khung **GenBot nhúng bên trong Agentic OS** (`/genbot`) và luồng **đăng nhập SSO** chạy mượt từ xa.

---

## 1. Kiến trúc & Quy tắc bắt buộc

```text
Trình duyệt (HTTPS)
   ├── https://os.tenmien.vn   ──► Cloudflare Tunnel ──► http://127.0.0.1:4580  (Agentic OS App)
   └── https://bot.tenmien.vn  ──► Cloudflare Tunnel ──► http://127.0.0.1:9799  (GenBot Server riêng)
                                                            ▲
                      AIOS ⇄ GenBot vẫn giao tiếp nội bộ qua 127.0.0.1 (MCP, Bot API)
```

> **QUY TẮC BẮT BUỘC — Hai subdomain phải chung một tên miền gốc:**
> Ví dụ `os.tenmien.vn` và `bot.tenmien.vn` (đều thuộc `tenmien.vn`).
> **Lý do:** Cookie phiên của GenBot dùng `SameSite=Strict`. Nếu đặt ở hai tên miền gốc khác nhau, đăng nhập trực tiếp ở từng trang vẫn chạy nhưng **khung GenBot nhúng bên trong AIOS sẽ bị trình duyệt chặn cookie**.

### Điều kiện chuẩn bị
1. Một tên miền đã trỏ DNS (nameserver) về tài khoản **Cloudflare** (gói Free hoàn toàn đủ dùng).
2. Founder Agentic OS và GenBot Server đã cài xong theo [setup.md](../setup.md) và đang chạy ổn ở `127.0.0.1:4580` & `127.0.0.1:9799`.

---

## 2. Bước 1 — Tạo Cloudflare Tunnel và gán 2 domain trên Dashboard

1. Đăng nhập [Cloudflare Zero Trust Dashboard](https://one.dash.cloudflare.com/) → vào **Networks → Tunnels** (hoặc **Access → Tunnels** ở giao diện cũ).
2. Bấm **Create a tunnel** → chọn loại **Cloudflared** → đặt tên tunnel (ví dụ `aios-office`) → **Save tunnel**.
3. Ở màn **Install and run a connector**, Cloudflare sẽ hiện một **Tunnel Token** (dạng `eyJhIjoi...`). **Lưu lại token này để dùng ở Bước 2** *(giữ bí mật như mật khẩu, tuyệt đối không commit lên Git)*.
4. Chuyển sang tab **Public Hostname** → bấm **Add a public hostname** và tạo lần lượt **2 dòng sau**:

| # | Subdomain | Domain | Type | URL | Mục đích |
|---|---|---|---|---|---|
| 1 | `os` | `tenmien.vn` | `HTTP` | `127.0.0.1:4580` | **Agentic OS App** (`https://os.tenmien.vn`) |
| 2 | `bot` | `tenmien.vn` | `HTTP` | `127.0.0.1:9799` | **GenBot Server** (`https://bot.tenmien.vn`) |

> *(Nếu máy bạn đổi cổng trong `.env`, thay `4580` bằng `AIOS_PORT` và `9799` bằng `AIOS_GENBOT_SERVER_PORT`.)*

5. **Kiểm tra cấu hình SSL & WebSockets trên Cloudflare Dashboard** (chọn đúng domain `tenmien.vn`):
   - **SSL/TLS → Overview:** chọn chế độ **Full** (hoặc Flexible; khuyến nghị **Full**).
   - **Network → WebSockets:** đảm bảo đang **ON** (mặc định đã bật — bắt buộc để GenBot stream tin nhắn chat).
6. **Chống dò mật khẩu / mã đăng nhập (khuyên dùng):**
   - Vào **Security → WAF → Rate limiting rules** → tạo luật giới hạn ví dụ **10 request / phút mỗi IP** cho đường dẫn bắt đầu bằng `/api/auth/login` và `/api/auth/passcode` trên `os.tenmien.vn`.
7. **Lưu ý về Cloudflare Access (tùy chọn):**
   - Bạn có thể bật Cloudflare Access (OTP email) trước `os.tenmien.vn`, nhưng **KHÔNG đặt Cloudflare Access trước `bot.tenmien.vn`** vì màn hình đăng nhập Access không mở được trong iframe nhúng và sẽ chặn luồng đăng nhập SSO giữa AIOS và GenBot.

---

## 3. Bước 2 — Cài & chạy `cloudflared` nền trên máy

Thay `<CLOUDFLARE_TUNNEL_TOKEN>` bằng token lấy ở Bước 1.

### macOS (Apple Silicon / Intel)

```bash
brew install cloudflared
sudo cloudflared service install <CLOUDFLARE_TUNNEL_TOKEN>
```

Kiểm tra dịch vụ đang chạy:
```bash
sudo launchctl list | grep cloudflared
```

### Windows (PowerShell — chạy bằng **Run as Administrator**)

```powershell
winget install --id Cloudflare.cloudflared --accept-source-agreements --accept-package-agreements
# Nạp lại PATH nếu vừa cài xong
$env:Path = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path","User")

cloudflared.exe service install <CLOUDFLARE_TUNNEL_TOKEN>
Get-Service cloudflared
```

> Quay lại Cloudflare Dashboard → **Networks → Tunnels**: trạng thái tunnel phải chuyển sang **HEALTHY** (chấm xanh).

---

## 4. Bước 3 — Khai báo 2 domain trong `.env` và khởi động lại cả AIOS & GenBot

Mở file `.env` ở thư mục gốc của Founder Agentic OS và thêm **2 dòng** sau (đổi sang domain thật của bạn, **không có dấu `/` ở cuối**):

```env
AIOS_PUBLIC_URL=https://os.tenmien.vn
AIOS_GENBOT_PUBLIC_URL=https://bot.tenmien.vn
```

Khi có 2 biến này trong `.env`:
- **AIOS** bật chế độ bảo vệ tên miền: kiểm tra `Origin` chống CSRF, gắn cookie `Secure`, trả khung nhúng `https://bot.tenmien.vn/` cho màn `/genbot`, dùng `https://os.tenmien.vn` cho webhook Zalo OA / Pancake / Care Agent.
- **AIOS Supervisor** (`apps/server/src/genbot/supervisor.ts`) **tự động truyền 3 cờ** vào GenBot Server mỗi khi bật:
  - `--public-url https://bot.tenmien.vn`
  - `--embed-origin https://os.tenmien.vn`
  - `--sso-redirect https://os.tenmien.vn/api/auth/callback`

### Khởi động lại sạch CẢ AIOS lẫn GenBot Server (bắt buộc sau khi đổi `.env`)

Vì mặc định GenBot chạy tách để không ngắt việc khi AIOS tải lại, sau khi thêm 2 biến domain vào `.env` bạn cần **dừng cả AIOS và GenBot Server cũ rồi bật lại `npm start`** để GenBot nhận cờ `--public-url`, `--embed-origin`, `--sso-redirect` mới:

- **macOS:**
  ```bash
  # 1. Dừng tiến trình AIOS (nếu đang chạy) rồi dừng GenBot của dự án theo file lease
  if [ -f data/genbot/openmausbot-server.lease ]; then
    GB_PID=$(node -e 'console.log(JSON.parse(require("fs").readFileSync("data/genbot/openmausbot-server.lease","utf8")).pid||"")')
    [ -n "$GB_PID" ] && kill "$GB_PID" 2>/dev/null || true
  fi
  sleep 2
  # 2. Nếu chưa build sau khi pull code mới, chạy: npm run build -w @aios/server
  # 3. Khởi động lại AIOS (tự bật lại GenBot kèm domain mới)
  npm start
  ```

- **Windows (PowerShell):**
  ```powershell
  if (Test-Path data\genbot\openmausbot-server.lease) {
    $gbPid = (Get-Content data\genbot\openmausbot-server.lease | ConvertFrom-Json).pid
    if ($gbPid) { Stop-Process -Id $gbPid -Force -ErrorAction SilentlyContinue }
  }
  Start-Sleep -Seconds 2
  npm.cmd start
  ```

---

## 5. Bước 4 — Thiết lập đăng nhập để vào an toàn từ ngoài internet

Mọi yêu cầu đi qua Cloudflare Tunnel đều mang header `cf-connecting-ip`, nên **AIOS luôn bắt buộc đăng nhập** khi mở bằng domain (chỉ bỏ qua đăng nhập khi mở trực tiếp `http://127.0.0.1:4580` ngay trên máy chủ).

Bạn có thể chọn **1 trong 2 cách** (hoặc dùng song song cả 2):

### Cách A — Đăng nhập bằng tài khoản GenBot (GB-SSO, khuyên dùng)
1. Thêm email được phép truy cập vào GenBot Server:
   - Mở `https://bot.tenmien.vn` (hoặc `http://127.0.0.1:9799` ngay trên máy) → quản lý người dùng/quyền (**admin** = Quản trị toàn quyền, **chat** = Thành viên chỉ chat & duyệt việc).
   - Hoặc quản lý trên tài khoản GenBot (`app.genbot.io/account`) / lệnh CLI `genbot access add email@congty.vn` (thêm `--chat-only` cho nhân viên).
2. Khi mở `https://os.tenmien.vn`:
   - AIOS tự chuyển sang `https://bot.tenmien.vn/sso/authorize` → đăng nhập GenBot → quay về AIOS.
   - Do đã có phiên GenBot cùng tên miền gốc (`tenmien.vn`), **khung GenBot nhúng bên trong `/genbot` tự động đăng nhập luôn**.

### Cách B — Đăng nhập nhanh bằng Mã đăng nhập (Passcode)
1. Mở AIOS trực tiếp trên máy chủ tại `http://127.0.0.1:4580` → vào **Cài đặt → Mã đăng nhập**.
2. Bấm **Tạo mã**, nhập tên người dùng và chọn vai trò (**Quản trị** hoặc **Thành viên**).
   - *Lưu ý bảo mật:* Mã cho vai trò Quản trị mở được API key, kết nối và tài chính → nên đặt mã dài tối thiểu 8–12 ký tự (không dùng mã 6 số dễ đoán).
3. Mở `https://os.tenmien.vn/login` từ bất kỳ máy nào và nhập mã để vào.
   - *Lưu ý:* Nếu đăng nhập AIOS bằng Passcode nhưng chưa đăng nhập GenBot trên trình duyệt đó, vào `https://bot.tenmien.vn` đăng nhập một lần để khung nhúng `/genbot` hiển thị đầy đủ.

---

## 6. Bước 5 — Kiểm tra đầu–cuối

Chạy kiểm tra nhanh từ terminal:

```bash
curl -fsS https://os.tenmien.vn/api/health
echo ""
curl -fsS https://bot.tenmien.vn/api/health
echo ""
```

- `https://os.tenmien.vn/api/health` phải trả `{"ok":true,...,"genbot":{"reachable":true}}`.
- `https://bot.tenmien.vn/api/health` phải trả `{"app":"openmausbot",...}`.
- Mở **cửa sổ ẩn danh (Incognito)** truy cập:
  1. `https://os.tenmien.vn` → phải chuyển ra màn đăng nhập (không được vào thẳng khi chưa login).
  2. Đăng nhập thành công → vào **Bot City**, **Kho kiến thức**, **GenBot** (`/genbot`) → khung GenBot hiện đầy đủ và gửi tin nhắn test được.
  3. Mở thẳng `https://bot.tenmien.vn` → chat trực tiếp với bot và thấy câu trả lời stream bình thường.

---

## 7. Xử lý sự cố thường gặp

| Hiện tượng | Nguyên nhân | Cách xử lý |
|---|---|---|
| Mở `https://os.tenmien.vn` báo `503 public_url_missing` | Chưa đặt `AIOS_PUBLIC_URL` trong `.env` | Thêm `AIOS_PUBLIC_URL=https://os.tenmien.vn` vào `.env` và restart AIOS |
| Màn `/genbot` báo `genbot_public_url_missing` hoặc khung trắng | Chưa đặt `AIOS_GENBOT_PUBLIC_URL` hoặc chưa khởi động lại GenBot Server | Thêm `AIOS_GENBOT_PUBLIC_URL=https://bot.tenmien.vn` vào `.env`, **dừng cả GenBot cũ** theo Bước 3 rồi chạy lại `npm start` |
| Mở `https://bot.tenmien.vn` được nhưng khung nhúng trong `os.` cứ đòi login lại | Hai domain không chung tên miền gốc (vd `os.abc.vn` và `bot.xyz.vn`), bị chặn cookie `SameSite=Strict` | Đổi cả hai về cùng tên miền gốc (`os.tenmien.vn` & `bot.tenmien.vn`) |
| Lỗi `403` khi lưu/bấm nút qua domain | `Origin` không khớp `AIOS_PUBLIC_URL` (ví dụ có dấu `/` thừa hoặc dùng `http://` thay vì `https://`) | Đặt đúng `AIOS_PUBLIC_URL=https://os.tenmien.vn` (không có `/` cuối) rồi restart AIOS |
| Cloudflare trả **502 Bad Gateway** | Sai cổng trong Public Hostname hoặc AIOS/GenBot chưa chạy | Kiểm tra `http://127.0.0.1:4580/api/health` và `http://127.0.0.1:9799/api/health` trên máy chủ, đối chiếu cổng trong Cloudflare Tunnel |
| Đã chạy `npm start` nhưng GenBot vẫn không nhận `--embed-origin` | GenBot Server cũ vẫn sống nền (`AIOS_GENBOT_KEEP_RUNNING` mặc định giữ tiến trình cũ) | Dừng PID trong `data/genbot/openmausbot-server.lease` rồi chạy lại `npm start` (hoặc tạm chạy `AIOS_GENBOT_KEEP_RUNNING=0 npm start`) |
| Bật Cloudflare Access rồi khung `/genbot` trắng / lỗi SSO | Bật Cloudflare Access cho cả `bot.tenmien.vn` | Gỡ Cloudflare Access khỏi `bot.tenmien.vn` (chỉ đặt trước `os.tenmien.vn` nếu cần) |
