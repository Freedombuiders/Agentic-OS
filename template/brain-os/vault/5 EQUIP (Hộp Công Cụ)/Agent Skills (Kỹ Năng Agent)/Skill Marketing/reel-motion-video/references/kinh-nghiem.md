# Kinh nghiệm — làm video với Opus 5.5

Đọc trước mỗi lần làm. Gặp lỗi mới → thêm một dòng vào bảng đúng chỗ + một dòng *Nhật ký*.

## Số đo lần đầu — "10 lệnh Claude Code nên biết" (27–28/10/2026)

| Hạng mục | Số đo |
|---|---|
| Thời gian | **Làm thật ≈ 42 phút** (22:49 → 23:31 giờ Việt Nam, từ lúc nhận video mẫu tới khi MP4 nằm trên Desktop): ≈ 35 phút model viết ra, ≈ 7 phút chạy lệnh (tạo giọng, render 2 phút 12 giây, chụp khung). Mốc "≈ 6 giờ" báo Hoàng lúc đầu là tính tới khi Hoàng quay lại hỏi token (04:59) — đừng lặp lại cách tính đó |
| Token Opus 5.5 | 17,7 triệu token xử lý · phần mới ≈ 630 nghìn (ghi vào bộ nhớ đệm 427 nghìn, viết ra 204 nghìn — trong đó 124 nghìn là suy nghĩ, phần còn lại chủ yếu code `build/`) · 78 lượt gọi. 17,1 triệu là đọc lại ngữ cảnh (cache read) — xem *Vì sao tốn* |
| Lời thoại | 36 đoạn · 394 từ · 1.755 ký tự |
| LucyLab | 3 lượt export: 1 lượt thử 207 ký tự, 2 lượt đủ lời (speed 1 → 125,7 giây · speed 1.12 → 114,7 giây) |
| Code | `build/` 7 tệp, 1.297 dòng → 13 composition · 142 SFX · 55 cụm phụ đề |
| Kiểm | `check`: 0 lỗi, còn 1 cảnh báo `timeline_track_too_dense` ở phụ đề (chấp nhận) + cảnh báo tương phản do danh sách lệnh cuộn nhanh ở mở đầu · soi khoảng 60 khung hình |
| Render | 117 giây · `-q delivery` mất 2 phút 12 giây · 180,6 MB → nén CRF 21: 33,8 MB |
| Âm thanh | −15,9 LUFS, đỉnh −1,5 dB · nhạc `data-volume` 0.13 ≈ thấp hơn giọng 15 dB (đo bằng máy; có thể hơi chìm — hỏi Hoàng có muốn ~0.18) |
| Đăng | Composio `FACEBOOK_CREATE_VIDEO_POST` → bài hiện sau ~1,5 phút |

## Vì sao tốn (đo từ nhật ký phiên 27/10)

- **Thời gian = tốc độ viết ra.** 204 nghìn token viết ra ≈ 35 phút; 61% là suy nghĩ (thiết kế cảnh, canh thời gian), phần còn lại là ≈ 1.300 dòng code + lời thoại. Lượt dài nhất: 29 nghìn token suy nghĩ để lên kế hoạch toàn bộ cảnh trước khi viết.
- **Token = số lượt × độ dài ngữ cảnh.** Mỗi lượt gọi gửi lại toàn bộ ngữ cảnh; ngữ cảnh phình từ 47 nghìn lên 394 nghìn token vì: kết quả lệnh ≈ 196 nghìn ký tự (đọc tài liệu HyperFrames, JSON `check`, SRT) · 11 ảnh khung hình cỡ lớn · code đã viết ≈ 97 nghìn ký tự · phần suy nghĩ trong cùng một lượt dài. 78 lượt × trung bình ≈ 220 nghìn = 17,1 triệu token đọc lại.

## Dùng Opus 5.5 thế nào cho đỡ tốn

- **Phần tốn nhất là viết code cảnh** (token viết ra) và **vòng soi – sửa**. Lần sau chép `mau-build/` và chỉ viết lại nội dung cảnh — đừng dựng lại hệ thống từ đầu.
- **Chụp khung hình theo mốc**, không chụp cả video mỗi lần: lần đầu chụp mọi mốc chuyển cảnh; sau khi sửa chỉ chụp lại cảnh vừa sửa (`--at`).
- **Giữ ngữ cảnh nhỏ:** đừng `cat` cả tài liệu HyperFrames (skill này đã tóm phần cần); lọc kết quả `check --json` chỉ lấy lỗi và cảnh báo; tờ ảnh kiểm thu nhỏ (≤ 1000 px chiều dài) thay vì ảnh 1816×3295; việc đọc nhiều tài liệu thì giao agent con để chỉ kết luận quay về.
- **Mốc từ SRT, không đoán:** tách lời thành đoạn ngắn → mỗi đoạn một khối SRT → cảnh bám khối. Đổi giọng chỉ sửa `T`.
- **Hỏi phong cách trước khi dựng** (luật 2 của SKILL.md). Lần đầu hỏi sau khi dựng → phải giải thích lại, mất một vòng.
- **Báo tiến độ mỗi bước lớn** — Hoàng hỏi "chạy lâu vậy à?" giữa lúc viết code.
- Hoàng muốn biết token: đọc tệp nhật ký phiên `~/…/projects/<dự án>/<session>.jsonl`, cộng `usage` theo `message.id` (một lượt gọi ghi nhiều dòng — phải bỏ trùng).

## Lỗi hình đã gặp → cách tránh

| Lỗi | Cách tránh |
|---|---|
| Số chương lăn lệch, dừng giữa hai số | Lăn bằng `y` theo px (`y: -620`), không dùng `yPercent` |
| Dấu "/" trên thẻ cam biến mất | "/" màu ngà khi nằm trên nền cam, đổi sang cam sau khi thẻ kéo lên |
| Cảnh trước bị cắt trước khi vòng tròn (iris) mở xong | Cảnh cũ kéo dài tới `T` kế tiếp; cảnh mới ẩn `world` tới 0,47 giây |
| Phụ đề hai cụm chồng nhau | Cụm trước kết thúc trước cụm sau 0,04 giây; câu đầu sau thẻ chương trễ 0,3 giây |
| Gạch chân xuyên qua chữ · biểu tượng ◀◀ đè chữ · tia sáng quanh "Opus 5.5" đè dòng mô tả · zoom máy quay đè tiêu đề · chip / nút CTA che chữ · huy hiệu "0/12" sai chỗ | Soi khung hình ở mọi mốc; dời phần tử bằng toạ độ trong `css` của cảnh, build lại, chụp lại đúng cảnh |
| Terminal hiện trước khi thẻ chương kéo lên | `opacity` 0 → 1 tại `c.exit + 0.04` |
| Hình mờ số chương to bị công cụ kiểm bố cục báo tràn | `data-layout-ignore` trên phần tử trang trí |

## Lỗi giọng đã gặp

