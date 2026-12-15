---
name: mkt-review-dai-ngang-kho-canh
description: Từ một video mẫu (thường là review dự án bất động sản trên YouTube) → học cách dựng, cắt cảnh dùng lại thành KHO CẢNH có chỉ mục nguồn và quyền trên Drive, → viết kịch bản mới giọng Tony (anh chị) đã kiểm nguồn, → dựng video REVIEW DÀI NGANG 16:9 bằng HyperFrames với bản đồ OSM nền navy (zoom, ghim, đường nối, khoảng cách), Pexels, thẻ số, bảng chấm, phụ đề tô số, giọng LucyLab và đoạn kết 16:9. Dùng khi Hoàng hoặc Chị Linh gửi link video mẫu và nói "học cách dựng video này", "cắt cảnh làm kho", "làm video review ngang về dự án/tiện ích", "review dự án có bản đồ", "làm lại chủ đề này dạng 16:9". Không dùng cho Reel 9:16 (reel-motion-video, mkt-reel-nhan-vat), lồng tiếng video người khác (mkt-long-tieng).
---

# Review dài ngang 16:9 từ kho cảnh

Bổ sung cho `mkt-video-dai-ngang` (đọc nó trước: giọng 0.9 + nghỉ 0.25 s, đoạn kết `scripts/ghep-outro-ngang.sh`, không ảnh tĩnh 20 s đầu, thư mục Drive). Skill này thêm phần **kho cảnh**, **bản đồ** và **kiểm nguồn**. KHÔNG dùng khuôn Reel hay đoạn kết dọc cho video ngang.

Script mẫu đã chạy thật (2026-11-12, Happy Home Tràng Cát): thư mục làm việc `review-dai-ngang/` của bot video-editor, bản sao ở Drive `Chị Linh/Review Tràng Cát 16x9 (2026-11-12)/source/` (scripts/, hf/build/, nguon/, ban-do/). Sao chép sang dự án mới rồi sửa, không sửa bản gốc.

## Môi trường máy Hoàng
- `/usr/bin/python3` bị chặn bởi giấy phép Xcode → dùng `/opt/homebrew/bin/python3 -I` hoặc `uv run -q --with numpy --with pillow python3 -I`. Script shell gọi `python3` → chạy với `PATH=/opt/homebrew/bin:$PATH`.
- whisper-cli + `~/.cache/whisper-cpp/ggml-large-v3-turbo-q5_0.bin`. Whisper chạy cả file hay BỎ ĐOẠN và bịa câu "Hãy subscribe cho kênh Ghiền Mì Gõ" → kiểm theo khúc 10–60 s, chỗ nghi thì cắt đúng từng câu theo `moc-cau.json`.

## Quy trình
1. **Tải mẫu** (mkt-tai-video, yt-dlp). Whisper lấy lời chỉ để hiểu ý; không chép câu chữ.
2. **Học cách dựng**: `scripts/do-shot.py` (dò cú cắt bằng chênh lệch khung, ra shots.json) + `to-shot.py` (tờ ảnh) → ghi nhịp cắt, nhóm cảnh (flycam, stock cảm xúc, bản đồ đồ hoạ, thẻ số, căn mẫu, người dẫn), chữ chèn, ghi chú các chỗ mẫu nói sai.
3. **Kho cảnh**: `scripts/cat-kho.py` cắt mỗi cảnh dùng được 2 bản: `01-clip-goc` và `02-clip-sach` (crop bỏ logo/phụ đề in sẵn — đo vị trí trên ảnh trước, ví dụ crop x=208), `03-anh-xem-nhanh`. Mã `TC###` + slug. Kiểm bằng tờ ảnh rằng bản sạch hết logo/phụ đề. Cảnh có chữ đồ hoạ của kênh mẫu vẫn còn chữ → ghi vào ghi_chu.
4. **Pexels**: tìm trang pexels.com/search/videos, đọc `__NEXT_DATA__` lấy id, tác giả, link tải (miễn phí, không API trả phí). Ghi `pexels/list.tsv` (pid, id, title, author, url, slug). Kiểm hình từng clip: loại cảnh lệch bối cảnh (vd lớp học nông thôn nước khác).
5. **Chỉ mục**: `scripts/chi-muc.py <W> <out>` → `chi-muc.csv` (utf-8-sig) + `chi-muc.md`: id, nhóm, tên, tags, nội dung, thời lượng, mốc nguồn, link `...&t=<s>s`, quyền, mục đích, file. Quyền: TC = "Nguồn YouTube – quyền chưa xác minh, không phải stock có giấy phép"; P = "Pexels License". README nêu rõ quy tắc quyền.
6. **Đưa kho lên Drive** đúng thư mục người dùng nêu (vd `My Drive/Chị Linh/Kho cảnh <chủ đề> (<ngày>)/`). Chỉ thêm thư mục mới, không chạm file cũ, kiểm không có `.env`.
7. **Kiểm nguồn trước khi viết**: `nguon/kiem-nguon.json` mỗi con số một mục (đúng/khác/không tìm thấy + link). Bẫy hay gặp ở video BĐS: gán lãi NH thương mại cho NHCSXH, "sát cảng/sát sân bay" phóng đại, tên công viên sai, hạn vay không có căn cứ, số phút di chuyển không có nguồn. Khoảng cách: toạ độ OSM Nominatim → đường chim bay, ghi rõ trên hình.
8. **Kịch bản** `nguon/kich-ban.json`: phần → câu {loi, chu, canh, nguon}. Hook ≈30 s: con số ai cũng hỏi → câu ít ai hỏi → lời hứa có công cụ ("N vòng trên bản đồ, anh chị tự chấm") → "Tony không bán, nguồn ghi trên màn hình". Thân: mỗi vòng = tiêu đề vòng + bản đồ + cảnh thật + kết luận vòng. Một mục "những con số hay nói nhầm". Chốt bằng bảng chấm + đúng 1 CTA (bình luận). Không giả trải nghiệm của Tony; chỗ chưa chắc nói "Tony chưa thấy văn bản…".
   - `canh`: `v:P##` / `v:TC###` / `map:<trạng thái>` / `the:<loại>`; câu liền nhau cùng `the:` được gộp một thẻ.
