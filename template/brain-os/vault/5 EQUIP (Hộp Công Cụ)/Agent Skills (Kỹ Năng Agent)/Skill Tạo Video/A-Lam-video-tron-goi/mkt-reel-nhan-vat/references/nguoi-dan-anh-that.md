# Người dẫn là ẢNH THẬT (không hoạt hình) — KOL Genie (31/10/2026)

Đọc khi `kol.json` có `"nguoi_dan": "anh-that"`. Phần còn lại của quy trình giống bộ hoạt hình.

Khi KOL đã có kho ảnh chụp (KOL Studio): chọn 8–9 ảnh có cử chỉ / biểu cảm khác nhau (ưu tiên nền trơn) → tách nền bằng `rembg` (`birefnet-portrait` cho tóc dài, nền rối) lên nền trắng 1024, đáy người chạm đáy → `<bộ>/<tư thế>-goc.png`. Sau đó y hệt bộ hoạt hình, chỉ khác:
- prompt miệng / mắt: `python3 $K/scripts/tao-prompt.py "<PERSONA>" prompts --anh-that` (giữ ảnh chụp, da, tóc, ánh sáng);
- khớp: `khop.py … --anh-that` với `--with 'opencv-python-headless<5'` (tìm mặt bằng bộ nhận diện khuôn mặt — tay, vest màu kem không bị nhận nhầm là da); ảnh nửa người mặt nhỏ → khai tay `mat.json`;
- `cat.json` tự đặt: hệ số = KH / s, s = min(0,72, 230 / bề ngang mặt) để đầu cùng cỡ mà ảnh nửa người không che nội dung.
- sau `khop.py` chạy `scripts/mem-mep.py <bộ>` (làm mờ mép cắt thẳng); khung cắt phải lấy trọn đầu; xoá vật thể sót bằng tay.
- Mọi video (hoạt hình hay ảnh thật): có nhạc nền `assets/audio/bgm.wav` (HeyGen `search_audio_sounds`), ghi nguồn `NGUON-NHAC.md`.
- **Thêm dáng cảm xúc cho người dẫn ảnh thật** (ảnh kho ít, lặp, áo lẫn lộn): Codex vẽ tờ ảnh chụp 3 × 2 (`ve-anh.py`, 1536×1024, nền trắng, cùng trang phục, nửa người cắt ngang ngực, tay trọn trong ô) với 2–3 ảnh kho làm ảnh mẫu; vẽ 2 bản mỗi tờ, chọn tờ giống nhất rồi dùng **tờ đã chọn làm ảnh mẫu 1** cho tờ sau (không thì tóc / mặt lệch). Rồi `cat-to.py` → `scripts/anh-that.py tach` → `ve-hang-loat.sh` (miệng / mắt) → `khop.py --anh-that` → `anh-that.py than` → `mem-mep.py`. Đặt tên dáng như bộ hoạt hình (`vay-chao`, `chi-ngang`, `nhun-vai`, `buon`, `xuc-dong`…) để khuôn nhận. Mẫu: Genie `to/prompts/to-a.md`, `to-b2.md`.
Mẫu đầy đủ: `~/Github/freedom_os/kol-reel/kol/genie/` (`chon-anh.json` = ảnh nguồn + khung cắt từng tư thế).
