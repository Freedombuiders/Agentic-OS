# Kinh nghiệm — đọc trước mỗi lần làm

> **Nhật ký gốc của tác giả (Tony Hoang)** — giữ để biết lỗi nào đã gặp, số đo thật bao nhiêu. Trong gói này: project ví dụ ở `references/vi-du/<tên>/`; `codex-anh.py` = `scripts/ve-anh.py`; `ve-mieng.sh` = `scripts/ve-hang-loat.sh`; `reel-motion-video`, `mkt-video-dai-ngang` là skill anh em của tác giả, **không** kèm trong gói; thư mục video trên Drive của tác giả = `<THƯ MỤC VIDEO>` của bạn.

Gặp lỗi mới → thêm một dòng vào bảng đúng chỗ + một dòng *Nhật ký*.

## Số đo lần đầu — "9 repo GitHub thay phần mềm trả phí" (29/10/2026)

| Hạng mục | Số đo |
|---|---|
| Video mẫu | Thomas Smith, 51,1 giây, 720 × 1280, 9 mục, mỗi mục 4,1–6,3 giây |
| Lời | 22 đoạn · 1.013 ký tự → 51,1 giây (giọng giọng trong `.env`, speed 1.12) |
| Bộ nhân vật | 2 tờ Codex + 15 + 24 + 9 + 12 lượt sửa miệng / mắt (≈ 40–60 giây/lượt, 5–6 lượt song song → 15 lượt ≈ 2,5 phút) |
| Rhubarb | 51 giây giọng → 370 mốc, chạy ≈ 2–5 giây |
| Code | khuôn `dung.py` ≈ 430 dòng → 1 trang HTML, 11 cảnh, 9 SFX nhóm |
| Render | `--crf 21` ≈ 41 giây, 15 MB · `PAGEERROR` 0 · ghép đoạn kết + `loudnorm` → −16,1 LUFS |
| Vòng sửa | 3 bản: v1 (khung nhỏ) → v2 (8 điểm so với gốc) → v3 (lấp phần dưới) |
| Thời gian | từ lệnh "áp dụng với video lúc đầu" tới bản đầu ≈ 21 phút làm thật; v2 + v3 ≈ 30 phút |

## Số đo lần 2 — "7 skill chống AI slop khi làm web" (29/10/2026, kiểu `cong-cu`)

| Hạng mục | Số đo |
|---|---|
| Video mẫu | Thomas Smith, 50,3 giây, 720 × 1280, 7 mục, mỗi mục ≈ 5,2–7,0 giây; không có phần mềm cũ, không có dấu CANCELLED |
| Kiểm nguồn | 7/7 có repo GitHub; 1 tên lệch so với video mẫu (designlang = repo `design-extract`); 2 mục không phải giấy phép nguồn mở → "MÃ CÔNG KHAI" (React Bits: MIT + Commons Clause · Transitions.dev: giấy phép riêng, có bản Pro) |
| LucyLab | 3 lượt: thử tên 356 ký tự + thử tên 245 + đủ bài 969 → 49,9 giây (18 đoạn) |
| Rhubarb | 340 mốc |
| Render | `--crf 21` 57,8 giây, 15,0 MB · `PAGEERROR` 0 · + đoạn kết → −13,9 LUFS → `loudnorm` −16,2 LUFS, 54,0 giây, 13,3 MB |
| Thời gian | 22:04 → 22:30 ≈ 26 phút làm thật tới MP4 trên Drive (gồm thêm kiểu `cong-cu` vào khuôn), không chờ tác giả |

## Số đo lần 3 — "Artemis — Claude Code dùng điện thoại thật" (29–30/10/2026, kiểu `thiet-bi`)

| Hạng mục | Số đo |
|---|---|
| Video mẫu | link mang caption Artemis nhưng Facebook phát video khác (caption lệch) → không có mẫu đúng chủ đề; học khung từ Reel "TV 3 bước" cùng kênh, 33,4 giây |
| Kiểm nguồn | 1 repo `google/artemis` lúc 23:26: 15.625 sao, Apache-2.0, `Copyright 2026 Google LLC`, có MCP server; 99,1 % AndroidWorld là số repo tự công bố; cần khoá API mô hình (mặc định Gemini) |
| LucyLab | 4 lượt: thử tên 9 đoạn + thử "Android" 5 đoạn + đủ bài ×2 → 31,15 giây, 12 đoạn, 618 ký tự |
| Nhân vật | Codex 1 tờ 6 tư thế + 20 lượt miệng / mắt (7 song song, ≈ 3 phút) → 4 tư thế mới |
| Ảnh máy trông thật | Codex 2 ảnh song song (điện thoại + laptop, màn xanh) ≈ 1 phút |
| Rhubarb | 227 mốc |
| Render | `--crf 21` 18–42 giây, 6,5 MB · `PAGEERROR` 0 · + đoạn kết → −14,0 LUFS → `loudnorm` −16,1 LUFS, đỉnh −3,5 dB, 35,2 giây, 6,1 MB |
| Thời gian | 23:25 → 00:06 ≈ 41 phút làm thật tới MP4 trên Drive (gồm kiểu `thiet-bi` + 4 tư thế mới + ảnh máy trông thật), không chờ tác giả |

## Số đo lần 4 — "Claude Code dọn TV trong một buổi chiều" (29–30/10/2026, kiểu `ke-chuyen`)

| Hạng mục | Số đo |
|---|---|
| Video mẫu | Thomas Smith, 46,1 giây, 720 × 1280, 15 câu, **kể chuyện** một người thật (trước / sau → cách làm → vì sao an toàn → bình luận "TV"); link `reel/1779089293352565` mang caption "TV 3 bước" nhưng Facebook phát video kể chuyện |
| Kiểm nguồn | bài X gốc (@0900mihir, 18/10/2026) qua `api.fxtwitter.com` + repo `mihirgupta0900/tv-home` (664 sao lúc 23:28; README · `PROMPT.md` · `LICENSE` mã MIT) + 2 tài liệu Google (developer.android.com, developers.google.com/cast): 25 app · 192 → 83 MB · "one afternoon" · "disabled, never uninstalled" · sao lưu + tệp khôi phục — **đủ nguồn chính chủ, không có số nào phải bỏ** |
| LucyLab | 3 lượt: thử tên 351 ký tự (11 đoạn) · đủ bài 940 ký tự → 45,6 giây (17 đoạn) · vá 1 câu 86 ký tự (+0,084 s) |
| Rhubarb | 346 mốc |
| Ảnh | 1 trang GitHub chụp Chrome headless (cắt 3 ảnh: trang + 2 dòng bằng chứng) · ảnh thật trước / sau từ README · 2 ảnh minh hoạ màn TV Codex vẽ song song ≈ 1 phút (sau khi sửa lỗi `--image ""`) |
| Code | kiểu `ke-chuyen` ≈ +420 dòng (khuôn 1.463 dòng sau khi gộp cùng `thiet-bi`) → 1 trang HTML, 8 khung, 14 việc, 48 SFX |
| Render | `--crf 21` 26–51 giây, 9,4–10,4 MB · `PAGEERROR` 0 · + đoạn kết → −13,8 LUFS → `loudnorm` −16,1 LUFS, đỉnh −3,9 dB, 49,8 giây, 9,3 MB |
| Thời gian | 23:26 → 23:59 ≈ 33 phút tới bản 1 (màn TV vẽ HTML) trên Drive; + 9 phút bản 2 (màn TV ảnh Codex theo lệnh bổ sung 23:31) — không chờ tác giả |

