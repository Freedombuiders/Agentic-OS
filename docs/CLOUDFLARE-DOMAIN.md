# Gán Domain Tự Động Qua Cloudflare Tunnel CLI Cho AI Agent (`docs/CLOUDFLARE-DOMAIN.md`)

> **Mục tiêu file này:** Cho phép AI Agent trên máy người dùng (**Claude Code / ChatGPT Codex / Antigravity / Cursor**) **tự động gán tên miền riêng có HTTPS** cho cả **Founder Agentic OS** (`https://os.tenmien.vn`) và **GenBot Server** (`https://bot.tenmien.vn`) **100% qua `cloudflared` CLI** — **KHÔNG cần người dùng mở Cloudflare Dashboard, KHÔNG cần copy Tunnel Token, KHÔNG cần `sudo`/Admin**.
>
> **Câu lệnh người dùng chỉ cần gửi cho Claude Code / Codex:**
> `"Đọc file docs/CLOUDFLARE-DOMAIN.md và tự động gán domain tenmien.vn cho Founder Agentic OS bằng cloudflared CLI. Tự cài và chạy toàn bộ từ A đến Z, chỉ dừng lại khi cần tôi bấm Authorize Cloudflare trên trình duyệt."`
>
> *(Thay `tenmien.vn` bằng tên miền thật của anh/chị đã trỏ nameserver về Cloudflare.)*

---

## 0. Quy tắc bắt buộc cho AI Agent

1. **Tự chạy tối đa (`[AUTO]`):** Không bắt người dùng tự vào Cloudflare Zero Trust Dashboard, tự tạo Tunnel hay tự sửa `.env`. Toàn bộ thao tác tạo tunnel, trỏ DNS CNAME, viết cấu hình và chạy nền đều thực hiện qua **`cloudflared` CLI** (gói sẵn trong lệnh `npm run domain:setup`).
2. **Chỉ dừng đúng 1 bước `[USER]`:** Khi máy chưa có `~/.cloudflared/cert.pem` (hoặc đổi sang domain khác), Agent chạy `cloudflared tunnel login` và mời người dùng bấm **Authorize** cho đúng domain gốc trên trình duyệt. Ngoài bước này ra, Agent tự làm hết.
3. **Không đụng cấu hình tunnel khác của máy:** Script luôn ghi file riêng `~/.cloudflared/aios-config.yml` và chạy LaunchAgent riêng (`com.founderos.cloudflared` trên macOS) / Startup riêng (`FounderOS-Cloudflared.vbs` trên Windows), **không ghi đè** `~/.cloudflared/config.yml` sẵn có.
4. **An toàn dữ liệu & bí mật:**
   - **KHÔNG** xoá hay ghi đè `AIOS_ENCRYPTION_KEY` hoặc các biến khác trong `.env` (chỉ cập nhật 2 dòng `AIOS_PUBLIC_URL` và `AIOS_GENBOT_PUBLIC_URL`).
   - **KHÔNG** commit `.env`, `~/.cloudflared/*.json`, `cert.pem` hay mã đăng nhập lên Git.
5. **Bắt buộc chung 1 tên miền gốc:** `os.tenmien.vn` và `bot.tenmien.vn` phải thuộc cùng 1 domain gốc (`tenmien.vn`). Vì cookie phiên của GenBot đặt `SameSite=Strict`, khác domain gốc sẽ khiến khung GenBot nhúng (`/genbot`) bị trình duyệt chặn cookie.

---

## 1. Kiến trúc sau khi Agent chạy xong

```text
Trình duyệt mọi thiết bị (HTTPS tự động bởi Cloudflare)
   ├── https://os.tenmien.vn   ──► cloudflared CLI ──► http://127.0.0.1:4580  (Agentic OS App)
   └── https://bot.tenmien.vn  ──► cloudflared CLI ──► http://127.0.0.1:9799  (GenBot Server riêng)
                                                          ▲
                    AIOS ⇄ GenBot vẫn giao tiếp nội bộ qua 127.0.0.1 (MCP, Bot API)
```

- Không mở port trên modem/router, không lộ IP thật của máy.
- Khi `.env` có `AIOS_PUBLIC_URL` và `AIOS_GENBOT_PUBLIC_URL`, AIOS Supervisor (`apps/server/src/genbot/supervisor.ts`) **tự động truyền 3 cờ** xuống GenBot Server:
  - `--public-url https://bot.tenmien.vn`
  - `--embed-origin https://os.tenmien.vn`
  - `--sso-redirect https://os.tenmien.vn/api/auth/callback`

