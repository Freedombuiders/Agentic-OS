# Thư Viện Logo — logo công cụ cho video Reel

Tệp logo nằm cùng thư mục này (`<skill>/assets/logos/`). Bảng dưới là nguồn duy nhất về nguồn gốc, giấy phép và màu của từng tệp.

Thư viện logo dùng lại cho video Reel — dùng để nhận diện công cụ, không làm như video của hãng.

- **mono (một màu)** — tệp `<hãng>.svg`: hình đen, đổi màu bằng CSS (định dạng kiểu trang web).
- **color (màu đủ)** — tệp `<hãng>-color.svg`: giữ đúng màu gốc của logo, không tô lại.
- Ưu tiên SVG (ảnh vector — phóng to không vỡ). Chỉ lưu PNG (ảnh điểm ảnh) khi hãng không có SVG ở 2 thư viện và trên web của hãng: lấy biểu tượng chính chủ ≥ 180 px (apple-touch-icon của web, hoặc ảnh đại diện GitHub của tổ chức làm ra repo). PNG dùng như ảnh (`<img>`), không tô màu được.
- Nguồn đều ghim đúng phiên bản: `simple-icons@16.36.0` (gói npm — gói thư viện JavaScript) · `@lobehub/icons-static-svg@1.101.0` · repo (kho mã) Aider ở commit (bản ghi) `c08e3da`.
- Màu thương hiệu của logo mono lấy từ tệp dữ liệu `https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/data/simple-icons.json`. Logo chỉ có ở lobehub thì màu đọc từ chính tệp `-color.svg`; không có thì ghi "chưa có".

## Bảng logo

| Tên | Tệp | Nguồn | Ngày tải | Màu thương hiệu (hex) | Ghi chú dùng |
|---|---|---|---|---|---|
| Claude | `claude.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/claude.svg | 2026-10-29 | `#D97757` | mono — tô màu bằng CSS fill (màu tô) |
| Claude | `claude-color.svg` | https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.101.0/icons/claude-color.svg | 2026-10-29 | `#D97757` | màu đủ (tia sáng cam) |
| Claude Code | `claude-code.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/claudecode.svg | 2026-10-29 | `#D97757` | mono — mark (biểu tượng) riêng dạng pixel (điểm ảnh), khác mark Claude |
| Claude Code | `claude-code-color.svg` | https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.101.0/icons/claudecode-color.svg | 2026-10-29 | `#D97757` | màu đủ |
| Anthropic | `anthropic.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/anthropic.svg | 2026-10-29 | `#191919` | mono — chữ "AI" của Anthropic |
| OpenAI | `openai.svg` | https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.101.0/icons/openai.svg | 2026-10-29 | chưa có | mono, có sẵn `fill="currentColor"` (màu theo chữ) — simple-icons không còn OpenAI; dùng luôn cho ChatGPT |
| Codex (OpenAI) | `codex.svg` | https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.101.0/icons/codex.svg | 2026-10-29 | chưa có | mono, có sẵn `fill="currentColor"` |
| Codex (OpenAI) | `codex-color.svg` | https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.101.0/icons/codex-color.svg | 2026-10-29 | gradient (chuyển màu) `#3941FF` → `#7A9DFF` → `#B1A7FF` (đọc từ tệp) | màu đủ — có `id` gradient, xem mục Cách dùng |
| GitHub | `github.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/github.svg | 2026-10-29 | `#181717` | mono — trên nền tối tô trắng |
| GitHub Copilot | `github-copilot.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/githubcopilot.svg | 2026-10-29 | `#000000` | mono — chưa có bản màu |
| Google Gemini | `google-gemini.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/googlegemini.svg | 2026-10-29 | `#8E75B2` | mono |
| Google Gemini | `google-gemini-color.svg` | https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.101.0/icons/gemini-color.svg | 2026-10-29 | gradient `#3186FF` · `#08B962` · `#F94543` · `#FABC12` (đọc từ tệp) | màu đủ — có `id` gradient |
| Cursor | `cursor.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/cursor.svg | 2026-10-29 | `#000000` | mono — chưa có bản màu |
| Windsurf | `windsurf.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/windsurf.svg | 2026-10-29 | `#0B100F` | mono — chưa có bản màu |
| Qwen | `qwen.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/qwen.svg | 2026-10-29 | `#6950EF` | mono (dạng nét viền) |
| Qwen | `qwen-color.svg` | https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.101.0/icons/qwen-color.svg | 2026-10-29 | `#082DFF` (đọc từ tệp) | màu đủ (dạng khối đặc) — màu khác simple-icons |
| Mistral | `mistral.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/mistralai.svg | 2026-10-29 | `#FA520F` | mono — dùng cho Mistral Vibe (không có mark riêng) |
| Mistral | `mistral-color.svg` | https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.101.0/icons/mistral-color.svg | 2026-10-29 | `#FFAF00` · `#FF8205` · `#FA500F` · `#E10500` (đọc từ tệp) | màu đủ (các dải vàng → đỏ) |
| Kimi | `kimi.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/kimi.svg | 2026-10-29 | `#000000` | mono — chữ K + chấm |
| Kimi | `kimi-color.svg` | https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.101.0/icons/kimi-color.svg | 2026-10-29 | chấm xanh `#1783FF` (đọc từ tệp) | màu đủ — chữ K vẫn theo `currentColor`, chấm giữ xanh |
| Moonshot AI | `moonshot-ai.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/moonshotai.svg | 2026-10-29 | `#000000` | mono — hãng làm Kimi |
| DeepSeek | `deepseek.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/deepseek.svg | 2026-10-29 | `#5786FE` | mono (cá voi) |
| DeepSeek | `deepseek-color.svg` | https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.101.0/icons/deepseek-color.svg | 2026-10-29 | `#4D6BFE` (đọc từ tệp) | màu đủ — màu lệch nhẹ so với simple-icons |
| Aider | `aider.svg` | https://raw.githubusercontent.com/Aider-AI/aider/c08e3daf29d2a88e57773d150badb43a2adbf17d/aider/website/assets/icons/safari-pinned-tab.svg | 2026-10-29 | `#14B014` (lấy từ `aider-color.svg`) | mono — ô vuông có chữ "a" pixel khoét rỗng; màu đặt cứng `fill="#000000"` ở thẻ `<g>`, đổi màu thì sửa thuộc tính đó; tệp mở đầu bằng `<?xml` |
| Aider | `aider-color.svg` | https://raw.githubusercontent.com/Aider-AI/aider/c08e3daf29d2a88e57773d150badb43a2adbf17d/aider/website/assets/logo.svg | 2026-10-29 | `#14B014` | màu đủ — wordmark (logo dạng chữ) "aider" xanh lá, font (phông chữ) nhúng sẵn trong tệp; khung 200×60 |
| opencode | `opencode.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/opencode.svg | 2026-10-29 | `#000000` | mono — mark là một khung chữ nhật (tệp nhỏ là đúng) |
| Google Antigravity | `google-antigravity.svg` | https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.101.0/icons/antigravity.svg | 2026-10-29 | chưa có | mono, có sẵn `fill="currentColor"` |
| Google Antigravity | `google-antigravity-color.svg` | https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.101.0/icons/antigravity-color.svg | 2026-10-29 | nhiều màu kiểu Google (đọc từ tệp) | màu đủ — có 12 `id` bên trong |
| Obsidian | `obsidian.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/obsidian.svg | 2026-10-29 | `#7C3AED` | mono |
| Obsidian | `obsidian-color.svg` | https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.101.0/icons/obsidian-color.svg | 2026-10-29 | `#A88BFA` (đọc từ tệp) | màu đủ (một màu tím phẳng, không phải bản gradient của hãng) |
| n8n | `n8n.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/n8n.svg | 2026-10-29 | `#EA4B71` | mono |
| n8n | `n8n-color.svg` | https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.101.0/icons/n8n-color.svg | 2026-10-29 | `#EA4B71` | màu đủ |
| Perplexity | `perplexity.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/perplexity.svg | 2026-10-29 | `#1FB8CD` | mono |
| Perplexity | `perplexity-color.svg` | https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.101.0/icons/perplexity-color.svg | 2026-10-29 | `#22B8CD` (đọc từ tệp) | màu đủ |