## Số đo lần 5 — "Dọn màn hình TV Android bằng Claude Code — 3 bước" (29–30/10/2026, kiểu `buoc`)

| Hạng mục | Số đo |
|---|---|
| Video mẫu | Thomas Smith, 33,4 giây (bản 1, dùng so cạnh) / 32,5 giây (bản 2), 720 × 1280 — một TV to đổi màn hình theo 3 bước, 3 chip bước, tem, laptop |
| Kiểm nguồn | agent con ≈ 4 phút: `mihirgupta0900/tv-home` (README + `PROMPT.md` + `tools/restore.sh` đủ 4 điểm) · developer.android.com (Build 7 lần) · developers.google.com/cast ("Android TV OS build") |
| LucyLab | 3 lượt: thử tên 328 + ≈ 150 ký tự · đủ bài 753 ký tự → 38,65 giây (12 đoạn) |
| Tư thế mới | 1 tờ Codex 6 tư thế ≈ 3 phút + 15 lượt miệng / mắt cho 3 tư thế 4 phút 21 giây (6 song song) |
| Màn TV Codex | 2 ảnh song song ≈ 4 phút (sau một lượt hỏng vì không gắn ảnh) |
| Render | `--crf 21` ≈ 48 giây, 8,3 MB · `PAGEERROR` 0 · + đoạn kết → −14,1 LUFS → `loudnorm` −15,8 LUFS, đỉnh −3,3 dB, 42,7 giây, 7,3 MB |
| Thời gian | 23:25 → 00:08 ≈ 43 phút tới bản 1 trên Drive (gồm thêm kiểu `buoc` vào khuôn + 3 tư thế + màn TV Codex); bản 2 (sửa dòng lệnh mất `<…>`) 00:14; gộp khuôn với 2 phiên song song + tài liệu tới ≈ 00:30 — không chờ tác giả |

## Số đo lần 6 — "Hệ sinh thái OpenAI — ChatGPT chỉ là cái ngọn" (30/10/2026, kiểu `ke-chuyen` + khung `so`)

| Hạng mục | Số đo |
|---|---|
| Video mẫu | Kỹ sư 4.0, 150,9 giây, 720 × 1280, sơ đồ vẽ tay 10 nhánh (ChatGPT · Work · Codex · Model · Tools · MCP · Skills · Agent · Multi-Agent · Platform), giấy nhớ 6 bậc cuối, không nhân vật; caption khớp video |
| Kiểm nguồn | openai.com và help.openai.com trả 403 (WebFetch, defuddle) → đọc diễn đàn community.openai.com (bài ra mắt ChatGPT Work 9/7/2026) + learn.chatgpt.com/docs/whats-new + developers.openai.com (tools, skills) + openai.github.io/openai-agents-python — 10/10 nhánh có thật; thêm 1 dữ kiện mới: Chat · Work · Codex chung app máy tính từ 7/2026 |
| Lời | 50 đoạn (48 câu chuyện + 2 kêu gọi), 2.874 ký tự hiện — dài bằng mẫu; hook Kallaway 3 bước, vòng "bậc mấy?" treo tới cuối |
| LucyLab | 2 lượt: đủ bài → 154,88 giây · vá 2 câu 151 ký tự ("Gu gồ Đrai", "Ghít") ghép vào chỗ cũ → 155,27 giây |
| Rhubarb | 1.107 mốc |
| Code | khung `so` ≈ 350 dòng (khuôn 1.789 → 2.141 dòng); video: 100 phần tử sơ đồ, 159 tiếng động |
| Render | `--crf 21` 1 phút 17,5 giây, 25,5 MB · `check` 0 lỗi · + đoạn kết −14,7 LUFS → `loudnorm` −15,9 LUFS, đỉnh −2,6 dB, 159,3 giây, 22,0 MB |
| Kiểm khuôn | 7 skill · 9 repo · Artemis · kể chuyện · TV 3 bước dựng bằng khuôn cũ và khuôn mới ra giống từng byte; project này dựng lại giống từng byte bản đã render |
| Thời gian | ≈ 26 phút làm thật từ "ok lam mp4 đi" tới MP4 trên Drive (gồm khung `so` mới), không tính lúc chờ tác giả chọn kiểu hình |

## Lỗi đã gặp

