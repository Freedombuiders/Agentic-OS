# 10 lệnh Claude Code nên biết — Reel 9:16

Khung theo video mẫu (FSave Reels "10 lệnh Claude Code cơ bản nên biết"), lời thoại viết lại, giọng LucyLab `mhsL3CPLxmLYdSTKp3GANj` (speed 1.12).

- 1080×1920, 30 fps, 117 s. Lời thoại: `assets/audio/voice.wav` + `voice.srt` (36 khối, mốc thời gian từng câu).
- Nhạc: `assets/audio/bgm.wav` (HeyGen catalog, "upbeat modern product-launch track, 122 BPM"), vào từ giây 5, âm lượng 0.13.
- Hiệu ứng âm thanh: thư viện có sẵn của HyperFrames (`assets/sfx/`), không cần ghi công.

## Sửa thế nào

Các file trong `compositions/` và `index.html` được **sinh ra** từ `build/`. Sửa trong `build/` rồi chạy:

```bash
node build/build.mjs && npx hyperframes check
npx hyperframes render -q delivery -o renders/10-lenh-claude-code.mp4
```

| File | Nội dung |
| --- | --- |
| `build/shared.mjs` | Mốc thời gian các chương, màu, font, terminal, thẻ chương (4 kiểu chuyển: iris · slash · blinds · wipe) |
| `build/scenes1.mjs` | Mở đầu, /init, /plan, /compact |
| `build/scenes2.mjs` | /context, /rewind, /btw, /model |
| `build/scenes3.mjs` | /diff, /usage, /simplify, kết |
| `build/rail.mjs` | Hàng phím + linh vật pixel chạy suốt video |
| `build/captions.mjs` | Phụ đề từng chữ (chữ hiển thị tách khỏi chữ đọc: "Opus năm chấm năm" → `Opus 5.5`) |

Đổi lời thoại → tạo lại giọng → thay `voice.wav` + `voice.srt` → sửa `T`/`T_OUT` trong `shared.mjs` theo khối "Số N" mới và thời điểm trong từng cảnh.