| Lỗi | Cách tránh |
|---|---|
| "5.5" đọc thành "năm phẩy năm" | Viết "năm chấm năm"; script cảnh báo khi lời còn chữ số |
| "You already have an export in progress" | Mỗi tài khoản một export một lúc — `lucylab-tts.py` tự chờ |
| Không biết đọc đủ ý chưa | `--kiem` cho whisper nghe lại → so với lời thoại theo **ý**, không theo từng chữ: whisper hay nghe "Claude" thành "code", "nha" thành "nhà", số thành chữ số — đó là lỗi của whisper, không phải của giọng |
| whisper nghe cả bài bỏ sót nguyên câu → tưởng giọng thiếu câu | Cắt từng khối theo SRT, cho whisper (trên máy) nghe riêng từng khối. Chỗ còn nghi → Hoàng nghe bằng tai. **Không** gọi Gemini hay API trả phí nào để nghe lại (Hoàng cấm 28/10: tốn tiền) |
| Tên tiếng Anh đọc sai: Cowork → "cao-ực", Haiku → "ha-thay-cu", Drive → "đê-rai-vờ", Skills → "scale" | Viết theo âm: `Co-work` (có gạch nối) · `Hai cu` · `Đờ rai` · `Sờ kiu` · `Ây pi ai` (API) · `ét đi kây` (SDK). "Câu guốc" nghe ra "Cầu Quốc" → Cowork giữ `Co-work`. Thử nhiều cách viết trong **một** lượt ngắn (mỗi cách một đoạn), nghe lại từng đoạn rồi mới tạo cả bài. Phụ đề vẫn hiện tên gốc |
| Tên model đọc sai (29/10, video Gemini 4 Carbon): "Carbon" viết thẳng → whisper nghe "kaban"; "GPT" → "Getty T"; "agent" → không rõ ở mọi cách viết | `Các bon` · `Chi Pi Ti` (không dùng "G P T", "Gi Pi Ti") · tránh chữ "agent" (viết "để ây ai tự làm việc") · "model" → "mô hình". Bản 1 để Gemini, Google, Argon, Astra, Opus, Fable, prompt injection, token, AI viết thẳng → Hoàng nghe thấy sai, bảo đổi hết sang tiếng Việt (bảng ở SKILL.md, mục *Viết cho máy đọc*); bản 2 whisper nghe "Google" đúng ở mọi câu. **Mặc định viết theo âm mọi từ tiếng Anh**, không chờ thử |
| LucyLab hết credit ngay sau 2 lượt thử ngắn (≈ 310 ký tự), chưa tạo được bài | Báo Hoàng a / b / c (nạp · giọng khác · chờ) và **dựng hình tiếp bằng SRT ước tính** (số ký tự ÷ 16,6 + 0,3 giây mỗi đoạn); có giọng thật thì thay SRT, mọi cảnh tự khớp nếu cảnh đọc mốc từ SRT (`D.b[k]`) |
| ElevenLabs (29/10/2026): khoá mới + giọng thư viện "Nhật Phong – Narrative & Compelling" (`6adFm46eyy74snVn6YrT`) + model `eleven_v4_turbo` — gọi tạo giọng trả **402 `paid_plan_required`**: “Free users cannot use library voices via the API” (tài khoản gói Free, 10.000 ký tự/tháng) | Kiểm trước bằng lệnh miễn phí: `GET /v1/models` (tên model) · `GET /v1/voices/<id>` (giọng có trong tài khoản không) · `GET /v1/user/subscription` (gói). Giọng thư viện cần gói trả phí; gói Free chỉ dùng giọng có sẵn hoặc giọng tự nhân bản. Lỗi 402 không trừ ký tự. Khoá đọc từ `.env` (`ELEVENLABS_API_KEY` · `ELEVENLABS_VOICE_ID` · `ELEVENLABS_MODEL_ID`), không in ra |
| LucyLab hết credit giữa chừng | Ghép câu đọc đúng từ lượt thử vào bản đủ lời (cùng giọng, speed, 22 050 Hz, độ to ±0,1 LUFS): cắt ở khoảng lặng (`silencedetect`); một chữ giữa câu → cắt ở chỗ đường bao năng lượng 10 ms tụt sâu, mờ 4 ms hai đầu; whisper nghe lại từng câu ghép, Hoàng nghe bằng tai; dời SRT theo. Có credit lại thì tạo cả bài cho sạch |

## Video mẫu là sơ đồ cây, không phải danh sách

Lần 2 (28/10/2026, "Cây hệ sinh thái Claude", 137,5 giây): `mau-build/` (thẻ chương + terminal) không hợp → dựng khung mới, nay lưu ở [mau-build-cay/](mau-build-cay/), hướng dẫn [khung-build-cay.md](khung-build-cay.md). Tách **bộ máy** (`engine.mjs`, giữ nguyên) khỏi **nội dung** (`map.mjs`, viết lại) — đã kiểm: sau khi tách, dữ liệu cảnh, phụ đề và `index.html` sinh ra giống từng byte bản cũ.

| Hạng mục | Số đo lần 2 |
|---|---|
| Thời gian | ≈ 1 giờ 15 phút (07:48 → 09:04), gồm chờ giọng, render và chờ Hoàng trả lời |
| Token Opus 5.5 | 20,3 triệu xử lý · phần mới ≈ 575 nghìn (ghi đệm 374 nghìn, viết ra 201 nghìn) · 77 lượt gọi |
| Lời thoại | 40 đoạn · 2.216 ký tự → 133,7 giây ở speed 1.12 (≈ 16,6 ký tự/giây) |
| Code | `build/` ≈ 950 dòng → 476 chuyển động · 143 SFX (4 làn) · 60 cụm phụ đề |
| Render | 137,5 s · `-q delivery` ≈ 5 phút · 996 MB (chấm giấy + hạt nặng) → nén CRF 21: 83 MB |
| Âm thanh | bản render −15,1 LUFS → `loudnorm` khi nén: −16,1 LUFS, đỉnh −2,7 dB · nhạc 0.16 ≈ thấp hơn giọng 16 dB (ước tính) |

| Lỗi hình | Cách tránh |
|---|---|
| Icon có `fill` (nắp laptop) hiện ô trắng trước khi nét được vẽ | `fadeIn` icon cùng lúc `draw` |
| Giấy note ở cảnh kết che số ①② trên bản đồ | Đặt giấy note lên vùng đã làm mờ, đường nối uốn tránh giấy |
| Phụ đề đè chữ bản đồ khi thu nhỏ | Nền giấy mờ sau phụ đề (`.ci` có background + box-shadow cùng màu giấy) |
| Nhạc HeyGen hợp kiểu chỉ dài 24–32 giây | Nối 5 vòng bằng `acrossfade=d=1.2` |

## Video tin tức có số liệu

Lần 3 (29/10/2026, "Gemini 4 Carbon", 128,6 giây): video mẫu là YouTube người nói chuyện — Hoàng bảo không cần xem, chỉ dùng transcript + bài blog gốc. Khung mới lưu ở [mau-build-tin/](mau-build-tin/), hướng dẫn [khung-build-tin.md](khung-build-tin.md).

| Hạng mục | Số đo lần 3 |
|---|---|
| Thời gian | ≈ 28 phút làm thật cho bản 1 (07:49 → 08:17, có chờ Hoàng nạp credit ≈ 5 phút) · bản 2 (đổi cách đọc) ≈ 6 phút · đăng ≈ 5 phút |
| Lời thoại | 33 đoạn · 2.102 ký tự → 125,2 giây ở speed 1.12 |
| Code | `build/` 980 dòng → 8 cảnh · 94 SFX · 59 cụm phụ đề |
| Render | `-q delivery` 2 phút 27 giây, 183 MB · `--crf 21` 58,5 giây, 26,5 MB (mặc định từ v1.7) |
| Âm thanh | −15,6 → −15,9 LUFS, đỉnh −1,5 dB, nhạc 0.15 — không cần `loudnorm` |
| Token | chưa đo |

| Lỗi hình | Cách tránh |
|---|---|
| Kiểm nguồn: video mẫu nói "16/18 bài", "$420" | Đếm lại trên bảng gốc (17 bài, dẫn 15) · đọc chú thích cuối bài blog (giá sau mở màn $4/$20). Mọi con số lấy từ nguồn gốc, không từ transcript |
| `tl.set(nhóm, {opacity: 1})` làm cả nhóm hiện sớm — thẻ chat, chip hiện trước câu đọc của nó | Chỉ `set` phần tử hiện ngay; phần tử hiện sau tự lo bằng `fromTo` của nó |
| CSS `transform: rotate()` trên thẻ GSAP sẽ động vào | Bỏ CSS, cho góc xoay vào `fromTo` (`rotation: -2`) |
| Vòng tròn SVG phóng to lệch tâm | `svgOrigin: '540 790'` (toạ độ SVG), không dùng `transformOrigin` |
| 1/3 dưới khung trống | `.world` hạ 120 px, phụ đề xuống 1322 |
| Ảnh Pexels che chữ trong vòng tròn · đường nối "= Opus" cắt ngang tên Opus · gạch đỏ dài quá chữ PASS | Soi khung, dời / thu nhỏ / bỏ phần tử, chụp lại đúng giây đó |

## Danh sách repo, tối điện ảnh, có 3D thật

