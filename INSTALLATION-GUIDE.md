# Hướng dẫn cài Founder Agentic OS (cho AI agent tự cài)

File này viết để một AI agent (Claude Code, Codex…) đọc rồi tự cài Founder Agentic OS (AIOS) lên **macOS** hoặc
**Windows**. Người dùng chỉ cần nói: *"Đọc INSTALLATION-GUIDE.md và cài cho tôi."*

Đã kiểm trên: macOS Apple silicon và Windows 11 x64 (cài sạch từ đầu, 04/12/2026).

## Người dùng chuẩn bị trước (AI không làm thay được)

1. **Máy hỗ trợ:** Mac chip Apple (M1 trở lên) hoặc PC Windows 10/11 x64. Mac Intel và Windows ARM chưa có bản GenBot.
2. **Một AI agent chạy được lệnh trên máy:** Claude Code, Codex CLI… Cho phép nó chạy lệnh và truy cập mạng (Codex: tắt
   sandbox hoặc chọn chế độ cho chạy lệnh có mạng).
3. **Tài khoản GitHub đã được mời vào repo** `Freedombuiders/Founder-Agentic-OS` (repo private; xin chủ repo mời).
4. **Đưa file này cho AI:** repo private nên link GitHub của file không mở được khi chưa đăng nhập. Tải file về rồi kéo vào
   cửa sổ AI, hoặc dán nội dung. Nếu máy đã có `gh` đăng nhập: `gh api repos/Freedombuiders/Founder-Agentic-OS/contents/INSTALLATION-GUIDE.md -H "Accept: application/vnd.github.raw"`.
5. Có mặt ở máy trong lúc cài: sẽ phải gõ mật khẩu máy (macOS), đăng nhập GitHub, đăng ký/đăng nhập GenBot và nối một
   tài khoản AI cho bot.

## Luật cho agent

- Làm lần lượt từng bước, chạy lệnh **Kiểm** của bước đó, chỉ sang bước sau khi kiểm qua.
- Xác định hệ điều hành trước (`uname -s` trả `Darwin` là macOS; có biến `%OS%`/`$env:OS` = `Windows_NT` là Windows) và
  chỉ chạy lệnh của đúng hệ đó. Trên Windows dùng **PowerShell**.
- Dừng và hỏi người dùng khi: cần đăng nhập (GitHub, GenBot, tài khoản AI), cần quyền quản trị, cần key/API key, hoặc
  một bước lỗi hai lần liên tiếp. Không tự bịa key, không in key ra màn hình.
- Không ghi đè `.env` hay thư mục `data/` đã có. Không xoá `~/.genbot` (dữ liệu bot của GenBot).
- Không `pip install` vào Python hệ thống, không cài lại ffmpeg của máy.

## Tổng quan

| Thành phần | Vai trò | Cổng |
|---|---|---|
| GenBot (app desktop) | Engine chạy các bot AI | 8799 (giao diện), 8800 (Bot API) |
| AIOS server (`apps/server`) | API + phục vụ giao diện bản build | 4480 |
| AIOS web dev (`apps/web`, chỉ khi `npm run dev`) | Giao diện chế độ dev | 5273 |

AIOS tự bật GenBot chạy nền (headless) khi app GenBot chưa mở. Mở app GenBot desktop lúc đó thì app tự nhận lại dữ liệu
(GenBot 1.0.5 trở lên).

## Bước 1. Công cụ cần có

Cần: **git**, **Node.js 22, 24 hoặc 26** (bản LTS), **GitHub CLI** (`gh`, vì repo là private). Bản Node khác (lẻ như
25, 27, hoặc mới hơn 26) có thể làm `npm install` phải tự biên dịch `better-sqlite3` và lỗi.

**Kiểm** (cả hai hệ):

```bash
git --version
node -v      # phải là v22.x, v24.x hoặc v26.x
npm -v
gh --version
```

Thiếu thì cài:

macOS: cần Homebrew (`brew -v`). Chưa có thì nhờ **người dùng** tự chạy lệnh cài ở https://brew.sh trong Terminal
(lệnh hỏi mật khẩu máy và cài Xcode Command Line Tools), xong làm theo dòng "Next steps" nó in ra để thêm `brew` vào PATH.
Rồi:

```bash
brew install git gh node@24
brew link --force --overwrite node@24   # chỉ khi chưa có node hoặc node sai bản
```

