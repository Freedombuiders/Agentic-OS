# Làm bản tiếng Anh từ source đã đóng gói

Mỗi thư mục video có `source/` đủ để render lại (luật 3, `scripts/dong-goi.py`). Tác giả đã kiểm mở source ra không thiếu tệp, `npx hyperframes check` 0 lỗi — nhưng **chưa làm bản tiếng Anh nào thật**; lần đầu làm thì sửa tệp này theo số đo.

1. **Mở source ra project mới:**
   ```bash
   python3 -I $K/scripts/dong-goi.py mo "<THƯ MỤC VIDEO>/<ngày>/<chủ đề>" <thư mục project>/<tên>-en
   ```
   Lệnh chép `source/` và giải nén `<tên>.wav.m4a` → `<tên>.wav`; không ghi đè thư mục đã có tệp. Mục 6 của `Kịch bản.md` liệt kê tệp còn chữ tiếng Việt.
2. **Hỏi người dùng trước (a / b / c):** giọng tiếng Anh nào · dịch sát hay viết lại hook cho người xem nói tiếng Anh (nên viết lại theo `khung-hook.md`) · đăng ở đâu.
3. **Dịch:** lời đọc `nguon/loi-thoai.txt` (tiếng Anh viết bình thường, không viết theo âm) · chữ hiện trong khối NỘI DUNG của `build/dung.py` (`HIEN_*`, tên mục, chữ khoá). Ảnh Codex có thể có chữ tiếng Việt vẽ sẵn — soi bằng mắt, cần thì vẽ lại.
4. **Làm lại:** giọng → `scripts/nhep-moi.sh` (Rhubarb nhận tiếng Anh) → `build/dung.py` → kiểm → render (bước 5–9 của SKILL.md). Giữ nguyên ảnh, logo, nhân vật, nhạc, tiếng hiệu ứng, bố cục.
5. **Lưu:** `<chủ đề> (EN).mp4` trong chính thư mục video; đóng gói `dong-goi.py <project>-en "<thư mục video>" --skill mkt-reel-nhan-vat --ban EN` → `Kịch bản (EN).md`, `source (EN)/`. Đoạn kết tiếng Anh: dựng bản riêng.
