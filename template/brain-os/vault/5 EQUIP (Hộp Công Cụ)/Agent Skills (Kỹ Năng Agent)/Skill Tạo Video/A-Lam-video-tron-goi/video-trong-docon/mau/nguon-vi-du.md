# Nguồn · Trọng Docon · OpenJarvis (Stanford)

Ngày dựng: 04/12/2026 · Casey · Editor. Trạng thái: **bản nháp chờ anh Trọng duyệt, chưa đăng, chưa hẹn đăng.**

## Reel gốc (chỉ dùng làm kịch bản và thứ tự cảnh)
- https://www.instagram.com/reel/Df12EVmO3EL/ của Hitesh Dua (@pragmaticcoder.ai), 69,7 s.
- Không dùng hình, mặt, giọng, handle hay watermark của kênh gốc. Toàn bộ hình được dựng lại.
- Lời gốc: `goc/goc.srt` (33 câu). Bản dịch từng câu: `vi/doan.json`.

## Dữ kiện sản phẩm (đã kiểm ngày 04/12/2026)
- Repo: https://github.com/open-jarvis/OpenJarvis, mô tả "Personal AI, On Personal Devices", giấy phép Apache-2.0, 20.079 sao lúc 12:05 (trang hiện 20.1k), trang chủ https://openjarvis.stanford.edu/.
- Caption gốc ghi "15K+ sao", nay đã cũ nên trên hình dùng "20 NGHÌN SAO".
- Theo tài liệu repo:
  - Bộ cài mất khoảng 3 phút với mạng băng rộng. Nó cài Ollama và một model chạy cục bộ, khớp với ý "bộ não AI chạy trên laptop".
  - Preset `morning-digest-mac`: `jarvis connect gdrive` nối Gmail, Calendar và Tasks; `jarvis connect oura` nối Oura; iMessage chạy sẵn trên macOS.
  - Lưu ý: phần đọc bản tin bằng giọng của preset mặc định dùng khoá API Cartesia, là dịch vụ cloud. Vì vậy "0 đồng / không thuê bao" đúng với bộ não AI chạy cục bộ, còn giọng đọc mặc định có thể tốn phí. Mục này được nêu thêm ở qc.md.

## Hình
| Thành phần | Nguồn |
|---|---|
| Cảnh anh Trọng (s01–s04, s08, s09) | Google Flow, project ca93e6c7, nhân vật `asset:Trong Docon`, Omni 1.2 Flash 9:16 720p, tải bản upscale 1080×1920. Job: e99ea849 scene-01 (30 cr) · 07706d65 scene-02 (15 cr) · 2e740f08 scene-03 (24 cr) · f656ae09 scene-04 (21 cr) · ef56b743 scene-05 (24 cr). **Tổng 114 credit** gói ULTRA. Bỏ hoàn toàn tiếng của Flow. |
| Cảnh CTA s09 | Dùng lại scene-04: Flow chặn ba lần tạo cảnh CTA riêng với lỗi "unusual activity" (job 8e80672b, f7c29ff8, 703602c2), không bị trừ credit. |
| Trang GitHub (s02) | Casey quay trang thật github.com/open-jarvis/OpenJarvis ngày 04/12 bằng `build/rec_trang.cjs` (Playwright, 30 fps), highlight cam lần lượt tên repo, mô tả, license và số sao. File: `build/rec/rec-gh.mp4`. |
| Logo Gmail, Google Calendar | gstatic.com product logos 2020q4 512dp, bản chính chủ Google. |
| Logo Messages | Trích từ `/System/Applications/Messages.app` (AppIcon.icns, 256 px), bản chính chủ Apple. |
| Logo Oura | ouraring.com/assets/icons/apple-touch-icon.png, bản chính chủ Oura. |
| Favicon GitHub | github.githubassets.com/favicons/favicon.png |
| Đối chiếu logo | `qc/logo-sheet.png` |
| Quả cầu Jarvis, đồng hồ, laptop, thẻ bản tin, cửa sổ Claude Code | Casey dựng bằng CSS/GSAP trong HyperFrames, không lấy hình của bên thứ ba. Không dùng logo Claude, Marvel hay Iron Man. |
| Genbot, logo Freedom | `brand/genbot.png`, `freedom-on-ink.svg` (lấy từ bản v6 Google). |
| Font | Be Vietnam Pro (OFL). |

## Âm thanh
- Giọng anh Trọng: VieNeu-TTS v3 Turbo, preset **"Hải Đăng"**, khớp khẩu hình bằng tempo 0,92–1,25 theo đoạn nói của clip Flow.
- Giọng Jarvis: VieNeu preset **"Minh Đức"** (nam Bắc, khác giọng Trọng), qua lọc giọng trợ lý `highpass 170 Hz, lowpass 7,2 kHz, aecho 11/19 ms, compressor`.
- Không dùng nhạc. Có whoosh nhẹ ở các điểm chuyển cảnh, lấy từ bộ build v6 (tự tạo, không bản quyền).

## Thumbnail
- `thumbnail.png`: Jony · Design làm bằng ChatGPT Images theo hướng v7b. Prompt nằm ở `thumbnail-prompt.txt`.
- Casey dời toàn bộ hình xuống 80 px để khung 1:1 ở giữa chứa đủ hook. Phần trống 80 px phía trên được lấp bằng chính dải nền của ảnh, lật dọc, không thêm chữ.
- Bản gốc của Jony: `thumbnail-jony-goc.png`.

## Build
`build/lam_base.py` → `build/lam_comp.py` → `npx hyperframes@0.8.156 render` → mux AAC 192k, +0,8 dB, limiter, đạt −16 LUFS.