| Lỗi | Cách tránh |
|---|---|
| Miệng v1 to quá (há rộng thấy lưỡi, chu môi) | prompt "composed businessman, normal width" (`prompts/mieng/`) |
| Vệt da sáng hình chữ nhật quanh miệng | mặt nạ theo vùng đổi + chỉnh màu da theo dải mép (`khop.py`) |
| Tư thế ăn mừng: nhận nhầm nắm tay là mặt | chọn cụm da gần giữa hình nhất |
| Đổi tư thế nhân vật nhảy ngang | đặt mọi tư thế theo tâm miệng (`_neo`) cùng một x; cỡ = hằng số / hệ số cắt (`cat.json`) |
| Tem MIỄN PHÍ đè nhãn MÃ NGUỒN MỞ · nhãn sao đè tem · dấu ? đè phụ đề · sao trang trí rơi lên nhãn | `npx hyperframes check` bắt được chồng chữ (layout error) — đọc `selector` + `containerSelector`; toạ độ trang trí tính trong khung 1080 × 1920 |
| Khung trình duyệt nhỏ, phần dưới trống | khung 744 px tới y 1640, nhân vật đè góc (tác giả chỉ ra) |
| Phụ đề "giật mình ." tách dấu chấm | khuôn dính dấu câu vào từ trước (kể cả sau ô tím) |
| Whisper bỏ sót 25 giây giữa bài khi nghe lại | cắt riêng đoạn nghi ngờ rồi cho whisper nghe lại |
| Whisper ra câu bịa "Hãy subscribe cho kênh…" | đoạn cắt mất đầu câu / toàn nhạc → cắt rộng hơn |
| `codex-anh.py`: `No module named 'PIL'` | chạy qua `uv run -q --with pillow python3 …` |
| Vòng lặp `for x in "a b"; do set -- $x` không tách chữ | shell của Claude Code là zsh → bọc trong `bash <<'EOS' … EOS` |
| Chrome headless chụp OpenProject quá giờ | `--virtual-time-budget=15000`, chụp riêng từng trang |
| Ảnh README của Cal.diy chỉ là logo; OpenWhispr bị khung cookie che | lấy ảnh thứ hai (GIF → khung đầu) · cắt phần trên |
| `loudnorm` trên clip 3 giây ra sai | clip ngắn: `volume=<dB>` cố định theo số đo `ebur128` |
| Khuôn cứng `k < 8` (chỉ đúng N = 9) → N khác thì mục cuối không biết lúc nào tắt | khuôn sinh `k < {N - 1}` (đã sửa) |
| Khuôn chỉ có dạng "A thay B" — video "N công cụ cho một việc" không có phần mềm cũ | `KIEU = "cong-cu"` (bảng ở `khung-danh-sach.md`); kiểu cũ dựng lại ra giống từng byte |
| Dấu "?" của nét `hoi` lòi ra mép phải (x 1072) khi đi với tư thế nhún vai — có cả trong bản 9 repo đã giao | kẹp x ≤ 1000 (`check` báo `canvas_overflow` / `text_box_overflow` mức info — vẫn đọc) |
| Chữ khoá dài "SKILLS" ở 190 px tràn quá x 900, đè dòng "mình gửi bạn đủ" | khuôn tự co: `min(190, 640 / (0,65 × số ký tự))` → 164 px |
| Chữ nguồn ảnh "Ảnh chụp github.com · …" bị nhân vật che (`check` báo `text_occluded`) | kiểu `cong-cu` đặt góc trái dưới khung |
| Cảnh kêu gọi 7 logo: ô thứ 7 nằm lẻ bên trái | hàng cuối thiếu ô tự căn giữa |
| README designlang có ảnh chế nhân vật Elmo (nhân vật có bản quyền) | không dùng; lấy ảnh khác trong README (ảnh "specimen" có bảng màu bóc ra) — soi mọi ảnh README trước khi đưa vào video |
| designlang.app chặn Chrome chạy ngầm ("This page couldn't load" — 3 cách đều hỏng) | dùng ảnh README; ghi rõ trong BRIEF |
| gsap.com chụp ra chữ đang chạy hiệu ứng ("Aai * 1") | Chrome `--force-prefers-reduced-motion` → trang đứng yên, chữ đủ |
| LucyLab đọc chữ R đầu từ thành Z: "Ri ác bít", "Ri ẹc", "Rì ách", "Rê-ác" đều ra "Z-acbit" | giữ "Ri ác bít", nhờ tác giả nghe bằng tai (giống lỗi "Agent-Reach" bên `reel-motion-video`) |
| GSAP: "Gi sáp" → whisper nghe "Sub", "Di sáp" → "Z-sap" · Playwright: chữ P đầu bị nghe thành B ("Blazine") | "Gờ sáp" (whisper nghe "Gsap") · "Pờ lây rai" (tốt nhất trong 4 cách, vẫn cần nghe tai) |
| zsh: `drawtext=fontfile=$F:textfile=…` → `$F:t` là bộ sửa của zsh (lấy tên tệp) nên mất đường dẫn | viết `${F}` khi biến đứng trước dấu `:` |
| zsh: `echo =====` báo "not found" (zsh hiểu `=lệnh`) | `echo '====='` |
| `npx hyperframes check --json` in dòng tiến trình `[hyperframes] check: …` trước JSON | `… 2>/dev/null \| grep -v '^\[hyperframes\]'` rồi mới `json.load` |
| Video không phải "danh sách N mục" (một công cụ trên một thiết bị) | `KIEU = "thiet-bi"` (bảng ở `khung-danh-sach.md`); dựng lại 9 repo + 7 skill bằng khuôn mới: 7 skill giống từng byte, 9 repo chỉ khác dòng `net7` đã biết |
| `khop.py` nhận nhầm bàn tay chỉ là mặt (tư thế cầm điện thoại) → "không thấy vùng đổi" ở mọi miệng | chọn cụm da nhiều "lỗ" nhất (mắt, miệng) — đã sửa trong `khop.py`; cách cũ cũng nhầm ở `xuc-dong` |
| LucyLab: "rì pô" bị nghe "Zipo" (R đầu từ) · "An đờ roi" / "An đơ roi" bị nghe "Underjoy" | tránh chữ "rì pô" ("theo số liệu tự công bố", "link Gít háp") · "Ăn đroi" (whisper nghe "Android") · tên dài khó (AndroidWorld) → không đọc tên, nói "bộ bài thử của Gu gồ", chữ hiện trên hình |
| Xem ảnh README bằng Read bị thu nhỏ (2640 px hiện 2000 px) → cắt theo toạ độ đã thu nhỏ, mất cột số 99,1 % | đo kích thước thật bằng `sips -g pixelWidth` trước khi tính toạ độ cắt; toạ độ đọc từ ảnh xem nhân hệ số ghi trên ảnh |
| `.ben .khung { position:relative }` chung cho mọi thẻ → thẻ web (khung tuyệt đối dưới thanh địa chỉ) cao 0, ảnh trang GitHub trống | chỉ đặt `position:relative` cho thẻ ảnh / thẻ rộng |
| Hai lớp màn nối nhau bằng mờ ra rồi mờ vào → chớp trắng 0,2 giây giữa hai màn | lớp mới hiện đè lên (DOM sau), lớp cũ tắt sau 0,1 giây (`lop()` trong khuôn) |
| Màn trong trượt đè màn danh sách / thẻ phủ ngang đè chữ trên màn → `check` báo `content_overlap` (lỗi) | đổi màn bằng cắt thẳng; thẻ rộng hiện thì điện thoại thu 0,56 về góc trái dưới, chỗ trống hiện số to |
| Helper JS tên `go` trùng `const go` của cảnh kêu gọi → `invalid_inline_script_syntax` | đặt tên riêng (`goChu`) |
| `codex-anh.py` không gắn ảnh nào → Codex báo "a value is required for '--image'" (script báo "Codex không mở được phiên": `launch()` truyền `--image ""`) | **đã sửa 30/10/2026** — `rocket-infographic/scripts/generate.py` `launch()` chỉ thêm `--image` khi có ảnh, nay không gắn ảnh cũng chạy; ảnh thiết bị: gắn khung bố cục tự vẽ (chữ nhật đúng tỉ lệ + ô xanh), không gắn khung hình video mẫu |
| Chạy Codex nền bằng `( … &)` trong một lệnh Bash → tiến trình bị tắt khi lệnh xong, log trống | `cmd1 & cmd2 & wait` trong chế độ chạy nền của công cụ (`run_in_background`) |
| GIF / ảnh README có nội dung bản quyền của người khác (YouTube Coldplay, ảnh quảng cáo có người thật, ảnh trẻ em) | chỉ cắt đoạn / vùng sạch (Google Maps của chính Google, nhật ký chữ); ghi đoạn bỏ vào BRIEF |
| Màn thiết bị vẽ HTML phẳng trông giả so với mẫu (TV trông như thật) — tác giả 29/10 23:31: “nếu cần giao codex tạo ảnh minh hoạt đặt vào” | Codex vẽ thân máy trông thật, màn xanh `#00FF00` → `scripts/cat-thiet-bi.py` khoét màn + JSON ô màn → khuôn đặt màn HTML vào (chữ trên màn vẫn đúng, không để Codex viết chữ) |
| Video mẫu **kể chuyện** (một người thật, trước / sau, cách làm, vì sao an toàn) — không có danh sách N mục, khuôn `4 + 2N` không dùng được | `KIEU = "ke-chuyen"` (`CHUYEN` · `CANH` · `viec`, bảng ở `khung-danh-sach.md`); `assert` đổi thành `len(HIEN_MO) + len(HIEN_CTA) + 2N` — hai kiểu cũ dựng lại vẫn giống từng byte |
| "rì pô" → LucyLab đọc "Zipo" (lại lỗi R đầu từ) | tránh R đầu từ khi có thể ("bộ mã của anh"); tạo lại **chỉ câu đó** (1 lượt 86 ký tự), ghép vào chỗ nghỉ 0,3 s giữa 2 khối SRT bằng `wave` + dời SRT các câu sau, whisper nghe lại đoạn ghép |
| X (Twitter) chặn Chrome chạy ngầm — không ra ảnh bài đăng | đọc bài qua `https://api.fxtwitter.com/<tên>/status/<mã>` (chữ nguyên văn, giờ đăng, ảnh gốc `?name=orig`); thẻ trích dựng bằng HTML theo brand, ghi "Trích nguyên văn bài đăng trên X" |
| `gh api users/<tên trên X>` 404 — tên GitHub khác tên X | tìm qua trang web trong tiểu sử X (`mihirg.com`) → thử các tên gần đúng (`mihirgupta0900`) → `repos?sort=pushed` |
| Số trong video mẫu / caption chỉ là lời kể lại | kiểm tận gốc: bài X gốc + README + `PROMPT.md`; câu "an toàn" phải có **ảnh bằng chứng cắt từ README**, khoanh đúng câu ("packages are disabled, never uninstalled") |
| `fromTo` trong vòng lặp (bong bóng đếm 1→7, nháy hàng menu) để `immediateRender` mặc định → bong bóng hiện sẵn từ câu trước, hàng menu sai màu | `tl.set(…, {opacity: 1}, t)` đúng lúc bấm + `fromTo(…, {immediateRender: false})` |
| Ghép chuỗi chọn `.hl:nth-of-type(n)` khi mỗi dòng chữ to là một `div` riêng → chọn trùng hai khối tím | lặp phần tử: `$$(t + " .hl").forEach(e => e.querySelector("i") …)` |
| Tư thế hợp cảnh (cầm điều khiển TV) phiên song song đang vẽ cùng lúc | không vẽ trùng: chép tệp tư thế của phiên kia vào project mình + gộp `cat.json`, `vung.json`; phiên vẽ tự đưa vào brandkit |
| `/tmp/x` là thư mục có sẵn của máy — ghi đè kết quả `check` vào đó hỏng | mọi tệp tạm vào scratchpad của phiên |
| Video mẫu là "N bước trên một thiết bị", không phải danh sách | `KIEU = "buoc"` (mục *Kiểu buoc* ở `khung-danh-sach.md`): TV to giữa, hàng chip bước, câu chốt an toàn `CHOT` trước CTA |
| Hàng chip bước dựng ra nằm dọc ở mép trên khung | quên thẻ bọc `<div class="chips">` (flex) — soi khung đầu tiên của mọi phần tử mới |
| Lớp chữ đè tên `.tt` không hiện | `.tt` là lớp tư thế nhân vật (`opacity:0`) — đặt tên lớp mới tránh `.tt` `.sc` `.m` `.e` `.net` `.cap` `.ci` `.w` |
| Dòng lệnh `pm enable <gói>` trên terminal mất chữ `<gói>` (trình duyệt hiểu là thẻ) — lọt vào bản giao 1 | khuôn tự thoát `<` `>` `&` cho dòng lệnh (`thoat`); soi chữ terminal ở cỡ thật trước khi giao |
| Thẻ ảnh trang thật nổi đè giữa TV lúc TV đang chạy hiệu ứng, chạm hộp phụ đề | thẻ nằm dải trống dưới TV (y 1186–1410, rộng 760) suốt bước |
| `codex-anh.py` không gắn ảnh → "a value is required for '--image'" | gắn ≥ 1 ảnh; vẽ màn hình minh hoạ thì gắn bản phác HTML của chính mình làm bố cục (không gắn khung video mẫu) |
| Ảnh Codex 3:2, màn TV 16:9 — cắt giữa mất thanh trên + hàng icon | cắt dải giữa rồi ép nhẹ ≤ 5 % (`crop=1536:914:0:38,scale=1872:1056`) — không nhận ra méo |
| Ảnh trước / sau trong README có poster phim có mặt diễn viên + logo các hãng | không đưa vào TV; màn TV = ảnh minh hoạ Codex (không chữ, không logo) + chữ đè HTML |
| LucyLab: "An đờ roi" → "Underjoy" · "Phai ơ ti vi" → "Hi-Fi TV" · "u ét bê" → "Ubi" | "An-đrôi" · "Phai-ơ ti vi" · "iu ét bi" (whisper nghe đúng cả 3 trong bản cuối) |
| Whisper nghe khúc cuối cắt bằng `-ss` → bịa "Hãy subscribe cho kênh…" cả khi cắt 12 giây | cho whisper nghe **cả tệp** (`-vn -ar 16000 -ac 1`) rồi đọc mấy dòng cuối |
| Ba phiên cùng sửa khuôn: tệp skill đổi giữa lúc mình đang gộp (phiên A thêm `thiet-bi` 00:07, phiên C thêm `ke-chuyen` vài phút sau) | đọc lại ngay trước mỗi Edit; cắm kiểu mới vào **chỗ cắm sẵn** của phiên trước (`JS_MO` · `JS_MUC` · `{SAN}` · `{SFX_TB}`), không đổi cấu trúc của họ; kiểm bằng dựng lại **mọi** project dùng khuôn (kể cả project phiên khác) và `cmp` từng byte |
| Whisper cả tệp 155 giây bỏ sót / bịa ("Hãy subscribe…", "đăng kí cho kênh…") ở giữa bài, cắt khúc 16 giây cũng bịa | `whisper-cli … -mc 0` (không mang ngữ cảnh) cho cả tệp → nghe đủ 50 câu |
| LucyLab: "Đrai" đứng một mình → whisper nghe "dai" · "Gít" → "giết" / "zit" · "Sờ kiu" → "SQL" | "Gu gồ Đrai" · "Ghít" (nghe đúng); "Sờ kiu" chưa có cách tốt hơn → nhờ tác giả nghe tai |
| openai.com, help.openai.com chặn tải (403) | community.openai.com (bài thông báo chính thức) · learn.chatgpt.com/docs/whats-new (developers.openai.com/codex/whats-new chuyển về đây) · developers.openai.com · openai.github.io |
| Tư thế `suy-nghi` · `ok-tay` · `chi-ngang` · `khoanh-tay` · `xuc-dong` có trong `cat.json` nhưng không có miếng miệng → không nhép môi được | chỉ chọn tư thế có khoá `<tư thế>-mieng-*` trong `vung.json` |
| Thẻ phủ khung sơ đồ (thang 6 bậc, ảnh) → `check` 31 lỗi `content_overlap` với chữ của cây bên dưới | `che()`: `.cam-a` mờ về 0 khi thẻ hiện, hiện lại khi thẻ tắt |
| Chữ to 2 dòng 104 px chạm mép trên khung sơ đồ (y 610) | `TIEU_2_DONG = 92` |
| Gạch đỏ đặc qua chữ → `text_occluded` mức lỗi | nền gạch `rgba(180,35,24,.86)` |
| Toàn cảnh cây cao (3000 × 3760) chỉ phủ ≈ 64 % ngang khung; bóng nhánh viền #B9BCC8 gần như không thấy | cảnh mở dùng khung `(1500, 1450, 0.255)`; bóng nhánh viền #8E93A6 chữ #6B7083 nền trắng, đường ma 14 px |
| 4 ô một hàng (Codex: App · Dòng lệnh · Trình duyệt · Git; Work: 4 kết quả) đè nhau ở 42 px | chia 2 hàng, hoặc `nho=1` (36 px) + tính tâm theo bề rộng chữ |
| Thẻ thang tắt ở hết câu "Sáu bậc", câu "bậc hai" khung trắng trơn | `("hud", "thang", 1)` giữ thêm một câu |
| Khối chữ khoá dài ("SƠ ĐỒ", 164 px) đè câu "Tony gửi …" | `CSS_THEM` dời `.gui9` xuống 884, `.the.dm` xuống 990 |
| Phiên khác tách note framework Kallaway (U-230) và sửa `SKILL.md` lúc mình đang dựng | đọc lại `SKILL.md` + so md5 khuôn ngay trước khi ghi đè; sao lưu zip trước |
| Video về **app của chính Tony** (ảnh chụp app có sẵn, không video mẫu) — kiểu `ke-chuyen` chỉ có TV, không có điện thoại hiện ảnh thật | 5 khung mới `dt` (điện thoại + ảnh app mỗi câu một màn, thẻ phóng bên phải, chạm) · `doi` (hàng thẻ) · `gio` (thanh 8 giờ) · `tin` (tin nhắn nhóm) · `hinh` (ảnh cắt + ô che "?") — **chỉ có trong** `references/vi-du/famiu-choi-cung-con/dung.py` (chưa gộp vào khuôn skill): video app sau chép cả tệp đó |
| Ảnh cửa hàng (tiêu đề chữ vàng + khung máy) không đặt thẳng vào khung điện thoại được | cắt đúng vùng màn hình: đo viền khung bằng độ sáng điểm ảnh (viền tối dày 18 px) — iPhone 6.9" 1320 × 2868 → `crop=976:2124:172:624` |
| Lớp `.go` (ô giờ của khung mới) trùng `.o-bl .go` (ô gõ chữ khoá cảnh kêu gọi) → ô bình luận trống, nút "Gửi" dạt trái | thêm `.go` vào danh sách tên lớp phải tránh (`.tt` `.sc` `.m` `.e` `.net` `.cap` `.ci` `.w` `.go`); soi khung cảnh kêu gọi mỗi lần thêm CSS |
| Thanh chương 5 nhãn chui dưới nhân vật (`check`: `text_occluded` `#kv3`, `#kv4`) | nhãn chương 1 từ (Nhà · Luật · Game · Bố mẹ · 8h) + `#kv i` 21 px |
| Ô che "?" đặt lệch chữ — đọc toạ độ chữ trên ảnh xem bằng mắt sai | cắt vùng ảnh ở cỡ thật, xem lại, rồi mới tính %; soi khung có ô che trước khi render |
| Hẹn đăng khi fanpage còn bài khác hẹn trước (OpenJarvis 06:00) → luật bình luận `post: next` sẽ gắn nhầm bài đó | luật chữ khoá `post: all` + `contain` cho fanpage, rồi thêm đúng chữ khoá vào `excludeKeywords` của luật “Tất cả bình luận — mời vào nhóm Zalo” (Facebook chỉ cho một tin riêng mỗi bình luận); `test_comment_automation` 3 câu: chữ khoá trơn · chữ khoá trong câu · câu thường |