### Phần mềm trả phí và repo mã nguồn mở thay thế (thêm 29/10/2026 — video *9 repo GitHub thay phần mềm trả phí*)

| Tên | Tệp | Nguồn | Ngày tải | Màu thương hiệu (hex) | Ghi chú dùng |
|---|---|---|---|---|---|
| Notion | `notion.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/notion.svg | 2026-10-29 | `#000000` | mono |
| Asana | `asana.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/asana.svg | 2026-10-29 | `#F06A6A` | mono |
| Calendly | `calendly.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/calendly.svg | 2026-10-29 | `#006BFF` | mono |
| Intercom | `intercom.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/intercom.svg | 2026-10-29 | `#6AFDEF` | mono — màu thương hiệu sáng, trên nền sáng tô đen |
| Loom | `loom.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/loom.svg | 2026-10-29 | `#625DF5` | mono |
| ElevenLabs | `elevenlabs.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/elevenlabs.svg | 2026-10-29 | `#000000` | mono — hai vạch đứng |
| Semrush | `semrush.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/semrush.svg | 2026-10-29 | `#FF642D` | mono |
| Chatwoot | `chatwoot.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/chatwoot.svg | 2026-10-29 | `#1F93FF` | mono |
| OpenProject | `openproject.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/openproject.svg | 2026-10-29 | `#0770B8` | mono |
| Cal.com | `cal-com.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/caldotcom.svg | 2026-10-29 | `#292929` | mono — wordmark "Cal.com"; dùng luôn cho **Cal.diy** (bản cộng đồng của Cal.com, web cal.diy không có biểu tượng riêng) |
| Higgsfield | `higgsfield.png` | https://higgsfield.ai/apple-icon.png | 2026-10-29 | xanh chanh (đọc từ ảnh) | PNG 180 px, ô vuông bo góc có màu |
| Wispr Flow | `wispr-flow.png` | https://cdn.prod.website-files.com/682f84b3838c89f8ff7667db/68d27d1a8a10f417b5644527_flow-wc-v2.png | 2026-10-29 | đen (đọc từ ảnh) | PNG 256 px — biểu tượng trên web wisprflow.ai |
| Open Higgsfield | `open-higgsfield.svg` | https://openhiggsfield.ai/icon.svg | 2026-10-29 | đen (đọc từ tệp) | SVG nhỏ, ô vuông đen có góc vuông |
| VoiceStudio | `voicestudio.svg` | https://voicestudio.sh/logo.svg | 2026-10-29 | hồng → cam trên nền tối (đọc từ tệp) | màu đủ |
| OpenSEO | `openseo.png` | https://openseo.so/apple-touch-icon.png | 2026-10-29 | xám đậm (đọc từ ảnh) | PNG 180 px — cây thông; cùng hình ảnh đại diện GitHub `every-app` |
| OpenWhispr | `openwhispr.svg` | https://openwhispr.com/logo-legacy.svg | 2026-10-29 | xanh dương (đọc từ tệp) | màu đủ — tên tệp trên web là "legacy" (bản cũ), giống ảnh đại diện GitHub `OpenWhispr` hiện tại |
| AppFlowy | `appflowy.png` | https://github.com/AppFlowy-IO.png?size=256 | 2026-10-29 | nhiều màu (đọc từ ảnh) | PNG 256 px — web chỉ có favicon `.ico` nhỏ nên lấy ảnh đại diện GitHub chính chủ |
| Cap | `cap.png` | https://github.com/CapSoftware.png?size=256 | 2026-10-29 | xanh dương (đọc từ ảnh) | PNG 256 px — `safari-pinned-tab.svg` của cap.so chỉ là vòng tròn trơn, nên lấy ảnh đại diện GitHub chính chủ |

