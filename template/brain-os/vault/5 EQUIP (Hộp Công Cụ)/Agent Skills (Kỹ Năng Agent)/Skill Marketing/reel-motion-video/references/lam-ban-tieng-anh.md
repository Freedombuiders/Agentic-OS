# Làm bản tiếng Anh từ source trên Drive

Hoàng dặn 30/10/2026: *"mục tiêu lưu source là để lần sau có thể sửa lại để làm video tiếng anh"*. Vì vậy mỗi thư mục video trên Drive có `source/` đủ để render lại (luật 3, `scripts/dong-goi-drive.py`).

**Lần đầu chạy thật — 31/10/2026, *AutoShorts* (`mkt-reel-nhan-vat`, khuôn `.mjs`)** — Hoàng: “tạo phiên bản tiếng anh đi , giọng này qFeSMpoHP4ZhoDwXbe1354 tạo lại ko đc để chữ tiếng việt”. Project `~/Developer/hyperframes-projects/autoshorts-en/`, ra `<chủ đề> (EN).mp4` 62,6 s, −16,3 LUFS cùng thư mục video. Số đo: lời 17 đoạn · 997 ký tự → **57,8 s** ở speed 1.12 (bản Việt 944 ký tự → 46,9 s: tiếng Anh dài hơn ≈ 23 %, cảnh tự giãn theo SRT); 47 chuỗi chữ trên hình + 17 khối phụ đề dịch tay; 1 câu tạo lại + ghép; đoạn kết tiếng Anh mới; ≈ 35 phút làm thật.

**Lần 2 — 02/11/2026, *4 cấp độ dùng AI trong công việc* (`mkt-reel-nhan-vat`, khuôn `.mjs` nền sáng)** — Hoàng: “làm phiên bản tiếng anh cho nó đi”. Project bản Việt còn trên máy → **chép thẳng project** (`rsync`, bỏ `compositions/`), không cần `dong-goi-drive.py mo`; dời lời Việt sang `nguon/vi/`. Lời tiếng Anh giữ **đúng số đoạn** của bản Việt (50) để mọi cảnh bám `D.b[k]` không phải sửa. Số đo: 2.430 ký tự → 142,3 s (bản Việt 114,9 s, dài hơn ≈ 24 %) · nhạc 120,8 s hụt → `tai-san.sh noi-nhac <bgm> <ra> 2` · 3 câu đọc lệch, vá 2 lượt bằng `<project>/nguon/scripts/ghep-cau.py` (thay câu k bằng câu j của bản vá, dời SRT): **"Level two" → "Level hue", "Level number two" → "number who" → viết "The second level"** · "skims" → "schemes" → "scans" · "Do it right" → "zod right" → "Here's the right way" · "Claude" → whisper nghe "cloud" (nhờ Hoàng nghe tai). Chữ trên hình dài hơn → 3 chỗ tràn (`check` bắt được) + 2 chỗ chỉ thấy khi soi snapshot (bong bóng chat cắt đáy, nhãn cửa ra ngoài khung khi zoom). Ra `<chủ đề> (EN).mp4` 147,8 s, −16,1 LUFS. ≈ 30 phút làm thật.

Kiểm trước đó ngày 30/10/2026 trên 4 khuôn (*9 repo*, *Gemini 4 Carbon*, *Vibe Coding khi rỗng tuếch*, *Tầm nhìn 2035*):
- Mở source ra: không thiếu tệp nào bản dựng gọi tới.
- `npx hyperframes check`: 0 lỗi. Riêng *Gemini* có 3 lỗi chồng chữ ở giây 60,5, nhưng project gốc cũng có đúng 3 lỗi này.
- `snapshot`: chụp khung hình đúng.
- Video dài: `khung-sach.sh` dựng lại đủ 89 khung từ ảnh gốc (đã nén JPEG), giống bản cũ. Phần dịch, giọng và đoạn kết ở dưới là cách dự kiến. Lần đầu chạy thật thì sửa tệp này theo số đo.

