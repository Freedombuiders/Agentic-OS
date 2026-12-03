# Deploy Founder Agentic OS lên máy chạy 24/7 (Mac mini, Windows, VPS Ubuntu)

Trạng thái: **G1, D1–D3 đã xong và đã commit; D7 (đăng nhập bằng mã) xong, chưa commit; D4–D6 chưa làm** (03/12/2026): đăng nhập qua GenBot (GB-SSO) hoặc bằng mã. Phần "Hướng dẫn" ghi rõ bước nào
cần code mới **(sau G1/D1)**.

## 1. Mục tiêu

- Chạy AIOS và GenBot trên **một máy bật 24/7**: Mac mini, máy Windows hoặc VPS Ubuntu.
- Vào từ bất cứ đâu bằng **domain riêng qua Cloudflare** (ví dụ `os.congty.vn`). Không mở cổng, không lộ IP máy.
- Có **đăng nhập, quản lý người dùng**, trước mắt chỉ **2 vai trò**.
- Khung GenBot nhúng trong AIOS vẫn dùng được khi mở bằng domain.

## 2. Hiện trạng: vì sao chưa deploy được

| Chỗ | Hiện tại | Hậu quả khi mở bằng domain |
|---|---|---|
| `apps/server/src/main.ts` | Server chỉ nghe `127.0.0.1:4480` | Không sao: Cloudflare Tunnel nối vào chính máy đó |
| Toàn bộ `/api/*` | **Không có đăng nhập** | Ai có link cũng đọc được CRM, Zalo, kế toán, khoá |
| `app.ts` `/api/genbot/frame`, `genbot/ui.ts` | Khung trỏ `http://127.0.0.1:8799`, chỉ nhận trang mở bằng 127.0.0.1/localhost | Trình duyệt ở xa tìm GenBot trên máy của chính nó, khung trắng |
| GenBot GB-EMBED (`genbot-embed-v2/desktop/docs/embedding.md`) | Danh sách nhúng chỉ nhận origin loopback; "tin trình duyệt trên máy này" chỉ khi Host, Origin, TCP đều loopback và không có header proxy | Qua tunnel không được tin (đúng, an toàn) nhưng cũng chưa cho domain nhúng |
| `genbot/supervisor.ts` | Tự bật GenBot từ `/Applications/GenBot.app` | Trên Linux/Windows báo "Không tìm thấy GenBot" |
| `mcp/settings.ts` `mcpUrl()` | GenBot gọi AIOS ở `127.0.0.1:4480/api/mcp` | Không sao nếu hai bên cùng máy (luôn vậy trong kế hoạch này) |

Điểm quan trọng về bảo mật: qua Cloudflare Tunnel, mọi yêu cầu đến AIOS đều **đi ra từ 127.0.0.1** (tiến trình
`cloudflared`). Vì vậy không được dùng "địa chỉ IP là máy này" làm cách tin người dùng. AIOS hiện không có chỗ nào tin
theo IP (đã kiểm: không dùng `remoteAddress`), chỉ kiểm `Origin` ở `/api/mcp`, nên an toàn. Code mới cũng phải giữ đúng
nguyên tắc này.

## 3. Kiến trúc đề xuất

```
Trình duyệt ──https──► Cloudflare (DNS, HTTPS, chặn tấn công)
                          │  Cloudflare Tunnel (cloudflared chạy trên máy, chỉ kết nối RA ngoài)
                          ▼
        ┌──────────────── máy 24/7 ────────────────┐
        │ os.congty.vn  ─► 127.0.0.1:4480  AIOS     │  không tự đăng nhập: hỏi GenBot (GB-SSO)
        │ bot.congty.vn ─► 127.0.0.1:8799  GenBot   │  nơi duy nhất quản lý người + vai trò
        │ AIOS ⇄ GenBot nói chuyện qua 127.0.0.1    │  MCP, Bot API: không đổi
        └───────────────────────────────────────────┘
```

- **Hai hostname cùng một domain gốc** (`os.` và `bot.` của `congty.vn`). Bắt buộc: cookie phiên của GenBot là
  `SameSite=Strict`, khung nhúng chỉ nhận được cookie khi trang AIOS và GenBot "cùng site".
