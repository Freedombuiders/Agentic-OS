# Concept "Chuyên gia demo công cụ trên canvas" (/democanvas, mẫu AI Studio qt74)

Đọc khi phong cách là `democanvas` hoặc khi làm mẫu AI Studio qt74 "Chuyên gia demo công cụ – canvas". Nguồn concept: reel Nick Saraev DgAcVKdPa5U (37,6s), số đo trong `data/video-learn/rea/LESSON-demo-canvas-noi-truoc-may-2026-11.md`. Chỉ học cấu trúc; không chép tên công cụ, câu chữ, màu, font hay gương mặt của mẫu.

## Khi nào dùng
- Một chuyên gia thật (Tony qua avatar HeyGen, hoặc footage tự quay) giới thiệu **một** công cụ, skill hay quy trình tự động, và có dữ liệu thật để vẽ thẻ bằng chứng.
- Có link để tặng qua bình luận từ khoá **và** có tự động gửi link cho người bình luận. Không có tự động gửi thì đổi CTA sang "link ở bình luận ghim", đừng hứa gửi.
- Dài 30–45 giây, 9:16.

Khác các concept khác:
| | Demo canvas (qt74) | KOL hoạt hình (qt58 KOL1, qt59 KOL2) | Tin AI 40 giây (`lessons/khuon-tin-ai-40-giay.md`) |
|---|---|---|---|
| Người nói | chuyên gia thật, full-bleed suốt, thẻ kính nổi nửa trên | nhân vật hoạt hình nhép môi | giọng dẫn, hình minh hoạ từng nhịp |
| Hình | thẻ giao diện vẽ bằng code, dựng dần, số liệu thật | tư thế nhân vật + cảnh nền | 10 nhịp × 4 giây, mỗi nhịp một ý hình |
| Nội dung | 1 công cụ, mỗi câu 1 tính năng | kể/giải thích theo reel mẫu | tin một model mới, có nguồn chính thức |
| Kết | zoom mặt + từ khoá bình luận | câu kết thương hiệu | CTA mềm, ≤12 từ |
| Chi phí | 1 clip HeyGen avatar (≈13 credit/39s) | 1 lượt giọng HeyGen | ảnh/video AI từng nhịp |

## Khung lời 8 câu (≈100–110 từ, ≈160 từ/phút, câu đầu ở giây 0)
| # | Vai | Thẻ nửa trên (một thẻ một câu, hiện trong 0,5s từ đầu câu) |
|---|---|---|
| 1 | Hook: kết quả + "miễn phí/chỉ với X" | tiêu đề 2 dòng hiện từng chữ + `grid` đếm số tăng dần |
| 2 | Tên công cụ + uy tín (mã nguồn mở, sao GitHub, ai làm) | `browser` với URL thật và ảnh chụp trang thật |
| 3 | Tính năng 1: đưa đầu vào, nhận gì | `fullscreen-blur`: ô dán link → bấm nút → `grid` có nhãn |
| 4 | Tính năng 2 | `timeline` các track hiện từng lớp |
| 5 | Tính năng 3 | `prompt` gõ chữ, con trỏ bấm "Sao chép" → "Đã chép" |
| 6 | Tính năng 4 | `list` (kế hoạch, các dòng ✓) + thanh tỉ lệ |
| 7 | Kết quả cho người xem | `compare` A/B: trước và sau, gốc và bản của mình |
| 8 | CTA: "Bình luận 'TỪ KHOÁ', mình gửi link" | mặt trần full-bleed + thẻ kính CTA `comment-keyword` |
Ít tính năng hơn thì gộp câu 4–6, không kéo dài. Mỗi câu tự đứng được, không mở bằng "và".

