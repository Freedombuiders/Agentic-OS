# 283 agent — tuyển cả công ty AI — Reel 9:16 (29/10/2026)

- **Video mẫu:** Reel "Cả công ty AI trong 1 repo" của trang Nghiền AI (`~/Downloads/reel-1093079783613314-cong-ty-ai-1-repo.mp4`, 74,0 s, https://www.facebook.com/reel/1093079783613314) — chỉ học khung (ảnh trang GitHub, lưới phòng ban, cài đặt, công cụ khác, câu hỏi cuối). Lời tự viết theo góc **CEO tuyển dụng**: 283 hồ sơ → sơ đồ tổ chức có số người → đọc 1 hồ sơ (Discovery Coach, phòng bán hàng) → giao dự án landing page 4 người → ngày đầu đi làm → phòng nhân sự (ứng dụng) → hợp đồng MIT → thử việc. Từng câu đã đặt cạnh lời gốc; 4 câu sát gốc đã viết lại.
- **Số liệu (kiểm 29/10/2026):** `gh api repos/msitarzewski/agency-agents` → 165.022 sao · 26.645 fork · MIT. Kho ở commit `b37b5bb` (24/10/2026): 18 phòng ban (`divisions.json`), **283 agent** (tệp `.md` có frontmatter `name:` trong thư mục từng phòng), 17 công cụ (`tools.json` = Claude Code + 16). Video mẫu ghi "230+" và "163,6K" — đã cũ. Hồ sơ Discovery Coach: 3 phương pháp (SPIN · Gap Selling · Sandler), cuộc gọi 2' + 18' + 6' + 4', "60–70% on Current State and Pain" (dòng 134). Ví dụ dự án: `examples/workflow-landing-page.md`. Số liệu nằm ở `build/data.mjs`.
- **Số minh hoạ trên hình:** đường "chuyển đổi ↑" trên trang FlowSync (có nhãn "minh hoạ"); câu giao việc cho Discovery Coach (nhãn "ví dụ").
- **Giọng:** LucyLab, giọng Hoàng, speed 1.12 → `assets/audio/voice.wav` + `voice.srt` (24 khối, 82,2 s). "agents" đọc là `ây-giờn-xờ` (thử 3 cách trong 1 lượt, whisper nghe rõ nhất); "Agency Agents" → `Ây giần xi ây-giờn-xờ`; Discovery Coach đọc bằng tên tiếng Việt (whisper nghe "Coach" thành "Code").
- **Nhạc:** HeyGen `bgm_001` (61 s, "upbeat modern confident corporate tech, 124 BPM") nối 2 vòng → `assets/audio/bgm.wav`, volume 0.14.

## Ảnh chụp trang web (Chrome headless, chế độ tối, 29/10/2026 ~17:30)

Ảnh gốc ở `assets/img/web/` (2560 px rộng), ảnh cắt dùng trong video ở `assets/img/`:

| Ảnh dùng | Cắt từ | Trang |
|---|---|---|
| `repo.jpg` | `web/repo-top.png` | https://github.com/msitarzewski/agency-agents |
| `coach.jpg` | `web/discovery-coach.png` | https://github.com/msitarzewski/agency-agents/blob/main/sales/sales-discovery-coach.md |
| `landing.jpg` | `web/landing-page.png` | https://github.com/msitarzewski/agency-agents/blob/main/examples/workflow-landing-page.md |
| `readme-cai.jpg` | `web/readme.png` | https://github.com/msitarzewski/agency-agents/blob/main/README.md (Quick Start) |
| `license.jpg` | `web/license.png` | https://github.com/msitarzewski/agency-agents/blob/main/LICENSE |
| `app.jpg` | `web/app-home.png` | https://agencyagents.app |

Lệnh chụp: `"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --hide-scrollbars --force-dark-mode --window-size=1280,3000 --force-device-scale-factor=2 --virtual-time-budget=6000 --screenshot=<tệp>.png <url>` — cửa sổ cao 9000 px bị treo, giữ ≤ 3400 px và bọc `perl -e 'alarm shift; exec @ARGV' 60`.

**Logo:** `assets/img/logos/` chép từ thư viện dùng lại `tony-brain/.claude/skills/reel-motion-video/assets/logos/` (nguồn từng tệp trong README ở đó). Osaurus, OpenClaw, Hermes, ZCode chưa có logo → ô chỉ ghi tên.

## Bộ sinh (`build/`)
- `data.mjs` — 18 phòng ban (tên Việt, số agent, màu từ `divisions.json`), bố cục sơ đồ (`ORG`), 16 công cụ + logo, đội 4 người.
- `shared.mjs` — màu thương hiệu Tony Hoang nền tối theo `../brand-video.md` (bản mẫu đổi 29/10/2026; video đã giao dùng tối điện ảnh + xanh chanh), `HFX` (thêm `enter`/`leave`, `hl` quét ô tím từ khoá; `list` nhận mảng bộ chọn trong cảnh).
- `three.mjs` — **Three.js thật**: 283 thẻ (một thẻ một agent, màu theo phòng) xoáy quanh số 283 → bay xuống mặt phẳng z = 0 thành biểu đồ cột ngang khớp từng px với nhãn DOM (camera dừng đúng (0,0,40) nên toạ độ màn hình ↔ toạ độ 3D tính thẳng được) → thẻ bán hàng đầu tiên bay ra, lớn thành khung ảnh chụp hồ sơ ở cảnh B. Canvas trong suốt (`alpha: true`), không bloom. Trong script không viết chữ `url(` nguyên vẹn.
- `scenes.mjs` — 7 cảnh `sA`…`sG` + HUD (thanh 7 bước tuyển dụng + vệt sáng mỗi lần đổi cảnh).
- `captions.mjs` — phụ đề, tách *chữ đọc* / *chữ hiện*.
- `build.mjs` — mọi mốc lấy từ `voice.srt`.

## Sửa và dựng lại
```bash
node build/build.mjs && npx hyperframes check --json
npx hyperframes snapshot --at <giây> --no-end -o <scratchpad>/snap
npx hyperframes render --crf 21 -o "<Drive>/Hoang Video/2026-10-29/Tuyển 283 nhân viên AI/Tuyển 283 nhân viên AI.mp4"
```
Bản giao: 85,6 s · 17,8 MB · render 54 giây · −16,3 LUFS, đỉnh −1,6 dB · `PAGEERROR` 0.
