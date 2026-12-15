# Founder Agentic OS — Hướng Dẫn Cài Đặt Tự Động Cho AI Agent (`setup.md`)

> **Mục tiêu file này:** Cho phép một AI Agent chạy trên máy người dùng (ChatGPT / Codex / Claude Code / Antigravity / Cursor) **tự động đọc và thực hiện toàn bộ quy trình cài đặt từ A–Z** trên **macOS (Apple Silicon / Intel)** hoặc **Windows (x64)**: cài công cụ nền, cài **GenBot Desktop + GenBot Server**, clone repo, build toàn bộ hệ thống, kết nối MCP `aios`, nạp dữ liệu Brain OS, đồng bộ toàn bộ đội bot và toàn bộ skill (50 skill video + 9 Higgsfield Skills + `rea-video`), kiểm tra đầu–cuối và bàn giao cho người dùng sử dụng ngay.
>
> **Câu lệnh người dùng chỉ cần gửi cho Agent:**
> `"Đọc file setup.md và tự động cài đặt trọn bộ Founder Agentic OS trên máy tôi từ A đến Z. Tự xử lý mọi bước có thể chạy lệnh, chỉ dừng lại hỏi tôi khi cần đăng nhập tài khoản hoặc cấp quyền hệ điều hành."`

---

## 0. Quy tắc bắt buộc cho AI Agent

1. **Tự chạy tối đa (`[AUTO]`):** Không bắt người dùng tự gõ lệnh. Chỉ dừng ở các bước gắn nhãn `[USER]` (đăng nhập tài khoản AI / cấp quyền macOS / mở ứng dụng lần đầu nếu hệ điều hành chặn).
2. **Nhận diện hệ điều hành trước khi chạy:** Kiểm tra OS (`macOS` hay `Windows`), kiến trúc CPU (`arm64` hay `x64`), phiên bản Node/Git/Python/FFmpeg và các cổng đang mở trước khi cài.
3. **An toàn dữ liệu & chống ghi đè:**
   - **KHÔNG BAO GIỜ** xoá hoặc ghi đè `data/`, `.env`, hoặc `~/.genbot` đã tồn tại.
   - **KHÔNG BAO GIỜ** in, ghi log hoặc commit mật khẩu, API key, token, `.env` hay `data/`.
   - Dự án chạy **GenBot Server độc lập** ở `data/genbot/` (cổng `9799` / webhook `9800`), tách biệt hoàn toàn với `~/.genbot` (cổng `8799`) của GenBot Desktop.
4. **Kiểm tra từng chặng:** Mỗi bước đều có lệnh kiểm chứng (**Checkpoint**). Nếu lỗi, xử lý theo mục **8. Xử lý sự cố** rồi chạy lại bước đó (tất cả script đều an toàn khi chạy lại nhiều lần — idempotent).
5. **Windows PowerShell:** Nếu PowerShell chặn `npm.ps1` (`ExecutionPolicy`), tự động đổi sang `npm.cmd` và `npx.cmd`. Luôn ưu tiên thư mục cài ngắn như `C:\AIOS` để tránh giới hạn độ dài đường dẫn 260 ký tự của Windows.
6. **Không tiêu tốn credit hay gửi tin thật khi test:** Chỉ kiểm tra API health, danh sách bot, MCP và skill. Không gửi tin Zalo/Facebook, không đăng bài, không chạy tạo video tốn phí khi cài đặt.

---

## 1. Kiến trúc sẽ được cài trên máy

| Thành phần | Vị trí / Địa chỉ | Vai trò |
|---|---|---|
| **Repo Founder Agentic OS** | `~/Agentic-OS` (macOS) hoặc `C:\AIOS` (Windows) | Toàn bộ server (Hono), web UI (React 19), Care Agent, templates, `vendor/` |
| **AIOS Web & API** | `http://127.0.0.1:4580` | Bảng điều khiển, Bot City, Cấu trúc, Kho kiến thức, Video Studio, CRM, CSKH |
| **Claude Code CLI & Codex CLI** | `claude`, `codex` (toàn hệ thống) | Hai công cụ AI cốt lõi đi kèm: chạy bot Claude/Codex trong GenBot, tạo ảnh Codex Image ($0) ở Thumbnail & Higgsfield Skills, và tự động cài/cập nhật/vibe-coding |
| **Docker (Docker Desktop / OrbStack)** | `docker` (toàn hệ thống) | Chạy **máy tính ảo / CUA (Computer Use Agent) / container sandbox** của GenBot và các dịch vụ Docker bổ trợ |
| **GenBot Desktop** | `/Applications/GenBot.app` (macOS) · `%LOCALAPPDATA%\Programs\genbot` (Windows) | Ứng dụng Desktop đồng thời chứa sẵn nhân **GenBot Server** (`openmausbot.js`) |
| **GenBot Server riêng** | `http://127.0.0.1:9799` (Bot API: `127.0.0.1:9800`) | Do AIOS tự khởi động ngầm từ nhân GenBot Desktop, lưu dữ liệu riêng ở `data/genbot/` |
| **MCP `aios`** | `http://127.0.0.1:4580/api/mcp` | AIOS tự đăng ký & bật trong GenBot để mọi bot gọi được kho kiến thức, CRM, đơn hàng, Video Studio |
| **Brain OS Vault** | `<REPO>/data/brain-os/` (kho mã `chinh`) | Kho kiến thức Obsidian 7 tầng + 14 plugin + 50 skill video |
| **Đội bot & Toàn bộ Skill** | `data/genbot/workspaces/<botId>/skills/` | Nguồn nằm tập trung trong `template/brain-os/` (`team.json`: 16 bot Brain OS, `marketing-bots.json`: 14 bot Marketing & Video, `Skill Tạo Video/` + `Skill Marketing/`) + `template/bots/manifest.json` (8 bot mẫu) + `vendor/higgsfield-skills` + `vendor/rea-video` |
| **Care Agent (tùy chọn)** | `http://127.0.0.1:8889/health` | Runner trực page/CSKH đi kèm `npm start` |