## Nhật ký

- **v1.9 · 30/10/2026** — video thứ 8 *Famiu — chơi cùng con thay vì giành điện thoại* (app của chính Tony, không có video mẫu; project `references/vi-du/famiu-choi-cung-con/`, Drive `<THƯ MỤC VIDEO>/2026-10-30/`): kiểu `ke-chuyen` + **5 khung mới chỉ trong `build/dung.py` của project** — `dt` điện thoại hiện ảnh app thật (mỗi câu một màn, khung tím trên màn + thẻ phóng bên phải, gợn chạm) · `doi` hàng 1–4 thẻ hình + chữ (`lat` · `nhan` · `gach` · `dem` · `rung`) · `gio` thanh 8 giờ (`gio-dem` · `gio-hoi` · `gio-2` · `gio-6`) · `tin` tin nhắn nhóm · `hinh` ảnh cắt + ô che "?" (`hinh` · `che` · `mo`); nhiều việc một câu `lat:0+gach:0`; `CTA["luu"] = None` (một câu kêu gọi, chữ khoá giữ tới hết). Ảnh màn hình cắt từ ảnh cửa hàng (bỏ tiêu đề + khung máy); biểu tượng lấy từ chính app. Số đo: lời 40 đoạn · 2.355 ký tự bản đọc → LucyLab 1 lượt 114,46 s (ước 115,3 s) · Rhubarb 828 mốc · `check` 0 lỗi sau 2 lượt sửa · render `--crf 21` 47 s, 23,8 MB · + đoạn kết −14,5 → `loudnorm` −16,1 LUFS, đỉnh −2,8 dB, 118,5 s, 20,2 MB · ≈ 30 phút từ “ok tạo video đi” tới MP4 trên Drive. Chưa gộp 5 khung vào khuôn skill (gộp thì phải dựng lại mọi project cũ, so từng byte). Lệnh tác giả: “… sử dụng những hình ảnh tôi đã chụp sẵn trong app mobile để tạo một kịch bản video ngắn, khoảng hai phút … Lưu vào nhé” · “ok tạo video đi”.
- **v1.8 · 30/10/2026** — video *OpenJarvis* **bản 3** (kịch bản viết lại: “Jarvis miễn phí làm thay 4 việc vặt”, ví dụ second brain · nhật ký · chăm sóc khách Facebook, câu lệnh mẫu trên hình; 55,9 s, 13,4 MB, −16,4 LUFS), hẹn đăng 06:00 31/10 lên fanpage + YouTube Shorts. Bài học: (1) tác giả chê bản 1–2 “nói về email, xong qua JavaScript thì chả có liên quan gì” → một Reel một sợi chỉ lợi ích, không rẽ sang cấu hình / tên dịch vụ / ảnh code (bộ nhớ `feedback-reel-script-one-thread`); (2) **câu lệnh mẫu lấy theo code, không theo tài liệu**: tài liệu OpenJarvis ghi `jarvis scheduler create --prompt … --schedule …` nhưng code là `jarvis scheduler create "<câu>" --type cron --value …`; (3) hàm phụ khai báo ngoài `js` của cảnh không vào trang (code cảnh chép bằng `toString()`) → `ReferenceError`, khai báo trong từng `js`; (4) clip hết trước khi cảnh chuyển → khung đen: `tpad=stop_mode=clone` giữ khung cuối; tờ kiểm của chính MP4 bắt được lỗi này, snapshot thì không; (5) clip demo dạng `.webp` động (repo) không có thời lượng khung → tự chọn 13 hình/giây, soi tờ khung để biết khung nào đổi cảnh (khung 24+ đã là giao diện khác). Lệnh tác giả: “sửa đi đưa tôi kịch bản mới xem cần hấp dẫn…” · “cần có prompt mẫu… phù hợp việt nam… second brain, nhật ký, chăm sóc kh zalo fb” · “ok làm video đi rồi hẹn 6h sáng mai đăng, comments jarrvis mình gửi repo”.
- **v1.7 · 30/10/2026** — video thứ 7 *OpenJarvis — trợ lý AI giữ bí mật* bản 2: **thêm nhân vật vào một video đã dựng bằng khuôn `reel-motion-video`** (khuôn review repo, nền tối) — không dựng lại bằng `dung.py`: chép `references/vi-du/openjarvis-giu-bi-mat/build/nhanvat.mjs` (phần nhân vật của `dung.py` viết lại cho bộ sinh `.mjs`: tư thế theo khối SRT ở bảng `TU`, Rhubarb, chớp mắt, nét cảm xúc tô `#C9A7FF` cho nền tối), thêm lớp `nv` z 85 dưới HUD và phụ đề; chỉ chép tư thế dùng tới (9 tư thế, 6,6 MB). ≈ 12 phút (21:57 → 22:09, gồm cả lúc chờ tác giả chọn nguồn hình), render 26,8 s, 14,3 MB, −15,5 LUFS. Lỗi: lệnh `ls "$BO"/$p-mat-*.png` trong zsh dừng cả dòng khi tư thế không có mắt nhắm (`an-mung`) → thiếu ảnh, `check` báo `missing_local_asset`; chép từng loại tệp riêng. Clip trong cảnh con: `<video class="clip" muted playsinline data-start=<giờ của cảnh>>` trong khung không có `data-start`, làm tròn `toFixed(3)`; clip kết cần giữ hình tới hết thì `tpad=stop_mode=clone`. tác giả duyệt **ngoại lệ** cắt 3 đoạn hình của video mẫu (có ghi nguồn) cho riêng video này — không thành luật. Lệnh tác giả: “thêm nhân vật của tôi vào nữa đi” · “cắt vài đoạn có jarvis visual ở video mẫu vào cho hấp dẫn”.
- **v1.6 · 30/10/2026** — mỗi video một thư mục Drive `<THƯ MỤC VIDEO>/<ngày>/<Chủ đề>/` (MP4 + `Kịch bản.md` có công thức hook + `source/` nhẹ): bước 4 ghi `$P/nguon/hook.md`, bước 9 chạy `$R/scripts/dong-goi-drive.py`. Kịch bản trong `Kịch bản.md` lấy chữ hiện từ `index.html` (`<div class="cap" id="c<câu>-<cụm>">`), không lấy lời đọc theo âm. 7 video cũ đã dời theo (U-232).
- **v1.5 · 30/10/2026** — video thứ 6 *Hệ sinh thái OpenAI — ChatGPT chỉ là cái ngọn* (`references/vi-du/he-sinh-thai-openai/`, Drive `<THƯ MỤC VIDEO>/2026-10-30/`): khuôn thêm **khung `so`** trong kiểu `ke-chuyen` (sơ đồ cây mọc dần trong khung 960 × 790, máy quay 2 lớp, đất / thân / ngọn / gốc, lệnh `so=[…]` dịch sang tween trong Python, thẻ thang 6 bậc, thẻ ảnh "ai vẽ?", khung app) + tuỳ chọn `CONG_LOGO` · `TIEU_2_DONG` · `CSS_THEM`; JS / CSS khung `so` chỉ thêm khi có dùng → 5 project cũ dựng lại giống từng byte. Lệnh tác giả: “… tải video này về viết lại kịch bản bám sát nội dung àm video kia chỉ sẻ, nhưng tham khảo cáhc dùng hook của kallway” · “ok lam mp4 đi” · hỏi “ban sẽ làm video dạng giống như skill hay dạng mindmap giống video mẫu?” → chọn “a. Kết hợp”.
- **v1.4 · 30/10/2026** — video thứ 5 *Dọn màn hình TV Android bằng Claude Code — 3 bước* (`references/vi-du/tv-3-buoc-claude-code/`, Drive `<THƯ MỤC VIDEO>/2026-10-30/`, bản 1 `(v1)` cùng thư mục): khuôn thêm `KIEU = "buoc"` (TV to giữa đổi màn hình theo bước: trước / sau, menu Cài đặt có dòng chọn · bấm N lần · công tắc · thông báo, hộp thoại, vòng chờ; hàng chip bước; thẻ ảnh trang thật; laptop + terminal; câu chốt `CHOT` + `HIEN_CHOT` + `TU_CHOT`; `A_TU` tư thế câu tên; `TV["anh_truoc" | "anh_sau"]` ảnh minh hoạ Codex + chữ đè HTML; tiếng "bụp" theo giây đóng tem `T_DAU`), cắm vào chỗ cắm của `thiet-bi` / `ke-chuyen`. Kiểm khuôn: 7 skill · Artemis · kể chuyện · TV 3 bước dựng lại giống từng byte, 9 repo chỉ khác dòng `net7`. Brandkit +3 tư thế có miệng (`dieu-khien-tv` · `chi-xuong` · `ba-ngon`) + 2 tư thế mới có `-goc.png` (`suy-nghi` · `ok-tay`), tờ `to-03-tv.png`; thư viện logo +2 (`android.svg` · `googletv.svg`). Lệnh tác giả (qua phiên giao việc): “… giao vài claude code cli làm các cái này nxuwa đi” · “nếu cần giao codex tạo ảnh minh hoạt đặt vào , 1 số hình tivi từ video mẫu nó làm rất thật,”.