Windows (PowerShell). Trước hết cho phép PowerShell chạy `npm` (mặc định Windows chặn file `npm.ps1`, báo lỗi
*"running scripts is disabled on this system"*); lệnh này chỉ áp cho người dùng hiện tại, không cần quyền quản trị:

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned -Force
```

Rồi cài công cụ còn thiếu (Windows có thể hiện hộp UAC, người dùng bấm Yes):

```powershell
winget install --id Git.Git -e --accept-source-agreements --accept-package-agreements
winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements
winget install --id GitHub.cli -e --accept-source-agreements --accept-package-agreements
```

Không có `winget`: cài "App Installer" từ Microsoft Store, hoặc tải tay Git (git-scm.com), Node LTS (nodejs.org),
GitHub CLI (cli.github.com).

Cài xong trên Windows phải **mở cửa sổ PowerShell mới** để PATH nhận `git`, `node`, `gh`, rồi chạy lại lệnh Kiểm. Agent
không mở được cửa sổ mới thì nạp lại PATH trong phiên đang chạy:
`$env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')`

## Bước 2. Đăng nhập GitHub

Repo `Freedombuiders/Founder-Agentic-OS` là private: tài khoản GitHub của người dùng phải được mời vào.

```bash
gh auth status
```

Chưa đăng nhập thì nhờ người dùng chạy `gh auth login` (chọn GitHub.com, HTTPS, trả lời Yes cho "Authenticate Git",
đăng nhập bằng trình duyệt). Sau đó chạy `gh auth setup-git` để `git pull` về sau không hỏi mật khẩu.

**Kiểm:** `gh repo view Freedombuiders/Founder-Agentic-OS --json name` trả về tên repo. Báo lỗi 404 nghĩa là tài khoản
chưa có quyền: dừng, nhờ người dùng xin quyền.

## Bước 3. Cài GenBot

Máy đã có GenBot (app desktop hoặc server `genbot serve`): **không cài lại, không xoá `~/.genbot`**, làm theo mục
**3b** bên dưới rồi sang Bước 4.

**macOS (Apple silicon):**

```bash
curl -fL -o /tmp/GenBot-arm64.dmg https://github.com/Freedombuiders/genbot-releases/releases/latest/download/GenBot-arm64.dmg
vol=$(hdiutil attach -nobrowse -readonly /tmp/GenBot-arm64.dmg | awk -F'\t' '/\/Volumes\//{print $NF}')
rm -rf /Applications/GenBot.app && cp -R "$vol/GenBot.app" /Applications/
hdiutil detach "$vol" -quiet && rm /tmp/GenBot-arm64.dmg
```

Kiểm: `defaults read /Applications/GenBot.app/Contents/Info.plist CFBundleShortVersionString` (≥ 1.0.5).

**Windows x64** (cài theo người dùng, không hỏi UAC):

```powershell
$exe = "$env:TEMP\GenBot-setup.exe"
curl.exe -fL -o $exe https://github.com/Freedombuiders/genbot-releases/releases/latest/download/GenBot-setup.exe
Start-Process $exe -ArgumentList '/S' -Wait
Remove-Item $exe
```

Kiểm: `(Get-Item "$env:LOCALAPPDATA\Programs\genbot\GenBot.exe").VersionInfo.ProductVersion` (≥ 1.0.5).
Nếu người dùng tự bấm đúp file cài và gặp SmartScreen: **More info → Run anyway**.

**Thiết lập lần đầu (người dùng làm):** mở app GenBot.