---

## 2. Bước 1 — Kiểm tra & cài đặt công cụ nền `[AUTO]`

Chạy kiểm tra nhanh môi trường hiện tại trước, chỉ cài những gì còn thiếu.

### macOS (Apple Silicon `arm64` / Intel `x64`)

```bash
uname -s -m
command -v brew git node npm python3 ffmpeg rsvg-convert claude codex docker || true
node -v 2>/dev/null || true
python3 --version 2>/dev/null || true
claude --version 2>/dev/null || true
codex --version 2>/dev/null || true
docker --version 2>/dev/null || true
```

Cài phần còn thiếu:
- **Homebrew** (nếu chưa có):
  ```bash
  /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
  eval "$(/opt/homebrew/bin/brew shellenv 2>/dev/null || /usr/local/bin/brew shellenv)"
  ```
- **Git, Node.js 24 LTS, Python 3.12, FFmpeg, librsvg** (`rsvg-convert` dùng cho burn phụ đề & ghép split-screen của `higgsfield-skills`):
  ```bash
  brew install git node@24 python@3.12 ffmpeg librsvg
  brew link --overwrite --force node@24 2>/dev/null || true
  ```
- **Claude Code CLI & OpenAI Codex CLI** *(bắt buộc đi kèm cho GenBot, AI Thumbnail / Codex Image $0, và tự cập nhật/vibe-coding)*:
  ```bash
  # Claude Code (native installer chính thức)
  command -v claude >/dev/null 2>&1 || curl -fsSL https://claude.ai/install.sh | bash
  export PATH="$HOME/.local/bin:$PATH"

  # OpenAI Codex CLI
  command -v codex >/dev/null 2>&1 || npm install -g @openai/codex
  ```
- **Docker** *(cần cho máy tính ảo / CUA driver & container sandbox của GenBot; chọn **OrbStack** nhẹ cho Apple Silicon hoặc **Docker Desktop**)*:
  ```bash
  # Nếu chưa có docker, cài Docker Desktop (hoặc thay bằng: brew install --cask orbstack)
  command -v docker >/dev/null 2>&1 || brew install --cask docker
  ```
  *(Lần đầu cần mở app **Docker** / **OrbStack** để khởi động Docker daemon; kiểm tra bằng `docker info`.)*
- **Obsidian Desktop** *(tùy chọn, nên cài để mở vault Brain OS & dùng Pie Agent)*:
  ```bash
  brew install --cask obsidian || true
  ```

### Windows (x64 — PowerShell)

```powershell
$PSVersionTable.PSVersion
git --version; node -v; npm.cmd -v; python --version; ffmpeg -version
claude --version; codex --version; docker --version
```

Cài phần còn thiếu bằng `winget` (không cần bấm tay — Node.js 24 LTS cài kèm sẵn `npm`):

```powershell
# Mở khoá chạy script PowerShell cho user hiện tại (tránh lỗi chặn npm.ps1)
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned -Force -ErrorAction SilentlyContinue

winget install -e --id Git.Git --accept-source-agreements --accept-package-agreements
# Cài Node.js 24 LTS (đã gồm npm). Nếu máy đang có Node cũ (< v22), nâng lên v24 để better-sqlite3 có sẵn binary.
winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements
winget install -e --id Python.Python.3.12 --accept-source-agreements --accept-package-agreements
winget install -e --id Gyan.FFmpeg --accept-source-agreements --accept-package-agreements
# Thư viện nền C++ (tránh lỗi thiếu vcruntime140.dll khi chạy GenBot / native addon trên Windows mới cài)
winget install -e --id Microsoft.VCRedist.2015+.x64 --accept-source-agreements --accept-package-agreements
# Docker Desktop (cho máy tính ảo / CUA của GenBot — cần WSL2)
winget install -e --id Docker.DockerDesktop --accept-source-agreements --accept-package-agreements
# Tùy chọn: Obsidian Desktop
winget install -e --id Obsidian.Obsidian --accept-source-agreements --accept-package-agreements
```

> **Nếu máy Windows không có `winget` hoặc `winget` lỗi:** Tải trực tiếp bộ cài **Node.js 24 LTS (.msi Windows Installer x64)** tại `https://nodejs.org/` (cài kèm sẵn `npm`) và **Git for Windows** tại `https://git-scm.com/download/win`, chạy cài đặt rồi mở lại PowerShell.

> **Lưu ý Windows:** Sau khi cài bằng `winget`, nạp lại `PATH` trong phiên PowerShell hiện tại rồi kiểm tra `node -v` + `npm.cmd -v` và cài **Claude Code CLI**, **Codex CLI**:
> ```powershell
> $env:Path = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path","User")
> git config --global core.longpaths true
> node -v; npm.cmd -v
>
> # Claude Code CLI (native Windows installer chính thức)
> if (-not (Get-Command claude -ErrorAction SilentlyContinue)) { irm https://claude.ai/install.ps1 | iex }
> # OpenAI Codex CLI
> if (-not (Get-Command codex -ErrorAction SilentlyContinue)) { npm.cmd install -g @openai/codex }
> ```
> *(Với Docker Desktop trên Windows, nếu máy chưa bật WSL2 chạy `wsl --install` rồi khởi động lại và mở Docker Desktop một lần.)*