- **v1.3 · 30/10/2026** — video thứ 4 *Claude Code dọn TV trong một buổi chiều* (`references/vi-du/don-tv-buoi-chieu/`, Drive `<THƯ MỤC VIDEO>/2026-10-30/`; bản 1 `(v1)` ở `2026-10-29/`): khuôn thêm tuỳ chọn `KIEU = "ke-chuyen"` (kể một chuyện thật theo chương: `CHUYEN` · `CANH` · `viec` · `DS` · `NGUOI` / `CONG`, khung TV có `man_anh` = ảnh minh hoạ Codex), gộp cùng kiểu `thiet-bi` của phiên (A) chạy song song. Kiểm khuôn: 7 skill + Artemis + video TV dựng lại giống từng byte, 9 repo chỉ khác dòng `net7` đã biết. Sửa `rocket-infographic/scripts/generate.py` (`--image ""` khi không gắn ảnh). Mượn tư thế `dieu-khien-tv` của phiên (B). Lệnh tác giả: “… giao vài claude code cli làm các cái này nxuwa đi” · “nếu cần giao codex tạo ảnh minh hoạt đặt vào , 1 số hình tivi từ video mẫu nó làm rất thật,”.
- **v1.2 · 30/10/2026** — video thứ 3 *Artemis — Claude Code dùng điện thoại thật* (`references/vi-du/artemis-dien-thoai-that/`, Drive `<THƯ MỤC VIDEO>/2026-10-30/`): khuôn thêm `KIEU = "thiet-bi"` (điện thoại đứng suốt video + thẻ ảnh thật + terminal / laptop + hàng chip N điểm; dữ liệu `MAN` · `BEN` · `TERM` · `MAY`, mục có `chip` · `goi`, kêu gọi có thẻ tin nhắn riêng `CTA["tin"]`); khối JS cảnh mở / mục của hai kiểu cũ dời vào biến giữ nguyên từng ký tự; script mới `scripts/cat-thiet-bi.py` (ảnh máy Codex màn xanh → PNG + ô màn hình); `khop.py` chọn mặt theo số "lỗ"; brandkit +4 tư thế cầm điện thoại. Lệnh tác giả (qua phiên giao việc): “… giao vài claude code cli làm các cái này nxuwa đi” · “nếu cần giao codex tạo ảnh minh hoạt đặt vào , 1 số hình tivi từ video mẫu nó làm rất thật,”.
- **v1.1 · 29/10/2026** — video thứ 2 *7 skill chống AI slop khi làm web* (`references/vi-du/7-skill-chong-ai-slop/`, Drive `<THƯ MỤC VIDEO>/2026-10-29/`): khuôn thêm tuỳ chọn `KIEU = "thay-the" | "cong-cu"` + `NGAY_CHUP`, `sao=None`, `url`, `MO_DAU["logo" | "r2_px" | "loi"]`; sửa 4 lỗi khuôn (`k < 8` cứng · dấu "?" lòi mép · chữ khoá dài tràn · hàng logo cuối lệch). Kiểm khuôn: dựng lại 9 repo ra giống từng byte, sau khi sửa dấu "?" chỉ khác đúng một dòng đó. Thư viện logo +8 tệp. Lệnh tác giả: “giao tiếp 1 claude code cli mới làm cái link video thứ 2 của link fb tôi gửi ấy”.
- **v1.0 · 29/10/2026** — tạo skill theo lệnh tác giả: “tạo 1 skill riêng cho loại video dạng này đi”. Gom từ cả buổi: tải 3 Reel mẫu (Thomas Smith), agent nghiên cứu cách nhép môi (kết luận: thay hình theo tiếng, ≈ 8 dạng miệng, rẻ nhất = Rhubarb + HyperFrames, 0 USD/video), bộ nhân vật 8 tư thế, video *9 repo GitHub thay phần mềm trả phí* v1 → v3. Lệnh tác giả trên đường: “miệng đang hơi to quá rồi, làm cho giống doanh nhân ý” · “thêm 1 số cảnh vui hay buồn giống các video mẫu” · “tự tải logo ở trên mạng về lưu lại sau còn tái sử dụng” · “so sánh với video gốc chưa ? … họ dùng vàng chúng ta dùng màu thương hiệu của tôi” · “phần diện tích phía dứoi chưa dc sử dụng đang để trống”.

