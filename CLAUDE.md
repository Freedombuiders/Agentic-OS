# Founder Agentic OS (AIOS-Lite)

Monorepo: `apps/server` (Hono, Node 22+), `apps/web` (React 19 + Vite + shadcn), `packages/shared` (zod schemas, types).
Trên Omarchy, dùng `aios-dev.service` cho dev (web 5273, API 4490). Cổng 4480 dành cho production. Xem quy trình chạy, triển khai, khôi phục và kiểm tra GenBot SSO trong hướng dẫn sau.

@AGENTS.md

Kiểm tra bằng `npm run typecheck` và `npm run test`. Xem README.md để cài đặt trên máy khác.

## Cài thêm sau khi clone (không nằm trong `npm install`)

`npm install` chỉ cài phần Node. Các phần dưới đây cài một lần trên mỗi máy; thiếu thì màn tương ứng vẫn mở được
nhưng bot không dựng được video. Trạng thái từng phần xem ở **Video Studio › Settings**.

### Talking Head Editor (Video Studio › tab Talking Head Editor; mã gốc ghost-editor, MIT)

Mã ở `vendor/ghost-editor` (github.com/kurbaitaev/ghost-editor, MIT, commit trong `UPSTREAM_COMMIT`). Mô tả đầy đủ:
`docs/VIDEO-STUDIO.md` mục "Talking Head Editor". Cần macOS Apple silicon, Homebrew, `uv`, ~4 GB đĩa.

```bash
# 1. Python riêng của skill: Python 3.11 + gói khoá phiên bản (numpy, opencv, whisper, google-genai, torch…)
uv venv --python 3.11 ~/.venvs/media
uv pip sync --python ~/.venvs/media/bin/python vendor/ghost-editor/scripts/venvs/media.txt

# 2. Nhạc, SFX Mixkit, emoji Fluent (~60 MB, vào vendor/ghost-editor/library/, đã gitignore).
#    --licensed-only: bỏ âm thanh meme cắt từ YouTube.
python3 vendor/ghost-editor/scripts/library_restore.py --licensed-only

# 3. Key Gemini (miễn phí, aistudio.google.com/apikey) cho bước kiểm B-roll. Thiếu key thì vẫn edit được, bỏ qua bước kiểm.
echo 'GEMINI_API_KEY=<key>' >> vendor/ghost-editor/.env     # file đã gitignore; ElevenLabs (chỉ Vector explainer) cũng ghi ở đây

# 4. Kiểm: còn "MISS" thì làm theo lệnh ở cuối dòng
PATH="$HOME/.venvs/media/bin:$PATH" bash vendor/ghost-editor/scripts/doctor.sh
```

- Không cần làm tay: server AIOS tự tạo `~/.claude/skills/ghost-editor` → `vendor/ghost-editor` khi khởi động (không ghi đè
  nếu đã có thứ khác ở đó). Chọn bot cho Talking Head Editor ở Video Studio › Settings thì AIOS tự cài SKILL.md vào bot GenBot đó.
- Hoặc để bot tự cài: Video Studio › Settings › Talking Head Editor › **Hand setup to the bot** (bot làm các bước trên, hỏi key).
- `ffmpeg libass` báo MISS là bình thường: không script nào dùng, AIOS hiện nó là tuỳ chọn. Đừng build lại ffmpeg vì sẽ thay
  ffmpeg của cả máy (LumReels dùng chung).
- Phần tuỳ chọn (chỉ cài khi cần): `scripts/setup_matte.sh` (tách người, ~2.6 GB), `setup_looks.sh` (LUT phim),
  `setup_audioqa.sh` (khử ồn, dò khoảng lặng trên audio ồn).
- Ảnh xem trước các kiểu (`vendor/ghost-editor/aios-thumbs/`) không có trong git: tác giả không cho dùng lại clip demo.
  Máy mới thấy ô màu thay ảnh, vẫn dùng bình thường.
- Mọi lệnh Python của skill phải chạy với `~/.venvs/media/bin` đầu PATH. Không `pip install` vào Python hệ thống.

### Postgres (bắt buộc)

Toàn bộ dữ liệu AIOS nằm ở Postgres (`SPA_DATABASE_URL`, **bắt buộc**): spa, lõi (`settings`, đăng nhập `auth_*`, `ba_*`)
và mọi module (CRM, chăm sóc, Zalo, Pancake, marketing, kế toán, Brain, Dream…). Thiếu Postgres thì server không chạy.
Mã không còn SQLite (không có gói `better-sqlite3`). Lần đầu chạy, server tự chép mọi bảng từ `data/aios.db` (đọc bằng
`node:sqlite`, chỉ đọc, cần Node ≥ 22.13) sang Postgres
(đối soát từng hàng, mỗi bảng một lần, ghi dấu ở `aios_sqlite_import`). `data/aios.db` giữ làm bản đối chiếu.
Mã lõi: `apps/server/src/pg/` (migration riêng, bảng `aios_kysely_migration`). Chi tiết spa:
`docs/lenxy-smp/11-backend-postgres-s3.md`.