**Checkpoint 1:** `node -v` phải là **v22 trở lên** (khuyến nghị **v24 LTS** để `better-sqlite3` có sẵn binary), `npm -v` (hoặc `npm.cmd -v`), `git --version`, `ffmpeg -version`, `claude --version`, `codex --version`, `docker --version` đều hoạt động, và `python3 --version` (hoặc `py -3.12 --version`) là **3.10–3.14**.

---

## 3. Bước 2 — Cài đặt GenBot Desktop & xác minh nhân GenBot Server `[AUTO]`

AIOS không cần tải riêng GenBot Server: khi cài **GenBot Desktop** ở vị trí mặc định, AIOS Supervisor (`apps/server/src/genbot/supervisor.ts`) tự động tìm và chạy nhân `openmausbot.js` bên trong app ở chế độ headless (`ELECTRON_RUN_AS_NODE=1`) với `data/genbot/` riêng.

### macOS

Kiểm tra đã cài chưa:
```bash
test -f "/Applications/GenBot.app/Contents/MacOS/GenBot" \
  && test -f "/Applications/GenBot.app/Contents/Resources/server/openmausbot.js" \
  && echo "GENBOT_OK" || echo "GENBOT_MISSING"
```

Nếu `GENBOT_MISSING`:
- **Apple Silicon (`arm64`):**
  ```bash
  curl -fL "https://github.com/Freedombuiders/genbot-releases/releases/latest/download/GenBot-arm64.dmg" -o /tmp/GenBot-arm64.dmg
  MOUNT_OUT="$(hdiutil attach /tmp/GenBot-arm64.dmg -nobrowse -noautoopen)"
  VOL="$(echo "$MOUNT_OUT" | grep -o '/Volumes/.*' | head -n 1)"
  cp -R "$VOL/GenBot.app" /Applications/GenBot.app
  hdiutil detach "$VOL" -quiet || true
  rm -f /tmp/GenBot-arm64.dmg
  xattr -dr com.apple.quarantine /Applications/GenBot.app 2>/dev/null || true
  ```
- **Intel Mac (`x64`):** Kiểm tra file `.dmg` tương ứng tại `https://github.com/Freedombuiders/genbot-releases/releases/latest` (nếu có bản `x64`/`universal` thì tải và copy vào `/Applications/GenBot.app` tương tự).

### Windows (x64 — PowerShell)

Kiểm tra đã cài chưa (dò cả thư mục per-user lẫn `Program Files` nếu cài bằng quyền Admin):
```powershell
$candidates = @(
  (Join-Path $env:LOCALAPPDATA "Programs\genbot"),
  (Join-Path $env:LOCALAPPDATA "Programs\GenBot"),
  (Join-Path $env:ProgramFiles "GenBot"),
  (Join-Path $env:ProgramFiles "genbot")
)
$gbDir = $candidates | Where-Object { (Test-Path "$_\GenBot.exe") -and (Test-Path "$_\resources\server\openmausbot.js") } | Select-Object -First 1
if ($gbDir) { Write-Output "GENBOT_OK: $gbDir" } else { Write-Output "GENBOT_MISSING" }
```

Nếu `GENBOT_MISSING`:
```powershell
$installer = Join-Path $env:TEMP "GenBot-setup.exe"
# Dùng curl.exe (có sẵn trên Windows 10/11) để tải ổn định qua redirect GitHub
curl.exe -fL "https://github.com/Freedombuiders/genbot-releases/releases/latest/download/GenBot-setup.exe" -o $installer
if (-not (Test-Path $installer) -or (Get-Item $installer).Length -lt 20MB) {
  throw "Tải GenBot-setup.exe chưa đủ dung lượng, kiểm tra lại mạng hoặc tải tay trên trình duyệt."
}
# Gỡ cờ Mark-of-the-Web để giảm khả năng SmartScreen chặn khi cài im lặng
Unblock-File -Path $installer -ErrorAction SilentlyContinue
# Thử cài im lặng (NSIS per-user vào %LOCALAPPDATA%\Programs\genbot)
Start-Process -FilePath $installer -ArgumentList "/S" -Wait
```

**Nếu sau lệnh `/S` vẫn ra `GENBOT_MISSING` (lỗi rất hay gặp trên Windows do SmartScreen / Defender chặn cài ngầm hoặc máy yêu cầu bấm xác nhận UAC):**
1. **Cách 1 `[USER]` (ưu tiên):** Mở bộ cài có giao diện để người dùng tự bấm cài:
   ```powershell
   Start-Process -FilePath $installer -Wait
   ```
   - Nếu hiện bảng xanh **Windows protected your PC (SmartScreen)** → bấm **More info** → **Run anyway**.
   - Nếu **Microsoft Defender / Antivirus** chặn file cài → mở *Windows Security › Virus & threat protection › Protection history* → chọn **Allow on device**, rồi chạy lại bộ cài.
   - Khi cài xong, xoá file tạm `Remove-Item $installer -Force -ErrorAction SilentlyContinue` và chạy lại lệnh kiểm tra `GENBOT_OK`.
