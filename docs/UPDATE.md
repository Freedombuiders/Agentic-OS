# Hướng Dẫn Cập Nhật Bản Mới Tự Động Cho AI Agent (`docs/UPDATE.md`)

> **Mục tiêu file này:** Cho phép người dùng đã cài Founder Agentic OS — **kể cả khi đã tự vibe-coding thêm nhiều tính năng riêng theo ngành** — cập nhật code, tính năng, bot và skill mới từ bản gốc (`origin/main`) **chỉ bằng 1 câu lệnh gửi cho AI Agent (Claude Code / ChatGPT Codex / Antigravity / Cursor)** mà:
> - **Không mất dữ liệu** (`data/aios.db`, `.env`, Brain OS Vault `data/brain-os/`, GenBot `data/genbot/`, cấu hình Cloudflare domain).
> - **Không mất code tự vibe-coding** của người dùng.
> - **Tự động gộp (merge) thông minh** cả tính năng mới của bản gốc lẫn tính năng riêng của người dùng, và có sẵn **bản sao lưu + nhánh backup Git** để quay lại trong 1 nốt nhạc nếu cần.

---

## 0. Câu lệnh mẫu người dùng chỉ cần gõ cho Claude Code / Codex

### 1) Cập nhật ngay lên bản mới nhất (giữ nguyên toàn bộ code đã vibe-coding)
> `"Đọc file docs/UPDATE.md và tự động cập nhật Founder Agentic OS lên bản mới nhất từ origin/main. Sao lưu dữ liệu và toàn bộ code tôi đã vibe-coding trước khi gộp, tự xử lý xung đột (giữ đủ tính năng riêng của tôi lẫn tính năng mới của bản gốc), build lại, đồng bộ bot/skill mới và kiểm tra hệ thống chạy ổn rồi báo cáo cho tôi."`

### 2) Chỉ xem trước bản mới có gì (chưa gộp, chưa sửa file)
> `"Đọc file docs/UPDATE.md rồi kiểm tra giúp tôi trên origin/main vừa có những cập nhật gì mới và có đụng file nào tôi đang tự vibe-coding không — chỉ báo cáo, chưa merge vội."`

### 3) Quay lại bản cũ (Rollback) nếu sau khi cập nhật thấy không ưng
> `"Đọc mục 3 của docs/UPDATE.md và khôi phục lại đúng bản code + dữ liệu trước lần cập nhật gần nhất cho tôi."`

---

## 1. Quy tắc an toàn bắt buộc cho AI Agent

1. **KHÔNG BAO GIỜ chạy lệnh phá huỷ:** Cấm tuyệt đối `git reset --hard`, `git clean -fd`, `git checkout -- .`, hay xoá `data/`, `.env`, `data/brain-os/`, `data/genbot/` để "né xung đột".
2. **Luôn sao lưu kép trước khi merge (`[AUTO]`):**
   - Sao lưu dữ liệu sống bằng `npm run update:backup` (`data/backups/pre-update-YYYYMMDD-HHMMSS/`).
   - Chụp nhánh Git backup `backup/pre-update-YYYYMMDD-HHMMSS` chứa toàn bộ code hiện tại (kể cả phần người dùng đang vibe-coding chưa commit).
3. **Ưu tiên giữ CẢ HAI khi gộp xung đột:** Khi một file vừa có code mới từ bản gốc vừa có code vibe-coding của người dùng, Agent **đọc hiểu nghiệp vụ của cả hai phía** để gộp chung — không tự ý xoá tính năng của người dùng và không bỏ sót bản vá của bản gốc.
4. **Chỉ dừng hỏi `[USER]` khi thật sự mơ hồ về nghiệp vụ:** Nếu cả hai bên sửa trái ngược nhau trong cùng một quy trình nghiệp vụ và không thể gộp tự động an toàn, dừng lại hỏi người dùng bằng **tiếng Việt đời thường** (nêu rõ 2 lựa chọn ngắn gọn, không dán raw git diff dài dòng).
5. **Tôn trọng shallow clone (`--depth 1`):** Vì `setup.md` clone bằng `--depth 1`, Agent **phải kiểm tra và gỡ shallow** trước khi `git merge` để tránh lỗi `refusing to merge unrelated histories`.