## Lỗi gặp khi cài cho Freedom OS (31/10/2026)

| Gặp | Sửa |
|---|---|
| `ve-anh.py`: Codex báo "model is not supported when using Codex with a ChatGPT account" | Codex toàn máy quá cũ hoặc model mặc định không hợp tài khoản → đặt `CODEX_BIN` (bản Codex mới hơn) và `CODEX_MODEL` (vd `gpt-6-luna`) trước khi chạy |
| `khop.py`: "không thấy vùng đổi" cho `mieng-mo` / `mieng-tron` dù ảnh sửa khác rõ; ô mặt in ra dài xuống tận cổ | nhân vật mặc cổ áo mở (polo) → da mặt nối da cổ. `khop.py` nay cắt ô mặt cao tối đa 1,2 lần bề ngang |
| `khop.py`: tay chống cằm / xoa gáy dính da mặt → tư thế không có miếng miệng nào, hoặc `mat-nham` chỉ nhắm một mắt | khai khung mặt trong `<bộ>/mat.json`: `{"<tư thế>": [x0, y0, x1, y1]}` (trán → cằm, khung 1024), chạy lại `khop.py --tu-the <tư thế>` |
| Giọng HeyGen: Rhubarb báo "Unknown file format. Only WAVE files are supported" | tệp HeyGen đuôi `.wav` nhưng ruột là MP3 — `giong-heygen.py ghep` tự đổi sang PCM 48 kHz |
| Giọng HeyGen đọc "HỆ THỐNG" thành "hạ thê húng" | gửi chữ thường (`giong-heygen.py chu` tự đổi), trên hình vẫn viết hoa |
| Mốc từng từ HeyGen trả về dồn hết về một điểm; tách câu theo khoảng lặng dài nhất thì cắt nhầm ở dấu phẩy | `giong-heygen.py` tách theo whisper nghe từng từ, rồi bắt vào khoảng lặng gần nhất |
| `whisper-cli` nghe giọng HeyGen: lặp mãi một câu, hoặc bịa "Hãy subscribe cho kênh…" sau vài giây (cả khi `-mc 0`) | dùng `mlx_whisper` (`mlx-community/whisper-large-v3-turbo`, `--condition-on-previous-text False`) — `giong-heygen.py` tự ưu tiên |
| Tách câu theo whisper lệch tới 1 giây từ giữa bài | lời gửi máy đọc viết tên theo âm ("Can chấm đi ai oai"), whisper nghe ra chữ Anh ("Can.DIY") → đếm chữ trượt. Lưu `word_timestamps` HeyGen, truyền `--moc` |
| `hyperframes check` báo `text_box_overflow` cho tên phần mềm cũ dưới ô logo (vd "Notion") | tên đặt dưới ô là cố ý — khuôn gắn `data-layout-allow-overflow` cho `.ten-cu` |
| Cảnh báo tương phản "Ảnh chụp github.com · <ngày>" — nhân vật đè góc phải khung | khuôn đặt ghi nguồn ảnh ở góc trái dưới khung (`.nguon`) |
| `duplicate_media_discovery_risk` khi một logo dùng ở cả ô mục và lưới kêu gọi | ảnh tĩnh, không ảnh hưởng render — bỏ qua |
| Đoạn kết: nút "✓ Đã theo dõi" mất dấu tích | Be Vietnam Pro không có ký tự ✓ — `dung-outro.py` vẽ dấu tích bằng nét màu chính |
| Bìa hook: dải lời hứa không hiện ở kiểu `ke-chuyen` | khuôn kể chuyện đã có class `.dan`, `.tit` — lớp bìa dùng class riêng tiền tố `bia-` |
| Bìa: `hyperframes check` báo chồng chữ giữa bìa và cảnh mở bên dưới | bìa ẩn hẳn `#root > div:not(#bia)` tới lúc vụt lên; cảnh mở dựng xong ngầm |
| Bìa: dòng dài tự xuống dòng, dải lời hứa đè chữ | mỗi dòng `nowrap`, cỡ chữ tự co theo dòng dài nhất; dải một dòng, tự co |
| Mốc từ HeyGen trôi giữa bài (một âm tiết dài 1,3–1,7 giây) dù không dồn về một điểm | `giong-heygen.py` bỏ mốc khi có từ > 0,9 s → dùng whisper |
| Whisper ghi số bằng chữ số ("86%", "2024") → đếm ký tự lệch, ranh giới câu trượt | `giong-heygen.py` đọc số thành chữ trước khi đếm, bắt ranh giới vào mép khoảng lặng gần nhất (≤ 0,8 s) |
| Kiểu `ke-chuyen` dùng bài báo thay bài X: thẻ trích ghi "bài đăng trên X", chip ghi công có logo X | `NGUOI` thêm `logo=""`, `ch="Trích nguyên văn bài …"`, `hl="đoạn tô"`; `CONG_LOGO = ""` |
| Ảnh chụp bài báo chữ nhạt (trang đang chạy hiệu ứng hiện dần) | tăng tương phản khi cắt: `curves=all='0/0 0.55/0.18 0.8/0.5 1/1'` — không đổi nội dung |
| `hyperframes check` báo `text_occluded` cho nhãn thương hiệu / chip chương lúc lớp chấm chuyển cảnh phủ màn | che cố ý 0,4 s — khuôn gắn `data-layout-allow-occlusion` cho `.th-mark` (cả `<i>`, `<b>` con) và `.cp`; `#cham` có `data-layout-ignore` |
| Giọng nhân bản Digital Twin: bản nghe thử của HeyGen là câu tiếng Anh ("Hi …, your Digital Twin is ready") → không đánh giá được giọng Việt | chọn bản nghe thử to, không khoảng lặng lạ, engine `orca`; tạo cả bài một lần rồi `--kiem` |
| Ảnh thật tách nền: còn dính micro, laptop, khán giả; tóc lấm tấm vụn | cắt khung (`cat`) trước khi tách; dùng `rembg` `birefnet-portrait` thay `isnet-general-use` |
| Ảnh thật: `khop.py` nhận tay / vest màu kem là mặt → "không thấy vùng đổi" mọi dạng | `--anh-that` (bộ nhận diện khuôn mặt OpenCV 4.x); mặt nhỏ / nghiêng không nhận ra → `mat.json` |
| Đầu nghiêng: mắt nhắm chỉ một bên | vùng tìm mắt bắt đầu từ 12 % chiều cao mặt (trước 25 %) |
| Đoạn kết: người dẫn ảnh thật nửa người che câu kết | `dung-outro.py` giới hạn cỡ để đỉnh ảnh ≥ y 1450 |
| Giọng Christine đọc "Genie" thành "Jenny", "mẹo" nghe như "mèo" | viết theo âm "Gie ni" trong `cau_ket_doc` lần sau |
| Ảnh thật: mép người bị cắt thẳng (vai áo, tóc chạm mép ảnh gốc) — lộ "cắt dán" | `scripts/mem-mep.py <bộ>` sau `khop.py`: làm mờ dần mép trái / phải / trên có đoạn đặc liền ≥ 50 px (mép dưới giữ) |
| Ảnh thật: khung cắt cắt ngang đỉnh tóc → mờ đỉnh đầu trông như sương | cắt lại từ ảnh gốc lấy trọn đầu, vẽ lại miệng / mắt dáng đó (không làm mờ để chữa) |
| Ảnh thật: còn sót vật thể (điện thoại, chân máy) cạnh tay | xoá tay vùng chữ nhật + làm mờ dần phần áo bị lộ |
| Video thiếu nhạc nền → kém chuyên nghiệp | HeyGen MCP `search_audio_sounds` (type music) → `assets/audio/bgm.wav` (cắt đúng độ dài, fade ra 1,8 s, −18 LUFS); khuôn trộn 12 % dưới giọng; ghi nguồn `assets/audio/NGUON-NHAC.md` |
| Đoạn kết: tay người dẫn chìa sang phải bị mép khung cắt | `dung-outro.py --nx 720` (mặc định 860) |
| Chữ "mẹo" giọng Christine nghe thành "mèo" | đổi từ ("cách dùng"); tên "Genie" ≈ "Jenny" là cách whisper đánh vần — không phải lỗi đọc |
| Tờ ảnh thật thứ hai ra tóc sẫm hơn, mặt khác tờ đầu | vẽ lại tờ sau với tờ đã duyệt làm ảnh mẫu 1, prompt ghi rõ "copy her face, hair colour … EXACTLY" |
| Tách nền ảnh thật bằng ngưỡng trắng (`khop.py`): sợi tóc viền trắng | `anh-that.py tach` (rembg `birefnet-portrait`) trước, `anh-that.py than` sau `khop.py` (khử viền trắng) |
| Dáng hai tay áp má: Haar đo mặt to → đầu nhỏ hơn dáng khác | `anh-that.py than --giong-nhau soc=buon` (lấy hệ số dáng cùng tờ) |
| Dáng gốc miệng đã khép: `khop.py` báo "không thấy vùng đổi: mieng-dong" | bình thường — trạng thái "dong" hiện miệng gốc |
| Tìm giọng nữ miền Nam trên HeyGen: giọng thiết kế "Southern …", "Sweet Viet 20s" đọc tiếng Việt lơ lớ (whisper: "Thì ô đòi ghiê ní…") | HeyGen không có giọng nữ bản xứ Việt công khai; bản xứ chỉ có trong bản nhân bản người thật → không dùng cho KOL khác. Giữ giọng đa ngữ đã thử (Christine) hoặc thu giọng người có đồng ý rồi nhân bản |
| Kiểu `cong-cu`: `t1a` "Claude nghĩ dài" (15 ký tự) tràn mép phải ở cảnh mở câu 1 (bìa thì vẫn vừa vì bìa tự co) | `t1a` ≤ ~10 ký tự ("Nghĩ dài"); soi khung giây ≈ 2 trước khi render |
| Video "N mẹo / N lệnh" (không phải repo): ô logo mục và lưới kêu gọi lặp N lần cùng một logo hãng | tự vẽ phím lệnh SVG màu thương hiệu (`/clear`, `Esc`…) vào `assets/logos/lenh-*.svg`, ghi `NGUON.md`; `tem` đổi thành bối cảnh ("KHI ĐỔI VIỆC") |