2. **Cách 2 (nếu cài vào thư mục tùy chỉnh ngoài các đường dẫn trên):** Đặt biến `AIOS_GENBOT_SERVER_JS=<đường-dẫn-đến-openmausbot.js>` trong `.env` (nếu dùng bản build từ source Node thường thì đặt thêm `AIOS_GENBOT_NODE` nếu cần).

**Checkpoint 2:** Xác nhận file binary và server script đều tồn tại:
- macOS: `/Applications/GenBot.app/Contents/MacOS/GenBot` và `/Applications/GenBot.app/Contents/Resources/server/openmausbot.js`
- Windows: `GenBot.exe` và `resources\server\openmausbot.js` trong `%LOCALAPPDATA%\Programs\genbot` (hoặc `%ProgramFiles%\GenBot`)

---

## 4. Bước 3 — Clone repo Founder Agentic OS `[AUTO]`

- **Repository:** `https://github.com/Freedombuiders/Agentic-OS.git`
- **Nhánh chuẩn:** `main`
- **Thư mục cài khuyến nghị:**
  - macOS: `$HOME/Agentic-OS`
  - Windows: `C:\AIOS`

Nếu Agent chưa ở trong thư mục repo (chưa có `package.json`), clone về:

### macOS
```bash
REPO_DIR="$HOME/Agentic-OS"
if [ ! -f "$REPO_DIR/package.json" ]; then
  git clone --depth 1 --branch main --single-branch https://github.com/Freedombuiders/Agentic-OS.git "$REPO_DIR"
fi
cd "$REPO_DIR"
```

### Windows (PowerShell)
```powershell
$REPO_DIR = "C:\AIOS"
if (-not (Test-Path "$REPO_DIR\package.json")) {
  git clone --depth 1 --branch main --single-branch https://github.com/Freedombuiders/Agentic-OS.git $REPO_DIR
}
Set-Location $REPO_DIR
```

> Nếu GitHub yêu cầu đăng nhập private repo, dừng và yêu cầu người dùng đăng nhập GitHub (`gh auth login` hoặc Git Credential Manager) rồi tiếp tục.

**Checkpoint 3:** Kiểm tra `package.json`, `vendor/higgsfield-skills/`, `vendor/rea-video/`, `scripts/sync-marketing-bots.mjs` và `scripts/sync-marketing-skills.mjs`. Kiểm tra thêm `template/brain-os/team.json`, `template/brain-os/marketing-bots.json` và `template/bots/manifest.json` để cài đủ toàn bộ đội bot.

---

## 5. Bước 4 — Cấu hình `.env`, cài thư viện, build & nạp Brain OS + 16 bot `[AUTO]`

### 4.1. Kiểm tra `.env` và cổng mạng

Kiểm tra các cổng mặc định (`4580`, `9799`, `9800`, `8889`):
- Nếu máy chưa có `.env`: sao chép từ `.env.example` (nếu có) hoặc tạo `.env` tối thiểu sau (AIOS sẽ tự sinh `AIOS_ENCRYPTION_KEY` nếu để trống):
  ```env
  AIOS_PORT=4580
  AIOS_GENBOT_UI_URL=http://127.0.0.1:9799
  GENBOT_BASE_URL=http://127.0.0.1:9800
  AIOS_GENBOT_SERVER_PORT=9799
  AIOS_GENBOT_WEBHOOK_PORT=9800
  AIOS_GENBOT_DATA_DIR=data/genbot
  ```
- **Nếu máy đang chạy một bản AIOS/GenBot khác chiếm cổng `4580` hoặc `9799`/`9800`:** đổi sang bộ cổng trống trong `.env` (phải đổi đồng bộ `AIOS_GENBOT_SERVER_PORT` khớp `AIOS_GENBOT_UI_URL`, và `AIOS_GENBOT_WEBHOOK_PORT` khớp `GENBOT_BASE_URL`, giữ `AIOS_GENBOT_DATA_DIR=data/genbot`).

### 4.2. Cài dependencies, build và nạp Brain OS Starter

Chạy lệnh tương ứng (trên Windows PowerShell thay `npm` bằng `npm.cmd` nếu cần):

- **Trường hợp A — Repo có `template/brain-os/team.json` (bản đầy đủ Brain OS Starter):**
  ```bash
  npm run brain:setup
  ```
  Lệnh này chạy `npm ci`, `npm run build` và `npm run brain:sync`:
  1. Cài toàn bộ dependencies cho 4 workspace (`shared`, `server`, `care-agent`, `web`).
  2. Build các workspace của AIOS.
  3. Tạo `.env` và sinh `AIOS_ENCRYPTION_KEY` nếu thiếu.
  4. Chép bộ vault Obsidian 7 tầng + 14 plugin vào `data/brain-os/`, lập chỉ mục và đăng ký kho `chinh`.
  5. Khởi động GenBot Server riêng (`127.0.0.1:9799`), tạo đủ **16 bot Brain OS** kèm SOUL + quyền truy cập kho `chinh` + Bot API key đã mã hoá + gắn đủ **50 skill video** (52 lượt gắn cho Jimmy, Casey, Jony).

- **Trường hợp B — Repo chưa có `template/brain-os/team.json` (bản core):**
  ```bash
  npm ci && npm run build
  ```