```bash
brew install postgresql@16 && brew services start postgresql@16
createdb -h 127.0.0.1 lenxy_spa
# rồi thêm vào .env: SPA_DATABASE_URL=postgres://$USER@127.0.0.1:5432/lenxy_spa
# server tự chạy migration lúc khởi động; có data/aios.db cũ thì tự chép sang (xem trên)
```

- Sao lưu: `npm run spa:db -- backup [--keep=N]` (vào `data/backups/`, gitignore). Khôi phục: `createdb <db> && pg_restore -d <db> <file>`.
- Lịch hằng ngày 02:00 (máy ngủ thì chạy bù khi thức), giữ 30 bản, log `data/backups/backup.log`: LaunchAgent
  `~/Library/LaunchAgents/com.lenxy.spa-backup.plist` gọi `apps/server/scripts/spa-backup.sh`. Cài trên máy mới:
  chép plist (sửa đường dẫn) rồi `launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.lenxy.spa-backup.plist`.
- Quay lui = khôi phục bản sao Postgres (SQLite không còn là lựa chọn; `data/aios.db` đã cũ, giữ làm bản đối chiếu).
- Mã cũ viết kiểu SQLite (`ctx.db.prepare(…).get/all/run`) chạy qua lớp tương thích `pg/compat/` (dịch cú pháp SQLite →
  Postgres, mọi lệnh phải `await`). Mã mới nên dùng Kysely (`ctx.db.kysely`). Bảng mới: thêm migration trong
  `pg/migrations/` và khai báo cột ở `pg/compat/registry.ts`. Tìm kiếm Brain dùng cột `brain_docs.fts` (tsvector bỏ dấu).
- Test không cần Postgres: dùng PGlite trong tiến trình (`openDb(':memory:')`, khuôn CSDL dựng sẵn cache ở
  `node_modules/.cache/aios-pg/`). Bảng `settings` đọc đồng bộ từ bộ nhớ (`pg/settings.ts`),
  ghi xuống Postgres theo hàng đợi; dùng `settingsOf(db)`, đừng viết SQL vào `settings`.
- Test nhiều kết nối cần Postgres thật: `SPA_TEST_PG_URL=postgres://$USER@127.0.0.1:5432/postgres npm run test`
  (mỗi test tạo rồi xoá một database `spa_test_*`).

### Các phần khác của Video Studio

- **LumReels › Edit video tự quay**: `cd vendor/lumreels && node edit/setup.mjs` (Python 3.10–3.12, ~6 GB gồm whisper large-v3).
- **Video demo 143 mẫu motion** (xem trước khi rê chuột ở màn Mẫu): `npm run studio:demos` tải ~120 MB từ reels.lumtek.net vào
  `vendor/lumreels/site/dist/media/` (gitignore). Không tải thì trình duyệt phát thẳng từ site đó (cần mạng).
- **Mẫu Google Flow** (77 mẫu, tab Google Flow ở Thư viện mẫu): `npm run flow:templates` chép ~300 MB từ máy freedom-mac-mini
  (ssh) vào `data/flow-templates/` (gitignore, nội dung mua). Không chép thì tab trống, phần khác vẫn chạy.
- **Mẫu Viral Shorts** (389 master prompt video viral, tab Viral Shorts ở Thư viện mẫu): `npm run viral:prompts [đường dẫn]` đọc bộ mã
  Kho Chatbot (mặc định `~/Downloads/KhoChatbot-source`) vào `data/viral-prompts/` (~36 MB, gitignore, nội dung mua).
- **Giọng VieNeu** (giọng "Hoàng"): server chạy tay ở `http://127.0.0.1:8000` (`AIOS_VIENEU_URL`), AIOS không tự bật.
- **GenBot** phải đang chạy trên máy (UI cổng 8799) để AIOS giao việc cho bot.

## Quy ước

- Tài liệu, chú thích, lời giao việc cho bot viết tiếng Việt; giao diện web song ngữ qua `apps/web/src/i18n/*.ts` (en/vi).
- Mã bên thứ ba nằm trong `vendor/<tên>` kèm `UPSTREAM_COMMIT`; chỗ AIOS sửa trong mã vendor ghi `[AIOS]`.