Lần 4 (29/10/2026, "18 repo — đoàn phim của Opus 5.5", 117,4 giây, `~/Developer/hyperframes-projects/opus-18-repo/`): mẫu là Reel "20 repo để Opus 5.5 tự làm video"; Hoàng xin 18 repo, CTA bình luận "repo", "xịn hơn gốc". Bộ sinh chép từ `mau-build-tin/` nhưng viết lại gần hết: thẻ repo (vai · sao GitHub thật · tên · đường dẫn · hình minh hoạ), bảng clap mở mỗi tổ, HUD (thanh 6 tổ + 18 ô + bộ đếm + tia sáng bay từ thẻ xuống ô), tổ 5 dựng bằng Three.js thật. Đọc `BRIEF.md` của project trước khi chép.

| Hạng mục | Số đo lần 4 |
|---|---|
| Thời gian | ≈ 36 phút làm thật (15:21 → 15:57, từ "ok tạo video đi" tới MP4 trên Drive), trong đó ≈ 15 phút lần lỗi 3D trống; trước đó ≈ 10 phút xem mẫu, kiểm repo, viết nháp lời (có 1 lượt Hoàng hỏi lại) |
| Lời thoại | 31 đoạn · 1.956 ký tự (viết theo âm) → 114,0 giây ở speed 1.12 |
| Code | `build/` ≈ 1.300 dòng (7 tệp) → 10 composition · 195 SFX · 60 cụm phụ đề |
| Render | 117,5 s · `--crf 21` 1 phút 36 giây (có WebGL), 21 MB |
| Âm thanh | bản render −16,8 LUFS → `loudnorm` −16,2 LUFS, đỉnh −1,5 dB |

| Lỗi | Cách tránh |
|---|---|
| Kịch bản "tự viết" vẫn sát lời gốc 10/30 câu (câu mở, SVGO, Rapier, FFmpeg "kích thước, khung hình, âm lượng"…) — Hoàng hỏi "kịch bản viết khác cái gốc đúng ko" | Trước khi đưa Hoàng: đặt từng câu cạnh transcript gốc, câu nào trùng ý **và** chữ thì viết lại. Cách chắc nhất là **đổi góc kể** (ở đây: mỗi repo là một thành viên đoàn làm phim), không chỉ thay từ |
| Repo trong video mẫu không hợp: Motion AI Kit là plugin Cursor (66 sao); `rapier.js` đã archive | `gh api repos/<repo>` từng repo (sao, archived, mô tả) trước khi viết; repo archive → trỏ repo mới |
| Three.js trong HyperFrames | Đặt ở `index.html` gốc: `<div class="clip">` bọc `<canvas>` + `<script type="module">`, vẽ theo `hf-seek` với mốc tuyệt đối; nạp font / addons trong `window.__hf.buildReady`. Canvas đục (không alpha) + `mask-image` mờ mép trên dưới để không lộ viền |
| **`snapshot` thấy 3D đủ, nhưng `render` ra canvas trống** — cả tổ 5 mất hình qua 3 lần render (≈ 15 phút). Nguyên nhân: lúc render, HyperFrames viết lại **mọi chữ `url(...)` kiểu CSS, kể cả trong chuỗi JS** (`new FontFace("…", "url(assets/fonts/…)")` → chèn dấu nháy → vỡ cú pháp → cả `<script type="module">` không chạy). Dấu hiệu duy nhất: dòng `[Browser:PAGEERROR] Failed to execute 'replaceWith' … missing ) after argument list` trong log render | Trong script không viết chữ `url(` nguyên vẹn (ghép `"ur" + "l("`). Sau mỗi lần render: `grep PAGEERROR` trong log, rồi **soi tờ kiểm của chính bản MP4**, không tin ảnh `snapshot`. Three.js và addons tải về `assets/vendor/` (`three@0.181.2/+esm` + `…/postprocessing/<Tên>.js/+esm`, sửa `from"/npm/three@0.181.2/+esm"` → `from"./three.mjs"`), nhập bằng đường dẫn tương đối — không phụ thuộc mạng lúc render |
| `UnrealBloomPass` ngưỡng 0.2, độ mạnh 1.25 → cả khung trắng xoá | Ngưỡng ≈ 0.6, độ mạnh ≤ 0.6, emissive vừa phải; chụp lại đúng giây có bloom |
| Chuỗi chọn `tl.to('.x')` trong cảnh chọn trúng phần tử cùng tên ở cảnh khác | Luôn qua `$` / `$$` của `HFX` |
| Nét SVG đầu tròn hiện chấm trước khi vẽ · vòng tròn hiện từ giây 0 vì `fromTo` có `immediateRender` | `H.draw` ẩn nét tới lúc vẽ; phần tử hiện sau: CSS `opacity:0` + `immediateRender: false` |
| `check` báo chuyển động bằng `left/top/width` (vòng sóng âm) là lỗi | Dùng `scale` / `x` / `y` |
| Giao xong Hoàng hỏi "so sánh với video gốc chưa? cái nào đẹp hơn" — AI chưa so. Khi so: bản mới đẹp hơn từng khung nhưng thua gốc ở 3 giây đầu (số chưa hiện), chữ nhỏ 16–19 px, 3D gói trong dải hẹp, dài hơn 45% | **Trước khi giao:** ghép cặp khung gốc · mới ở cùng đoạn (`ss/so-*.jpg`) và tự chấm. Sửa ở v2: con số chính có mặt từ giây 0 (viền → bừng đặc khi đọc tới), chữ trên HUD ≥ 24 px (lưới 6 × 3), 3D chiếm gần cả khung, thẻ phía trên trong mờ |

## Ảnh chụp trang thật + 3D xếp thành biểu đồ

Lần 5 (29/10/2026, "283 agent — tuyển cả công ty AI", 85,6 giây, `~/Developer/hyperframes-projects/cong-ty-ai-283-agent/`): mẫu là Reel "Cả công ty AI trong 1 repo" (74 s, trang Nghiền AI) về repo `msitarzewski/agency-agents`; Hoàng giao trọn: chụp các trang video nhắc tới, tải logo dùng lại, CTA bình luận "agents". Bộ sinh chép nền từ `opus-18-repo/` (tối điện ảnh + xanh chanh) nhưng 7 cảnh viết mới theo góc **CEO tuyển dụng**. Đọc `BRIEF.md` của project trước khi chép.

| Hạng mục | Số đo lần 5 |
|---|---|
| Thời gian | ≈ 33 phút làm thật (17:26 → 17:59, từ lúc nhận việc tới MP4 trên Drive và mở cho Hoàng), không chờ Hoàng lần nào; thư viện logo giao agent con chạy song song (≈ 3,7 phút) |
| Lời thoại | 24 đoạn · 1.386 ký tự → 82,2 giây ở speed 1.12 (bản đầu 1.580 ký tự ước 103 s → cắt) |
| LucyLab | 2 lượt: thử 212 ký tự (3 cách đọc "agents" + 2 tên) · đủ bài |
| Code | `build/` 1.154 dòng (7 tệp) → 7 cảnh + HUD · 69 SFX · 55 cụm phụ đề · 283 thẻ 3D |
| Render | `--crf 21` 54 giây, 17,8 MB (có WebGL) · `PAGEERROR` 0 |
| Âm thanh | −16,3 LUFS, đỉnh −1,6 dB, nhạc 0.14 — không cần `loudnorm` |
| Kiểm nguồn | video mẫu ghi "230+ agent", "163,6K sao" → thật: 283 agent (đếm tệp có frontmatter `name:` theo `divisions.json`), 165.022 sao, 17 công cụ (`tools.json`) |