*Nhật ký 31/10/2026:* bộ nhân vật Tony Trieu (Freedom OS) kiểu bán tả thực vẫn ghép miếng vá miệng không lộ mép sau khi sửa ba lỗi trên. 12 tư thế, 71 lượt Codex ≈ 7 phút (6 song song).

*Nhật ký 31/10/2026 (chiều):* video đầu tiên của Tony Trieu "5 phòng ban chạy bằng mã nguồn mở" — khuôn `thay-the` 5 mục, giọng HeyGen Theo 44,8 giây, dựng 46,2 giây, render 23 giây, 13,8 MB, −16,2 LUFS. Đi hết 10 bước, trừ bước 8 (không có video mẫu) và đoạn kết (chưa làm).

*Nhật ký 31/10/2026 (tối):* thêm lớp BIA (hook 3 giây + ảnh bìa) vào khuôn cho mọi kiểu; video thứ hai của Tony Trieu "86% đã dùng AI, chỉ 15% thành hệ thống" (kể chuyện, nguồn NBC News) — giọng 43,5 s, dựng 44,6 s + đoạn kết = 47,8 s, render 21 s, 7,1 MB, −16,3 LUFS, check 0 lỗi.

*Nhật ký 31/10/2026 (khuya):* video Goldman làm lại bằng giọng thật Tony Trieu (HeyGen Digital Twin `b7129a69…`, 43,0 s) + đoạn kết mới "Mỗi tuần 1 việc giao được cho AI" (4,6 s) → 48,5 s, −16,3 LUFS, check 0 lỗi.