Khi cài AIOS kèm Google Flow, agent clone và build Flow MCP ở bước này theo [lệnh trong README](README.md#cài-google-flow-mcp).

**Checkpoint 4:**
- Với Trường hợp A: log cuối phải báo `Đã liên kết 16 bot (...). 52 lượt gắn skill đang bật.` (chạy lại báo `0 mới`). Chạy `npm run brain:check` ra `Brain OS · 7 tầng, 14 plugin, 16 bot, 50 skill video.`
- Build hoàn tất không lỗi, tồn tại `apps/server/dist/main.js` và `apps/web/dist/index.html`.
- Nếu cài Flow MCP, kiểm tra `vendor/flow-mcp/dist/index.js`.

---

## 6. Bước 5 — Khởi động AIOS + GenBot Server, nối MCP và nạp toàn bộ đội bot + toàn bộ skill `[AUTO]`

### 5.1. Khởi động AIOS (tự kéo theo GenBot Server riêng + MCP `aios` + Care Agent)

Khởi động `npm start` ở tiến trình nền (hoặc cửa sổ terminal riêng để giữ chạy liên tục):

- **macOS:**
  ```bash
  mkdir -p data
  nohup npm start > data/aios.log 2>&1 &
  ```
- **Windows (PowerShell):**
  ```powershell
  New-Item -ItemType Directory -Force data | Out-Null
  Start-Process -FilePath "npm.cmd" -ArgumentList "start" -WorkingDirectory $PWD -WindowStyle Minimized
  ```

Chờ tối đa 60 giây cho tới khi cả 3 dịch vụ sẵn sàng:
- `http://127.0.0.1:4580/api/health` → `ok: true` và `genbot.reachable: true`
- `http://127.0.0.1:9799/api/health` → HTTP 200 (PID khớp `data/genbot/openmausbot-server.lease`)
- `http://127.0.0.1:4580/api/mcp-link` → `status.registered: true` và `status.enabled: true`

### 5.2. Đồng bộ đủ đội bot từ Brain OS & Template (không sót bot)

Danh sách nguồn và hồ sơ `SOUL.md` của toàn bộ đội bot đều được lưu tập trung trong thư mục Brain OS (`template/brain-os/`) và `template/bots/`:

| Đội bot | Nguồn cấu hình & SOUL | Lệnh đồng bộ |
|---|---|---|
| **16 bot Brain OS** | `template/brain-os/team.json` · JD ở `template/brain-os/vault/6 BUSINESS BRAIN (Não Công Ty)/09 Bộ Não AI/Đội Ngũ Bot (Agentic OS)/` | Đã chạy ở Bước 4 (`npm run brain:setup` / `npm run brain:sync`) |
| **14 bot Marketing & Video** | `template/brain-os/marketing-bots.json` · SOUL ở `.../Đội Ngũ Bot (Agentic OS)/Đội Marketing/` · skill ở `.../Agent Skills (Kỹ Năng Agent)/Skill Marketing/` + `Skill Tạo Video/` + `vendor/` | `npm run marketing:bots` |
| **8 bot mẫu MyAgenticOS** | `template/bots/manifest.json` · `template/bots/*/SOUL.md` | `npm run template:sync` |

Chạy lần lượt hai lệnh đồng bộ đội Marketing và đội mẫu (Windows PowerShell thay `npm` bằng `npm.cmd`):

```bash
if [ -f template/brain-os/marketing-bots.json ]; then
  npm run marketing:bots
fi
if [ -f template/bots/manifest.json ]; then
  npm run template:sync
fi
```
*(Windows PowerShell: `if (Test-Path template\brain-os\marketing-bots.json) { npm.cmd run marketing:bots }; if (Test-Path template\bots\manifest.json) { npm.cmd run template:sync }`)*

Mỗi lệnh tự tạo bot còn thiếu, nạp `SOUL.md` (giữ nguyên SOUL nếu chủ đã tuỳ chỉnh), cài đủ skill kèm tài nguyên phụ trợ và tự liên kết Bot API với AIOS.

### 5.3. Cài đặt CLI `rea-video` (giải mã ngược video từ `vendor/rea-video`)

- **macOS (hoặc Windows có Git Bash):**
  ```bash
  npm run rea-video:setup
  ```
  *(Chạy `bash vendor/rea-video/scripts/install_skill.sh`: tự tạo `.venv` trong `vendor/rea-video/.venv`, cài `rea-video[ocr]`, khử xung đột `opencv-python`, tạo lệnh `rea-video` trong `~/.local/bin/rea-video` và link skill vào các agent CLI có sẵn trên máy. Đảm bảo `$HOME/.local/bin` nằm trong `PATH`.)*

- **Windows PowerShell (không dùng Git Bash):**
  ```powershell
  py -3.12 -m venv vendor\rea-video\.venv
  vendor\rea-video\.venv\Scripts\python.exe -m pip install --upgrade pip
  vendor\rea-video\.venv\Scripts\python.exe -m pip install -e "vendor\rea-video[ocr]"
  # Khử xung đột opencv-python trên Python <= 3.12 nếu có
  vendor\rea-video\.venv\Scripts\python.exe -m pip uninstall -y opencv-python 2>$null
  vendor\rea-video\.venv\Scripts\python.exe -m pip install --force-reinstall --no-deps "opencv-python-headless>=4.8,<5"
  # Thêm vào User PATH
  $reaBin = (Resolve-Path "vendor\rea-video\.venv\Scripts").Path
  $userPath = [Environment]::GetEnvironmentVariable("Path", "User")
  if ($userPath -notlike "*$reaBin*") {
    [Environment]::SetEnvironmentVariable("Path", "$userPath;$reaBin", "User")
    $env:Path = "$env:Path;$reaBin"
  }
  ```

### 5.4. Nạp đủ 10 skill Marketing (9 Higgsfield Skills + `rea-video`) vào toàn bộ bot Marketing

```bash
npm run marketing:skills
```
*(Windows PowerShell: `npm.cmd run marketing:skills`)*

Lệnh `scripts/sync-marketing-skills.mjs` tự động:
1. Xác minh đúng GenBot Server của dự án qua PID trong `data/genbot/openmausbot-server.lease`.
2. Đọc 9 skill từ `vendor/higgsfield-skills/higgsfield-*` và 1 skill từ `vendor/rea-video/skills/rea-video`.
3. Tự giải đường dẫn tuyệt đối tới `<REPO>/vendor/higgsfield-skills` trong `SKILL.md` và `references/` để bot chạy được `scripts/hf_local_media.mjs` từ mọi thư mục làm việc.
4. Chuẩn hoá frontmatter YAML cho GenBot 1.0.6, cài + bật đủ **10/10 skill** cùng toàn bộ thư mục `references/`, `scripts/`, `assets/` cho toàn bộ các bot thuộc nhóm Marketing (mọi bot có `section` bắt đầu bằng `Marketing`, 6 bot Growth/Marketing của Brain OS gồm `Gary`, `Jimmy`, `Casey`, `Yiming`, `Jony`, `Sheryl`, 5 bot Marketing/Content của MyAgenticOS gồm `aios-nghien-cuu`, `aios-kich-ban`, `aios-video-ai`, `aios-qc-brand`, `aios-quang-cao`, và danh sách `data/marketing-import/roster.json` nếu có).
5. Tự xác minh lại qua GenBot API: mọi bot phải đủ `10/10 skill đã bật`, không lỗi SHA-256, không thiếu nguồn.

### 5.5. Tùy chọn bổ sung *(chỉ chạy khi người dùng cần)*

| Nhu cầu | Lệnh | Ghi chú |
|---|---|---|
| Dùng 50 skill video trực tiếp trong Claude Code CLI | `npm run brain:skills` | Chép vào `~/.claude/skills/`, bỏ qua thư mục trùng tên |
| Talking Head Editor (`vendor/ghost-editor`) | Xem mục `Talking Head Editor` trong `CLAUDE.md` | **Chỉ macOS Apple Silicon**, cần `uv`, ~4 GB đĩa |
| LumReels Edit video tự quay | `cd vendor/lumreels && node edit/setup.mjs` | Python 3.10–3.12, ~6 GB gồm Whisper |
| Video demo 143 mẫu motion | `npm run studio:demos` | Tải ~120 MB vào `vendor/lumreels/site/dist/media/` |
| Dùng Google Flow sau khi cài | Mở **Video Studio › Flow Studio › Kết nối** và đăng nhập Google | Kiểm tra `GET /api/flow/status` theo [hướng dẫn Flow MCP](docs/FLOW.md#cài-một-lần) |
| Tự khởi chạy khi mở máy | Làm theo mục **Tự chạy khi đăng nhập máy** trong `INSTALLATION-GUIDE.md` | Hỏi ý kiến người dùng trước khi cài LaunchAgent / Startup |
| **Gán tên miền riêng qua Cloudflare Tunnel (`cloudflared` CLI tự động)** | Chạy `npm run domain:setup -- tenmien.vn` hoặc làm theo [docs/CLOUDFLARE-DOMAIN.md](docs/CLOUDFLARE-DOMAIN.md) | Agent tự cài `cloudflared` CLI, tự tạo tunnel, tự trỏ DNS `os.` & `bot.` (cùng domain gốc), tự chạy nền & cập nhật `.env` — người dùng chỉ cần bấm **Authorize** Cloudflare 1 lần duy nhất |
| **Cập nhật bản mới từ `origin/main` (giữ nguyên code tự vibe-coding)** | Làm theo [docs/UPDATE.md](docs/UPDATE.md) | Agent tự sao lưu nóng DB + `.env` (`npm run update:backup`), chụp nhánh Git backup, gỡ shallow clone, tự merge & giải quyết xung đột giữ cả tính năng riêng lẫn bản mới |

---

## 7. Bước 6 — Rule kiểm tra output đầu ra & nghiệm thu trước khi bàn giao `[AUTO]`

> **QUY TẮC BẮT BUỘC (Acceptance Gate):** AI Agent **TUYỆT ĐỐI KHÔNG** được báo "đã cài xong" nếu lệnh `npm run setup:verify` trả mã thoát khác `0` hoặc còn bất kỳ hạng mục nào **FAIL** trong bảng dưới đây. Nếu thiếu bot/skill nào, phải chạy lại đúng lệnh sửa được in ra rồi chạy lại `npm run setup:verify` cho đến khi **PASS TOÀN BỘ**.

### Bảng chỉ tiêu đầu ra bắt buộc (38/38 bot)

| Hạng mục | Chỉ tiêu bắt buộc (PASS) | Cách kiểm tra |
|---|---|---|
| **Công cụ nền & AI CLI** | `node >= 22` (khuyên `24 LTS`), `git`, `ffmpeg`, `claude` (Claude Code CLI), `codex` (OpenAI Codex CLI), `docker` (Docker Desktop / OrbStack cho máy tính ảo & CUA GenBot), `rea-video` | `npm run setup:verify` |
| **Build & cấu hình** | Có `apps/server/dist/main.js`, `apps/web/dist/index.html`, `.env` có `AIOS_ENCRYPTION_KEY` | `npm run setup:verify` |
| **Dịch vụ sống** | `/api/health` → `ok: true`, `genbot.reachable: true`; `/api/mcp-link` → `registered: true`, `enabled: true` | `npm run setup:verify` |
| **Brain OS Vault** | Kho `chinh` tồn tại trên đĩa (`data/brain-os/`), đã lập chỉ mục (`docs > 0`) | `npm run brain:check` & `npm run setup:verify` |
| **Đội 1 — Brain OS** | **Đủ 16/16 bot** (`Jarvis, Elon, Genie, Demis, Gary, Jimmy, Casey, Yiming, Jony, Sheryl, Sal, Oprah, Jensen, Bill, Warren, Reed`), tất cả `linked: true`, `botApi: "on"` + **50 skill video (52 lượt gắn)** | `npm run setup:verify` (sửa bằng `npm run brain:sync`) |
| **Đội 2 — Marketing & Video** | **Đủ 14/14 bot** (`web-builder, bds-quet-thi-truong, bds-vong-hoc-bao-cao, fb-ads-manager, expert-flow-video, thumbnail, video-studio-ghost, video-studio-edit, video-studio, ugc-clone-video, clone-video, cut-highlight-video-editor, video-editor, bds-dang-da-kenh`), tất cả `linked: true`, `botApi: "on"` | `npm run setup:verify` (sửa bằng `npm run marketing:bots`) |
| **Đội 3 — MyAgenticOS** | **Đủ 8/8 bot** (`aios-truong-phong, aios-nghien-cuu, aios-kich-ban, aios-video-ai, aios-qc-brand, aios-quang-cao, aios-cskh, aios-san-kho`), tất cả `linked: true`, `botApi: "on"` | `npm run setup:verify` (sửa bằng `npm run template:sync`) |
| **Tổng đội bot** | **Đủ 38/38 bot bắt buộc** đã tạo và liên kết Bot API (GenBot có thể có thêm bot mặc định/riêng của chủ nên tổng $\ge 38$) | `npm run setup:verify` |
| **10 Skill Marketing** | Mọi bot nhóm Marketing đều báo **`10/10 skill đã bật`** (9 Higgsfield + `rea-video`), không lỗi SHA-256 | `npm run marketing:skills` (idempotent, exit `0`) |
| **Kho mẫu Video Studio** | Có `data/flow-templates/catalog.json` (88 mẫu Video Studio) và `hf_local_media.mjs status` chạy được | `npm run setup:verify` & `hf_local_media.mjs status` |

### Lệnh chạy nghiệm thu chuẩn (macOS & Windows)

```bash
# macOS / Git Bash (Windows PowerShell dùng: npm.cmd run setup:verify)
npm run setup:verify
npm run marketing:skills
node vendor/higgsfield-skills/scripts/hf_local_media.mjs status
```

*(Agent có thể truyền thêm `-- --json` vào `npm run setup:verify -- --json` để đọc kết quả dạng JSON. Chỉ chuyển sang Bước 7 bàn giao khi `npm run setup:verify` in `PASS TOÀN BỘ` và exit code `0`.)*

---

## 8. Bước 7 — Bàn giao cho người dùng `[USER]`

Khi toàn bộ Checkpoint và `npm run setup:verify` đã **PASS TOÀN BỘ**, Agent báo cáo ngắn gọn cho người dùng theo đúng 5 mục sau (chỉ những gì người dùng cần tự bấm/trả lời):

1. **Đăng nhập Claude Code & Codex CLI và kết nối tài khoản AI trong GenBot (bắt buộc để bot & tạo ảnh hoạt động):**
   - Trong Terminal (nếu chưa đăng nhập CLI trước đó):
     - **Claude Code:** chạy `claude` (đăng nhập tài khoản Claude Pro/Max/Team/Enterprise hoặc Console API).
     - **Codex CLI:** chạy `codex login` (đăng nhập tài khoản ChatGPT Plus/Pro/Team hoặc `OPENAI_API_KEY` — dùng cho bot Codex, AI Thumbnail Studio và tạo ảnh Codex Image $0).
   - Mở `http://127.0.0.1:9799` → vào mục kết nối tài khoản AI (Claude / ChatGPT Codex / Gemini / OpenAI) và đăng nhập bằng tài khoản của anh/chị.
   - *(Lưu ý: đăng nhập ở GenBot Desktop không tự chia sẻ sang GenBot riêng ở cổng `9799`, nên cần đăng nhập một lần ở cổng `9799`. Nếu dùng **máy tính ảo / CUA** trong GenBot, mở **Docker Desktop** hoặc **OrbStack** một lần để bật Docker daemon.)*
2. **Hỏi người dùng kết nối Composio để nối các kênh mạng xã hội & quảng cáo (nên làm ngay):**
   - Agent **chủ động hỏi người dùng**: *"Anh/chị có muốn kết nối luôn các kênh mạng xã hội (**Facebook, Instagram, YouTube, LinkedIn, Meta Ads, Google Analytics**) qua **Composio** không?"*
   - Nếu người dùng đồng ý, hướng dẫn thực hiện trực tiếp trên giao diện (tuyệt đối **không** yêu cầu người dùng dán API key vào khung chat):
     1. Tạo tài khoản / lấy **Composio API Key** tại `https://app.composio.dev` (Settings → API Keys).
     2. Mở `http://127.0.0.1:4580/settings` → mục **Composio**, dán API Key rồi bấm **Lưu** (AIOS tự mã hoá bằng `AIOS_ENCRYPTION_KEY`).
     3. Bấm **Kết nối** từng nền tảng cần dùng (**Facebook**, **Instagram**, **YouTube**, **LinkedIn**, **Google Analytics**) để cấp quyền OAuth qua cửa sổ bật lên.
     4. Sau khi nối xong, vào `http://127.0.0.1:4580/marketing/channels` để đồng bộ danh sách Page / Kênh về AIOS.
3. **Bắt đầu dùng Founder Agentic OS:**
   - Mở `http://127.0.0.1:4580`
   - Xem đội bot 3D: `http://127.0.0.1:4580/bot-city`
   - Xem sơ đồ phòng ban: `http://127.0.0.1:4580/structure`
   - Xem & sửa Kho kiến thức (Brain OS) & Tự học: `http://127.0.0.1:4580/brain`
   - Xưởng Video AI: `http://127.0.0.1:4580/studio`
4. **Mở kho ghi chú trong Obsidian *(tùy chọn)*:**
   - Mở Obsidian Desktop → **Open folder as vault** → chọn thư mục `<REPO>/data/brain-os`.
5. **Kết nối thêm kênh bán hàng / CSKH khi cần *(tùy chọn)*:**
   - Mở `http://127.0.0.1:4580/connections` để nối Zalo, Pancake, Email, Notion/Linear/GitHub hoặc Google Flow.
   - Lần sau mở lại máy chỉ cần chạy `npm start` trong thư mục repo (hoặc bật tự chạy khi đăng nhập máy nếu đã cấu hình).

---

## 9. Bảng xử lý sự cố tự động cho AI Agent

| Lỗi / Hiện tượng | Nguyên nhân | Cách Agent tự xử lý |
|---|---|---|
| PowerShell báo `npm.ps1 cannot be loaded` | Chính sách ExecutionPolicy của Windows | Chạy `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned -Force`, hoặc đổi `npm` → `npm.cmd`, `npx` → `npx.cmd` |
| Windows không cài được `GenBot-setup.exe` (chạy `/S` xong không thấy app) | Windows SmartScreen / Defender chặn file tải từ Internet hoặc cần xác nhận UAC | Chạy `Unblock-File $installer` rồi mở giao diện `Start-Process $installer -Wait` để chủ bấm **More info → Run anyway** (hoặc Allow trong Windows Security). Nếu thiếu DLL C++ (`vcruntime140.dll`), cài `winget install -e --id Microsoft.VCRedist.2015+.x64` |
| Windows không có `winget` hoặc `node` báo `not recognized` sau khi cài | Máy Windows cũ chưa có App Installer hoặc PowerShell chưa nạp lại `PATH` | Tải bộ cài `.msi` Node.js 24 LTS trực tiếp từ `https://nodejs.org/` (gồm sẵn `npm`), sau đó mở lại cửa sổ PowerShell mới |
| Git clone lỗi `Filename too long` trên Windows | Đường dẫn > 260 ký tự | Chạy `git config --global core.longpaths true` và clone vào `C:\AIOS` |
| `better-sqlite3` báo lỗi ABI / compile fail | Node phiên bản quá cũ hoặc quá mới chưa có prebuild | Chuyển sang **Node.js 24 LTS**, xoá `node_modules` rồi chạy lại `npm ci` |
| AIOS báo `Không tìm thấy GenBot trên máy này` | GenBot chưa cài ở đường dẫn chuẩn | Cài lại đúng Bước 2 (`/Applications/GenBot.app` hoặc `%LOCALAPPDATA%\Programs\genbot`), hoặc đặt `AIOS_GENBOT_SERVER_JS` trong `.env` |
| macOS chặn mở `GenBot.app` ("unidentified developer") | Gatekeeper quarantine | Chạy `xattr -dr com.apple.quarantine /Applications/GenBot.app` |
| Lỗi `không thuộc data/genbot của bản cài này` / cổng bận | Có tiến trình GenBot khác chiếm cổng `9799` | Kiểm tra tiến trình đang chiếm cổng (`lsof -i :9799` / `netstat -ano \| findstr 9799`), đổi bộ cổng mới trong `.env` rồi chạy lại |
| `rea-video` cài lỗi `onnxruntime` không có wheel | Dùng Python 3.15+ mới ra | Chỉ định Python 3.12: `PYTHON_BIN=python3.12 npm run rea-video:setup` (hoặc `py -3.12` trên Windows) |
| `rea-video` báo lỗi `cv2` trên Python <= 3.12 | `rapidocr-onnxruntime` cài đè `opencv-python` lên `opencv-python-headless` | Gỡ `opencv-python` rồi `pip install --force-reinstall --no-deps "opencv-python-headless>=4.8,<5"` |
| Skill trong GenBot bị tắt với cảnh báo `stored skill files changed after review` | Có sửa trực tiếp `SKILL.md` trong `data/genbot/workspaces/` | Chạy lại `npm run marketing:skills` (script sẽ tự `DELETE` và `POST /skill-template` lại để cập nhật SHA-256 chuẩn) |
| `mcp-link` chưa `registered: true` ngay sau khi `npm start` | AIOS đồng bộ MCP sau khi GenBot lên cổng (mất 10–30 giây lần đầu) | Đợi thêm 15–30 giây và kiểm tra lại `http://127.0.0.1:4580/api/mcp-link` |
| `hf_local_media.mjs` báo thiếu `rsvg-convert` khi burn phụ đề | Chưa cài `librsvg` trên macOS | Chạy `brew install librsvg` |