- Không mở cổng nào trên máy (tường lửa chặn hết, trừ SSH trên VPS). Cloudflare cấp HTTPS.
- AIOS vẫn nghe `127.0.0.1`, không đổi.

## 4. Người dùng và quyền: đăng nhập bằng GenBot (GB-SSO) hoặc bằng mã

Chủ đã chốt (03/12): **AIOS không có bảng người dùng, không mật khẩu**. Bổ sung cùng ngày: thêm **đăng nhập bằng mã**
(mục 4.4) cho ai muốn gõ một mã ngắn thay vì dùng tài khoản GenBot. GenBot là nơi duy nhất quản lý người và vai trò;
AIOS chỉ hỏi GenBot "người này là ai, vai trò gì". Tính năng nằm trong GenBot server (GB-SSO) nên app khác cũng dùng được.
Hợp đồng chi tiết: GenBot `desktop/docs/sso.md`.

### 4.1 Hai vai trò

Vai trò lấy từ GenBot: **admin → Quản trị**, **chat → Thành viên**. Chủ máy (mở AIOS ngay trên máy chạy nó) luôn là Quản trị.

| | **Quản trị** | **Thành viên** |
|---|---|---|
| Các màn làm việc hằng ngày: Mission Control, CRM, Chăm sóc Zalo, Kho nội dung, Kho kiến thức, Dream 100, Video Studio, giao việc cho bot, khung GenBot | ✓ | ✓ |
| Kết nối, khoá API, Composio, Rocket, Cài đặt hệ thống, liên kết bot GenBot (tạo khoá Bot API) | ✓ | |
| Kế toán, chi phí thuê bao | ✓ | |
| Trong khung GenBot | toàn quyền | chat, duyệt việc (GenBot tự giới hạn) |

Danh sách API chỉ cho Quản trị nằm một chỗ: `apps/server/src/auth/policy.ts`.

### 4.2 Luồng đăng nhập

```
1. Mở os.congty.vn, chưa có phiên → AIOS chuyển tới bot.congty.vn/sso/authorize (PKCE S256, state)
2. Trang của GenBot hỏi chính GenBot bằng cookie phiên của người đó:
     đã đăng nhập → cấp mã dùng một lần (60 giây) → chuyển về os.congty.vn/api/auth/callback
     chưa đăng nhập → nút đăng nhập GenBot (genbot.io), xong quay lại đúng bước này
3. Server AIOS đổi mã lấy {email, vai trò, handle} bằng cách gọi GenBot qua 127.0.0.1 (trình duyệt không gọi được)
4. AIOS tạo phiên riêng (cookie HttpOnly, SameSite=Lax, Secure khi https, 30 ngày)
5. 5 phút một lần AIOS hỏi lại GenBot qua handle: bị xoá, bị thu hồi, đổi vai trò → AIOS áp dụng ngay
```

- **Thêm, xoá, đổi vai trò người dùng**: làm trong GenBot (bản GenBot: tài khoản genbot.io, `app.genbot.io/account`).
  Menu người dùng trong AIOS có link tới đó.
- **Mở AIOS ngay trên máy** (trình duyệt của máy, hoặc SSH tunnel) thì không cần đăng nhập, vào với quyền chủ. AIOS chỉ
  tin khi cả ba điều đúng: kết nối TCP từ 127.0.0.1, Host là 127.0.0.1/localhost, **không** có header proxy
  (`cf-connecting-ip`, `x-forwarded-for`…). Yêu cầu qua Cloudflare Tunnel luôn có header proxy nên không bao giờ được tin
  kiểu này. Tắt hẳn bằng `AIOS_LOCAL_TRUST=0`.
- **GenBot tắt**: ai đang đăng nhập vẫn dùng tiếp tối đa 12 giờ (`AIOS_AUTH_GRACE_HOURS`); đăng nhập mới phải chờ GenBot
  lên lại. Chủ luôn vào được bằng SSH tunnel (điểm trên).