### Skill và công cụ làm web cho Claude (thêm 29/10/2026 — video *7 skill chống AI slop khi làm web*)

| Tên | Tệp | Nguồn | Ngày tải | Màu thương hiệu (hex) | Ghi chú dùng |
|---|---|---|---|---|---|
| Taste Skill | `taste-skill.png` | https://tasteskill.dev/icon.png | 2026-10-29 | đen + kem (đọc từ ảnh) | PNG 180 px — web và repo `Leonxlnx/taste-skill` không có biểu tượng SVG |
| designlang | `designlang.svg` | https://www.designlang.app/icon.svg | 2026-10-29 | `#0A0908` · `#F3F1EA` · chấm `#FF4800` (đọc từ tệp) | màu đủ — ô vuông nền kem, chữ "d." (repo `Manavarya09/design-extract`) |
| React Bits | `react-bits.png` | https://reactbits.dev/apple-touch-icon.png | 2026-10-29 | đen trắng (đọc từ ảnh) | PNG 180 px — repo `DavidHDev/react-bits` chỉ có favicon PNG |
| GSAP | `gsap.png` | https://gsap.com/apple-touch-icon.png | 2026-10-29 | xanh lá `#0AE448` (simple-icons) trên nền đen | PNG 180 px, màu đủ — 4 chấm xanh, bản dễ nhận ra nhất |
| GSAP | `gsap.svg` | https://gsap.com/safari-pinned-tab.svg | 2026-10-29 | `#0AE448` (simple-icons, nguồn gsap.com/brand) | mono — 4 chấm tròn; simple-icons `gsap.svg` chỉ là chữ "GSAP", `greensock.svg` là hình người cũ |
| Playwright | `playwright-color.svg` | https://playwright.dev/img/playwright-logo.svg | 2026-10-29 | đỏ + xanh lá (đọc từ tệp) | màu đủ — hai mặt nạ; simple-icons và lobehub không có |
| Impeccable | `impeccable.svg` | https://impeccable.style/favicon.svg | 2026-10-29 | `#141207` (nền sáng) · `#FFB900` (nền tối) — đọc từ tệp | tệp có `@media (prefers-color-scheme: dark)`; dùng `<img>` trên nền sáng ra màu đen |
| Transitions.dev | `transitions-dev.png` | https://transitions.dev/assets/favicon-light@2x.png | 2026-10-29 | đen (đọc từ ảnh) | PNG 360 px — repo `Jakubantalik/transitions.dev` chỉ có biểu tượng PNG |
| Google | `google-color.svg` | https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.101.0/icons/google-color.svg | 2026-10-29 | `#4285F4` · `#34A853` · `#FBBC05` · `#EA4335` (đọc từ tệp) | màu đủ — chữ G 4 màu; không có `id` bên trong |
| Model Context Protocol (MCP) | `mcp.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/modelcontextprotocol.svg | 2026-10-29 | `#000000` | mono — trên nền sáng tô navy `#131628` |
| Artemis (Google) | `artemis.svg` | https://raw.githubusercontent.com/google/artemis/main/docs/assets/logo/logo.svg | 2026-10-29 | gradient kiểu Google — đỏ `#EA4335` · vàng `#FBBC05` · … (đọc từ tệp) | màu đủ — mặt robot; có `id` gradient (`redGlow`…) → dùng `<img>` hoặc inline một lần; repo có cả `logo.png` 1024 px (không lưu vì đã có SVG) |
| X (Twitter) | `x.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/x.svg | 2026-10-29 | `#000000` | mono — ghi nguồn bài đăng trên X (thẻ trích bài, nhãn ghi công); thêm cho video *Claude Code dọn TV trong một buổi chiều* |
| Android | `android.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/android.svg | 2026-10-29 | `#3DDC84` (simple-icons, nguồn: partnermarketinghub.withgoogle.com) | mono — đầu robot Android; thêm cho video *Dọn màn hình TV Android bằng Claude Code — 3 bước* (hộp "TV dùng được") |
| Google TV | `googletv.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/googletv.svg | 2026-10-29 | `#4285F4` (simple-icons, nguồn: partnermarketinghub.withgoogle.com) | mono — cùng video trên |