### Điều kiện duy nhất trước khi chạy
1. Tên miền gốc (vd `tenmien.vn`) đã nằm trên tài khoản **Cloudflare** (gói Free hoàn toàn đủ dùng).
2. Founder Agentic OS đã cài theo [setup.md](../setup.md).

---

## 2. Quy trình chuẩn cho AI Agent (Chạy trọn gói qua CLI)

### Bước 1 — Kiểm tra nhanh hiện trạng `[AUTO]`

Agent kiểm tra trước xem máy đã cài `cloudflared`, đã có `.env`, và AIOS/GenBot đang chạy ở cổng nào:

```bash
npm run domain:setup -- --status
```

### Bước 2 — Chạy lệnh tự động gán domain qua `cloudflared` CLI `[AUTO + 1 bước USER]`

Thay `tenmien.vn` bằng tên miền người dùng yêu cầu (hoặc dùng `--os` / `--bot` nếu muốn đổi tên subdomain):

```bash
# Cách chuẩn (tự tạo os.tenmien.vn và bot.tenmien.vn):
npm run domain:setup -- tenmien.vn

# Hoặc tuỳ chọn subdomain khác (vẫn bắt buộc chung domain gốc):
# npm run domain:setup -- --os app.tenmien.vn --bot gb.tenmien.vn

# Nếu muốn xem trước thay đổi mà chưa chạy thật:
# npm run domain:setup -- tenmien.vn --dry-run
```

**Lệnh `npm run domain:setup` tự động thực hiện đủ 7 việc sau:**
1. **`[AUTO]` Cài `cloudflared` CLI** nếu máy chưa có (`brew install cloudflared` trên macOS; `winget install -e --id Cloudflare.cloudflared` trên Windows).
2. **`[USER — 1 click duy nhất]` Đăng nhập Cloudflare:** Nếu chưa có `~/.cloudflared/cert.pem`, lệnh mở `cloudflared tunnel login` → trình duyệt hiện trang Cloudflare → người dùng chọn đúng domain `tenmien.vn` và bấm **Authorize**. *(Nếu máy đã đăng nhập trước đó cho domain khác, chạy lại kèm cờ `--relogin`.)*
3. **`[AUTO]` Tạo (hoặc tái sử dụng) Tunnel** tên `aios-<tenmien>` qua `cloudflared tunnel create`.
4. **`[AUTO]` Tự động tạo 2 bản ghi DNS CNAME proxied (có sẵn HTTPS)** qua `cloudflared tunnel route dns --overwrite-dns` cho cả `os.tenmien.vn` và `bot.tenmien.vn`.
5. **`[AUTO]` Tự tạo & kiểm tra `~/.cloudflared/aios-config.yml`** đọc đúng `AIOS_PORT` (mặc định `4580`) và `AIOS_GENBOT_SERVER_PORT` (mặc định `9799`) từ `.env`, rồi chạy `cloudflared tunnel --config ... ingress validate`.
6. **`[AUTO]` Cài & bật dịch vụ nền không cần `sudo`/Admin:**
   - **macOS:** tạo User LaunchAgent `~/Library/LaunchAgents/com.founderos.cloudflared.plist` và nạp bằng `launchctl` (log ở `data/cloudflared.log`).
   - **Windows:** tạo Startup launcher ẩn `FounderOS-Cloudflared.vbs` trong thư mục Startup của user và chạy nền ngay lập tức (log ở `data/cloudflared.log`).
7. **`[AUTO]` Cập nhật `.env` an toàn** (`AIOS_PUBLIC_URL=https://os.tenmien.vn`, `AIOS_GENBOT_PUBLIC_URL=https://bot.tenmien.vn`) và **dừng GenBot Server cũ** theo file `data/genbot/openmausbot-server.lease` để khi AIOS khởi động lại, GenBot nhận ngay 3 cờ domain mới.

### Bước 3 — Khởi động lại sạch AIOS (tự bật lại GenBot kèm domain mới) `[AUTO]`

- Dừng tiến trình AIOS cũ đang chạy (nếu có), sau đó bật lại:
  - **macOS / Linux:**
    ```bash
    # Nếu vừa pull code mới chưa build:
    # npm run build -w @aios/server
    npm start
    ```
  - **Windows (PowerShell):**
    ```powershell
    npm.cmd start
    ```