- **Chống CSRF**: mọi yêu cầu ghi phải có `Origin` là `AIOS_PUBLIC_URL` hoặc 127.0.0.1; thiếu `Origin` chỉ được khi
  gọi thẳng trên máy (script, curl).
- Lớp thêm (tuỳ chọn): Cloudflare Access trước `os.congty.vn`. Không đặt trước `bot.congty.vn` (trang đăng nhập của
  Access không mở được trong khung nhúng, và AIOS cần chuyển hướng qua `bot.` để đăng nhập).

### 4.3 Khung GenBot khi mở bằng domain

- AIOS trả khung `https://bot.congty.vn/` (`AIOS_GENBOT_PUBLIC_URL`). Người dùng đã có phiên GenBot từ bước đăng nhập,
  cookie gửi được trong khung vì `os.` và `bot.` cùng site.
- GenBot phải cho `https://os.congty.vn` nhúng: chạy GenBot với `--embed-origin https://os.congty.vn` (hoặc
  `OMB_EMBED_ORIGINS`). Chỉ đặt được bằng lệnh khởi động, không qua màn Cài đặt.
- **Lưu ý Mac mini dùng app GenBot desktop**: app desktop đi ra ngoài qua tunnel riêng `*.genbot.io`, khác site với
  `os.congty.vn`, nên **đăng nhập vẫn chạy** nhưng **khung GenBot trong AIOS sẽ không có phiên** (cookie khác site bị
  chặn). Muốn khung chạy từ xa thì cho GenBot chạy dạng server (`serve --public-url https://bot.congty.vn`) thay cho
  app desktop, như VPS.

### 4.4 Đăng nhập bằng mã (passcode)

Cho người muốn vào nhanh bằng một mã kiểu `123456`, không cần tài khoản GenBot.

- **Quản trị tạo mã**: Cài đặt › tab **Mã đăng nhập**. Mỗi người một mã (tên + vai trò Quản trị/Thành viên), nút
  "Tạo mã" sinh 6 số ngẫu nhiên. Mã chỉ hiện lúc tạo/đổi; AIOS chỉ lưu HMAC-SHA256 (khoá suy từ `AIOS_ENCRYPTION_KEY`),
  không xem lại được. Hai người không được trùng mã.
- **Trang `/dang-nhap`**: có nút GenBot và ô nhập mã. Chưa có mã nào bật thì trang tự chuyển sang GenBot như trước.
- **Tắt mã, đổi mã, xoá mã** → người đó bị đăng xuất ngay. Đổi tên/vai trò → phiên đang mở cập nhật ngay.
  Phiên mã không phụ thuộc GenBot (GenBot tắt vẫn vào được).
- **Chống dò mã**: một IP sai 5 lần trong 15 phút → chờ; cả máy sai 20 lần trong 15 phút (mọi IP cộng lại) → tạm khoá
  đăng nhập bằng mã cho mọi người (đăng nhập GenBot vẫn chạy). Đếm trong bộ nhớ, khởi động lại server thì đếm lại.
  Thêm luật WAF Cloudflare cho `os.congty.vn/api/auth/passcode` (mục 7.0).
- **Lưu ý**: mã 6 số dễ đoán hơn tài khoản GenBot. Mã của vai trò Quản trị mở được khoá API, kết nối, tiền → nên dài hơn.
- Tắt hẳn: `AIOS_PASSCODE_LOGIN=0`. Thiếu `AIOS_ENCRYPTION_KEY` thì tính năng không dùng được.
- Code: `apps/server/src/auth/passcode.ts`, `passcode-routes.ts` (`/api/passcodes`, chỉ quản trị), `routes.ts`
  (`/api/auth/options`, `/api/auth/passcode`); migration `040_auth_passcode.sql`; web `features/auth/login-page.tsx`,
  `features/settings/passcodes-section.tsx`.

## 5. Tính năng theo từng loại máy