### Hãng trong câu chuyện vibe coding (thêm 30/10/2026 — video *Vibe coding rỗng tuếch*)

| Tên | Tệp | Nguồn | Ngày tải | Màu thương hiệu (hex) | Ghi chú dùng |
|---|---|---|---|---|---|
| Replit | `replit.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/replit.svg | 2026-10-30 | `#F26207` | mono |
| Replit | `replit-color.svg` | https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.101.0/icons/replit-color.svg | 2026-10-30 | `#FD5402` (đọc từ tệp) | màu đủ — màu lệch nhẹ so với simple-icons; không có `id` bên trong |
| Lovable | `lovable.svg` | https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.101.0/icons/lovable.svg | 2026-10-30 | chưa có | mono, có sẵn `fill="currentColor"` — hình trái tim khối; simple-icons không có Lovable |
| Lovable | `lovable-color.svg` | https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.101.0/icons/lovable-color.svg | 2026-10-30 | gradient `#FE7B02` → `#FE4230` → `#FE529A` → `#DD67EE` → `#4B73FF` (đọc từ tệp) | màu đủ — có `id` gradient (`lobe-icons-lovable-_R_0_`) → mỗi trang chỉ inline một lần |
| Microsoft | `microsoft.svg` | https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.101.0/icons/microsoft.svg | 2026-10-30 | chưa có | mono, có sẵn `fill="currentColor"` — 4 ô vuông; simple-icons 16.36.0 không có Microsoft; thẻ `<title>` trong tệp ghi "Azure" (lobehub đặt nhầm), hình đúng logo Microsoft |
| Microsoft | `microsoft-color.svg` | https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.101.0/icons/microsoft-color.svg | 2026-10-30 | `#F25022` · `#7FBA00` · `#00A4EF` · `#FFB900` (đọc từ tệp) | màu đủ — 4 ô đỏ, xanh lá, xanh dương, vàng; không có `id` bên trong |
| Google DeepMind | `google-deepmind.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/deepmind.svg | 2026-10-30 | `#4285F4` | mono — simple-icons ghi tên "DeepMind" (tên khác: Google DeepMind) |
| Google DeepMind | `google-deepmind-color.svg` | https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.101.0/icons/deepmind-color.svg | 2026-10-30 | `#4285F4` (đọc từ tệp) | màu đủ (một màu xanh phẳng) |
| Shopee | `shopee.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/shopee.svg | 2026-10-30 | `#EE4D2D` | mono — túi mua sắm chữ S; lobehub không có → chưa có bản màu |
| Veracode | `veracode-color.svg` | https://www.veracode.com/wp-content/uploads/2025/01/VER-Symbol-Full-Reversed.svg (trang https://www.veracode.com — tệp logo khai trong dữ liệu Organization của trang chủ) | 2026-10-30 | `#0D1117` (nét trái) · gradient `#00B9FF` → `#0065DD` (đọc từ tệp) | màu đủ — biểu tượng chữ V, dùng trên nền sáng; simple-icons và lobehub không có Veracode; tệp mở đầu bằng `<?xml`, có `<style>` với class (lớp CSS) `.cls-1` `.cls-2` và `id` gradient → dùng `<img>`, inline dễ đụng class trùng tên của tệp khác (vd `wiz-color.svg`) |
| Veracode | `veracode-wordmark.svg` | https://www.veracode.com/wp-content/uploads/2024/11/veracode_logo.svg (logo chính ở thanh điều hướng trang https://www.veracode.com) | 2026-10-30 | chữ trắng `#FFFFFF` · V gradient `#00B9FF` → `#0065DD` (đọc từ tệp) | wordmark "VERACODE" khung 183×25 — chữ trắng nên **chỉ dùng trên nền tối**; có `id` (mask, clipPath, gradient) → dùng `<img>` |
| Wiz | `wiz-color.svg` | https://www.datocms-assets.com/75231/1772097012-wiz-media-kit_logo-pack.zip → tệp `Logo pack/WizLogo_Blue_Vector.svg` (trang https://www.wiz.io/newsroom, mục Media Kit → Logo pack, cập nhật 26/02/2026) | 2026-10-30 | `#0254EC` (đọc từ tệp; trùng biến `--wiz-primary-blue` của web) | màu đủ — wordmark "WIZ" + ngôi sao, khung 203.57×90.88; simple-icons và lobehub không có Wiz; tệp mở đầu bằng `<?xml`, có `<style>` class `.cls-1` → dùng `<img>`; gói zip còn bản trắng, bản ô vuông và PNG (chưa lưu) |
| GitClear | `gitclear.png` | https://github.com/gitclear.png?size=400 | 2026-10-30 | xanh dương, khoảng `#528BE0` (đọc từ ảnh) | PNG 400 px nền trong suốt — các chấm tròn xanh xếp hình mũi tên; simple-icons và lobehub không có; gitclear.com chặn tải tự động (trang kiểm tra chống bot của Cloudflare, lỗi 403) nên lấy ảnh đại diện GitHub chính chủ (tổ chức `gitclear`, trỏ web gitclear.com) |
| Moltbook | `moltbook.png` | https://www.moltbook.com/_next/static/media/moltbook-logo-320.3c-3iu0d2vt-f.png (ảnh "moltbook lobster mascot" đầu trang https://www.moltbook.com) | 2026-10-30 | đỏ (đọc từ ảnh); chữ nhấn trên web `#E01B24` | PNG 320 px nền trong suốt — linh vật tôm hùm đỏ; web không có SVG (`/icon.svg`, `/logo.svg` lỗi 404); simple-icons và lobehub không có |