9. **Giọng**: LucyLab theo mkt-video-dai-ngang (đọc `.env` riêng, không in). `doc-am.json` cho tên riêng (Happy Home → "Hép pi hôm", AEON → "Ê ôn mon"…). Chèn nghỉ giữa câu → `moc-cau.json`; kiểm từng câu bằng whisper.
10. **Bản đồ**: `scripts/tile.py` tính dải ô OSM (z13 ≈ 56 px/km ở vĩ độ 21), tải ô tile.openstreetmap.org có User-Agent chung, tôn trọng giới hạn; `ghep-ban-do.py` ghép 2048×1024, đổi màu xám → dải navy `navy+(hi-navy)*t**12`, nước (11,13,28), ra `nen.png` + `poi.json` (toạ độ px Web Mercator). Luôn ghi "© OpenStreetMap contributors".
11. **Dựng** (HyperFrames, `npx hyperframes init hf -e blank --resolution landscape`):
    - `build/cat-clip.py`: cắt mỗi cảnh `v:` thành `assets/video/cNN.mp4` 1920×1080 30 fps không tiếng, dài = câu + 0.8 s, điểm vào theo dict DIEM (né đoạn có chữ/dấu chìm).
    - `build/dung.py` + `build/style.css` sinh `index.html`: video trong wrapper Ken Burns 1.0→1.09 có lia; crossfade 0.35 s; bản đồ = div camera 2048×1024 origin 0 0, `x=960−cx·k, y=540−cy·k` kẹp mép, zoom từ 0.86k, ghim dự án tím nhấp nháy, đường SVG vẽ bằng strokeDashoffset, nhãn km, vòng bán kính 1/5/10 km; thẻ số đếm, cột lãi suất, checklist câu hỏi, bảng chấm 5 dòng; tiêu đề VÒNG n/5 có chấm tiến độ; nhãn `chu` góc trái; nguồn góc phải ≥24 px; nhãn "Tư liệu minh hoạ" trên cảnh TC; phụ đề cụm ≥5–7 chữ, đổi số đọc thành chữ số, tô số và từ khoá #C9A7FF; SFX whoosh/pop/click-soft/riser/chime; nhạc `build/nhac.py` (tự tổng hợp) 0.16.
    - Thương hiệu: navy #131628, trắng, tím #6F00FF ít, #C9A7FF chữ nhấn, Be Vietnam Pro (@font-face), chuyển động 180–280 ms, không glow.
12. **Kiểm**: `npx hyperframes check --json` (sửa lỗi layout/contrast; cảnh báo "line_unread" do giọng nhanh có thể chấp nhận) → `snapshot --at …` xem từng cảnh: chữ chồng, cảnh lệch nội dung, chữ/dấu chìm kênh mẫu còn sót (đổi cảnh, đổi điểm vào hoặc crop).
13. **Render**: `npx hyperframes render --crf 21 -o tam.mp4` (~2 phút cho 3 phút video) → `PATH=/opt/homebrew/bin:$PATH bash <tony-brain>/.claude/skills/mkt-video-dai-ngang/scripts/ghep-outro-ngang.sh tam.mp4 "<tên>.mp4"`.
14. **Kiểm bản xuất**: ffprobe (1920×1080, 30 fps, h264/aac), tờ khung `fps=1/6,tile=6x6`, blackdetect + silencedetect, ebur128 (≈ −16 LUFS), whisper theo khúc. Báo rõ phần chỉ kiểm bằng máy (chưa nghe bằng tai).
15. **Giao**: `Kịch bản.md` (`scripts/viet-kich-ban.py`: công thức hook, lời + mốc, kiểm nguồn, lỗi mẫu đã sửa, quyền hình, cách render lại) + MP4 + `source/` (không node_modules, .hyperframes, .env) lên Drive. Không đăng mạng xã hội khi chưa được bảo rõ.

## Quy tắc quyền
- Ưu tiên Pexels hoặc cảnh tự quay/tự dựng. Cảnh cắt từ YouTube: "nguồn đã ghi, quyền chưa xác minh", gắn nhãn "Tư liệu minh hoạ", phải xin phép hoặc thay trước khi đăng công khai.
- Không đưa bí mật hay `.env` vào Drive/source.

## Đã chạy thật / chưa kiểm (lần đầu, 2026-11-12)
- Đã chạy: bước 1–15 trên video 867xErwHGYQ → kho 56 TC + 16 Pexels; video 184,5 s, −16 LUFS, peak −4,2 dBFS, check 0 lỗi runtime/audio.
- Chưa kiểm: nghe bằng tai; quyền dùng cảnh TC; khoảng cách đường đi thật (chỉ có đường chim bay); số/ngày ký QĐ 55/2026 Hải Phòng và Điều 48 NĐ 100/2024 đọc lại từ văn bản gốc; script chưa đóng gói thành lệnh chung — mỗi dự án phải sửa MAP/DIEM/thẻ trong dung.py.