---

## 2. Quy trình cập nhật tự động từng bước cho AI Agent

### Bước 1 — Sao lưu dữ liệu & chụp snapshot code đang vibe-coding `[AUTO]`

#### 1.1. Sao lưu nóng SQLite (`data/aios.db`) và `.env`
```bash
npm run update:backup
```
*(Script dùng API `.backup()` của `better-sqlite3`, chạy an toàn trên cả macOS & Windows ngay cả khi AIOS đang mở, lưu vào `data/backups/pre-update-YYYYMMDD-HHMMSS/` — thư mục này đã được `.gitignore` nên không lọt lên Git.)*

#### 1.2. Đóng gói snapshot Git để đảm bảo 100% rollback được
```bash
STAMP="$(date +%Y%m%d-%H%M%S)"
git status --short
```
- Nếu `git status --short` có file người dùng đã sửa/tạo mới chưa commit (ngoài `data/` và `.env`):
  ```bash
  git add -A
  git commit -m "wip: snapshot code tu chinh truoc khi update $STAMP"
  ```
- Tạo nhánh backup cố định ngay tại điểm trước khi update:
  ```bash
  git branch "backup/pre-update-$STAMP"
  ```
- Ghi nhớ tên nhánh `backup/pre-update-$STAMP` và thư mục `data/backups/pre-update-...` để báo cáo ở cuối quy trình.

---

### Bước 2 — Xác định nguồn gốc (remote) & kéo bản mới về `[AUTO]`

1. Kiểm tra remote trỏ tới bản gốc `https://github.com/Freedombuiders/Agentic-OS.git`:
   ```bash
   git remote -v
   ```
   - Nếu `origin` đã là `Freedombuiders/Agentic-OS.git` → dùng `UPSTREAM_REMOTE=origin`.
   - Nếu người dùng đã đổi `origin` sang repo riêng của công ty họ → thêm/dùng remote `upstream`:
     ```bash
     git remote get-url upstream >/dev/null 2>&1 || git remote add upstream https://github.com/Freedombuiders/Agentic-OS.git
     UPSTREAM_REMOTE=upstream
     ```
2. Kiểm tra shallow clone (vì `setup.md` mặc định clone `--depth 1`):
   ```bash
   if [ "$(git rev-parse --is-shallow-repository)" = "true" ]; then
     git fetch --unshallow "$UPSTREAM_REMOTE" main || git fetch "$UPSTREAM_REMOTE" main --depth=200
   else
     git fetch "$UPSTREAM_REMOTE" main
   fi
   ```
3. Xem nhanh bản mới có gì & đối chiếu với file người dùng đã chỉnh:
   ```bash
   git log --oneline HEAD.."$UPSTREAM_REMOTE/main"
   git diff --stat HEAD.."$UPSTREAM_REMOTE/main"
   ```
   - Nếu `git log --oneline HEAD.."$UPSTREAM_REMOTE/main"` **trống** → hệ thống đã ở bản mới nhất! Báo lại cho người dùng và dừng.
   - Nếu người dùng chỉ yêu cầu **xem trước** → tổng hợp danh sách tính năng mới + cảnh báo file nào trùng với code cục bộ rồi dừng, **không chạy Bước 3**.

---

### Bước 3 — Gộp bản mới & xử lý xung đột thông minh `[AUTO]`

Chạy merge (dùng `--no-ff`, **không dùng `rebase`** để giữ lịch sử rõ ràng và tránh lặp xung đột cho người dùng vibe-coding):

```bash
git merge --no-ff "$UPSTREAM_REMOTE/main" -m "chore: cap nhat ban moi tu $UPSTREAM_REMOTE/main ($STAMP)"
```

Nếu lệnh merge báo **CONFLICT**, Agent kiểm tra danh sách file xung đột:
```bash
git diff --name-only --diff-filter=U
```

Xử lý từng nhóm file theo đúng luật dưới đây:

| Loại file xung đột | Cách AI Agent xử lý chuẩn |
|---|---|
| **Menu, Sidebar, Router, `app.ts`, `index.ts`, `package.json`** | **Gộp cả hai:** giữ đầy đủ route/trang/script người dùng đã thêm + giữ toàn bộ route/trang/script mới của bản gốc. |
| **`package-lock.json`** | Không sửa tay conflict! Lấy bản của bản gốc (`git checkout --theirs package-lock.json`), sang Bước 4 chạy `npm install` để npm tự tái sinh lockfile gộp đủ gói của cả hai bên. |
| **SQLite Migrations (`apps/server/src/migrations/*.sql`)** | **Cực kỳ cẩn thận!** AIOS theo dõi migration bằng tên file trong bảng `_migrations` (`apps/server/src/db.ts`).<br>- Kiểm tra bảng `_migrations` trong `data/aios.db` trước khi sửa/đổi tên bất kỳ file `.sql` nào.<br>- Nếu 2 file khác tên (vd `051_ban_goc.sql` và `051_phong_kham.sql`): **giữ nguyên cả 2**, không cần đổi tên.<br>- Nếu trùng y hệt tên file: giữ nguyên bản đã chạy trong `_migrations`, tách phần SQL mới còn thiếu sang file migration mới (vd `901_merge_fix.sql`) với câu lệnh idempotent (`CREATE TABLE IF NOT EXISTS`, kiểm tra cột trước `ALTER TABLE`). |
| **File giao diện / logic lõi bị cả 2 bên sửa cùng chỗ** | Đọc kỹ cả phần `HEAD` (nghiệp vụ riêng của khách) và phần bản gốc. Tích hợp cả hai; nếu thật sự mâu thuẫn không thể cùng tồn tại → dừng lại hỏi `[USER]` bằng 2 lựa chọn tiếng Việt rõ ràng. |
| **File tài liệu / template (`template/brain-os/`, `docs/`)** | Ưu tiên lấy bản mới của bản gốc, nhưng giữ lại phần ghi chú/bot riêng người dùng đã tự thêm vào `template/`. |

Sau khi xử lý xong mọi file xung đột:
```bash
# Đảm bảo không còn dấu conflict nào sót lại
git grep -nE '^(<<<<<<<|=======|>>>>>>>)' || true
git add -A
git commit -m "chore: gop cap nhat ban moi va giu code tu chinh ($STAMP)"
```

---

### Bước 4 — Cài thư viện, Build & Sửa tương thích TypeScript `[AUTO]`

```bash
# Dùng npm install (không dùng npm ci) để giữ cả các gói npm người dùng tự cài thêm khi vibe-coding
npm install
npm run build
```

- **Nếu `npm run build` báo lỗi TypeScript** (thường do bản gốc đổi tên hàm/prop mà code vibe-coding của người dùng đang gọi):
  - Agent đọc lỗi biên dịch, **tự cập nhật phần gọi trong code của người dùng cho khớp API mới**, rồi chạy lại `npm run build` cho đến khi **exit code 0**.
- Kiểm tra thêm `npm run typecheck` (nếu có script) và test nhanh các module vừa động tới.

---

### Bước 5 — Khởi động lại sạch AIOS + GenBot & đồng bộ bot/skill/mẫu mới `[AUTO]`

1. **Dừng tiến trình AIOS đang chạy và GenBot Server cũ** (theo file lease để GenBot nhận code/cờ mới):
   - **macOS:**
     ```bash
     if [ -f data/genbot/openmausbot-server.lease ]; then
       GB_PID=$(node -e 'console.log(JSON.parse(require("fs").readFileSync("data/genbot/openmausbot-server.lease","utf8")).pid||"")')
       [ -n "$GB_PID" ] && kill "$GB_PID" 2>/dev/null || true
     fi
     sleep 2
     ```
   - **Windows (PowerShell):**
     ```powershell
     if (Test-Path data\genbot\openmausbot-server.lease) {
       $gbPid = (Get-Content data\genbot\openmausbot-server.lease | ConvertFrom-Json).pid
       if ($gbPid) { Stop-Process -Id $gbPid -Force -ErrorAction SilentlyContinue }
     }
     Start-Sleep -Seconds 2
     ```