| Tính năng | Mac mini (Apple silicon) | Windows 24/7 (qua WSL2) | VPS Ubuntu 4 core / 4 GB |
|---|---|---|---|
| CRM, Kho kiến thức, Kho nội dung, Kế toán, Mission Control, MCP cho GenBot | ✓ | ✓ | ✓ |
| GenBot: bot, chat, routine, kết nối app | ✓ app desktop | ✓ `openmausbot serve` trong WSL | ✓ `openmausbot serve` |
| Zalo (zca-js) | ✓ | ✓ | ✓ (*) |
| Dream 100 quét YouTube/TikTok (RSS, yt-dlp), Playwright | ✓ | ✓ | ✓ (cài thư viện Chrome) |
| Facebook scraper (Python) | ✓ | ✓ | ✓ |
| Bot "Acts as me" trên Chrome thật, Google Flow (Flow Studio) | ✓ | chưa hỗ trợ (**) | không khuyến nghị (Google hay chặn máy chủ) |
| Jarvis (giọng nói) | ✓ (cần HTTPS, Cloudflare có sẵn) | ✓ | ✓ |
| Talking Head Editor | ✓ (chỉ macOS Apple silicon) | ✗ | ✗ |
| LumReels edit video (~6 GB, whisper large-v3) | ✓ | có thể, nặng | ✗ (thiếu RAM) |
| Giọng VieNeu "Hoàng" | ✓ | có thể | ✗ |
| Obsidian mở Kho kiến thức | ✓ | ✓ | chỉ qua web AIOS (hoặc đồng bộ thư mục) |

(*) Zalo có thể nghi ngờ đăng nhập từ IP máy chủ nước ngoài. Nên dùng VPS đặt ở Việt Nam, hoặc máy ở nhà.
(**) Chrome nằm ở Windows còn AIOS nằm trong WSL, cần thêm việc riêng nếu muốn.

**Khuyến nghị**: muốn đủ tính năng video và Flow thì dùng **Mac mini**. VPS hợp với phần CRM, nội dung, bot chat.
**VPS 4 GB là sát**: riêng GenBot khuyên 4 GB (gợi ý 8 GB), thêm AIOS, Chrome của Playwright và CLI engine
(Claude Code, Codex). Bắt buộc thêm 4 GB swap; nếu được thì chọn 8 GB.

## 6. Việc cần sửa code

| Mã | Việc | Chỗ chính | Trạng thái |
|---|---|---|---|
| **D7** | Đăng nhập bằng mã (mục 4.4) | `apps/server/src/auth/passcode*.ts`, web `/dang-nhap`, Cài đặt › Mã đăng nhập | xong 03/12 (chưa commit) |
| **G1** | GenBot GB-SSO: trang `/sso/authorize`, `/api/genbot/sso/{authorize,token,session,logout}`, danh sách redirect (`--sso-redirect`, `OMB_SSO_REDIRECTS`), quay lại đúng chỗ sau đăng nhập; GB-EMBED nhận origin https qua `--embed-origin` | GenBot `desktop/server/genbot-sso.ts`, `genbot-embed.ts`, `src/pair/*`, `docs/sso.md` | xong 03/12, đã commit |
| **D1** | AIOS đăng nhập qua GenBot: `/api/auth/{login,callback,me,logout}`, bảng `auth_sessions`, middleware mọi `/api/*` trừ `health`, `auth`, `mcp`; hỏi lại GenBot 5 phút/lần; phân quyền 2 vai trò. Web: tự chuyển sang đăng nhập, menu người dùng, ẩn menu Quản trị, trang `/dang-nhap` | `apps/server/src/auth/*`, `app.ts`; `apps/web` | xong 03/12, đã commit |
| **D2** | `AIOS_PUBLIC_URL`, chống CSRF theo `Origin`, header bảo mật, nhận diện "gọi thẳng trên máy" | `apps/server/src/auth/*` | xong cùng D1 |
| **D3** | `/api/genbot/frame` trả `AIOS_GENBOT_PUBLIC_URL` khi mở bằng domain | `app.ts` | xong cùng D1 |
| **D4** | Supervisor đa nền tảng: khuyến nghị GenBot chạy service riêng (`AIOS_GENBOT_AUTOSTART=0`), thông báo đúng trên Linux/Windows | `genbot/supervisor.ts` | chưa |
| **D5** | Báo rõ tính năng không có trên nền tảng (Talking Head Editor, mở thư mục, mở app GenBot); `npm run backup` | `studio/*`, `products/routes.ts`, `scripts/` | chưa |
| **D6** | Bộ cài: `scripts/deploy/` gồm unit systemd, plist launchd, `install-ubuntu.sh` | `scripts/deploy/*` | chưa |