- Đợi ~10–15 giây để AIOS bật GenBot Server mới và `cloudflared` kết nối xong về Cloudflare Edge.

### Bước 4 — Kiểm tra đầu–cuối `[AUTO]`

Agent tự kiểm tra trạng thái tổng thể và gọi thẳng 2 endpoint HTTPS công khai:

```bash
npm run domain:setup -- --status
curl -fsS https://os.tenmien.vn/api/health
echo ""
curl -fsS https://bot.tenmien.vn/api/health
echo ""
```

**Checkpoint PASS bắt buộc:**
- `https://os.tenmien.vn/api/health` trả `{"ok":true,...,"genbot":{"reachable":true}}`.
- `https://bot.tenmien.vn/api/health` trả `{"app":"openmausbot",...}`.
- Mở `https://os.tenmien.vn` từ trình duyệt ẩn danh (không đăng nhập) **phải chuyển ra màn hình đăng nhập** (vì request qua Cloudflare luôn có header `cf-connecting-ip`, AIOS tự khoá truy cập khách).

---

## 3. Bước 5 — Tạo cách đăng nhập từ xa cho người dùng `[AUTO hoặc USER]`

Khi truy cập qua domain, AIOS bắt buộc đăng nhập (mở trực tiếp `http://127.0.0.1:4580` trên chính máy chủ vẫn vào thẳng bình thường). Agent hỏi hoặc tạo sẵn cho người dùng **1 trong 2 cách** (có thể dùng song song cả 2):

### Cách A — Tạo nhanh Mã đăng nhập (Passcode) ngay bằng CLI `[AUTO]`

Agent có thể tạo luôn 1 mã đăng nhập 8 chữ số cho chủ hệ thống mà người dùng không cần mở UI:

```bash
# Chạy khi AIOS đang chạy ở 127.0.0.1:4580:
npm run domain:setup -- tenmien.vn --create-passcode "Chu He Thong" --passcode-role admin
```

Hoặc tạo riêng sau đó qua API nội bộ (chỉ gọi được từ chính máy chủ `127.0.0.1`):

```bash
node -e '
const code = String(Math.floor(10000000 + Math.random() * 90000000));
fetch("http://127.0.0.1:4580/api/passcodes", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ name: "Chu He Thong", role: "admin", code }),
}).then(r => r.json()).then(d => {
  if (!d.item) { console.error(d); process.exit(1); }
  console.log("Passcode mới (lưu lại ngay):", code);
});
'
```

- Mở `https://os.tenmien.vn/login` từ bất kỳ thiết bị nào và nhập mã để vào.
- *(Lưu ý: Nếu chỉ đăng nhập AIOS bằng Passcode trên trình duyệt mới mà chưa đăng nhập GenBot, mở `https://bot.tenmien.vn` đăng nhập GenBot 1 lần để khung nhúng `/genbot` hiển thị đầy đủ.)*

### Cách B — Đăng nhập bằng tài khoản GenBot (GB-SSO, khuyên dùng cho đội nhóm) `[USER]`

1. Thêm email thành viên được phép vào GenBot:
   - Mở `https://bot.tenmien.vn` (hoặc `app.genbot.io/account`) để thêm email với vai trò **admin** (Quản trị) hoặc **chat** (Thành viên).
2. Khi vào `https://os.tenmien.vn`, AIOS chuyển sang `https://bot.tenmien.vn/sso/authorize` → đăng nhập xong quay về AIOS và **khung nhúng `/genbot` tự đăng nhập luôn** vì cùng domain gốc.

---

## 4. Bàn giao cho người dùng `[USER]`

Khi Checkpoint Bước 4 đã PASS, Agent báo cáo ngắn gọn cho người dùng:
1. **Địa chỉ truy cập từ xa (HTTPS):**
   - Agentic OS: `https://os.tenmien.vn`
   - GenBot trực tiếp: `https://bot.tenmien.vn`
2. **Cách đăng nhập:** Mã Passcode vừa tạo (nếu có) hoặc nút **Đăng nhập bằng GenBot**.
3. **Khuyến nghị bảo mật tuỳ chọn (nếu muốn làm thêm sau):**
   - Trong Cloudflare Dashboard → **Security → WAF → Rate limiting rules**: giới hạn ~10 request/phút/IP cho `/api/auth/login` và `/api/auth/passcode` trên `os.tenmien.vn`.
   - Nếu bật Cloudflare Access (OTP email), **chỉ bật cho `os.tenmien.vn`**, **KHÔNG bật cho `bot.tenmien.vn`** để không chặn khung nhúng `/genbot` và luồng SSO.