## 6 loại thẻ (`brolls[].source: "ui"`, props đầy đủ ở `broll.md`)
`grid` (lưới cảnh, số đếm, nhãn ô) · `browser` (URL, ảnh trang, badge) · `timeline` (tracks, seconds) · `prompt` (text, button, done) · `list` (≤6 dòng, tags) · `compare` (A/B chữ hoặc ảnh/video kho). Thẻ luôn **dựng dần**: số chạy, ô bật lần lượt, chữ gõ ra, con trỏ đi tới rồi bấm. Mọi số, URL, prompt, nhãn trên thẻ phải lấy từ dữ liệu thật đã chạy (báo cáo, repo, file) hoặc `brief`; không có thì bỏ thẻ đó, không bịa.

## Bố cục (phong cách "không khung", v2 22/11/2026, nâng cấp v3)
Anh Tony chê bản đầu (nền giấy kẻ ô, khung cam có tay cầm chọn, mặt thu nhỏ trong ô) là "giống bản nháp, không sang". Từ nay dựng theo kiểu sau; bản cũ giữ ở `build/build-v1.mjs` (v1) và `build/build-v2.mjs` (v2).
- **Video người nói full-bleed 1080x1920 suốt từ giây 0 đến hết**, không khung, không viền, không bo, không thu nhỏ. Mọi thẻ nổi **trên** video, không thay nền.
- **Không có**: nền kẻ ô, viền cam, tay cầm chọn, vòng tròn click, con trỏ, sticker xoay có viền.
- **Thẻ kính tối** (nền `rgba(18,16,14,.60)` + `backdrop-filter: blur(40px) saturate(1.15)`, bo 40 px, đổ bóng sâu, chữ trắng). **Luật không che mặt (v3)**: mọi thẻ đặt từ y=110 và cao ≤ 660 px (hook y=300, cao 318); khi có thẻ, video reframe xuống 300 px (`y 0→300` trong 0,9 s `power3.inOut`, từ giây 0,12) nên trán, mắt, tóc ở dưới y≈780 không bị che. Hết thẻ (đoạn CTA) reframe về 0. Đỉnh video lùi xuống được che bằng `mask-image` (trong suốt tới y=300, đặc tại y=600) hoà vào nền #141210, không để lộ mép. Thẻ lớn (GitHub, app, prompt, so sánh) cũng nén vào ≤ 660 px: lưới cảnh 9 cột một hàng, chip hai hàng, prompt cỡ 24 px.
- **Không phủ tối lên video**: v3 bỏ lớp tối 62%. Chỉ còn gradient trên `.45→0` (cho thẻ/tiêu đề) và gradient dưới `.62→0` cao 700 px (cho phụ đề). Tối tối đa ≤ 45% ở vùng trên.
- **Bảng màu**: tối/trung tính (#141210, trắng 55–90%); cam #FA4616 chỉ nhấn từ khoá, số lớn, nút bấm, một ô chính trong biểu đồ.
- **Nhãn "TONY TRIEU / FREEDOM BUILDERS"**: 17 px, giãn .26em, trắng 60%, góc dưới trái (left 60, bottom 64).
- **Kết**: thẻ kính CTA (chữ “VIDEO” cam, không xoay) y≈1170 lúc câu 8, kèm dòng nhỏ "mình gửi link" (đúng lời nói); chỉ thêm khi khớp lời.
- Chữ lớn tránh 10% trên và 15% dưới; phụ đề y=1580.

## Hook khung 0 (v3)
Người lướt phải thấy ngay: tiêu đề đủ chữ (“Mổ xẻ mọi video **viral**”, “viral” cam) **có sẵn ở khung 0**, không hiện dần; phụ đề đầu cũng có từ khung 0. Khung 0 phải đẹp như ảnh bìa (chữ + mặt + nhãn). Thẻ lưới cảnh vào lúc 0,62 s (trước 0,8 s), các ô hiện từ 0,9 s, đếm 0→9 khớp "tới từng cảnh".

## Chỉnh màu (v3)
Clip HeyGen gốc phẳng, tường cháy sáng. Chỉnh bằng ffmpeg trước khi dựng, không làm mịn da: `curves` hạ highlight (`0.8→0.70, 1→0.86`), `eq=contrast=1.05:saturation=1.06`, `colorbalance` ấm nhẹ (`rs .025, bs -.03, rm .03, bm -.03`), `vignette=angle=PI/2.8` (làm tối nền phòng, mặt nổi). Xuất trung gian CRF 12, 25 fps (`build/graded.mp4` → `assets/video/graded.mp4`). Kiểm da tự nhiên ở khung 1:1.

## Chuyển động (mượt, không bật cứng)
- Thẻ vào: `opacity 0→1`, `scale .94→1`, `y +24→0`, `blur 10→0 px`, 0,5 s `power3.out`. Thẻ ra: ngược lại 0,4 s `power2.in`. Không dùng `back.out`/nảy.
- Phần tử con: nhẹ hơn (`scale .96`, `blur 8 px`, 0,35–0,45 s). Gõ chữ từng ký tự giữ nguyên.
- Camera (v3): push-in chậm 1,00→1,03 suốt video + **punch-in mềm 1,00→1,06** trên từ khoá nhấn (4 lần: viral 1,76 · miễn phí 3,82 · AI 14,34 · viral 31,96; 0,4 s `power2.out`, về 1,00 trong 1,1 s `power2.inOut`) + 1 lần dâng giữ ở CTA 36,44. Tâm phóng ở mặt (`transform-origin: 540px 760px`). Lớp lồng: `#mask > #cam (y, push-in) > #pz (punch) > video`.
- Phụ đề: hiện 0,22 s (blur 6→0, lên 10 px), ẩn 0,1 s ngay trước chữ kế; bóng mềm hai lớp (`0 2px 6px .6, 0 6px 30px .65`) để đọc rõ trên áo sáng.
- Không `filter:blur` trên cả khung video; blur chỉ ở thẻ, chữ.

## Chất lượng (nét)
Nguồn HeyGen 1080x1920 **25 fps**: v3 xuất đúng 25 fps (`hyperframes render -f 25 --crf 16 --video-frame-format png`), không còn khung lặp như bản 30 fps. Không phóng quá nguồn (chỉ push-in ≤ 1,06 ngắn). Thẻ là chữ/vector/ảnh chụp thật nên sắc.

## Phụ đề
`caption:canvas-words`: 1–3 chữ một lần, đặt ở y≈1580 (dưới mặt, trên nhãn), trắng có bóng mềm, từ khoá đổi sang màu nhấn đúng lúc được đọc (`captions.highlight`). Giờ lấy từ transcript có mốc từng từ của chính giọng đã dựng (Whisper trên giọng HeyGen). Một từ chỉ nhấn bằng phụ đề **hoặc** hiệu ứng chữ, không cả hai.

## Âm thanh (v3: ít tiếng, nhạc nền, -14 LUFS)
Nguyên nhân tiếng "tút tút" ở v2: 43 SFX trong 39 s, ~30 cái là `pop`, cộng `typing`, `mouse-click`. **Cấm**: pop, typing, mouse-click, ding lặp. Luật mới:
- **≤ 12 SFX**, chỉ ở khoảnh khắc chính: whoosh mềm khi thẻ lớn vào (5 lần), glass (`kenney-glass-1/3`) ở thẻ hook đầu, số lớn "9 cảnh" và chip "11,9k sao", `kenney-soft-heavy-1` khi kết quả hiện, riser 2,2 s dẫn vào CTA và `sub-drop` nhẹ lúc CTA. Mỗi tiếng: HPF 120–350 Hz, LPF 3,5–6,5 kHz, fade vào/ra, đỉnh -21…-23 dBFS (thấp hơn giọng ≈ 18 dB).
- **Nhạc nền 1 bản, có ducking**: `bgm/tap-trung/midnight-cruiser.mp3` (jazz funk fusion, nhịp đều, "hợp tài chính, công nghệ"), **CC0 1.0** (OpenGameArt, Zane Little Music) theo `manifest.json`, không cần ghi nguồn. `volume -13 dB`, `sidechaincompress` theo giọng (`threshold .1, ratio 3, attack 40, release 450`) ⇒ nhạc thấp hơn giọng ≈ 19 dB khi có lời; fade vào 0,3 s, fade ra 1,8 s cuối, dâng +45% từ 35,6 s (CTA).
- **Giọng**: HPF 80 Hz, EQ -1,5 dB @300 Hz, +1,5 dB @3,5 kHz, `deesser`, nén nhẹ (`ratio 2.5`, makeup 3 dB).
- **Mix cuối**: `loudnorm` 2 lượt −14 LUFS, TP −1,5 + `alimiter`; đo lại phải I = −14 ±1, true peak ≤ −1 dBTP.
- Dựng: render hình **không âm thanh** từ HyperFrames, mix riêng bằng ffmpeg (`build/mix-v3.mjs`, `build/final-v3.sh`) rồi mux `-c:v copy`.

## CTA từ khoá bình luận
Câu 8 ngắn ("Muốn dùng thử? Bình luận 'VIDEO', mình gửi link."). Hiệu ứng `comment-keyword` (`keyword` viết hoa, đúng từ trong lời) đặt trên đoạn zoom mặt. Caption bài đăng kết bằng "Bình luận "TỪ KHOÁ" 👇" + hashtag kênh; bình luận ghim chứa link thật cho người không muốn chờ. Từ khoá phải khớp luật tự động gửi link đang chạy.

## Ví dụ chuẩn: `kol-reel/projects/tony-rea-video-demo-canvas/`
- Lời 8 câu ≈105 từ về rea-video; avatar HeyGen look `c2f77dcf2e5b4d0897392537bbfb939c` → `nguon/heygen.mp4` 39,24s.
- `build/build.mjs` (v3): thẻ vào/ra 0,62 hook · 5,55 GitHub · 9,45 app · 16,5 timeline · 22,1 prompt · 24,6 kế hoạch · 30,8 so sánh · 36,45 CTA; 52 dòng phụ đề có từ khoá; 11 SFX (`build/sfx-v3.json`); số liệu thẻ từ báo cáo rea-video thật `data/video-learn/rea/tony-dario-demo/` (video của chính Tony).
- Màu từ `thuong-hieu.json`: cam #FA4616 chỉ nhấn; đậm #141210; font Be Vietnam Pro, JetBrains Mono.
- Kết quả: `ra/tony-rea-video-9x16-v3.mp4` (1080x1920, 25 fps, 39,24 s, CRF 16, -14 LUFS) và `ra/sheet-v3.jpg`. Giữ nguyên: v2 (`ra/…-v2.mp4`, `build/build-v2.mjs`, `build/index-v2.html`) và v1 (`ra/tony-rea-video-9x16.mp4`, `build/build-v1.mjs`).
- Mẫu DEMO1 (qt74): `store/workflow-templates/media/qt74/` trỏ video v3 ở 720x1280; v2 ở `qt74/v2/` (720p) và `qt74/v2-360p/`, v1 ở `qt74/v1/`.

## Quy trình và duyệt
1. Viết lời 8 câu + bảng thẻ, kèm nguồn dữ liệu từng thẻ → chủ duyệt lời.
2. Chạy công cụ thật (offline, miễn phí) để có số liệu, ảnh chụp, prompt cho thẻ.
3. Clip HeyGen avatar: **tốn credit (≈13 credit cho clip 39s)**, chỉ tạo khi chủ duyệt; người có quyền tạo rồi đặt vào `nguon/heygen.mp4` của dự án.
4. Dựng bằng /democanvas (hồ sơ kênh Tony Trieu trong Video Studio), soát theo `qa-rubric.md`: bằng chứng trong 0,5s, không bịa số, phụ đề khớp tiếng, từ khoá khớp CTA.
5. Bản xuất là nháp chờ chủ duyệt; không đăng, không gửi khách khi chưa duyệt.