| Lỗi / cách làm | Cách tránh |
|---|---|
| Chụp trang bằng Chrome headless: cửa sổ 1280 × 9000 ở `--force-device-scale-factor=2` treo hơn 4 phút | Cao ≤ 3400 px, bọc `perl -e 'alarm shift; exec @ARGV' 60 …`, chạy song song (`&` + `wait`). `--force-dark-mode` → GitHub tự sang nền tối, hợp tông video. Lưu ảnh gốc `assets/img/web/`, ảnh cắt `assets/img/`, ghi URL + ngày vào `BRIEF.md` |
| Chữ "agents" trong CTA | Thử 3 cách trong 1 lượt: `ây giần` / `ê giần` → whisper nuốt "chữ" thành "chưa"; **`ây-giờn-xờ`** (gạch nối) → "chữ A dần sở", rõ nhất. Trên hình hiện chữ "agents" 190 px |
| "Coach" → whisper nghe "Code" (`Cốt` là cách viết của "code") | Đọc bằng tên tiếng Việt ("người huấn luyện kỹ năng hỏi khách"), tên gốc chỉ hiện trên hình |
| Ảnh chụp trang chỉ là ảnh tĩnh nhỏ, chữ khó đọc | Khoanh đúng dòng đang nói (đo toạ độ trên khung snapshot cỡ thật, cắt vùng 560 × 260 để soi) + zoom vào chỗ cần đọc; vòng khoanh nằm **cùng khối zoom** với ảnh |
| So với gốc: phần cài đặt gốc dùng ảnh README thật có khoanh lệnh, bản đầu chỉ dựng terminal | Mỗi cảnh có thể thì **ảnh trang thật trước** (khoanh dòng) → rồi mới tới hình dựng (terminal, thẻ) phủ lên ảnh đã làm mờ |
| 3D phải khớp từng px với nhãn DOM (sơ đồ 18 phòng = 283 vạch, mỗi vạch một thẻ) | Camera dừng đúng `(0, 0, D)` nhìn gốc toạ độ → điểm trên mặt z = 0 đổi sang px tuyến tính: `K = 2·D·tan(fov/2) / 1920`, `x = (px − 540)·K`, `y = (960 − py)·K`. Thẻ bay ra lớn đúng bằng khung ảnh cảnh sau rồi canvas mờ đi 0,3 s → chuyển cảnh liền mạch |
| Canvas Three.js trong suốt | `alpha: true` + `setClearColor(0, 0)`, không bloom → render đúng, nền và phụ đề DOM vẫn thấy; nhớ `preserveDrawingBuffer: true` |
| `tl.set(khối cha, {opacity: 0})` giấu luôn tiêu đề do `H.words` tách chữ (cha ẩn mãi) | Chỉ ẩn phần tử lá; phần tử dùng `fromTo` mặc định đã ẩn từ giây 0 |
| `H.pop(['.a', '.b'])` — mảng chuỗi đi thẳng vào GSAP, chọn trên cả trang | `list()` trong `HFX` đổi từng chuỗi trong mảng qua `$$` (đã sửa trong bộ sinh lần này) |
| Tween `className` không chạy ở GSAP 3 | Tween thẳng `borderColor`, `boxShadow`, `scale` |
| Lời đầu dài 103 s, mẫu 74 s | Ước trước khi tạo giọng: ký tự ÷ 17 + 0,3 s mỗi đoạn; cắt tới ≤ mẫu + 15% rồi mới gọi LucyLab |

**Thư viện logo dùng lại:** `../assets/logos/` (34 SVG, nguồn `simple-icons@16.36.0` + `@lobehub/icons-static-svg@1.101.0` + repo Aider; `README.md` ghi nguồn, ngày, màu thương hiệu từng tệp). Logo một màu: `<img>` + `filter: brightness(0) invert(1)`; dùng `<img>`, không dán SVG thẳng vào HTML (SVG màu có `url(#…)`). OpenAI không còn trong simple-icons. Công cụ chưa có logo → ô chỉ ghi tên, không tự vẽ.

## So sánh 2 công cụ, chỉ lấy kịch bản mẫu

Lần 6 (29/10/2026, "Đọc hộ hay làm hộ? — Agent-Reach vs Browser MCP", 122,4 giây kể cả đoạn kết, `~/Developer/hyperframes-projects/doc-ho-lam-ho/`): mẫu là Reel vẽ tay nền giấy 151 s; Hoàng chê hình mẫu → chỉ lấy nội dung, bộ sinh chép nền từ `mau-build-repo/` bỏ 3D, 8 cảnh viết mới (góc "người đọc hộ / người làm hộ"). Đọc `BRIEF.md` của project trước khi làm video so sánh.

| Hạng mục | Số đo lần 6 |
|---|---|
| Thời gian | ≈ 32 phút làm thật (20:12 → 20:44, từ lúc nhận link tới MP4 trên Drive), không chờ Hoàng lần nào |
| Lời thoại | 26 đoạn · 2.107 ký tự → 118,3 giây ở speed 1.12 (ước trước 131,7 s — công thức ÷ 17 + 0,3 s/đoạn ước dư ≈ 11%) |
| LucyLab | 3 lượt: thử 198 ký tự + thử 175 ký tự (cách viết tên) · đủ bài 2.106 · vá 3 câu 252 |
| Code | `build/` ≈ 1.000 dòng (5 tệp) → 8 cảnh + HUD · 93 SFX · 100 cụm phụ đề |
| Render | `--crf 21` 70 giây, 20,3 MB thân + đoạn kết → 25,3 MB · `PAGEERROR` 0 |
| Âm thanh | −15,4 LUFS sau ghép đoạn kết → `loudnorm` −16,2 LUFS, đỉnh −2,1 dB |
| Kiểm nguồn | video mẫu nói tiện ích Browser MCP "không công khai mã nguồn" → nay đã công khai (`BrowserMCP/mcp` có `apps/extension`, Apache-2.0) |

| Lỗi / cách làm | Cách tránh |
|---|---|
| Giọng đọc chữ **R** theo giọng Bắc thành /z/: "Rét đít" → whisper nghe "ZD" (3/3 câu), "Rích" → "dích" | `Re đít` cho Reddit (whisper nghe đúng 3/3). "Agent-Reach" mọi cách viết (`Ây giần Rít`, `Ê-giần Rịt`, `Ây-giơn-rít`) đều lệch → giữ `Ây-giờn Rích`, nhờ Hoàng nghe bằng tai |
| Sai vài chữ sau khi đã tạo cả bài | Tạo lại **chỉ các câu sai** (một lượt ngắn), ghép vào chỗ nghỉ 0,3 s giữa các khối SRT (cắt từ đầu khối tới đầu khối sau), dời SRT theo; so độ to hai bản (±0,1 LUFS) |
| Ảnh chụp phóng to (`.zm` scale) đè lên thanh địa chỉ của khung trình duyệt | `.brw-h{position:relative;z-index:2}` (đã sửa trong `mau-build-repo/shared.mjs`) |
| Phóng to quanh điểm giữa nút → nút ở sát mép bị cắt | Đặt `transform-origin` ở mép ngoài của vùng cần giữ (nút Star ở 88–98% → origin 99%) |
| Câu cần khoanh dài cả chiều ngang ảnh, phóng to thì cắt hai đầu | `transform-origin: 0 0` + phóng to rồi lia `x` theo thứ tự đọc (phải → trái) |
| Hai cảnh liền nhau cùng nhãn chương → lúc chuyển cảnh chữ nhân đôi thành bóng mờ (`.world` trượt 50 px) | Đặt nhãn chương **ngoài** `.world` ở cả hai cảnh; cảnh sau tự mờ nhãn ở `D.dur − 0,55` |
| Vòng gợn sóng (`fromTo` scale 0,2) hiện sẵn từ giây 0 | CSS `opacity:0` + `immediateRender: false` |
| Con trỏ AI che nhãn trạng thái / tiêu đề thẻ | Đặt con trỏ vào khoảng trống giữa chữ và nhãn, soi lại đúng giây đó |
| Hoàng xin “chèn vài ảnh trám” bằng Pexels, hỏi có khoá chưa | Không cần khoá (`.env` không có `PEXELS_*`): WebSearch `allowed_domains: ["pexels.com"]` lấy id → tải `images.pexels.com/photos/<id>/pexels-photo-<id>.jpeg?…&w=1600` (nền dọc toàn khung: `&h=1920` rồi cắt 1080×1920). Chèn ở chỗ trống hoặc câu trừu tượng (câu mở, ví dụ khách phàn nàn, ẩn dụ "ghế lái"), ghi "ảnh minh hoạ"; render lại thành bản mới, bản cũ đổi tên `-v1` |

## Lồng tiếng một clip có sẵn — đã tách skill riêng