---

## 5. Tuỳ chọn nâng cao & Xử lý sự cố tự động cho AI Agent

### Các lệnh CLI hay dùng

| Mục đích | Lệnh |
|---|---|
| Xem trạng thái tunnel, `.env`, health local & public | `npm run domain:setup -- --status` |
| Đổi sang tên miền khác (đăng nhập lại Cloudflare) | `npm run domain:setup -- domainmoi.vn --relogin` |
| Dùng subdomain tuỳ chỉnh | `npm run domain:setup -- --os app.tenmien.vn --bot gb.tenmien.vn` |
| Xem log tunnel trực tiếp | `tail -n 50 data/cloudflared.log` |
| Kiểm tra kết nối tunnel hiện tại | `cloudflared tunnel list` |
| Gỡ tự chạy nền trên macOS | `launchctl bootout gui/$(id -u)/com.founderos.cloudflared && rm -f ~/Library/LaunchAgents/com.founderos.cloudflared.plist` |
| Gỡ tự chạy nền trên Windows | Xoá `%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\FounderOS-Cloudflared.vbs` |

### Nếu người dùng đã có sẵn Tunnel Token từ Cloudflare Dashboard (Fallback)

Nếu người dùng đã tự tạo sẵn Tunnel trên Dashboard (với 2 Public Hostname `os.tenmien.vn → http://127.0.0.1:4580` và `bot.tenmien.vn → http://127.0.0.1:9799`) và đưa sẵn token:
- macOS: `brew install cloudflared && sudo cloudflared service install <TOKEN>`
- Windows (Admin): `winget install -e --id Cloudflare.cloudflared` rồi `cloudflared.exe service install <TOKEN>`
- Thêm 2 dòng `AIOS_PUBLIC_URL=https://os.tenmien.vn` và `AIOS_GENBOT_PUBLIC_URL=https://bot.tenmien.vn` vào `.env`, dừng GenBot theo `data/genbot/openmausbot-server.lease` và chạy lại `npm start`.

### Bảng xử lý sự cố

| Hiện tượng | Nguyên nhân | Cách Agent tự xử lý |
|---|---|---|
| `route dns` báo lỗi zone / permission / unauthorized | `~/.cloudflared/cert.pem` đang đăng nhập cho domain khác | Chạy lại `npm run domain:setup -- tenmien.vn --relogin` để người dùng chọn đúng domain |
| Mở `https://os.tenmien.vn` báo `503 public_url_missing` | AIOS chưa được restart sau khi ghi `AIOS_PUBLIC_URL` vào `.env` | Restart tiến trình `npm start` |
| Màn `/genbot` báo `genbot_public_url_missing` hoặc khung trắng | GenBot Server cũ chưa tắt nên chưa nhận cờ `--embed-origin` | Dừng PID trong `data/genbot/openmausbot-server.lease` rồi restart `npm start` |
| Khung nhúng `/genbot` cứ đòi đăng nhập lại dù `bot.` mở bình thường | 2 subdomain khác domain gốc, trình duyệt chặn cookie `SameSite=Strict` | Chạy lại `npm run domain:setup -- tenmien.vn` để cả 2 cùng 1 domain gốc |
| Lỗi `403` khi lưu/bấm nút qua domain | `AIOS_PUBLIC_URL` có dấu `/` thừa hoặc sai `http://` | Chạy lại `npm run domain:setup -- tenmien.vn` (tự chuẩn hoá không có `/` cuối) rồi restart AIOS |
| Cloudflare trả **502 Bad Gateway** | AIOS/GenBot chưa chạy hoặc sai cổng trong `aios-config.yml` | Kiểm tra `npm run domain:setup -- --status` và `tail -n 50 data/cloudflared.log` |
| `curl https://os.tenmien.vn` lỗi DNS vừa mới tạo xong | DNS CNAME vừa tạo cần 10–60 giây để lan truyền | Đợi 15–30 giây rồi kiểm tra lại |
| Bật Cloudflare Access rồi khung `/genbot` trắng / lỗi SSO | Đã bật Cloudflare Access cho cả `bot.tenmien.vn` | Gỡ Access khỏi `bot.tenmien.vn` (chỉ đặt trước `os.tenmien.vn` nếu cần) |