*Nhật ký 31/10/2026 (đêm):* KOL Genie — người dẫn ảnh thật (9 dáng từ kho KOL Studio, 53 lượt Codex sửa miệng / mắt kiểu ảnh chụp ≈ 7 phút). Video "5 app AI trả phí có bản miễn phí": giọng Christine 44,4 s, dựng 45,5 s + đoạn kết = 49,7 s, −16,1 LUFS, check 0 lỗi.

*Nhật ký 31/10/2026 (khuya):* rà soát chuyên nghiệp video Genie trước khi đăng — làm mờ mép cắt, cắt lại 2 dáng lấy trọn đầu, bỏ dáng vỗ tay (viền tím, cụt đầu), xoá mảnh điện thoại, bỏ dấu ? đè phụ đề, thêm nhạc nền HeyGen, sửa câu kết + vị trí đoạn kết → 50,3 s, −16,0 LUFS, check 0 lỗi.

*Nhật ký 31/10/2026 (đêm muộn):* Genie thêm 12 dáng cảm xúc cùng trang phục — 2 tờ ảnh thật Codex (4 bản, chọn A1 + B4), 72 lượt sửa miệng / mắt ≈ 14 phút, `anh-that.py` mới; đoạn kết dựng lại bằng bộ mới. Giọng: thử "Southern Joyful" không đạt → giữ Christine.

*Nhật ký 31/10/2026 (tối muộn):* video Genie thứ hai "5 cập nhật mới của ChatGPT tháng 10" — kiểu cong-cu, bộ 12 dáng mới, giọng Christine speed 1,08 (50,2 s), nhạc HeyGen bc09667f; nguồn release notes OpenAI chặn bot → thẻ trích tự dựng + ảnh minh hoạ Codex; sửa khuôn: `ghi=` cho mục, `BIA ha=`, lưới cong-cu scale bằng GSAP, CTA không đè.

*Nhật ký 03/11/2026 (tối):* Genie "5 cách đỡ tốn token cho Claude Code" — kiểu cong-cu 5 mục không phải repo (`sao=None`, ảnh = tài liệu chính chủ chụp Playwright), giọng Christine 1,08 → 58,3 s (ước 47,6 s: giọng này dài hơn ≈ 22 % so với công thức ký tự), mốc HeyGen dồn ở 9,56 s → tách theo whisper, đúng ranh giới; + đoạn kết = 64,2 s, −16,1 LUFS, check 0 lỗi.

*Nhật ký 03/11/2026:* video Tony "Xin vài trăm triệu đô, được hứa 4,2 tỷ" (lần đầu chạy trọn trong AI Video Studio) — khung phụ đề `.cap` rộng 810 px (left 90) đè lên tóc / đầu nhân vật ở góc phải khi câu dài 2–3 dòng. Khuôn `dung.py` đổi `.cap` thành `left:60px; width:680px` (mép phải 740 px, trước đầu nhân vật NX 860). Soi ảnh chụp ở câu dài nhất trước khi render.