Lần 7 (31/10/2026, *Elon Musk mở công ty vì không xin được việc*): giữ hình video mẫu, đổi logo thành Tony Hoang, giọng + phụ đề Việt. Từ 31/10/2026 dạng này làm bằng **skill `mkt-long-tieng`** (số đo, cách xoá phụ đề in sẵn, đặt câu, hạ tiếng gốc: `mkt-long-tieng/references/kinh-nghiem.md`).

## Infographic cùng nội dung (Codex)

| Lỗi | Cách tránh |
|---|---|
| `codex exec` chạy trong vault: Codex đọc `AGENTS.md`, `Me.md`, `LUAT-10XOS.md` rồi tắt, không vẽ | `scripts/codex-anh.py` chạy Codex trong thư mục trống; prompt tự đủ mọi luật cần |
| `generate.py` của `rocket-infographic` tự gắn logo Rocket AI (luật nhận diện 12/10 đã bỏ logo) | `codex-anh.py` chỉ gắn ảnh mình chọn (ảnh mẫu đã duyệt làm style) |
| Xin 1254×1568 nhưng nhận 1122×1402 | Vẫn đúng tỉ lệ 4:5 và lớn hơn 1080×1350 của Facebook — chấp nhận |
| Dư một người thứ hai trong cảnh · mất dấu ("chinh" thay "chính") · một chữ lạc màu đỏ | Phóng to từng vùng chữ 2× để soi; một lượt **edit** sửa được 3/4 lỗi; chữ lạc màu còn lại → Pillow đổi điểm đỏ thành xám cùng độ sáng trong ô nhỏ quanh chữ, rồi so khác biệt chỉ nằm trong ô đó |

Prompt mẫu đã đạt: `_ASSETS/Attachments/Brand/Rocket AI/Infographic/10 lệnh Claude Code nên biết/Prompt — A.md` (khổ 4:5, 10 thẻ hai bên, bàn phím 10 phím ở giữa, đường cam hội tụ — vì các lệnh là bộ công cụ, không phải chuỗi bước).

## Đăng bài