## 1. Mở source

```bash
R=~/Developer/GitHub/tony-brain/.claude/skills/reel-motion-video
python3 -I $R/scripts/dong-goi-drive.py mo "<Hoang Video>/<ngày>/<chủ đề>" ~/Developer/hyperframes-projects/<tên>-en
```

Lệnh này chép `source/` thành project mới và giải nén `<tên>.wav.m4a` → `<tên>.wav`. Nó không ghi đè thư mục đã có tệp. Mục 6 của `Kịch bản.md` liệt kê tệp nào còn chữ tiếng Việt và số dòng.

## 2. Hỏi Hoàng trước, kèm a / b / c

- **Giọng tiếng Anh:** LucyLab `qFeSMpoHP4ZhoDwXbe1354` (Hoàng chọn 31/10/2026) — `lucylab-tts.py … --voice qFeSMpoHP4ZhoDwXbe1354`; bỏ `--kiem` (nó nghe bằng `-l vi`), tự chạy `whisper-cli -l en -mc 0`. Đọc đúng: AutoShorts · GitHub · DeepSeek · "F F M peg" (whisper nghe "FFmpeg") · số viết bằng chữ ("fourteen hundred"). Đọc lệch: "Step two" → "Step Hue", "Step 2" → "Step high" → viết **"Step number two"**, tạo lại riêng câu đó rồi ghép vào khoảng lặng 0,3 s giữa 2 khối SRT (`wave`, dời SRT các câu sau); "Tony Hoang" → whisper nghe "Tony Huang" (nhờ Hoàng nghe tai). Trước đó, điều đã biết:
  - LucyLab giọng `24oEt…` chưa thử đọc tiếng Anh.
  - ElevenLabs gói Free (10.000 ký tự/tháng) báo 402 với giọng thư viện; giọng có sẵn của ElevenLabs chưa thử (memory `reference-voice-tts-setup`).
  - Không dùng API trả phí khác (luật 9).
- **Dịch sát hay viết lại cho người xem nói tiếng Anh:** hook nên viết lại theo note framework Kallaway (nguồn gốc tiếng Anh), không dịch từng chữ.
- **Đăng ở đâu:** kênh hay trang nào cho bản tiếng Anh.

## 3. Dịch chữ — theo khuôn

Lời đọc tiếng Anh viết bình thường. Mục *Viết cho máy đọc* (viết theo âm: "Cờ lốt", "Gít háp") chỉ dành cho LucyLab đọc tiếng Việt. Font Be Vietnam Pro có đủ chữ tiếng Anh, giữ nguyên.

| Khuôn (dòng *Skill* trong `Kịch bản.md`) | Lời đọc | Chữ trên hình, phụ đề | Làm lại sau khi có giọng |
|---|---|---|---|
| `reel-motion-video` (`build/build.mjs`) | lời mới → tạo giọng | `build/captions.mjs` (CAPS `[đọc, hiện]` — bản tiếng Anh hai cột như nhau) · chữ cảnh trong `build/*.mjs` | `moc.py` lấy mốc mới → `T` trong `build/shared.mjs` → `node build/build.mjs` (bước 3–6 của SKILL.md) |
| `mkt-reel-nhan-vat` (`build/dung.py`) | `nguon/loi-thoai.txt` | khối NỘI DUNG trong `build/dung.py` (`HIEN_*`, tên mục, chữ khoá kêu gọi) | `nhep-moi.sh` (Rhubarb nhận tiếng Anh) → `build/dung.py` (bước 5–7 của skill đó) |
| `mkt-video-dai-ngang` (`build/dung-video.py`) | `nguon/kich-ban.json` (`loi`) → `loi-thoai.py` | `nguon/khung.json` (`dong`, `chuong`, thẻ trong `them`) → `khung-sach.sh` dựng lại `assets/khung/` · khối `TU_KHOA`, `SLAM` trong `build/dung-video.py` | `moc-cau.py` → `build/dung-video.py` (bước 7–10 của skill đó) |
| HyperFrames viết tay (`index.html`) | trong `index.html` | trong `index.html` | — |