### Hãng trong video *3 ngộ nhận về vibe coding — chủ doanh nghiệp* (thêm 30/10/2026)

| Tên | Tệp | Nguồn | Ngày tải | Màu thương hiệu (hex) | Ghi chú dùng |
|---|---|---|---|---|---|
| Air Canada | `air-canada.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/aircanada.svg | 2026-10-30 | `#F01428` (simple-icons, nguồn: aircanada.com) | mono — vòng tròn lá phong (roundel), không có chữ |
| Air Canada | `air-canada-color.svg` | https://upload.wikimedia.org/wikipedia/commons/2/24/Air_Canada_2017.svg (trang Commons `File:Air_Canada_2017.svg`, ghi *Public domain*, trích từ tài liệu sơn máy bay của aircanada.com) | 2026-10-30 | lá phong `#F01428` · chữ `#2E2A25` (đọc từ tệp) | màu đủ — logo dùng từ 9/2/2017: roundel đỏ + chữ "AIR CANADA", khung 159,5 × 20,8 (rất dẹt, đặt theo chiều rộng); tệp mở đầu bằng `<?xml`, có `<style>` class `.st0` `.st1` → dùng `<img>`; lobehub không có |

### Công cụ trong video *7 nhân viên AI cho chủ doanh nghiệp* (thêm 30/10/2026)

lobehub 1.101.0 không có Gmail, Google Calendar, Google Drive, Zalo, YouTube, Slack, Facebook, Messenger → bản màu lấy từ máy chủ ảnh sản phẩm của Google (`fonts.gstatic.com/s/i/productlogos` — chính simple-icons ghi đây là nguồn gốc), web của Slack, hoặc Wikimedia Commons (ghi *Public domain* + nhãn hiệu của hãng).