2. **Khởi động lại AIOS (`npm start`):** Khi khởi động, AIOS tự động chạy mọi migration SQLite mới trong `apps/server/src/migrations/` và bật lại GenBot Server.
3. **Chạy các lệnh đồng bộ an toàn (idempotent — chỉ thêm mới, không xoá dữ liệu/bot của khách):**
   ```bash
   # Chỉ chạy những mục có thay đổi hoặc chạy đủ cho chắc (tất cả đều an toàn khi chạy lại)
   npm run brain:sync || true
   npm run marketing:bots || true
   npm run marketing:skills || true
   npm run template:sync || true
   npm run flow:templates || true
   ```

---

### Bước 6 — Kiểm tra đầu–cuối & Bàn giao `[AUTO]`

```bash
node -e '
async function check() {
  const h = await (await fetch("http://127.0.0.1:4580/api/health")).json();
  const m = await (await fetch("http://127.0.0.1:4580/api/mcp-link")).json();
  console.log("AIOS health:", h.ok, "| GenBot reachable:", h.genbot?.reachable);
  console.log("MCP aios:", m.status?.registered, "| enabled:", m.status?.enabled);
  if (!h.ok || !h.genbot?.reachable) process.exit(1);
}
check().catch(e => { console.error(e); process.exit(1); });
'
```

- Nếu máy đang gắn **Cloudflare domain** (`AIOS_PUBLIC_URL` có trong `.env`), kiểm tra thêm:
  ```bash
  npm run domain:setup -- --status
  ```
- **Báo cáo ngắn gọn 4 gạch đầu dòng cho người dùng:**
  1. **Bản mới vừa thêm gì:** tóm tắt 3–5 gạch đầu dòng dễ hiểu từ các commit vừa kéo về.
  2. **Code tự vibe-coding của anh/chị:** xác nhận còn nguyên vẹn; nếu có file nào xung đột đã tự gộp, liệt kê rõ tên file và cách đã gộp.
  3. **Điểm khôi phục (Backup):** ghi rõ tên nhánh `backup/pre-update-...` và thư mục `data/backups/pre-update-...`.
  4. **Trạng thái hệ thống:** Local AIOS, GenBot, MCP (và HTTPS domain nếu có) đều PASS.

---

## 3. Cách khôi phục (Rollback) về đúng trạng thái trước khi cập nhật

Nếu sau khi cập nhật thấy tính năng riêng hoạt động khác ý muốn, Agent chạy:

```bash
# 1. Dừng AIOS & GenBot đang chạy
# 2. Đưa code về đúng nhánh backup vừa tạo (thay <BACKUP_BRANCH> bằng tên nhánh thật)
git checkout -B main <BACKUP_BRANCH>

# 3. Khôi phục DB & .env (CHỈ làm bước này nếu migration mới đã thay đổi DB và cần lùi DB)
# cp data/backups/pre-update-<STAMP>/aios.db data/aios.db
# cp data/backups/pre-update-<STAMP>/.env .env

# 4. Build & bật lại
npm install && npm run build && npm start
```

---

## 4. Mẹo Vibe-Coding "Chống Xung Đột" Cho Người Dùng (Để Lần Sau Update Nhàn Tênh)

Khi nhờ Claude Code / Codex tự vibe-coding tính năng riêng theo ngành (phòng khám, spa, bất động sản, F&B, giáo dục...), anh/chị có thể kèm thêm 1 câu quy ước nhỏ này vào prompt:

> *"Đặt toàn bộ code tính năng riêng của tôi trong thư mục riêng (`apps/server/src/custom/<ten-nganh>/` và `apps/web/src/features/custom/<ten-nganh>/`), nếu cần migration SQLite thì đặt tên bắt đầu bằng `900_<ten-nganh>_*.sql`, và chỉ thêm đúng dòng nối tối thiểu ở router/menu — hạn chế sửa sâu vào file lõi của AIOS để sau này tôi update bản gốc không bị xung đột."*

Chỉ với quy ước đó:
- 95% code của anh/chị nằm biệt lập trong thư mục `custom/`.
- Migration `900_*.sql` không bao giờ đụng số `051_`, `052_`... của bản gốc.
- Mỗi lần có bản cập nhật mới, chỉ cần gõ 1 câu theo mục 0 là lên thẳng trong vài phút!
