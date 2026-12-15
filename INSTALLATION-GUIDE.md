# Cài Agentic OS kèm Brain OS Starter

Có thể giao cho Codex hoặc Claude Code bằng câu “Đọc INSTALLATION-GUIDE.md và cài Brain OS Starter cùng đội 16 bot cho tôi.” Hướng dẫn này dùng nhánh **main** của **Freedombuiders/Agentic-OS**.

Đã thử cài sạch trên macOS Apple silicon với Node 24 và GenBot 1.0.6. Các lệnh npm dùng chung cho Windows x64. Trên PowerShell, dùng `npm.cmd` nếu máy chặn `npm.ps1`.

## 1. Chuẩn bị

- Cài [Node.js](https://nodejs.org/) bản **24 LTS** (đã kèm sẵn `npm`). Chạy `node -v` và `npm -v` để kiểm tra. Dự án dùng module native `better-sqlite3`.
  - **Windows:** Cài nhanh bằng `winget install -e --id OpenJS.NodeJS.LTS` (hoặc tải file `.msi` từ `nodejs.org`), sau đó mở lại PowerShell. Nếu PowerShell chặn `npm.ps1`, chạy `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned -Force` hoặc dùng `npm.cmd`.
- Cài **Claude Code CLI** và **OpenAI Codex CLI** *(2 công cụ đi kèm cần thiết cho bot Claude/Codex, AI Thumbnail Studio, tạo ảnh Codex Image $0 và tự cài/cập nhật hệ thống)*:
  - **macOS:**
    ```bash
    curl -fsSL https://claude.ai/install.sh | bash
    npm install -g @openai/codex
    ```
  - **Windows (PowerShell):**
    ```powershell
    irm https://claude.ai/install.ps1 | iex
    npm.cmd install -g @openai/codex
    ```
  - Kiểm tra & đăng nhập: mở lại Terminal, chạy `claude --version` và `codex --version`; sau đó đăng nhập bằng `claude` (tài khoản Claude Pro/Max/API) và `codex login` (tài khoản ChatGPT Plus/Pro hoặc API key).
- Cài **Docker** *(cần cho máy tính ảo / CUA driver & container sandbox của GenBot)*:
  - **macOS:** `brew install --cask docker` (hoặc [OrbStack](https://orbstack.dev/) nhẹ hơn cho Apple Silicon: `brew install --cask orbstack`), rồi mở app 1 lần để bật Docker daemon.
  - **Windows (PowerShell):** `winget install -e --id Docker.DockerDesktop` (bật WSL2 nếu chưa bật) rồi mở Docker Desktop 1 lần.
- Cài GenBot ở vị trí mặc định để AIOS tìm được bản server đi kèm. Tải [GenBot cho macOS Apple silicon](https://github.com/Freedombuiders/genbot-releases/releases/latest/download/GenBot-arm64.dmg) rồi kéo vào Applications hoặc dùng [bộ cài Windows x64](https://github.com/Freedombuiders/genbot-releases/releases/latest/download/GenBot-setup.exe). Nếu đã có bản tương thích, giữ nguyên.
  - **Lưu ý Windows hay gặp lỗi khi cài GenBot Desktop:** Nếu Windows SmartScreen hiện *"Windows protected your PC"*, bấm **More info → Run anyway**; nếu Microsoft Defender chặn thì cho phép trong *Windows Security › Protection history*. Nếu thiếu `vcruntime140.dll`, cài thêm `winget install -e --id Microsoft.VCRedist.2015+.x64`. AIOS tự tìm GenBot ở cả `%LOCALAPPDATA%\Programs\genbot` lẫn `C:\Program Files\GenBot`.
- Cài [Obsidian Desktop](https://obsidian.md/) khi cần mở toàn bộ vault và dùng Pie Agent. AIOS vẫn hoạt động khi chưa cài Obsidian.
- Người cài dùng tài khoản AI của mình. Không ghi mật khẩu, API key hoặc mã đăng nhập vào Git, ghi chú hay cuộc trò chuyện.

## 2. Tải repo

Nếu đã có thư mục chứa `package.json`, `.env.example` và `template/brain-os/team.json`, sang bước 3.

**Tải ZIP** — chọn nhánh `main` trên GitHub, chọn **Code → Download ZIP**. Giải nén toàn bộ và mở terminal ở thư mục có `package.json`. Trên Windows nên dùng đường dẫn ngắn như `C:\AIOS` để các thư mục tài nguyên lồng sâu vẫn mở được.

**Dùng Git** — đăng nhập tài khoản có quyền đọc repo nếu GitHub yêu cầu.

```bash
git clone --branch main --single-branch https://github.com/Freedombuiders/Agentic-OS.git
cd Agentic-OS
```

Giữ nguyên các file ẩn, nhất là `.env.example` và `template/brain-os/vault/.obsidian/`. Không cần tải thêm ZIP Brain OS.

## 3. Cài lần đầu

```bash
npm run brain:setup
```

Lệnh cài thư viện, build các workspace rồi gọi `npm run brain:sync`. Chạy trên bản mới, vì `npm ci` cài lại thư viện trong `node_modules`. Bản đã cài và build rồi dùng `npm run brain:sync` để đồng bộ bot. Nếu chỉ muốn cài ứng dụng cơ bản, dùng `npm run setup`.

Bước đồng bộ khởi tạo `.env` từ mẫu khi còn thiếu, sinh khoá mã hoá, chép vault vào `data/brain-os/`, đăng ký một kho duy nhất với mã `chinh`, rồi khởi động GenBot riêng để thêm bot. Tiến trình GenBot do trình cài đặt bật sẽ dừng khi cài xong. Một GenBot của dự án đã chạy sẵn sẽ được giữ nguyên.

**Kiểm tra** — máy mới phải báo `Đã liên kết 16 bot (16 mới). 52 lượt gắn skill đang bật.` Hai skill được dùng chung nên số skill khác nhau là 50. Khi chạy lại, số bot mới là 0. Nếu cần sửa lỗi, dùng bảng cuối trang rồi chạy lại `npm run brain:sync`.

## 4. Chạy ứng dụng

```bash
npm start
```

Giữ cửa sổ terminal này mở. Những lần sau chỉ cần lệnh trên. Mặc định máy mới dùng các địa chỉ sau.

| Thành phần | Địa chỉ | Cần làm |
|---|---|---|
| AIOS | [127.0.0.1:4580](http://127.0.0.1:4580) | Xem [Bot City](http://127.0.0.1:4580/bot-city) và [Kho kiến thức](http://127.0.0.1:4580/brain) |
| GenBot riêng | [127.0.0.1:9799](http://127.0.0.1:9799) | Đăng nhập nếu được yêu cầu, kết nối nhà cung cấp AI và chọn mô hình cho bot |
| Bot API | `127.0.0.1:9800` | AIOS tự tạo và mã hoá khoá Bot API cho bot mới |
| Care Agent | [127.0.0.1:8889/health](http://127.0.0.1:8889/health) | Tuỳ chọn, [cài agent trực page](docs/CARE-SQLITE.md) khi cần |
| Web dành cho lập trình viên | [127.0.0.1:5373](http://127.0.0.1:5373) | Dùng `npm run dev` thay cho `npm start` |

Máy mới dùng `data/genbot/`, tách khỏi `~/.genbot` của GenBot Desktop. Đăng nhập Desktop có thể chưa đủ để dùng bot ở cổng 9799. **Không chép khoá giữa các bản cài**. Khi có nhiều dự án, xem phần đổi cổng bên dưới.

## 5. Kiểm tra từ đầu đến cuối

Chạy lệnh nghiệm thu tự động để xác nhận đủ **38/38 bot** (16 Brain OS + 14 Marketing & Video + 8 MyAgenticOS), MCP `aios`, Brain OS, Claude Code/Codex CLI và build (chỉ exit `0` khi đạt toàn bộ):

```bash
npm run setup:verify
```

Hoặc kiểm tra thủ công từng màn:
1. Mở [trạng thái API](http://127.0.0.1:4580/api/health), kiểm tra `ok` và `genbot.reachable` cùng là `true`. Trong [trạng thái MCP](http://127.0.0.1:4580/api/mcp-link), `status.registered` và `status.enabled` cần là `true`. Lần đầu có thể mất khoảng một phút.
2. Mở [Cấu trúc → Brain OS](http://127.0.0.1:4580/structure?team=brain-os). Kiểm tra 16 bot trong 6 nhóm và nhãn **16/16 đã liên kết**. Chọn **Tất cả** để xem thêm các bot có sẵn trên máy. Mở [Bot City → Brain OS](http://127.0.0.1:4580/bot-city?team=brain-os) để kiểm tra 6 phòng trong **Văn phòng** và 16 bot trong **Bảng**. Cả hai trang đọc lại danh sách GenBot mỗi 30 giây khi đang mở.
3. Mở [danh sách bot](http://127.0.0.1:4580/api/genbot/bots). Nhóm **Brain OS** có 16 bot, mỗi bot có `linked: true` và `botApi: "on"`. GenBot có thể có thêm bot mặc định. Chọn Jarvis trong [GenBot](http://127.0.0.1:9799), hỏi “Ai phụ trách kịch bản, ai dựng và ai duyệt? Chỉ trả lời, chưa giao việc.”
4. Mở [danh sách kho](http://127.0.0.1:4580/brain?tab=folders). Kiểm tra một kho **Brain OS · Não công ty**. Mở tầng 6 để tìm **00 Nháp**. Mở Obsidian → **Open folder as vault** → `data/brain-os`. Đọc **START HERE** rồi làm [bài thử với Jimmy và Jarvis](template/brain-os/README.md#thử-một-việc-từ-đầu-đến-cuối).
5. Kiểm tra riêng kết nối AI bằng một câu trả lời thật sau khi chủ đã đăng nhập. Không gửi tin cho khách, đăng bài, tạo lịch hay tiêu credit video chỉ để thử cài đặt.
6. Khi báo kết quả, phân biệt bước đã kiểm tra với phần còn cần tài khoản, quyền dịch vụ, công cụ dựng hoặc dữ liệu của chủ.

## Nâng cấp kho cũ

Dừng ứng dụng và sao lưu `data/` cùng `.env`. Từ thư mục gốc của bản mới, chạy `npm run brain:setup`. Mở lại bằng `npm start`.

- Trình cài gộp tài liệu từ `data/brain/` vào các mục tương ứng của tầng 6 trong `data/brain-os/`. Bản cũ nằm ở `data/backups/brain-merge-*/`. Các thư mục ngoài do bạn tự thêm được giữ nguyên.
- Nếu hai tệp cùng đường dẫn có nội dung khác nhau, quá trình gộp dừng để bạn xem lại. Giữ bản cần dùng và đổi tên bản còn lại trước khi chạy tiếp.
- Nếu dùng kho ngoài qua `AIOS_BRAIN_DIR` hoặc tự đổi đường dẫn `chinh`, trình cài giữ nguyên kho riêng. Chỉ chuyển về mặc định sau khi đã sao lưu và xác định đúng nguồn.
- Kiểm tra chỉ dẫn tùy chỉnh của bot cũ. Mã kho là `chinh`, đường dẫn tài liệu bắt đầu bằng `6 BUSINESS BRAIN (Não Công Ty)/`. Nếu dùng đội bán hàng, đối chiếu SOUL riêng với [8 hồ sơ mẫu](template/bots/) trước khi chạy `npm run template:sync`.

## Cấu hình thêm

- **Kết nối mạng xã hội & quảng cáo qua Composio:** Lấy API Key tại `https://app.composio.dev` → mở [Cài đặt › Composio](http://127.0.0.1:4580/settings) để dán key (tự mã hoá, không dán key vào chat) → bấm nối **Facebook, Instagram, YouTube, LinkedIn, Meta Ads, Google Analytics**, rồi đồng bộ kênh tại [Kênh mạng xã hội](http://127.0.0.1:4580/marketing/channels).
- Các kết nối Zalo, Pancake, email và công cụ tạo video được cấu hình theo nhu cầu tại [Kết nối](http://127.0.0.1:4580/connections). Cài bot không tự bật gửi tin hoặc lịch mẫu.
- Nếu chỉ cần vault, chạy `npm ci` rồi `npm run brain:vault`. Khi có GenBot, chạy `npm run build`, `npm run brain:sync` và `npm start`.
- Nếu cần dùng video skill trực tiếp trong Claude Code, đọc [hướng dẫn riêng](template/brain-os/README.md) trước khi chạy `npm run brain:skills`. Lệnh này ghi thêm thư mục vào tài khoản hệ điều hành của bạn.
- Khi nhiều dự án chạy cùng máy, sửa `.env` trước khi đồng bộ. Đổi `AIOS_GENBOT_UI_URL` cùng `AIOS_GENBOT_SERVER_PORT`, `GENBOT_BASE_URL` cùng `AIOS_GENBOT_WEBHOOK_PORT`. Giữ host `127.0.0.1` và `AIOS_GENBOT_DATA_DIR=data/genbot`. Chọn `AIOS_PORT` và `CARE_AGENT_PORT` còn trống. Khi đổi cổng API ở chế độ dev, đặt thêm `AIOS_API_URL` cho Vite trong môi trường terminal.
- Để dừng cả GenBot do AIOS khởi động cùng ứng dụng, đặt `AIOS_GENBOT_KEEP_RUNNING=0` trước khi mở. Mặc định GenBot có thể tiếp tục chạy sau khi bạn dừng AIOS.

## Nâng cấp và sao lưu

Dừng ứng dụng và tiến trình GenBot của dự án trước khi sao lưu. Giữ an toàn cả thư mục `data/` và `.env`. Mất `AIOS_ENCRYPTION_KEY` sẽ khiến AIOS không đọc được các khoá đã mã hoá. Khi chuyển máy, kiểm tra lại đường dẫn nguồn skill và các công cụ ngoài. Đừng đưa bản sao lưu lên GitHub.

Nếu dùng **AI Agent (Claude Code / Codex)** — nhất là khi bạn đã tự vibe-coding thêm tính năng riêng theo ngành — hãy dùng quy trình cập nhật tự động an toàn trong [docs/UPDATE.md](docs/UPDATE.md) (tự sao lưu nóng DB bằng `npm run update:backup`, tạo nhánh Git backup, gỡ shallow clone và tự gộp xung đột giữ nguyên cả code riêng lẫn bản mới).

Nếu tự cập nhật tay bằng Git (khi không sửa code), chạy `git pull --ff-only`, sau đó chạy `npm run brain:setup` rồi `npm start`. Nếu dùng ZIP, giữ bản cũ để đối chiếu và chỉ chuyển dữ liệu sang thư mục mới khi các tiến trình đã dừng.

## Xử lý sự cố

| Hiện tượng | Việc cần làm |
|---|---|
| Thiếu `brain:setup` hoặc `team.json` | Kiểm tra đúng nhánh, đúng thư mục gốc và bản tải có `template/brain-os/` |
| `better-sqlite3` báo sai phiên bản | Chuyển sang Node 24 rồi chạy lại bước 3 |
| Không thấy GenBot | Kiểm tra `/Applications/GenBot.app` hoặc `%LOCALAPPDATA%\Programs\genbot`, hoặc đặt `AIOS_GENBOT_SERVER_JS` nếu có bản build riêng |
| GenBot báo `Cannot find module '@anthropic-ai/claude-agent-sdk'` | Khi dùng GenBot Desktop, AIOS cần truyền `OMB_RESOURCES_PATH` cho máy chủ chạy nền để tìm SDK đi kèm. Nếu nâng cấp từ bản cũ, đợi bot làm việc xong, dừng AIOS và máy chủ GenBot của dự án, chạy `npm run build` rồi `npm start`. Nếu vẫn lỗi, kiểm tra bộ cài GenBot có chứa `duckdb/node_modules/@anthropic-ai/claude-agent-sdk` trong thư mục tài nguyên hay không. |
| Sai máy chủ hoặc cổng bận | Kiểm tra cấu hình GenBot trong `.env` và cổng của bản cài khác. Trình cài đối chiếu PID trong `data/genbot/openmausbot-server.lease` trước khi tạo bot |
| Trùng tên bot | Xác định bản cài và bot hiện có. Chỉ đổi tên bot ở GenBot khi chủ đồng ý. Không xoá bot, đặt lại khoá hoặc gỡ thư mục dữ liệu để thử lại |
| Bot API bị từ chối | Kiểm tra quyền Bot API của tài khoản GenBot. Nếu đã có khoá ở ứng dụng khác, chủ cần quyết định cách liên kết |
| Bot có hồ sơ nhưng chưa trả lời | Kết nối AI và chọn mô hình trong GenBot riêng, kiểm tra quota. Pie Agent trong Obsidian cần profile riêng |
| Bot không đọc được kho | Kiểm tra MCP `aios`, tên bot, quyền thư mục và thử lại trong luồng chat mới |
| Agent trực page báo thiếu runner lần đầu | Chờ lần đồng bộ kế tiếp khoảng 30 giây rồi kiểm tra lại `/health` của Care Agent |
| Skill thiếu script hoặc dịch vụ | Kiểm tra thư mục skill, `SKILL.md`, `QUY-TAC-BO-SUNG.md` nếu có và các điều kiện trong [hướng dẫn video](template/brain-os/README.md) |

## Tự chạy khi đăng nhập máy

Chỉ làm khi người dùng yêu cầu. Đổi đường dẫn mẫu dưới đây cho khớp với thư mục thực tế.

**Windows** (không cần quyền quản trị): tạo file khởi động trong thư mục Startup.

```powershell
$repo = "$env:USERPROFILE\Agentic-OS"
$startup = [Environment]::GetFolderPath('Startup')
Set-Content -Encoding ascii -Path "$startup\Founder OS.cmd" -Value "@echo off`r`ntitle Founder Agentic OS`r`ncd /d `"$repo`"`r`nnpm start"
```

**macOS** (launchd, chạy qua shell đăng nhập để có PATH của Node):

```bash
repo="$HOME/Agentic-OS"
cat > ~/Library/LaunchAgents/com.founderos.aios.plist <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.founderos.aios</string>
  <key>ProgramArguments</key><array><string>/bin/zsh</string><string>-lc</string><string>npm start</string></array>
  <key>WorkingDirectory</key><string>$repo</string>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>$repo/data/aios.log</string>
  <key>StandardErrorPath</key><string>$repo/data/aios.log</string>
</dict></plist>
EOF
mkdir -p "$repo/data" && launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.founderos.aios.plist
```

Kiểm như Bước 6. Gỡ: `launchctl bootout gui/$(id -u)/com.founderos.aios` rồi xoá file plist.

## Phần thêm của Video Studio

Khi cài kèm Google Flow, agent clone và build repo Flow MCP riêng theo [lệnh trong README](README.md#cài-google-flow-mcp). Sau khi khởi động AIOS, mở **Video Studio › Flow Studio › Kết nối** để kiểm tra và đăng nhập Google.

Không bắt buộc. Chỉ cài khi người dùng cần, theo `CLAUDE.md` mục "Cài thêm sau khi clone":

- Talking Head Editor: **chỉ macOS Apple silicon** (Homebrew, `uv`, ~4 GB). Trên Windows bỏ qua.
- LumReels edit video, video demo mẫu, mẫu Google Flow / Viral Shorts (nội dung mua, cần nguồn riêng).
- Giọng VieNeu: server riêng ở `http://127.0.0.1:8000`, AIOS không tự bật.
