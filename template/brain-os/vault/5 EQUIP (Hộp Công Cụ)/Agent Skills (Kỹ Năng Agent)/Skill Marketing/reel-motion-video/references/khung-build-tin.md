# Khung "tin tức có số liệu" — chép rồi viết lại nội dung

Dùng khi video kể **một tin / một sản phẩm mới / một so sánh có số liệu** (model AI mới ra, bảng điểm, bảng giá, ai được dùng) và nguồn có **ảnh thật** (ảnh bài blog, biểu đồ gốc, bảng điểm). Hình = ảnh nguồn + ảnh Pexels + biểu đồ tự vẽ, chia **N mục có thẻ chương**, thêm cảnh giá và cảnh hỏi cuối. Video *danh sách lệnh / mẹo dùng công cụ* → [khung-build.md](khung-build.md); *sơ đồ cây, hệ sinh thái* → [khung-build-cay.md](khung-build-cay.md).

Bản mẫu: [mau-build-tin/](mau-build-tin/) (chép từ `~/Developer/hyperframes-projects/gemini-4-carbon/build/` ngày 29/10/2026 — video "Gemini 4 Carbon", 128,6 giây, https://www.facebook.com/reel/1120039004212938/). Đọc `mau-build-tin/BRIEF.md` trước.

**Giao diện theo [brand-video.md](brand-video.md)** (nền tối, làm lại 29/10/2026): nền navy `#131628`, đáy chuyển `#2A0F6B`; chữ trắng, chữ nhấn `#C9A7FF`; tím `#6F00FF` cho thanh, nút, số thứ tự, ô từ khoá (`.hl`, `.hdr-t .a`, `.chip .a`); thẻ chương tím đậm → navy, số trắng. Chủ thể của tin (vd Carbon) = tím, đối thủ = xám `#5B6070` (tên ghi trên hình, không dùng màu hãng). Một font Be Vietnam Pro (700–800), JetBrains Mono chỉ cho tên tệp và dòng lệnh. Không phát sáng, chỉ bóng tối nhẹ. Nhãn `TONY HOANG / AI & GROWTH` nằm trong `captions.mjs` (composition phủ cả video). Màu đặt ở biến `:root` của `BASE_CSS` (`shared.mjs`) — đổi màu thì sửa ở đó, đừng gõ mã màu mới.

## Bắt đầu nhanh

```bash
K=~/Developer/GitHub/tony-brain/.claude/skills/reel-motion-video
cd ~/Developer/hyperframes-projects && npx hyperframes init <tên> --example blank --resolution portrait --non-interactive
P=~/Developer/hyperframes-projects/<tên>
$K/scripts/tai-san.sh $P                      # font + SFX + hạt giấy
mkdir -p $P/build $P/assets/img && cp $K/references/mau-build-tin/*.mjs $P/build/
cp $NHAP/giong/voice.wav $NHAP/giong/voice.srt $P/assets/audio/
$K/scripts/tai-san.sh noi-nhac $P/.media/audio/bgm/bgm_001.wav $P/assets/audio/bgm.wav 4
```

Rồi viết lại: `CH_BLOCKS` · `PRICE_BLOCK` · `OUTRO_BLOCK` (shared.mjs) · nội dung các cảnh (`scenes1.mjs`, `scenes2.mjs`) · `CAPS` + `AFTER_CARD` (captions.mjs) · `BRIEF.md`. Giữ `HFX`, `chapterHtml`, `sceneFile`, `build.mjs`.

## Mốc thời gian lấy từ SRT — không gõ số tay

- `build.mjs` đọc `assets/audio/voice.srt`, đặt cảnh: intro từ 0 · chương `n` từ đầu khối "Số n" − 0,4 s · cảnh giá và cảnh kết từ đầu khối của nó − 0,35 s (trượt lên che cảnh cũ). `TOTAL` = hết lời + 3,4 s.
- Mỗi cảnh nhận `D.b[k] = [đầu, cuối]` của **mọi** khối SRT, tính từ đầu cảnh. Trong `js` viết `const B = (k, f) => D.b[k][0] + (f || 0) * (D.b[k][1] - D.b[k][0]);` → `B(10)` = lúc bắt đầu đọc câu 10, `B(10, 0.3)` = 30% câu (ước theo vị trí chữ trong câu). `sfx` là hàm `(D) => [...]` dùng `at(D)` giống vậy.
- Đổi giọng (sửa lời, đổi cách đọc) → chỉ thay `voice.wav` + `voice.srt`, `node build/build.mjs` → mọi cảnh tự khớp. Đã dùng thật: đổi tên tiếng Anh sang cách viết tiếng Việt, giọng ngắn đi 0,8 s, không sửa tay cảnh nào.
- **Chưa có giọng** (LucyLab hết credit) → tạo SRT ước tính: mỗi đoạn dài `số ký tự ÷ 16,6` giây, cách nhau 0,3 s; dựng hình trước, có giọng thật thì thay.
- Mỗi chi tiết cần hiện đúng lúc đọc → cho thành **câu riêng** trong lời thoại (vd mỗi con số một câu: "Tìm lỗ hổng, tám mươi tám phẩy hai phần trăm.").

## Bố cục khung 1080 × 1920

```
   0 ┐ thanh trên của Reels — để trống
 228 │ nhãn TONY HOANG / AI & GROWTH (captions.mjs, x 90) — y 220–275 để trống cho nhãn
 300 │ tiêu đề chương (.hdr-t, 84 px, x 90) — trong world: top 180
 410 │ dòng phụ (.hdr-sub, 42 px)          — trong world: top 290
 496 │ ┌──────── vùng làm việc 972 px rộng, left 54 ────────┐  world: top 376
     │ │  ảnh / biểu đồ / thẻ / thanh so sánh                │
1280 │ └─────────────────────────────────────────────────────┘  world: ≤ 1160
1330 │ phụ đề (captions.mjs, .cap x 90–900, top 1330, hộp navy 46 px)
1500 ┘ dưới đây bị chữ và nút của Reels che
```

Tiêu đề, phụ đề, con số nằm trong x 90–900 (tên tiêu đề dài → rút ngắn, đừng thu chữ dưới 76 px); ảnh, thẻ, biểu đồ được rộng 54–1026.

`.world` hạ 120 px (`top:120px;bottom:-120px`) — toạ độ trong cảnh viết theo world, màn hình = world + 120. Không hạ thì 1/3 dưới khung trống.

## Mảnh ghép có sẵn

| Mảnh | Ở đâu (mẫu) | Dùng cho |
|---|---|---|
| Thẻ chương `H.chapter({variant, exit})` — `iris` · `wipe` · `blinds` · `spark` (ngôi sao 4 cánh) | mọi chương | số lăn `n/5` + tên chương, nhấc lên như rèm; xoay vòng 4 kiểu |
| Ảnh hero + Ken Burns + vệt sáng, thu nhỏ sang phải, ảnh bản cũ trượt vào + mũi tên | `intro` | "X mới ra, xây trên Y (2 tuần trước)" |
| Thẻ danh sách N điều | `intro` | báo trước N mục |
| Cửa sổ terminal + bầu trời ngày/đêm + mê cung có ngõ cụt | `s1` | "chạy nhiều ngày, không bỏ cuộc" |
| 3 ô `#1` + thẻ biểu đồ gốc, khoanh cột, số đếm lên (`.big`) | `s2` | mỗi chỉ số một câu đọc |
| Thẻ tên model 2×2 · bảng điểm gốc trượt dọc · lưới N ô thắng/thua · thanh so sánh từng bài · dấu mộc | `s3` | so với đối thủ, "số liệu tự công bố" |
| Ảnh Pexels + tài liệu có dòng độc + khiên chặn · terminal PASS bị gạch · thanh tương đối · bong bóng chat | `s4` | an toàn, trung thực |
| Vòng tròn đồng tâm mở dần (SVG, `svgOrigin`) + ảnh Pexels kiểu polaroid + dấu "chưa có ngày" | `s5` | ai được dùng, lộ trình mở |
| Hàng giá: tên · giá vào/ra · thanh = giá ra; thanh nối thêm sọc khi giá đổi; chip "= 1/2" | `price` | so giá |
| 3 nút lựa chọn + nhãn + nút "Bình luận" nhịp đập | `outro` | câu hỏi cuối |

Hàm động trong `HFX`: `type` · `wipe` · `pop` · `blur` · `on` / `off` · `out` (mờ + nhoè) · `rise` · `words` · `count` + `pct` (số thập phân dấu phẩy) · `grow` (thanh dài ra) · `draw` · `punch` · `shake` · `stamp` · `chapter` · `whip`.

## Lấy ảnh

- **Ảnh bài blog:** `curl` trang, `grep -oE 'https://storage.googleapis.com/gweb-uniblog-publish-prod/[^"]+'` (blog Google) → lấy bản `.original.png` / `width-2200`. Biểu đồ 3840×2160 thu về 1920 rộng.
- **Pexels không cần khoá:** trang tìm kiếm trả 403 → WebSearch `allowed_domains: ["pexels.com"]` lấy id trong link `/photo/…-<id>/` → `curl "https://images.pexels.com/photos/<id>/pexels-photo-<id>.jpeg?auto=compress&cs=tinysrgb&w=1600"`. Xem ảnh trước khi dùng (nhiều ảnh "cyber" là hacker đeo mặt nạ — chỉ hợp cảnh *tấn công*).
- Ghi nguồn ảnh vào `BRIEF.md`.

## Kiểm

- `check`: 0 lỗi. Dấu mộc cố ý đè thẻ đã làm mờ → gắn `data-layout-allow-overlap` lên thẻ bị đè (đã có ở `s3`). Lỗi khác phải sửa.
- Chụp mỗi cảnh 2–4 khung (sau khi thẻ chương nhấc, giữa mỗi câu có hình mới, cuối cảnh), ghép 8 ảnh / tờ 300 px rộng có ghi giây (`xstack`) — đủ thấy bố cục, ngữ cảnh nhỏ.
- Lỗi đã gặp và cách tránh: [kinh-nghiem.md](kinh-nghiem.md) mục *Video tin tức có số liệu*.