| Tên | Tệp | Nguồn | Ngày tải | Màu thương hiệu (hex) | Ghi chú dùng |
|---|---|---|---|---|---|
| Gmail | `gmail.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/gmail.svg | 2026-10-30 | `#EA4335` (simple-icons, nguồn: fonts.gstatic.com) | mono — chữ M |
| Gmail | `gmail-color.svg` | https://fonts.gstatic.com/s/i/productlogos/gmail_2020q4/v8/192px.svg (logo sản phẩm chính chủ Google) | 2026-10-30 | `#EA4335` · `#C5221F` · `#4285F4` · `#34A853` · `#FBBC04` (đọc từ tệp) | màu đủ — khung 192×192 có sẵn lề trống quanh hình (hình nhỏ hơn khung, đặt cỡ to hơn logo khác cho cân); không có `id` |
| Google Calendar | `google-calendar.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/googlecalendar.svg | 2026-10-30 | `#4285F4` (simple-icons, nguồn: fonts.gstatic.com) | mono — ô lịch số 31 |
| Google Calendar | `google-calendar-color.svg` | https://fonts.gstatic.com/s/i/productlogos/calendar_2020q4/v8/192px.svg (logo sản phẩm chính chủ Google) | 2026-10-30 | `#4285F4` · `#EA4335` · `#FBBC04` · `#34A853` · `#188038` · `#1967D2` (đọc từ tệp) | màu đủ — khung 192×192 có lề trống; không có `id` |
| Google Drive | `google-drive.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/googledrive.svg | 2026-10-30 | `#4285F4` (simple-icons, nguồn: developers.google.com/drive/web/branding) | mono — hình tam giác |
| Google Drive | `google-drive-color.svg` | https://fonts.gstatic.com/s/i/productlogos/drive_2020q4/v8/192px.svg (logo sản phẩm chính chủ Google) | 2026-10-30 | `#4285F4` · `#EA4335` · `#FBBC04` · `#34A853` · `#188038` · `#1967D2` (đọc từ tệp) | màu đủ — khung 192×192 có lề trống; không có `id`; màu hơi khác bản Commons 2020 (`#0066DA` · `#00AC47`…) |
| Zalo | `zalo.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/zalo.svg | 2026-10-30 | `#0068FF` (simple-icons, nguồn: zalo.me) | mono — **chữ "Zalo"** (wordmark), dẹt ngang, không phải ô biểu tượng app |
| Zalo | `zalo-color.svg` | https://upload.wikimedia.org/wikipedia/commons/9/91/Icon_of_Zalo.svg (trang Commons `File:Icon_of_Zalo.svg`, ghi *Public domain*, nhãn hiệu của VNG; Commons ghi nguồn zalo.me) | 2026-10-30 | `#0068FF` · `#001A33` · trắng (đọc từ tệp) | màu đủ — biểu tượng app: ô vuông bo góc xanh, bong bóng chữ "Zalo"; khung 50×50; không có `id` |
| YouTube | `youtube.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/youtube.svg | 2026-10-30 | `#FF0000` (simple-icons, nguồn: youtube.com/howyoutubeworks/resources/brand-resources) | mono — nút play bo góc |
| YouTube | `youtube-color.svg` | https://upload.wikimedia.org/wikipedia/commons/0/09/YouTube_full-color_icon_%282017%29.svg (trang Commons `File:YouTube_full-color_icon_(2017).svg`, ghi *Public domain*, nhãn hiệu của YouTube; vẽ lại từ logo YouTube 2017) | 2026-10-30 | `#FF0000` · tam giác trắng (đọc từ tệp) | màu đủ — khung 28,57×20; tệp có thẻ `<svg>` lồng trong `<svg>` và thuộc tính `style` (`width:100%`) → dùng `<img>` |
| Slack | `slack-color.svg` | https://a.slack-edge.com/1f40066/marketing/img/nav/logo.svg (logo ở thanh điều hướng trang https://slack.com/media-kit) | 2026-10-30 | `#E3066A` · `#00B3FF` · `#41B658` · `#FCC003` (đọc từ tệp) | màu đủ — dấu thăng 4 màu, khung 54×54; có `id` clipPath (`clip0_4127_70105`) → dùng `<img>`; màu mới hơn bản 2019 trên Commons (`#E01E5A` · `#36C5F0` · `#2EB67D` · `#ECB22E`, chưa lưu); simple-icons 16.36.0 và lobehub không có Slack → chưa có bản mono |
| Facebook | `facebook.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/facebook.svg | 2026-10-30 | `#0866FF` (simple-icons, nguồn: about.meta.com/brand/resources/facebook/logo) | mono — chữ f trong vòng tròn |
| Facebook | `facebook-color.svg` | https://upload.wikimedia.org/wikipedia/commons/b/b9/2023_Facebook_icon.svg (trang Commons `File:2023_Facebook_icon.svg`, ghi *Public domain*, nhãn hiệu của Meta) | 2026-10-30 | `#0866FF` · chữ f trắng (đọc từ tệp) | màu đủ — bản 2023; tệp Inkscape mở đầu bằng `<?xml`, nhiều `id` (`svg9`, `clipPath25`…) → dùng `<img>` |
| Messenger | `messenger.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/messenger.svg | 2026-10-30 | `#0866FF` (simple-icons, nguồn: about.meta.com/brand/resources/facebook/messenger-icon) | mono — bong bóng chat có tia chớp |
| Messenger | `messenger-color.svg` | https://upload.wikimedia.org/wikipedia/commons/b/be/Facebook_Messenger_logo_2020.svg (trang Commons `File:Facebook_Messenger_logo_2020.svg`, ghi *Public domain*, nhãn hiệu của Meta; Commons ghi nguồn en.facebookbrand.com) | 2026-10-30 | gradient `#0099FF` → `#A033FF` → `#FF5280` → `#FF7061` (đọc từ tệp) | màu đủ — bản 2020; `id` gradient tên `a` (rất dễ trùng tên) → dùng `<img>` |
| Linear | `linear.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/linear.svg | 2026-10-30 | `#5E6AD2` (simple-icons, nguồn: linear.app) | mono — 4 vạch chéo trong hình tròn; thêm cho chuyện trợ lý chăm sóc khách hàng BimSpeed tạo việc trong Linear |
| Linear | `linear-color.svg` | chính `linear.svg` ở trên, tô `fill="#5E6AD2"` (màu thương hiệu simple-icons ghi) | 2026-10-30 | `#5E6AD2` | một màu tím xanh của Linear — không phải tệp chính chủ; khung 24×24 |
| OpenClaw | `openclaw.png` | https://github.com/openclaw.png?size=256 (ảnh đại diện tổ chức GitHub chính chủ `openclaw` — "Your personal, open source AI assistant", trang openclaw.ai) | 2026-10-30 | (đọc từ ảnh) | ảnh vuông 256×256, chuyển JPEG → PNG; tên cũ Clawdbot → Moltbot; dùng cho chuyện trợ lý chăm sóc khách hàng BimSpeed |
| Grok (Grok Bot của xAI) | `grok.svg` | https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.101.0/icons/grok.svg | 2026-10-30 | đen / `currentColor` | mono — dấu Grok; dùng cho Grok Bot (x.ai/bot) trong video *7 nhân viên AI*; `width=1em` → đặt `height` khi dùng |
| MISA | `misa.svg` | https://www.misa.vn/wp-content/uploads/2021/03/logo.svg (logo trên trang chủ chính chủ misa.vn) | 2026-10-30 | đỏ + đen (đọc từ tệp) | chữ MISA + khẩu hiệu "Tin cậy · Tiện ích · Tận tình"; nhãn hiệu của MISA |
| MISA AMIS Kế toán | `misa-ketoan.svg` | https://www.misa.vn/sites/logo-v2/ketoan.svg (biểu tượng sản phẩm Kế toán trên misa.vn) | 2026-10-30 | xanh dương + 4 màu (đọc từ tệp) | biểu tượng app vuông bo góc |
| Google Sheets | `google-sheets-color.svg` | https://fonts.gstatic.com/s/i/productlogos/sheets_2020q4/v8/192px.svg (logo sản phẩm chính chủ Google) | 2026-10-30 | xanh lá (đọc từ tệp) | màu đủ — khung 192×192 có lề trống |
| Google Sheets | `google-sheets.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/googlesheets.svg | 2026-10-30 | `#34A853` (simple-icons) | mono |
| RocketAI | `rocketai.svg` | https://rocketai.chat/brand/logo.svg (logo chính chủ trang rocketai.chat — "Every channel. One memory. AI that does the work.") | 2026-10-30 | đen (đọc từ tệp) | chữ R + "ROCKET AI" dẹt ngang; sản phẩm hộp thư đa kênh (Messenger, Zalo…) của Rocket |
| Pancake | `pancake.svg` | https://pancake.vn/static/images/landing-v2/pancake_logo_bold.svg (logo trên trang chủ chính chủ pancake.vn) | 2026-10-30 | xanh dương (đọc từ tệp) | biểu tượng tròn; nhãn hiệu của Pancake |
| Famiu (app của Tony) | `famiu.png` | biểu tượng app chính chủ — `Minh_Quest_Thiet_Ke_Va_Mo_Ta_Ung_Dung/04_Phat_hanh_cua_hang/anh/google-play/icon-512.png` (repo app Famiu / Minh Quest của Tony) | 2026-10-30 | xanh dương + cam (đọc từ ảnh) | ảnh vuông 512×512; dùng trong video *Famiu — chơi cùng con thay vì giành điện thoại* (thẻ ghi công) |

