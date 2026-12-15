# Cây hệ sinh thái Claude — Reel 9:16

Khung học từ video mẫu (FSave Reels "Tất tần tật về Claude của Anthropic" — sơ đồ cây vẽ tay, 10 nhánh, máy quay đi theo nhánh). Lời thoại viết lại, hình tự dựng; không chép câu, không chép hình (bỏ linh vật pixel của Anthropic, thay bằng ngòi bút).

- 1080×1920, 30 fps, ~137,5 s. Giọng LucyLab `LUCYLAB_VOICE_ID` (speed 1.12): `assets/audio/voice.wav` + `voice.srt` (40 khối, một câu một khối).
- Giọng hiện tại là bản **ghép**: lượt đọc đầy đủ + 4 câu đọc lại (Co-work · Hai cu · Đờ rai · Sờ kiu) và chữ "Co-work" trong câu kết — vì LucyLab hết credit giữa chừng. Có credit thì tạo lại cả bài từ `loi-thoai.txt` (scratchpad) cho sạch.
- Nhạc: `assets/audio/bgm.wav` = bài HeyGen 32 s "playful acoustic, whiteboard explainer" nối 5 vòng (acrossfade 1,2 s), âm lượng 0.16.
- SFX: thư viện HyperFrames + `pen.mp3` / `pen-short.mp3` (tiếng bút tự tổng hợp bằng ffmpeg từ nhiễu hồng).
- Giao diện (29/10/2026): theo `references/brand-video.md`, nền sáng — giấy trắng, nét + chữ navy, tím nhấn, tô nền `#F1E8FF`, nhãn `TONY HOANG / AI & GROWTH` suốt video (composition `brand`). Font: Be Vietnam Pro cho mọi chữ · JetBrains Mono chỉ cho code. (Bản render cũ 28/10 dùng Lora + Patrick Hand trên giấy kem.)

## Cấu trúc

Một tấm giấy `world` 3240×5760 = lưới 3×4 ô 1080×1440. "Anthropic" ở giữa cột giữa; 10 nhánh xếp vòng theo chiều kim đồng hồ: App → Cowork → Code → Science → M365 → Tag → Models (gốc, dưới cùng) → Chức năng → Platform → Doanh nghiệp. Máy quay hai lớp: `.camA` (neo 540,720 + zoom + nghiêng) và `.camB` (dời tới điểm nhìn). Ở tỉ lệ 1/3 cả tấm vừa khung — dùng cho cảnh kết.

## Sửa thế nào

`index.html` và `compositions/` được **sinh ra** — sửa trong `build/` rồi chạy:

```bash
node build/build.mjs && npx hyperframes check
npx hyperframes snapshot --at 8.9,25.5,120.5 --no-end -o /tmp/snap
npx hyperframes render -q delivery -o renders/claude-cay-he-sinh-thai.mp4
```

| File | Nội dung | Video mới |
| --- | --- | --- |
| `build/engine.mjs` | Bộ máy cây: tấm giấy, máy quay 2 lớp (`camTo`, `drift`), ngòi bút (`penDraw`), vẽ hub + 10 nút + đường nhánh (`openBranch`), dòng sáng (`pulse`), bộ chạy `ops` trong trang, CSS nền (`BASE_CSS`) | Giữ nguyên |
| `build/map.mjs` | **Nội dung**: 10 nhánh (`BR`), CSS riêng (`CSS`), mở bài (khung chat → chiếc lá), cảnh từng nhánh, cảnh kết (cả cây → lộ trình ①②③ → câu hỏi) | Viết lại |
| `build/captions.mjs` | Phụ đề từng chữ: `CAPS = { khối: [[chữ đọc, chữ hiện]] }` ("Hai cu" → `Haiku`, "Ây pi ai" → `API`) | Viết lại `CAPS` |
| `build/shared.mjs` | Đọc SRT, `wordTime`, bảng SFX, font, nét vẽ tay (ellipse/rect), 40 icon nét | Thêm icon nếu cần |
| `build/build.mjs` | Ghép map + nhãn thương hiệu (`brand`) + phụ đề + giọng + nhạc + SFX theo làn → `index.html` | Đổi `TAIL`, `BGM_VOLUME` |

Mọi mốc thời gian đọc từ `voice.srt` qua `bs(khối)` / `wt(khối, 'cụm từ')` — đổi giọng chỉ cần thay `voice.wav` + `voice.srt` rồi build lại.