1. Màn đăng nhập bắt buộc: **Sign in / Sign up**. Tài khoản GenBot miễn phí, tự đăng ký bằng email (nhận mã) hoặc Google
   (trang https://app.genbot.io/signup).
2. Màn "Connect an AI": đăng nhập Claude, ChatGPT/Codex hoặc OpenCode bằng tài khoản của chính người dùng, hoặc nhập API
   key. Bấm "Set up later" thì bot chưa trả lời được. Agent dừng ở đây, nhờ người dùng làm xong
rồi báo lại. Có thể đóng app sau đó: AIOS tự bật GenBot nền khi cần.

### 3b. Máy đã có GenBot

AIOS dùng chung GenBot với người dùng: cùng thư mục dữ liệu `~/.genbot` (Windows: `%USERPROFILE%\.genbot`), nên các bot,
bộ nhớ, tài khoản AI đã có hiện luôn trong AIOS. Không cần "gắn" tay:

- **App GenBot desktop đang mở:** AIOS dùng luôn server của app, không bật bản thứ hai. App chạy cổng 8799 (Bot API 8800);
  cổng đó bận thì app tự lùi sang 18799 hoặc 28799 (Bot API là cổng kế tiếp) và AIOS tự dò theo.
- **App đã cài nhưng đang đóng:** AIOS tự bật server GenBot chạy nền từ chính app đã cài (cùng dữ liệu). Người dùng mở app
  lên lúc nào thì app tự nhận lại, bản nền tự nhường.

Agent chỉ cần kiểm và xử lý ba điều:

1. **Phiên bản ≥ 1.0.5** (lệnh Kiểm ở trên). Cũ hơn thì cài đè bằng bộ cài ở trên (dữ liệu giữ nguyên).
   Bản cũ không có cơ chế nhường giữa app và bản chạy nền.
2. **Vị trí app:** AIOS chỉ tự bật bản chạy nền khi app nằm ở `/Applications/GenBot.app` (macOS) hoặc
   `%LOCALAPPDATA%\Programs\genbot\GenBot.exe` (Windows). Nằm chỗ khác thì chuyển app về đó (macOS: kéo vào
   Applications), hoặc dặn người dùng luôn mở app GenBot trước khi dùng AIOS.
3. **Server GenBot riêng** (cài qua npm, chạy `genbot serve` bằng launchd/dịch vụ): chạy ở 8799 trên cùng máy thì AIOS
   dùng luôn. Chạy cổng khác thì ghi vào `.env` của AIOS (sau Bước 4), thay `<cổng>`:

   ```
   AIOS_GENBOT_UI_URL=http://127.0.0.1:<cổng>
   GENBOT_BASE_URL=http://127.0.0.1:<cổng + 1>
   ```

   Và đặt `AIOS_GENBOT_AUTOSTART=0` để AIOS không tự bật thêm bản nền.

Kiểm ở Bước 6: `/api/health` có `"reachable":true` và `baseUrl` trỏ đúng cổng Bot API của GenBot đang chạy.

## Bước 4. Tải mã nguồn

Chọn thư mục cài: macOS `~/Founder-Agentic-OS`, Windows `$env:USERPROFILE\Founder-Agentic-OS`. Nếu thư mục đã có (cài
lại hoặc cập nhật), sang mục **Cập nhật** ở cuối file.

```bash
# macOS
cd ~ && gh repo clone Freedombuiders/Founder-Agentic-OS
```

```powershell
# Windows
cd $env:USERPROFILE; gh repo clone Freedombuiders/Founder-Agentic-OS
```

## Bước 5. Cài thư viện và build

Trong thư mục repo:

```bash
npm install
npm run build
```

`npm install` tự build `packages/shared` (bước `postinstall`). Mất khoảng 1 phút.

**Kiểm:**

- `npm install` kết thúc không có `npm error`.
- File `packages/shared/dist/index.js` tồn tại.
- `npm run build` in `✓ built in` và kết thúc không lỗi.

## Bước 6. Chạy

Người dùng bình thường: chạy bản build, một cổng.

```bash
npm start
```

Lần chạy đầu server **tự tạo `AIOS_ENCRYPTION_KEY`** và ghi vào file `.env` ở gốc repo (log in dòng
`Chưa có AIOS_ENCRYPTION_KEY: đã tạo khoá mới...`). Nhắc người dùng: giữ file `.env`; mất khoá thì các khoá đã lưu (bot,
Zalo, Composio) phải nhập lại.

Lệnh này chạy liên tục: agent chạy nó ở chế độ nền (hoặc trong một cửa sổ terminal riêng) rồi làm tiếp bước Kiểm.

Người phát triển (sửa code, tự tải lại): `npm run dev`, mở http://127.0.0.1:5273.

**Kiểm** (chờ tới khi log có `AIOS server: http://127.0.0.1:4480`, thường dưới 30 giây):

```bash
# macOS
curl -s http://127.0.0.1:4480/api/health
```

```powershell
# Windows (dùng curl.exe, không dùng alias curl của PowerShell)
curl.exe -s http://127.0.0.1:4480/api/health
```

Kết quả đúng: `{"ok":true,"version":"...","genbot":{"baseUrl":"http://127.0.0.1:8800","reachable":true}}`. `reachable` là `false` thì xem mục Sự cố.

Rồi mở **http://127.0.0.1:4480**. Thanh bên trái phải báo GenBot `Connected` (tiếng Việt: `Đã kết nối`).

## Bước 7. Việc người dùng tự làm trong giao diện

- Cài đặt → nhập các key cần dùng (Composio cho mạng xã hội/quảng cáo, ElevenLabs…). Thiếu key thì màn tương ứng báo
  "Chưa nhập API key", các màn khác vẫn chạy.
- Kết nối Zalo, chọn bot cho từng việc (Chăm sóc Zalo, Video Studio…).

## Tuỳ chọn: tự chạy khi đăng nhập máy

Chỉ làm khi người dùng yêu cầu.

**Windows** (không cần quyền quản trị): tạo file khởi động trong thư mục Startup.

```powershell
$repo = "$env:USERPROFILE\Founder-Agentic-OS"
$startup = [Environment]::GetFolderPath('Startup')
Set-Content -Encoding ascii -Path "$startup\Founder OS.cmd" -Value "@echo off`r`ntitle Founder Agentic OS`r`ncd /d `"$repo`"`r`nnpm start"
```

**macOS** (launchd, chạy qua shell đăng nhập để có PATH của Node):

```bash
repo="$HOME/Founder-Agentic-OS"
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

## Tuỳ chọn: phần thêm của Video Studio

Không bắt buộc. Chỉ cài khi người dùng cần, theo `CLAUDE.md` mục "Cài thêm sau khi clone":

- Talking Head Editor: **chỉ macOS Apple silicon** (Homebrew, `uv`, ~4 GB). Trên Windows bỏ qua.
- LumReels edit video, video demo mẫu, mẫu Google Flow / Viral Shorts (nội dung mua, cần nguồn riêng).
- Giọng VieNeu: server riêng ở `http://127.0.0.1:8000`, AIOS không tự bật.

## Chuyển từ máy cũ

Muốn giữ dữ liệu máy cũ: dừng AIOS ở cả hai máy, chép thư mục `data/` và dòng `AIOS_ENCRYPTION_KEY=...` trong `.env` từ
máy cũ sang (trước lần chạy đầu ở máy mới, hoặc thay dòng khoá vừa tự tạo). Dữ liệu bot GenBot nằm ở `~/.genbot`
(Windows: `%USERPROFILE%\.genbot`), chép riêng nếu cần.

## Cập nhật

```bash
git pull
npm install
npm run build
```

Rồi khởi động lại AIOS (dừng `npm start` / `npm run dev` và chạy lại). GenBot tự cập nhật qua app desktop.

## Sự cố thường gặp

| Triệu chứng | Cách xử lý |
|---|---|
| `Cannot find module '@aios/shared'` | `npm run build -w @aios/shared` (bản cũ chưa có `postinstall`; `git pull` để có) |
| Windows: `npm run dev` đứng ở dòng `tsx watch src/main.ts`, cổng 4480 không mở | Bản cũ; `git pull` (đã sửa trong `apps/server/scripts/dev.mjs`) |
| `npm install` lỗi khi build `better-sqlite3` (`gyp`, `prebuild-install`) | Sai bản Node: cài Node 24 (Bước 1), xoá `node_modules`, chạy lại `npm install` |
| Windows: `npm : File ...npm.ps1 cannot be loaded` | Chưa chạy `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned -Force` (Bước 1) |
| `gh repo clone` báo `Could not resolve to a Repository` | Tài khoản GitHub chưa được mời vào repo |
| `/api/health` có `"reachable":false` | GenBot chưa chạy hoặc chưa cài. Kiểm Bước 3; mở app GenBot một lần. AIOS thử bật GenBot nền mỗi phút (tắt bằng `AIOS_GENBOT_AUTOSTART=0` trong `.env`) |
| Khung GenBot trong AIOS trắng | Tải lại trang; mở AIOS bằng `http://127.0.0.1:4480` (dev: `:5273`). Vẫn trắng thì mở app GenBot desktop một lần rồi thử lại |
| Mở app GenBot báo "already using this data directory" | GenBot cũ hơn 1.0.5: cập nhật GenBot. Tạm thời: dừng AIOS, mở app GenBot trước rồi bật lại AIOS |
| Cổng 4480 hoặc 5273 bị chiếm | Một bản AIOS khác đang chạy: dừng nó. Đổi cổng server bằng `AIOS_PORT` trong `.env` (cổng web dev cố định 5273) |
| Báo `Chưa có AIOS_ENCRYPTION_KEY` khi lưu khoá | Thư mục repo không ghi được `.env`: kiểm quyền ghi, chạy lại |
| Màn Composio/Quảng cáo báo "Chưa nhập API key" | Bình thường trên máy mới: nhập key ở Cài đặt (Bước 7) |

## Kiểm cuối (agent báo cho người dùng)

1. `node -v` là 22, 24 hoặc 26; GenBot ≥ 1.0.5.
2. `/api/health` trả `"ok":true` và `"reachable":true`.
3. Mở `http://127.0.0.1:4480`: thấy Hub, thanh bên báo GenBot `Connected`.
4. File `.env` có `AIOS_ENCRYPTION_KEY` (không in giá trị ra).
5. Liệt kê những gì còn chờ người dùng: đăng nhập GenBot/nhà cung cấp AI, các key ở Cài đặt, phần tuỳ chọn chưa cài.