## Cách dùng

**1. Inline (dán thẳng mã SVG vào HTML) — cách nên dùng**, vì đổi màu được bằng CSS. Trong bộ sinh code `build/build.mjs` của project HyperFrames, đọc tệp rồi chèn vào chuỗi HTML:

```js
import { readFileSync } from "node:fs";
const LOGO = "<thư mục skill>/assets/logos";
const logo = (ten) => readFileSync(`${LOGO}/${ten}.svg`, "utf8")
  .replace(/<\?xml[^>]*>/, "").replace(/<!DOCTYPE[^>]*>/, "");   // bỏ phần đầu của tệp aider
// ...
html += `<div class="logo">${logo("claude")}</div>`;
```

```css
.logo svg { width: 120px; height: 120px; display: block; }
.logo svg { fill: #D97757; }          /* tô mono simple-icons: đặt fill trên thẻ svg */
.logo { color: #ffffff; }              /* tệp lobehub mono dùng fill="currentColor": đổi màu chữ là đổi màu logo */
```

- Tệp simple-icons không có `fill` và không có `width/height` → mặc định đen và giãn hết khung; luôn đặt cỡ bằng CSS. Muốn theo màu chữ thì thêm `fill="currentColor"` vào thẻ `<svg>`.
- Tệp lobehub có sẵn `width="1em" height="1em"` → đặt lại `width/height` bằng CSS như trên.
- Tệp `-color` có `id` bên trong (`codex-color`, `google-gemini-color`, `google-antigravity-color`, `aider-color`): **mỗi tệp chỉ inline một lần trong cùng một trang**. Cần hiện hai lần thì dùng cách 2 cho lần thứ hai.

**2. Dùng như ảnh** — chép tệp từ `<skill>/assets/logos/` vào `$P/assets/logos/` rồi `<img src="assets/logos/claude-color.svg" width="120" height="120">`. Cách này giữ đúng màu gốc, không tô lại được, không lo trùng `id`.

