# Founder Agentic OS (AIOS-Lite)

Monorepo: `apps/server` (Hono, Node 22+), `apps/web` (React 19 + Vite + shadcn), `packages/shared` (zod schemas, types).
Chạy: `npm install && npm run dev` (web :5373, server :4580). Kiểm: `npm run typecheck`, `npm run test`. Chi tiết: README.md.

## Brain OS Starter

Khi cài cả vault và 16 bot, đọc [hướng dẫn](template/brain-os/README.md), chạy `npm run brain:setup` trên máy mới và `npm start`. Với máy đã cài thư viện, chạy `npm run brain:sync`. Bản làm việc là `data/brain-os/`. Chỉ đăng ký một kho `chinh` tại gốc vault. Công cụ kiến thức của bot chỉ đọc tầng 6 và chỉ ghi dưới `00 Nháp` khi được cấp quyền. Giữ nguyên `template/brain-os/vault/` khi nhập dữ liệu riêng. Lệnh `template:sync` dành riêng cho đội bán hàng 8 bot.

## Cài thêm sau khi clone (không nằm trong `npm install`)

`npm install` cài thư viện cho các workspace chính. Kiểm tra các thành phần video trong **Video Studio › Settings**.

### Google Flow MCP

Repo có mã nguồn và lockfile ở `vendor/flow-mcp`, lấy từ [GTAI-1/flow-mcp](https://github.com/GTAI-1/flow-mcp) và giữ các sửa đổi AIOS.
`npm run setup` và `npm run brain:setup` đã gồm bước cài này. Nếu chỉ cần Flow MCP, chạy `npm run flow:setup` ở gốc dự án.
Sau đó mở **Video Studio › Flow Studio › Kết nối** để kiểm tra MCP `flow` và đăng nhập Google trong Chrome.
Agent xem các bước kiểm tra và commit gốc trong [docs/FLOW.md](docs/FLOW.md#cài-một-lần).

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

### Các phần khác của Video Studio

- **LumReels › Edit video tự quay**: `cd vendor/lumreels && node edit/setup.mjs` (Python 3.10–3.12, ~6 GB gồm whisper large-v3).
- **Video demo 143 mẫu motion** (xem trước khi rê chuột ở màn Mẫu): `npm run studio:demos` tải ~120 MB từ reels.lumtek.net vào
  `vendor/lumreels/site/dist/media/` (gitignore). Không tải thì trình duyệt phát thẳng từ site đó (cần mạng).
- **Mẫu Google Flow** (77 mẫu, tab Google Flow ở Thư viện mẫu): `npm run flow:templates` chép ~300 MB từ máy freedom-mac-mini
  (ssh) vào `data/flow-templates/` (gitignore, nội dung mua). Không chép thì tab trống, phần khác vẫn chạy.
- **Mẫu Viral Shorts** (389 master prompt video viral, tab Viral Shorts ở Thư viện mẫu): `npm run viral:prompts [đường dẫn]` đọc bộ mã
  Kho Chatbot (mặc định `~/Downloads/KhoChatbot-source`) vào `data/viral-prompts/` (~36 MB, gitignore, nội dung mua).
- **Giọng VieNeu** (giọng "Hoàng"): server chạy tay ở `http://127.0.0.1:8000` (`AIOS_VIENEU_URL`), AIOS không tự bật.
- **GenBot** phải đang chạy trên máy (UI cổng 9799, dữ liệu riêng ở `data/genbot`) để AIOS giao việc cho bot.

### Bộ skill Marketing: Higgsfield Skills & REA Video

- **Higgsfield Skills** (`vendor/higgsfield-skills`, gốc `github.com/higgsfield-ai/skills`, commit trong `UPSTREAM_COMMIT`): 9 skill (`higgsfield-brandkit`, `higgsfield-faceless-video`, `higgsfield-generate`, `higgsfield-marketplace-cards`, `higgsfield-product-photoshoot`, `higgsfield-soul-id`, `higgsfield-video-explainer`, `higgsfield-websites`, `higgsfield-youtube-thumbnail`) kèm bộ router tiết kiệm chi phí `scripts/hf_local_media.mjs` (Built-in Nano Banana / Codex Image / Google Flow).
- **REA Video** (`vendor/rea-video`, gốc `github.com/JuneYaooo/rea-video`, Apache-2.0, commit trong `UPSTREAM_COMMIT`): skill `rea-video` (`vendor/rea-video/skills/rea-video`) và gói Python phân tích/giải mã ngược video. Trên máy mới cài CLI bằng `npm run rea-video:setup` (cần Python >= 3.10 và `ffmpeg`; `.venv` đã gitignore).
- Đồng bộ đủ 10 skill này vào toàn bộ bot Marketing trong GenBot: `npm run marketing:skills` (chạy khi GenBot đang mở ở cổng 9799).

## Quy ước

- Tài liệu, chú thích, lời giao việc cho bot viết tiếng Việt; giao diện web song ngữ qua `apps/web/src/i18n/*.ts` (en/vi).
- Mã bên thứ ba nằm trong `vendor/<tên>` kèm `UPSTREAM_COMMIT`; chỗ AIOS sửa trong mã vendor ghi `[AIOS]`.