Chưa xong G1 + D1 + D2 thì **không được** trỏ `os.` vào AIOS.

## 7. Hướng dẫn

### 7.0 Phần chung: Cloudflare Tunnel (cả ba loại máy)

1. Domain đã nằm trên Cloudflare (đổi nameserver về Cloudflare).
2. Cloudflare dashboard › **Zero Trust › Networks › Tunnels › Create a tunnel** › chọn `cloudflared` › đặt tên
   (ví dụ `aios-macmini`). Cloudflare hiện lệnh cài kèm **token**, dạng `cloudflared service install <TOKEN>`.
3. Thẻ **Public Hostnames** của tunnel, thêm hai dòng:
   - `os.congty.vn` → `HTTP` → `127.0.0.1:4480`
   - `bot.congty.vn` → `HTTP` → `127.0.0.1:8799`
4. Cloudflare › **SSL/TLS** › chế độ *Full*. **Security › WAF**: thêm luật giới hạn tần suất cho
   `os.congty.vn/api/auth/login` và `os.congty.vn/api/auth/passcode` (ví dụ 10 yêu cầu/phút mỗi IP).
5. Giữ token tunnel như mật khẩu: ai có nó là gắn được máy khác vào domain của bạn.

> Chỉ thêm hostname `os.` sau khi đã có D1 + D2. Trước đó chỉ vào bằng SSH tunnel:
> `ssh -N -L 4480:127.0.0.1:4480 -L 8799:127.0.0.1:8799 <máy>` rồi mở `http://127.0.0.1:4480`.

### 7.1 VPS Ubuntu 22.04 / 24.04 (4 core, 4 GB)

**a. Máy và bảo mật cơ bản** (chạy bằng root hoặc sudo)

```bash
apt update && apt -y upgrade
apt -y install git build-essential python3 python3-venv sqlite3 curl ufw unattended-upgrades
dpkg-reconfigure -plow unattended-upgrades          # tự cập nhật bản vá bảo mật

# Người dùng riêng cho app, không chạy bằng root
adduser --disabled-password --gecos "" aios

# SSH: chỉ đăng nhập bằng key (copy key vào ~/.ssh/authorized_keys trước khi tắt mật khẩu)
sed -i 's/^#\?PasswordAuthentication.*/PasswordAuthentication no/; s/^#\?PermitRootLogin.*/PermitRootLogin prohibit-password/' /etc/ssh/sshd_config
systemctl restart ssh

# Tường lửa: chỉ mở SSH. Web đi qua Cloudflare Tunnel nên KHÔNG mở 80/443/4480/8799
ufw allow OpenSSH && ufw --force enable

# 4 GB RAM là sát: thêm 4 GB swap
fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
```

**b. Node 24** (GenBot cần Node 24+, AIOS cần 22+, dùng chung một bản)

```bash
curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
apt -y install nodejs
node --version
```

**c. GenBot server** (bản GenBot build từ mã nguồn; tài liệu gốc: GenBot `desktop/docs/deploy-vps.md`, `sso.md`)

```bash
su - aios
npm install -g pnpm
git clone <repo GenBot> ~/genbot && cd ~/genbot/desktop
pnpm install && pnpm build:server          # ra dist-server/openmausbot.js
node dist-server/openmausbot.js login      # gắn máy này vào tài khoản genbot.io của chủ (làm một lần)
# Đăng nhập engine một lần, ví dụ Claude Code: npm i -g @anthropic-ai/claude-code && claude
```

`/etc/systemd/system/genbot.service`:

```ini
[Unit]
Description=GenBot server
After=network-online.target
Wants=network-online.target

[Service]
User=aios
WorkingDirectory=/home/aios/genbot/desktop
# --public-url: địa chỉ công khai của GenBot (tunnel trỏ về 127.0.0.1:8799)
# --embed-origin: cho AIOS ở domain nhúng GenBot
# --sso-redirect: cho AIOS đăng nhập bằng GenBot (G1)
ExecStart=/usr/bin/node dist-server/openmausbot.js serve --port 8799 \
  --public-url https://bot.congty.vn \
  --embed-origin https://os.congty.vn \
  --sso-redirect https://os.congty.vn/api/auth/callback
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

Người dùng và vai trò (admin/chat) quản lý ở tài khoản genbot.io (`app.genbot.io/account`), không cấu hình trên máy.

**d. AIOS**

```bash
su - aios
git clone <repo Founder-Agentic-OS> ~/aios && cd ~/aios
touch .env
# Trong .env: AIOS_ENCRYPTION_KEY=<chuỗi ngẫu nhiên dài; openssl rand -hex 32>  ← SAO LƯU riêng, mất là không giải mã được dữ liệu
#             AIOS_GENBOT_AUTOSTART=0          # GenBot đã có service riêng
#             AIOS_PUBLIC_URL=https://os.congty.vn          (sau D1/D2)
#             AIOS_GENBOT_PUBLIC_URL=https://bot.congty.vn  (sau D3)
npm run setup                                   # npm install + build
npm exec -w @aios/server -- playwright install chromium   # trình duyệt cho scraper
sudo npm exec -w @aios/server -- playwright install-deps chromium
npm run scrapers:setup                          # Python cho Facebook scraper (tuỳ chọn)
```

`/etc/systemd/system/aios.service`:

```ini
[Unit]
Description=Founder Agentic OS
After=network-online.target genbot.service
Wants=network-online.target

[Service]
User=aios
WorkingDirectory=/home/aios/aios
ExecStart=/usr/bin/npm start
Restart=always
RestartSec=5
Environment=NODE_ENV=production
NoNewPrivileges=true

[Install]
WantedBy=multi-user.target
```

```bash
systemctl daemon-reload && systemctl enable --now genbot aios
journalctl -u aios -f        # xem log
```

**e. Cloudflare Tunnel**: dán lệnh `cloudflared service install <TOKEN>` ở mục 7.0 (cài `cloudflared` theo hướng dẫn
trong dashboard, gói `.deb` hoặc apt của Cloudflare). Mở `https://os.congty.vn` để kiểm.

### 7.2 Mac mini (khuyến nghị nếu cần đủ tính năng video)

1. **Không ngủ, tự bật lại**:
   ```bash
   sudo pmset -a sleep 0 disksleep 0 displaysleep 10 autorestart 1 womp 1
   ```
   System Settings › Users & Groups: bật **tự đăng nhập** tài khoản chạy app (GenBot desktop, Chrome cho Flow cần phiên
   đồ hoạ). Bật FileVault thì tự đăng nhập bị tắt: chọn một trong hai, hoặc chấp nhận gõ mật khẩu sau mỗi lần mất điện.
2. **GenBot**: hai cách, chọn một.
   - **App desktop** (GenBot.app trong Login Items): đủ tính năng điều khiển máy, nhưng ra ngoài qua tunnel riêng
     `*.genbot.io`; đăng nhập AIOS từ xa vẫn chạy, còn khung GenBot trong AIOS chỉ dùng được khi ngồi tại máy (mục 4.3).
   - **Server** (như VPS, mục 7.1c, chạy bằng launchd): có `https://bot.congty.vn`, khung GenBot chạy cả từ xa. Không
     chạy song song với app desktop trên cùng thư mục dữ liệu.