**Luật dùng logo**
- Chỉ dùng logo để **nhận diện** công cụ đang nói tới trong video.
- Không sửa hình: không méo, không cắt, không xoay, không đổi tỉ lệ, không ghép thêm chi tiết. Mono chỉ được tô **một** màu (màu thương hiệu, trắng hoặc đen).
- Không làm người xem hiểu là hãng tài trợ, hợp tác hay chứng nhận video (không ghi kiểu "đối tác chính thức").
- Mã SVG của simple-icons theo giấy phép CC0, của lobehub theo MIT, nhưng **hình logo vẫn là nhãn hiệu của từng hãng** — giấy phép mã không cho quyền dùng nhãn hiệu tuỳ ý.

## Thiếu

- **ChatGPT** — không có mark riêng ở simple-icons lẫn lobehub; ChatGPT dùng chính mark OpenAI (bông hoa) → dùng `openai.svg`.
- **Mistral Vibe** — không có mark riêng → dùng `mistral.svg` / `mistral-color.svg`.
- **OpenAI — bản của simple-icons**: simple-icons 16.36.0 không còn OpenAI (chỉ còn "OpenAI Gym"), trang thương hiệu `openai.com/brand` chặn tải tự động (lỗi 403) → lấy bản mono của lobehub; chưa có màu thương hiệu chính thức.
- **Bản màu của Cursor, Windsurf, GitHub Copilot, GitHub** — hai nguồn chỉ có bản mono; trang thương hiệu của hãng (`cursor.com/brand`, `windsurf.com/brand`, `github.com/logos`) chưa tải.
- **Aider dạng ô vuông có màu** — chỉ có ảnh đại diện PNG 384px ở `https://github.com/Aider-AI.png?size=400`; chưa lưu vì luật thư viện: có SVG thì không lưu PNG.
- **Google Antigravity — bản simple-icons**: simple-icons chưa có → dùng bản lobehub.
- **GitClear dạng SVG** — gitclear.com chặn tải tự động (Cloudflare, lỗi 403), không vượt trang kiểm tra chống bot → mới có PNG ảnh đại diện GitHub `gitclear.png`.
- **Moltbook dạng SVG** — web chỉ có PNG → `moltbook.png`.
- **Bản mono của Veracode, Wiz** và **bản màu của Shopee** — hai thư viện không có; bản trên web của hãng đều có màu đặt cứng.
- **Slack bản mono** — simple-icons 16.36.0 và lobehub đều không có Slack; mới có `slack-color.svg` lấy từ slack.com.
- momo.png — biểu tượng chính chủ momo.vn (apple-touch-icon 180 px, lay-icon.py, 31/10/2026)
- icloud.svg — simple-icons 13.21.0 (màu #3693F3)

### Thêm 01/12/2026 — video *OpenMotion · video ra mắt* (Tony Trieu)

| Tên | Tệp | Nguồn | Ngày tải | Màu thương hiệu (hex) | Ghi chú dùng |
|---|---|---|---|---|---|
| Figma | `figma-color.svg` | https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.101.0/icons/figma-color.svg | 2026-12-01 | 5 màu trong tệp | màu đủ |
| Figma | `figma.svg` | https://cdn.jsdelivr.net/npm/simple-icons@16.36.0/icons/figma.svg | 2026-12-01 | `#F24E1E` | mono |
| OpenMotion | `openmotion.svg` | https://raw.githubusercontent.com/nexu-io/openmotion/HEAD/packages/design-system/brand/openmotion-logo.svg (repo chính chủ, Apache-2.0) | 2026-12-01 | `#121212` | logo chữ + biểu tượng |
| OpenMotion | `openmotion-icon.svg` · `openmotion-icon.png` | cùng repo, `packages/design-system/brand/favicon.svg` · `apple-touch-icon.png` | 2026-12-01 | — | biểu tượng |

### Thêm 01/12/2026 — lô *Nick Saraev* (Tony Trieu)

| Tên | Tệp | Nguồn | Ngày tải | Màu thương hiệu (hex) | Ghi chú dùng |
|---|---|---|---|---|---|
| Google Labs | `google-labs.svg` | https://www.gstatic.com/_/bettany/MjAyNjExMjguMDBfcDA/foundry_about%2Fassets/google_labs.svg (tài sản của trang chính chủ labs.google.com/pomelli/about) | 2026-12-01 | `#E3E1D3` (kem, dùng trên nền tối) | logo chữ + bình thí nghiệm |
| Google Labs | `google-labs-favicon-48.png` | cùng thư mục, `favicon-48x48.png` | 2026-12-01 | hồng | chỉ 48 px, dùng nhỏ |
| Pomelli | `pomelli-wordmark.png` | cắt từ ảnh đầu bài chính chủ blog.google (`Pomelli_Keyword_Blog_Header.width-1300.jpg`, storage.googleapis.com/gweb-uniblog-publish-prod) | 2026-12-01 | xanh lá nhạt trên nền tối | chữ "Pomelli" + nhãn EXPERIMENT; Pomelli chưa có biểu tượng riêng |
