# Đoạn mở 60 giây — cold open (mở thẳng vào câu đắt)

Học từ video mẫu Hoàng gửi ngày 12/11/2026: The Coming Wave Podcast #51 (YouTube `dHi94A94Y1c`), 60 giây đầu. Chỉ học khung. **Không nhắc tên kênh mẫu** trong video, mô tả hay caption; nguồn học chỉ ghi trong `nguon/hook.md`.

## Khung đo được

| | Video mẫu | Cách làm trong skill |
|---|---|---|
| Mở | Không chào hỏi. Ghép các câu sốc nhất của cả tập | Ghép 8–10 câu đắt nhất của buổi học (`doan-hay.md` mục 1) |
| Nhịp | ~34 lần đổi cảnh trong 60 giây (1–3 giây/cảnh, `select='gt(scene,0.25)'`) | ~16 cảnh, trong mỗi cảnh có chữ đập / rung / chớp (~1 điểm nhấn mỗi 1,5 giây) |
| Hình | B-roll đồ hoạ (địa cầu, tủ lạnh, số tiền to) xen người dẫn | Clip Grok trám (≤ 3–4 clip, khung đầu do Codex vẽ, người hư cấu không phải Tony) + **ảnh màn hình thật** trong buổi (infographic, app thiết kế xong) + đồ hoạ code (cửa sổ code, đếm số, landing page, điện thoại 0 lượt tải, 7 bước) |
| Chữ | Tiêu đề đập đỏ, số to | Chữ đập brand: tím `#6F00FF` / trắng / navy; đỏ chỉ cho nguy hiểm ("CHẲNG AI MUA", "KHÔNG AI TẢI VỀ"). Phụ đề chạy chữ, từ khoá tô tím |
| Người nói | Người dẫn quay cận | Ô webcam (PiP, 340×194, viền trắng, nhãn tên) cắt **đúng giờ gốc của câu** nên môi khớp lời. Webcam Zoom chỉ 256×146 px, không phóng toàn màn hình |
| Nhạc | Nhạc dồn ~139 BPM suốt 60 giây | Xem `nhac-nen.md` |
| Kết | Lời hứa "3 việc phải làm ngay" → logo | Lời hứa "gồm N bước như sau" → thẻ tựa (tên buổi · câu khoá tím · TONY HOANG / AI & GROWTH) → tối dần vào thân |

## Bước làm

1. **Chọn câu:** từ `doan-hay.md` mục 1 và 2, xếp theo vòng 4 bước (xem `tim-doan-hay.md` mục 5).
2. **Chốt mốc:** `ngat-hoi.py <P> ds <vào> <ra> -34` tìm chỗ ngắt hơi, rồi `ngat-hoi.py <P> nghe …` nghe từng phương án. Chỉ ghi mốc vào khối `CAU` của `build/hook.py` khi whisper đọc đúng chữ đầu và chữ cuối.
   - Mốc chữ whisper (`-ml 1`) trễ 1–1,5 giây, cờ `-dtw` không ra mốc, nên **không** cắt theo mốc chữ.
3. `uv run -q --with numpy python3 build/hook.py`: ra giọng (fade 15 ms, cùng mức tăng như thân), ô webcam từng câu, ảnh tĩnh màn hình thật (khối `ANH`, giây gốc), `nguon/hook-tl.json`.
4. **Clip Grok (nếu cần):** Codex vẽ khung đầu bằng `reel-motion-video/scripts/codex-anh.py` → `mkt-video-dai-ngang/scripts/grok-clip.sh` (chạy lần lượt) → xem tờ khung 0,5 giây/khung (mặt lạ, chữ lạ).
5. **Sửa `build/dung-hook.py`:**
   - Khối `LOI` là phụ đề bằng lời thật: `{…}` có nói nhưng không hiện, `` `…` `` là từ khoá, `||` ngắt cụm, `##` sang mảnh sau.
   - Khối `S` là mốc cảnh, khối `K` là từ khoá cần nhấn, cùng danh sách `SFX` và HTML từng cảnh.
   - Giờ từng chữ chia theo âm tiết trên vùng có tiếng thật của mảnh (`gio()`), đủ chính xác cho chữ đập.
6. `uv run -q --with numpy python3 build/dung-hook.py` (trộn tiếng + `index.html`), rồi:
   - `npx hyperframes check --json`: 0 lỗi.
   - `npx hyperframes snapshot --at "…20 mốc…"`: xem tờ ảnh, sửa chữ đè, tràn mép, chồng PiP.
7. `npx hyperframes render --crf 17 -o <tạm>/hook.mp4`. Xem tờ khung 1 giây/khung trên chính tệp đã render.

## Lỗi bố cục đã gặp

| Lỗi | Cách đúng |
|---|---|
| `video_nested_in_timed_element`: clip Grok nằm trong `div` cảnh có `data-start` | Đặt `<video>` ngang hàng, ngay trước `div` cảnh; cảnh có Grok dùng lớp `sc trong` (nền trong suốt) |
| Vòng khoanh lệch khi ảnh phóng | Đặt vòng **trong** lớp `.kb` (cùng biến đổi với ảnh), toạ độ theo ảnh 1920×1080 |
| Chữ nhỏ bị CSS `.slam span` (900 120px) phóng to, tràn mép | Chữ nhỏ trong chữ đập dùng `<div class="nho">`, không dùng `<span>` |
| Chip / chữ đập đặt đáy (top ≥ 850) bị phụ đề che | Giữ vùng y 850–1010 cho phụ đề; chip đặt cạnh, hoặc phía trên |
| Khung trang đích đè ô PiP góc trên phải | PiP chiếm x 1540–1880, y 34–228 → khung lớn đặt từ top ≥ 260 |
| Tiêu đề quá rộng xuống 2 dòng | `white-space:nowrap` + giảm cỡ (thẻ tựa 112 px) |