3. **AIOS**: cài Node 24 (`brew install node@24`), clone repo, `npm run setup`, làm phần cài thêm trong `CLAUDE.md`
   (Talking Head Editor, LumReels, VieNeu) nếu dùng. Chạy nền bằng launchd:
   `~/Library/LaunchAgents/vn.aios.server.plist`
   ```xml
   <?xml version="1.0" encoding="UTF-8"?>
   <!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
   <plist version="1.0"><dict>
     <key>Label</key><string>vn.aios.server</string>
     <key>WorkingDirectory</key><string>/Users/USER/aios</string>
     <key>ProgramArguments</key><array><string>/opt/homebrew/bin/npm</string><string>start</string></array>
     <key>EnvironmentVariables</key><dict><key>PATH</key><string>/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin</string></dict>
     <key>RunAtLoad</key><true/>
     <key>KeepAlive</key><true/>
     <key>StandardOutPath</key><string>/Users/USER/aios/data/aios.log</string>
     <key>StandardErrorPath</key><string>/Users/USER/aios/data/aios.log</string>
   </dict></plist>
   ```
   ```bash
   launchctl load -w ~/Library/LaunchAgents/vn.aios.server.plist
   ```
4. **Tunnel**: `brew install cloudflared`, rồi `sudo cloudflared service install <TOKEN>`.
5. Tường lửa macOS bật; không bật Remote Login nếu không cần (hoặc chỉ dùng SSH bằng key).

### 7.3 Máy Windows chạy 24/7 (qua WSL2)

Cách gọn nhất là chạy AIOS và GenBot server trong **Ubuntu trên WSL2**, rồi làm y như VPS (7.1). Chạy thẳng trên
Windows chưa được kiểm (script bash, Python venv, `better-sqlite3`).

1. PowerShell (Admin): `wsl --install -d Ubuntu-24.04`, khởi động lại.
2. Trong Ubuntu, bật systemd: thêm vào `/etc/wsl.conf`
   ```ini
   [boot]
   systemd=true
   ```
   rồi `wsl --shutdown` ở PowerShell và mở lại.
3. Giới hạn RAM cho WSL (`C:\Users\<bạn>\.wslconfig`):
   ```ini
   [wsl2]
   memory=6GB
   swap=4GB
   ```
4. Làm các bước **7.1 b → e** bên trong Ubuntu (bỏ phần SSH, ufw). `cloudflared` cài trong Ubuntu luôn.
5. Cho WSL tự chạy khi Windows khởi động: Task Scheduler › Create Task › *At startup*, "Run whether user is logged on
   or not", Action: `wsl.exe -d Ubuntu-24.04 --exec /bin/sh -c "sleep infinity"`. Systemd trong WSL sẽ bật
   `genbot`, `aios`, `cloudflared`.
6. Power Options: *Sleep = Never*. BIOS: bật "Restore on AC power loss" nếu có. Windows Update: đặt giờ khởi động lại
   ngoài giờ làm.

### 7.4 Sao lưu, cập nhật, theo dõi (mọi máy)

- **Cần sao lưu**: `data/aios.db` (dùng `sqlite3 data/aios.db ".backup data/backup/aios-$(date +%F).db"`, không copy
  thẳng file đang chạy), thư mục Kho kiến thức, `.env` (nhất là `AIOS_ENCRYPTION_KEY`), thư mục dữ liệu GenBot
  (`~/.genbot` hoặc `~/.openmausbot`). Chạy hằng ngày bằng cron hoặc launchd, đẩy bản sao ra ngoài máy (ví dụ Cloudflare
  R2 qua `rclone`). Lệnh gói sẵn: `npm run backup` (sau D5).
- **Cập nhật**: `git pull && npm run setup && sudo systemctl restart aios` (Mac: `launchctl kickstart -k gui/$(id -u)/vn.aios.server`).
- **Theo dõi**: Cloudflare › Zero Trust › Tunnels báo khi tunnel rớt; thêm một kiểm tra miễn phí (UptimeRobot,
  Better Stack) gọi `https://os.congty.vn/api/health` mỗi 5 phút.

## 8. Câu hỏi còn mở

1. Làm cho loại máy nào trước: Mac mini, Windows hay VPS?
2. Mac mini: giữ app GenBot desktop (khung GenBot chỉ dùng tại máy) hay chuyển sang GenBot server?
3. Có dùng thêm Cloudflare Access trước `os.` không?
