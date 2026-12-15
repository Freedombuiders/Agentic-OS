# Gemini 4 Carbon — Reel 9:16 (29/10/2026)

- **Nguồn nội dung:** blog Google "Introducing Gemini 4 Carbon" (bảng điểm, 4 biểu đồ bảo mật, chú thích giá $4/$20 sau giai đoạn mở màn) · trang giá Anthropic (Opus 5.5 $4/$20) · OpenAI (GPT-6 Astra $10/$50), kiểm ngày 29/10/2026. Transcript YouTube FLum2xzpaHM chỉ để tham khảo; nó nói sai "16/18" (thật: 15/17) và "$420" (thật: $4/$20).
- **Giọng:** LucyLab, giọng Hoàng, speed 1.12 → `assets/audio/voice.wav` + `voice.srt` (33 khối, 126,0 s). Lời: scratchpad `loi-thoai.txt` (Carbon viết "Các bon", GPT viết "Chi Pi Ti" để máy đọc đúng).
- **Nhạc:** HeyGen `bgm_001` (40 s) nối 4 vòng → `assets/audio/bgm.wav`, volume 0.15.
- **Ảnh:** `assets/img/` — ảnh blog Google (carbon-hero, argon, 4 biểu đồ, evals-table) · Pexels 5380649 (px-hackers) · Pexels 7988116 (px-team).

## Bộ sinh (`build/`)
- `shared.mjs` — màu, font, `HFX` (hàm động), thẻ chương 4 kiểu (iris · wipe · blinds · spark), `chapterHtml`. `.world` hạ 120 px.
- `scenes1.mjs` — intro · 1 Dài hơi · 2 Bảo mật · 3 Đối thủ. `scenes2.mjs` — 4 Trung thực · 5 Ai dùng · Giá · Outro.
- `captions.mjs` — `CAPS` (chữ đọc → chữ hiện), phụ đề ở top 1330 (hộp navy, từ khoá ô tím) + nhãn `TONY HOANG / AI & GROWTH` suốt video.
- Giao diện: brand Tony Hoang nền tối theo `references/brand-video.md` (làm lại 29/10/2026; bản gốc trong project vẫn là nền kem, nhấn cam).
- `build.mjs` — **mọi mốc lấy từ `voice.srt`**: cảnh nhận `D.b[k] = [đầu, cuối]` của khối k tính từ đầu cảnh. Đổi giọng = thay SRT + WAV, chạy lại.

## Sửa và dựng lại
```bash
node build/build.mjs && npx hyperframes check --json
npx hyperframes snapshot --at <giây> --no-end -o /tmp/snap
npx hyperframes render -q delivery -o renders/gemini-4-carbon.mp4
```