Khuôn `.mjs` có nhân vật (`mkt-reel-nhan-vat`, project autoshorts): chữ trên hình ở `build/scenes.mjs` (tiêu đề, chip, nhãn nguồn "Ảnh chụp…", hoá đơn, dấu mộc), `build/captions.mjs` (cột hiện: số viết bằng số, cột đọc: chữ như lời), `SHOT` trong `build/data.mjs` (ngày kiểu Anh "Oct 31, 2026"), và **`H.thou` trong `build/shared.mjs` đổi dấu chấm nghìn → dấu phẩy** (bản đầu hiện "1.184"). Sau `node build/build.mjs`, quét chữ Việt trong `index.html` + `compositions/*.html` (bỏ `<script>`, `<style>`, chú thích) — phải ra 0 — rồi soi snapshot: chữ tiếng Anh dài hơn, hai chỗ bị tràn (hoá đơn, nhãn minh hoạ chui dưới khung 9:16) → rút gọn chữ. Ảnh Codex có thể có chữ tiếng Việt vẽ sẵn (vd màn TV menu "Cài đặt"). Soi bằng mắt từng ảnh, cần thì nhờ Codex vẽ lại bản tiếng Anh.

## 4. Giữ nguyên

Ảnh (trừ ảnh có chữ vẽ sẵn), logo, nhân vật, clip Grok và demo, nhạc nền, tiếng hiệu ứng, bố cục, brand.

## 5. Đoạn kết 3 giây — bản tiếng Anh

**Đã có (31/10/2026):** `Hoang Video/00 Dùng chung/TH_Reel_Outro-Follow_9x16_EN_v01_20261031.mp4` (−16,1 LUFS) — project `~/Developer/hyperframes-projects/outro-tony-hoang-en/` (chép từ bản Việt): "Growth Systems Architect" · "+ Follow" → "✓ Following" · "For the **latest AI news**" · giọng `qFeS…` "Follow Tony Hoang for the latest AI news!" (2,03 s). Ghép: `OUTRO="<tệp EN>" bash $R/scripts/ghep-outro.sh <chính.mp4> <ra.mp4>`. Bản 16:9 tiếng Anh: chưa có.

Ghi chép cũ (trước khi có bản tiếng Anh):

Hai bản trong `Hoang Video/00 Dùng chung/` đều tiếng Việt, cả chữ lẫn giọng. Bản tiếng Anh đầu tiên:
1. Mở source của đoạn kết: `00 Dùng chung/source/outro-tony-hoang/` (9:16) hoặc `outro-tony-hoang-16x9/` (16:9).
2. Hỏi Hoàng câu chữ.
3. Đặt tên theo quy tắc brandkit, vd `TH_Reel_Outro-Follow_9x16_EN_v01_<YYYYMMDD>.mp4`.

## 6. Lưu

- Bản tiếng Anh vào **chính thư mục video**, tên `<chủ đề> (EN).mp4`.
- Viết hook tiếng Anh vào `<project>-en/nguon/hook.md`.
- Trước khi đóng gói: dời `nguon/storyboard.html` (+ `sb/`, `sb-tao.py`) của bản Việt ra `nguon/vi/` — không thì nó thành `storyboard (EN)/` chứa storyboard tiếng Việt. Mục 6 của `Kịch bản (EN).md` vẫn báo "chữ Việt N tệp" vì chú thích code — chỉ cần 0 chữ Việt **trên hình**.
- Đóng gói: `python3 -I $R/scripts/dong-goi-drive.py ~/Developer/hyperframes-projects/<tên>-en "<thư mục video>" --skill <skill> --ban EN`. Lệnh này ra `Kịch bản (EN).md`, `source (EN)/`, và `storyboard (EN)/` nếu có.