- **Từ 28/10/2026 đăng bằng `rocketconnector`** (91 tool): `prepare_media_upload` → PUT tệp → `finalize_media_upload` → `schedule_post` (`confirm=false` kiểm → Hoàng chốt → `confirm=true` cùng `requestKey`). Lần đầu: video *Cây hệ sinh thái Claude* — `postType: "reel"` **lỗi** (`errorKind: invalid`, thông báo chỉ là một link `rupload.facebook.com/video-upload/…`; nghi Reels API chỉ nhận 3–90 giây, video 137,5 giây), không có gì lên trang; đăng lại `postType: "video"` → lên lúc 09:45 dạng Reel: https://www.facebook.com/reel/1456910533041036/. Composio cũng đăng dạng video thường (tải từng phần vào video của Trang) nên lần 1 không gặp lỗi này.
- **Luôn dùng `postType: "video"` cho Facebook** — 31/10/2026 `"reel"` lỗi y hệt (`invalid` + link `rupload.facebook.com`) với video chỉ 25,6 giây, nên không phải do quá 90 giây; dry-run (`confirm=false`) **không** bắt lỗi này. Đăng lại cần `requestKey` mới. (YouTube Shorts vẫn là `"reel"`.)
- **Từ 29/10/2026 giới hạn là 200 MB** (mô tả tool `prepare_media_upload`; đã đăng bản 36 MB → https://www.facebook.com/reel/1120039004212938/, lên sau ~1 phút). Trước đó: **giới hạn 25 MB** (`fileTooLarge` > 26 214 400 byte). Bản nén CRF 21 (83 MB) không lọt → lọc hạt giấy `hqdn3d` + nén 2 lượt ~1,3 Mb/s → 23,7 MB, soi cạnh bản 83 MB không thấy khác.
- Danh sách tool trong phiên Claude Code chỉ nạp lúc mở phiên — server thêm tool thì phiên đang chạy không thấy (cần `/mcp`, AI không tự gõ được). → `scripts/rocket-mcp.py` gọi thẳng server: `list` · `schema` · `call` · `upload`.
- Lỗi đã gặp: lệnh `claude mcp get rocketconnector` in header `Authorization` ra màn hình — che bằng `sed` không ăn vì khoá không theo sau "Bearer". **Không chạy lệnh đó**; script đọc khoá thẳng từ `.claude.json`.
- Composio `FACEBOOK_CREATE_VIDEO_POST` vẫn dùng được làm dự phòng (lần 1, video 10 lệnh).
- **Đăng ngay không cần chừa phút** (đọc code Rocket 29/10/2026): `publish_page_post` chỉ nhận chữ + link, không gắn được video, nên video vẫn đi `schedule_post`. Server chỉ từ chối giờ cũ hơn hiện tại **quá 60 giây** (`apps/api/src/modules/social-posts/validate.ts`), không bắt giờ phải ở tương lai; worker quét bài đến giờ **mỗi phút** (`* * * * *`). Luật cũ "đăng ngay = 2 phút sau" (thực tế chừa 3–3,5 phút) làm bài lên chậm 4–5 phút. PR #338 của Rocket (vào `main` 29/10/2026, chờ deploy) thêm `publishNow: true`: server lấy giờ của nó và chạy lượt quét ngay, không chờ phút kế.
- **Chữ khoá tự trả lời khớp theo cả từ** (29/10/2026, video 283 agent → https://www.facebook.com/reel/1815277102929185/, automation `11758446434304000`): `includeKeywords contain ["agent"]` **không** bắt bình luận "agents" (`test_comment_automation` báo *keywords do not match*) → ghi đủ các dạng: `["agents", "agent"]`, rồi thử lại từng dạng trên cả 2 mã bài. Bài hẹn 18:08 lên lúc 18:09:12 (Facebook xử lý ≈ 1 phút).
- **Tự gửi link khi khán giả bình luận một chữ khoá** (29/10/2026, video 18 repo → https://www.facebook.com/reel/1758226325269794/): đợi bài lên rồi `list_page_posts` hai lần — `type: published` cho mã `<pageId>_<postId>`, `type: reels` cho mã reel (= `externalPostId`) — gắn **cả hai** vào `create_comment_automation` (`post.type: postIds`, `includeKeywords` contain, `replyOncePerUserPerPost`), rồi `test_comment_automation` trên từng mã. Tin nhắn riêng ≈ 1.200 ký tự (18 link) gửi được một lần. YouTube cùng ngày dính 429 hết suất chung lúc 16:33 (sau giờ làm mới) — ghi thẳng link vào mô tả YouTube thay cho tự trả lời.

- **Hẹn đăng + tự gửi link khi bài chưa lên** (30/10/2026, video OpenJarvis, bài Rocket `11760123814150144` hẹn 06:00 31/10): `create_comment_automation` với `post: {type: "next", pageIds: ["704841222706761"]}` gắn luật vào **bài kế tiếp fanpage đăng** — tạo được ngay khi hẹn, không phải chờ bài lên; trước đó `list_posts status=scheduled` của fanpage để chắc không có bài nào lên trước. Fanpage có luật `Tất cả bình luận — mời vào nhóm Zalo nhận quà` (`type: all`) trả lời **mọi** bình luận → người bình luận chữ khoá nhận cả hai tin nhắn; `test_comment_automation` chỉ thấy luật `next` sau khi bài lên. YouTube Shorts: dòng “Bình luận …” thay bằng đường dẫn trực tiếp trong `textOverride` (YouTube không tự nhắn riêng).

- **Caption phải ở `baseText`** (01/11/2026, video *5 chỗ đăng app*, bài Rocket `11762730132750336`): gửi caption bằng trường `text` → server bỏ trường lạ, chạy thử không báo gì, bài fanpage lên lúc 19:45 **không có chú thích** (`get_post` → `baseText: ""`; `list_page_posts` không có `message`); YouTube vẫn đủ vì dùng `textOverride` riêng. Bài đã lên: `edit_page_post` chỉ sửa bài có `appPostId` (bài đăng bằng `schedule_post` không có), Composio `FACEBOOK_GET_POST` báo thiếu quyền `pages_read_engagement` → Hoàng tự dán chú thích. Cách tránh: đọc lại `baseText` ngay sau lượt `confirm=true`.

## Nhật ký

- **v1.28 · 04/11/2026** — luật 12: quà hứa trong video (chữ khoá bình luận) → thêm một mục vào `tranvanhoang.com/lib/data/tai-lieu.ts`, trang `tranvanhoang.com/tai-lieu` (neo `#<slug>`). Lần đầu gom 18 quà từ 20 video 29/10–03/11 (2 video TV và 2 video Famiu gộp làm 1) (nguồn: 11 luật bình luận Rocket + mục *Tin nhắn riêng* trong `Kịch bản.md`; 41 repo kiểm `gh api` 04/11 09:2x, đều còn, không lưu trữ). Video hứa "sơ đồ" chưa có ảnh sơ đồ riêng — sơ đồ chỉ sống trong composition, khung cuối video bị thẻ kêu gọi che → trang ghi bản chữ các nhánh. Lệnh Hoàng: “tổng hợp toàn bộ các quà tặng , repos lại ở trang tranvanhoang.com/tai-lieu , lần sau có gì cũng bổ xung vào để đỡ phải gửi nhiều”.
- **v1.27 · 03/11/2026** — video *Toàn bộ Grok Bot — vẽ tay* (Hoàng gửi lại mẫu Kỹ sư 4.0 của video cây 28/10: “dạng mind map và vẽ tay để người dùng xem theo nhịp vẽ ấy” · “chỗ nào cần chèn ảnh thì cứ chèn giao codex tạo ảnh … giống visual thinking hấp dãn, làm đi”): dùng lại lời + giọng video Grok Bot 02/11, dựng lại hình bằng `mau-build-cay` + bút vẽ mọi icon / chữ + 4 ảnh Codex vẽ dần + nhân vật nhỏ — mục mới *Ảnh Codex vẽ dần + nhân vật nhỏ* trong `khung-build-cay.md`. Bài học: khuôn `so` của `mkt-reel-nhan-vat` (khung nhỏ, ô chữ bật ra) **không phải** kiểu vẽ tay — video sơ đồ có lời “vẽ / mind map” thì mặc định dùng `mau-build-cay`. Số đo: 465 chuyển động · 105 tiếng · `check` 0 lỗi sau 1 lượt sửa (lớp dim) · render 75 s, 24,7 MB · + đoạn kết −13,1 → `loudnorm` −16,1 LUFS, đỉnh −5,3 dB, 97,6 s · Codex 4 ảnh song song ≈ 1,5 phút.
- **v1.26 · 01/11/2026** — bước 9c ghi rõ caption ở trường `baseText` + đọc lại sau khi hẹn (dòng *Caption phải ở `baseText`* ở mục *Đăng bài*). AI tự ghi sau lỗi của chính nó khi đăng video *5 chỗ đăng app* (lệnh Hoàng lúc duyệt đăng: “a. Duyệt, hẹn 19:45”).
- **v1.25 · 31/10/2026** — tách dạng *lồng tiếng một clip có sẵn* sang skill mới `mkt-long-tieng` (mục lần 7 ở đây chỉ còn dòng trỏ); luật đăng: Facebook luôn `postType: "video"` — `"reel"` lỗi cả với video 25,6 giây (bài Elon, lượt 1 `failed`, lượt 2 `video` lên https://www.facebook.com/reel/2054444601928867/). Lệnh Hoàng: “tạo 1 skill chuyen cho việc này , dịch và phụ đề, chèn thương hiệu , sau đó đăng lên fanpage tôi đi”.
- **v1.24 · 31/10/2026** — video *Elon Musk mở công ty vì không xin được việc* (dạng mới: lồng tiếng một clip có sẵn, giữ hình mẫu theo lệnh Hoàng — ngoại lệ luật 1 ghi ở `nguon/hook.md` của project): thêm mục *Lồng tiếng một clip có sẵn* (xoá phụ đề in sẵn chỉ lúc hiện, đặt từng câu Việt đúng giây câu gốc, hạ tiếng gốc bằng sidechain). Lệnh Hoàng: “https://www.facebook.com/share/r/1C7G7Vc4RX/?mibextid=wwXIfr tải về đi , tôi muốn làm y hệt vậy chỗ có logo của họ thì đổi thành Tony Hoang và dùng voice tiếng việt, sub tiếng việt. cuối thì có outro”.
- **v1.23 · 30/10/2026** — đưa bài học video *OpenJarvis* (3 bản) từ nhật ký vào luật và khuôn: SKILL.md luật 1 (dùng hình video mẫu: hỏi a / b / c, ưu tiên hình chính thức trong repo, ghi nguồn + ngoại lệ) · bước 2 (một sợi chỉ lợi ích; video công cụ = N việc + câu lệnh mẫu theo **code**, ví dụ hợp người Việt; tự chấm ý nghĩa kịch bản trước khi tạo giọng) · *Viết cho máy đọc* (ước độ dài ÷ 22,8 + 0,3 s/đoạn cho giọng `24oEt…`; 9 cách viết đã nghe đúng) · bước 9 (hẹn giờ fanpage + YouTube một lượt, luật bình luận `post: next`, kiểm luật `type: all`); `khung-build-repo.md` (chụp Chrome song song không kèm `--user-data-dir`; soi vòng khoanh trên snapshot; mục mới *N việc + câu lệnh mẫu + nhân vật*); `mau-build-repo/nhanvat.mjs` (lớp nhân vật Tony Hoang dùng lại) + `build.mjs` gọi `s.html(s.data)`; `mkt-reel-nhan-vat/SKILL.md` trỏ tới khuôn. Lệnh Hoàng: “học đc gì để update lại vào skil”.
- **v1.22 · 30/10/2026** — video *OpenJarvis — trợ lý AI giữ bí mật* (54,9 s kể cả đoạn kết, `~/Developer/hyperframes-projects/openjarvis-giu-bi-mat/`, khuôn `mau-build-repo/` bỏ 3D): ≈ 17 phút làm thật từ “ok tạo video đi” (21:37) tới MP4 trên Drive (21:53); 18 đoạn · 1.029 ký tự → 50,5 s (ước ÷ 17 + 0,3 s/đoạn ra 65,9 s — giọng `24oEt…` nhanh hơn ước ≈ 23%); render `--crf 21` 29,7 s, 10,1 MB, `PAGEERROR` 0; −15,5 LUFS sau ghép đoạn kết. Bài học: (1) Reel Instagram tải được bằng `mkt-tai-video` (6 giây), caption trả `NA`; (2) chụp 6 trang bằng nhiều Chrome headless song song, mỗi cái một `--user-data-dir` → chỉ 1/6 ra ảnh; chạy lần lượt ≈ 11 giây một trang thì đủ; (3) đo vòng khoanh trên ảnh xem trước 1000 px có lưới vẫn lệch một dòng (dòng 88,7% của README) → luôn soi lại trên khung `snapshot` cỡ thật; (4) `build.mjs` của `mau-build-repo/` bỏ qua trường `data` của cảnh (cảnh A báo `Cannot read properties of undefined`) → đã sửa mẫu: `data: { ...(s.data || {}), b, … }`; (5) Kokoro → viết `Cô cô rồ` (`Cô cô ro` → whisper “cô cô do”, `Kô-kô-rô` → “Kokoso”); JARVIS giữ `Gia vít` (`Gia-vịt` → “ra vịt”); (6) kiểm nguồn bắt chỗ video mẫu nói quá: bản tin sáng mẫu gọi Cartesia / OpenAI để đọc thành tiếng, không phải “không qua máy chủ nào” → thành cú lừa của kịch bản. Lệnh Hoàng: “làm 1 video về github này đi, có reference hd trong skill rồi đúng ko, đưa tôi xem script trc” · “có vào git chụp ảnh nữa ko vậy” · “ok tạo video đi”.
- **v1.21 · 30/10/2026** — `source/` trên Drive đủ để render lại và làm bản tiếng Anh: `dong-goi-drive.py` chép thêm mọi tệp bản dựng gọi tới (nhạc, tiếng hiệu ứng, giọng → `.wav.m4a`; clip; ảnh gốc trong `nguon/*.json` → JPEG 92, sửa đường dẫn), lệnh `mo` mở ra máy, `--ban EN`; tệp mới `references/lam-ban-tieng-anh.md`. Bài học: bản source đầu (U-232) thiếu 6–32 tệp mỗi video — kiểm "đủ" bằng cách đối chiếu danh sách tệp `index.html` gọi tới, rồi mở ra máy chạy `check` + `snapshot`, không đoán theo đuôi tệp (U-233). Lệnh Hoàng: “mục tiêu lưu source là để lần sau có thể sửa lại để làm video tiếng anh”.
- **v1.20 · 30/10/2026** — Drive `Hoang Video/` **mỗi video một thư mục** `<ngày>/<chủ đề>/`: mọi bản MP4 + `Kịch bản.md` (mục 1 = công thức hook từ `$P/nguon/hook.md`) + `storyboard/` nếu có + `source/` nhẹ, do script mới `scripts/dong-goi-drive.py` làm (bước 7; dùng chung cho `mkt-reel-nhan-vat`, `mkt-video-dai-ngang`). Biến mới `T="$V/$C"`. Bài học: project có thể chứa thư mục trình duyệt Chrome headless (`nguon/tai/ud-*/Default/Cookies`, `Login Data`) — source không bao giờ chép nguyên, phải qua danh sách loại trừ của script. 16 video cũ đã dời theo (U-232). Lệnh Hoàng: “mỗi video 1 folder, cần kèm thêm script là gì , và đã áp dụng công thucw hook nào, nữa hoặc storyboard nếu có … ko puhs node modules lên , casc file nặng ý”.
- **v1.19 · 29/10/2026** — bỏ luật "đăng ngay = 2 phút sau": SKILL.md bước 9c dùng `publishNow: true` khi schema `schedule_post` có trường này, chưa có thì `scheduledAt` = `date -Iseconds` ngay trước mỗi lượt gọi; mục *Đăng bài* ghi lý do (đọc code Rocket). Lệnh Hoàng: “tjai sao lại chờ mà ko đăng ngay lập túc nhỉ” · “sao ko dùng đăng ngay vậy” · “ok sửa đi sửa cả code”.

- **v1.17 · 29/10/2026** — **giọng mặc định đổi sang `24oEtXGic7NhDjXzmDbDvt`** (`.env` `LUCYLAB_VOICE_ID`, giọng cũ ở `_CU`), đoạn kết v04 cùng giọng. Bài học: `loudnorm` trên clip 3 giây đo sai (ra −14,5 thay vì −16 LUFS) và kéo dài tệp 0,1 giây → clip ngắn dùng `volume=<±dB>` cố định theo số đo `ebur128` + `-shortest`. Whisper ra câu bịa "Hãy subscribe cho kênh…" khi đoạn cắt mất đầu câu / toàn nhạc → cắt rộng ra trước khi kết luận. Lệnh Hoàng: “sửa cả video 3s cuối nữa ấy , dùng sai giọng sửa nó và chỉnh . lại lần sau dùng”.

- **v1.18 · 29/10/2026** — Drive `Hoang Video/` đổi cách xếp: **mỗi ngày một thư mục, tệp đặt theo tên chủ đề** — `Hoang Video/<YYYY-MM-DD>/<chủ đề>.mp4`, bản khác thêm hậu tố `(gốc)` · `(25MB)` · `(v1)`; SKILL.md luật 3 + biến `V` (thư mục ngày) · `C` (chủ đề). 20 tệp cũ đã dời theo (U-210). Lệnh Hoàng: “sửa lại mỗi ngày 1 folder bên trong là các video theo tên topic”.
- **v1.17 · 29/10/2026** — video *Đọc hộ hay làm hộ? — Agent-Reach vs Browser MCP* (`~/Developer/hyperframes-projects/doc-ho-lam-ho/`): thêm mục *So sánh 2 công cụ, chỉ lấy kịch bản mẫu* (số đo lần 6 + 8 lỗi / cách làm); SKILL.md luật 1 thêm: hình mẫu không đẹp → chỉ lấy kịch bản; bản 2 chèn 3 ảnh Pexels tải không cần khoá; `mau-build-repo/shared.mjs` sửa `.brw-h` có `z-index`. Lệnh Hoàng: “tải video này về xem kịch bản rồi tạo 1 video đi” · “xem kịch bản nó thôi, chứu khung hình của video mẫu xấu quá” · “dung them pexel di co pexel api key chua để chèn vài ảnh trám vào”.
- **v1.16 · 29/10/2026** — `codex-anh.py` báo `No module named 'PIL'` (cả 3 bản python3 trên máy đều không có Pillow) → chạy `uv run -q --with pillow python3 $K/scripts/codex-anh.py …` (uv tự cài tạm, không đụng máy); ghi ở đầu script. Hai lượt Codex chạy song song, mỗi lượt một thư mục trống (`--cwd`), ≈ 3 phút cả hai. Việc: vẽ nhân vật hoạt hình Tony Hoang (6 tư thế, nền trắng để tách nền) học phong cách nhân vật của Reel *9 GitHub repos* (Thomas Smith) — chỉ gắn ảnh chân dung đã duyệt làm mẫu mặt, **không** gắn ảnh nhân vật video mẫu (tránh chép mặt người khác).

- **v1.15 · 29/10/2026** — **brand Tony Hoang cho mọi video:** brandkit lưu vào vault `_ASSETS/Attachments/Brand/Tony Hoang/` (tài liệu gốc + 3 ảnh mẫu + token + ảnh chân dung đã duyệt); `references/brand-video.md` (7 dấu nhấn: nhãn `TONY HOANG / AI & GROWTH` · navy + trắng + tím · chỉ Be Vietnam Pro · từ khoá ô tím · phụ đề hộp navy · chuyển động tiết chế · đoạn kết 3 giây); SKILL.md bước 0 *Đọc brandkit* + luật 11 + luật 2 (phong cách chọn trong brand). 4 khung đổi sang brand bằng 4 agent song song (≈ 12–24 phút mỗi agent, mỗi agent 230–314 nghìn token), dựng thử trên bản chép project cũ, `check` 0 lỗi; chỗ còn lệch ghi cuối `brand-video.md`. Bài học: hộp phụ đề trong x 90–900 chỉ ≈ 30 ký tự một dòng → chia cụm ngắn. Lệnh Hoàng: “ok update toàn bôk brand của tôi đi , và skill tạo video dể nó đọc brandkit của tôi cho lần sau trc khi tạo video , để mỗi video tạo ra để có dấu nhấn của tôi khán giả nhận ra”.
- **v1.14 · 29/10/2026** — bước 1 SKILL.md thêm cách **tự tải video mẫu từ link** bằng `yt-dlp -S "vcodec:h264,res,acodec:m4a" -f "bv*+ba/b" --merge-output-format mp4` (Reel FB `1093079783613314` → bản `hd` 720p H.264, 74 s, ≈ 3 giây) + lấy caption gốc bằng `--skip-download --print "%(description)s"` (1,6 giây). Lệnh Hoàng: “lưu lại cách tải video chưa ở fb ấy,”.
- **v1.13 · 29/10/2026** — đoạn kết 3 giây làm lại theo **Tony Hoang Brand Design System v1.0** (Hoàng gửi `~/Downloads/Tony_Hoang_Brand_Design_System.md` + 3 ảnh mẫu): bỏ xanh chanh, phát sáng, hạt nổ, lưới sàn, font mono; navy → tím đậm, vòng avatar tím phẳng, nút tím bo 16 px → bấm thành nút trắng chữ navy, từ khoá trong ô tím (như ảnh "tuyển thêm người"), chữ hiện 250 ms trượt 16–24 px, mọi chữ trong x 90–900 / y 220–1500, chuông vẽ nét thay emoji vàng; tên tệp theo quy tắc brandkit `TH_Reel_Outro-Theo-Doi_9x16_v03_20261029.mp4` (bản cũ đổi tên v01, v02). Lệnh Hoàng: “đây là brandkit của tôi, update lại cái 3s kia đi”.
- **v1.12 · 29/10/2026** — (1) khung thứ 4 *review 1 repo GitHub* (`references/mau-build-repo/` + `khung-build-repo.md`, dòng mới trong bảng SKILL.md); (2) **luật 10: mọi video kết bằng đoạn kết 3 giây** — avatar fanpage + nút Theo dõi + giọng “Theo dõi Tony Hoàng để nhận tin AI mới nhất nhé!” (whisper nghe đúng nguyên văn), tệp `Hoang Video/00 Dùng chung/outro-tony-hoang-3s.mp4` (517 KB, −16,1 LUFS sau khi hạ 3 dB), project `~/Developer/hyperframes-projects/outro-tony-hoang/`, ghép bằng `scripts/ghep-outro.sh` (hoà 0,3 s, ≈ 10 giây cho video 85 s); bước 7 render vào `$NHAP/<tên>-chinh.mp4` rồi ghép ra `$V`. Avatar = ảnh đại diện fanpage tải từ `graph.facebook.com/<page_id>/picture?width=720&height=720` (công khai, không cần khoá), lưu `assets/outro/tony-hoang-avatar.jpg`. Lệnh Hoàng: “tạo thêm dạng này vào skill đi , và luôn nhớ có avatar Tony Hoang ở cuối video và hiệu ứng kêu gọi đăng ký follow để nhận tin tức AI mới nhất. 3s . lưu nó lại lần sau chỉ việc ghép”.
- **v1.11 · 29/10/2026** — video *283 agent — tuyển cả công ty AI* (`~/Developer/hyperframes-projects/cong-ty-ai-283-agent/`): thêm mục *Ảnh chụp trang thật + 3D xếp thành biểu đồ* (số đo lần 5 + 10 lỗi / cách làm) và **thư viện logo** `assets/logos/` (34 SVG + README nguồn). Lệnh Hoàng: “tải về rồi giao 1 claude code cli mới tạo lại video đó đi , vào các trang web của video đó nhắc đến mà chụp hình để đưa vào video , tự tải các logo ứng dụng lớn về để sau sử dụng ví dụ cursor , chatgpt hay claude có nhắc đến . CTA comments "agents" mình gửi bạn nhé”.
- **v1.10 · 29/10/2026** — video *18 repo — đoàn phim của Opus 5.5* (`~/Developer/hyperframes-projects/opus-18-repo/`): thêm mục *Danh sách repo, tối điện ảnh, có 3D thật* (số đo + 8 lỗi), trong đó lỗi nặng nhất: renderer viết lại chữ `url(...)` trong script → Three.js không chạy khi render dù `snapshot` vẫn đúng. Lệnh Hoàng: “xem video nay viet lai kich ban , dung 18 repo thoi. comments "repo" minh gui ban nhe. hãy dùng motion opus 5.5 làm xịn hơn chuyen nghiệp hưn video gốc.” · “kịch bvar viết khác cái gốc đúng ko” · “ok tạo video đi”.
- **v1.9 · 29/10/2026** — video chỉ lưu ở Drive: bản nặng để nguyên trong thư mục Drive (không lập `luu-tru/`), không để MP4 nào trên máy; dọn bản render cũ còn sót trong `~/Developer/hyperframes-projects/` lên Drive (`2026-10-27 10 lệnh Claude Code/` 180,6 MB · `2026-10-02 Tầm nhìn 2035 manifest/` 3 tệp, 1,04 GB), bản thử `thu-nhe.mp4` vào Thùng rác. Lệnh Hoàng: “chỉ lưu ở drive thôi.”
- **v1.8 · 29/10/2026** — thêm khung thứ 3 *tin tức có số liệu* (`references/mau-build-tin/` + `khung-build-tin.md`, mục *Video tin tức có số liệu* ở trên): dùng chung skill, không tách (Q-110). Lệnh Hoàng: “đây có phải 1 dạng video mới ko? nên tách skill hay dùng chung skill …” → “ok vậy làm đi ,”.
- **v1.7 · 29/10/2026** — mặc định render **một bản nhẹ** `render --crf 21` thẳng vào Drive (128,6 s → 26,5 MB, 58,5 giây, −15,6 LUFS; soi chữ ở cỡ thật không khác bản delivery + nén CRF 21), bỏ `-goc` 180 MB và bước nén riêng; bản `-q delivery` chỉ khi Hoàng xin. Rocket nhận ≤ 200 MB → bỏ bản `-25mb`. Lệnh Hoàng: “mặc định render bản nhẹ thôi, khi nào đc yêu cầu bản chất luwojng cao thì mới cần , update vào skil;l” · “nhớ lưu video vào folder ở google drive , ghi luôn ở skill ấy”.
- **v1.6 · 29/10/2026** — video tin tức *Gemini 4 Carbon* (129 giây, `~/Developer/hyperframes-projects/gemini-4-carbon/`): khung danh sách chép từ `mau-build/` nhưng bỏ terminal và rail, thay bằng ảnh blog Google + Pexels + biểu đồ tự vẽ; **mọi cảnh lấy mốc từ SRT** (`build.mjs` đưa `D.b[k] = [đầu, cuối]` của từng khối vào cảnh) nên đổi giọng không phải sửa số tay; `.world` hạ 120 px để phần dưới khung không trống. Kiểm nguồn bắt 2 lỗi của video mẫu ("16/18" → 15/17, "$420" → $4/$20). Lệnh Hoàng: “ok tạo đi dùng các hình ảnh ở websitr đi kèm , dùng thêm pexel nếu cần , và motion graphic” · “đưa tôi xem script trước rồi mới tạo” · “ko cần xem file mp4 tôi đưau đâu”. Pexels không có khoá: tải ảnh bằng `images.pexels.com/photos/<id>/pexels-photo-<id>.jpeg` (trang tìm kiếm trả 403), lấy id từ WebSearch.
- **v1.0 · 28/10/2026** — tạo từ lần chạy "10 lệnh Claude Code" theo lệnh Hoàng: “lưu lại skill hay hướng dẫn tạo voice, và kinh nghiệm dùng với opus 5.5 tạo video đi, để tôi tạo các video mới”.
- **v1.5 · 29/10/2026** — video xong lưu vào Google Drive `Hoang Video/<ngày> <chủ đề>/` (bản gốc + bản nén + bản 25 MB), không để Desktop; thêm cách đăng YouTube qua Composio và lỗi 429 hết suất chung. Lệnh Hoàng: “dang len youtube tony hoang nua” · “move vao folder google drive de no luu tru” · “luu vao folder Hoang Video chia theo ngay , va chu de la dc”. Bài học: hai bản nén trên Desktop đã nằm trong Thùng rác trước khi chuyển, Finder không cho AI lấy ra (lỗi quyền -5000) → nén lại từ bản gốc; nén lại phải có `loudnorm`, không thì ra −15,1 LUFS thay vì −16,1.
- **v1.4 · 28/10/2026** — đăng bằng `rocketconnector` (tool tải video mới, giới hạn 25 MB) + script `rocket-mcp.py`; Composio thành dự phòng. Lệnh Hoàng: “dùng rocketconnector mcp có tool mứoi rồi dó để đăng video lên fnpage tony hoang đi” · “reload về hoạc goi cli mới mà thủ”.
- **v1.3 · 28/10/2026** — lưu khung *bản đồ cây* (`mau-build-cay/` + `khung-build-cay.md`) và script `tai-san.sh`; số đo lần 2. Lệnh Hoàng: “lưu lại template hay các phần tái sử dụng đc vào skill và references để lầ sau tạo dạng như này cho nhanh”.
- **v1.2 · 28/10/2026** — bỏ Gemini khỏi bước nghe lại; thêm luật 9 trong SKILL.md. Lệnh Hoàng: “xoá đi , ko đc dùng api key quá tốn tiền”.
- **v1.1 · 28/10/2026** — lần chạy "Cây hệ sinh thái Claude": 3 lỗi giọng (tên tiếng Anh, whisper bỏ sót câu, hết credit → ghép) + khung bản đồ cây. Cách viết theo âm do Hoàng gợi ý: “có thể đổi sang tiếng việt để nó phát âm đúng ví dụ câu guốc , hai cu , dờ rai”.
