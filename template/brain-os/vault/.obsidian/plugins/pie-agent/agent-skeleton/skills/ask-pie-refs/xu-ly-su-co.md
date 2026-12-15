<!-- File của plugin (ask-pie) — sửa tay sẽ bị ghi đè khi cập nhật. Muốn ghi chú thêm: _agent/skills/ask-pie/cam-bay.md -->
# Xử lý sự cố & "sao không thấy mục X"

## Mục chỉ hiện trong điều kiện nhất định

- **Chọn effort (mức suy nghĩ)** chỉ hiện với: ChatGPT/Codex (đăng nhập OAuth), OpenAI API gốc (`api.openai.com`), Google Gemini (API key hoặc OAuth). Provider khác (Anthropic, Antigravity, OpenCode, Ollama, Grok, Muse, dịch vụ chuẩn OpenAI khác) không hiện — đây là chủ đích, không phải lỗi.
- **Mục con** chỉ hiện khi bật mục cha (vd Nguồn embedding, API key chỉ hiện khi đã bật Tìm theo nghĩa). Khung Cài đặt ghi "N mục nữa hiện khi …".
- **Mục Nâng cao / Thử nghiệm** nằm trong phần gập Nâng cao của mỗi khối.
- Không tìm thấy: dùng ô tìm ở đầu trang Cài đặt.

## Model

- **Thiếu model mới trong danh sách**: danh sách được lưu lại lúc lấy; mở profile bấm «⟳ Fetch models».
- **OpenCode Zen chỉ hiện model miễn phí** (tên kết thúc `-free` hoặc `big-pickle`); model trả phí dùng qua OpenCode Go hoặc provider gốc.
- **Trả lời rỗng / ngắt giữa chừng**: thường do provider hết hạn mức hoặc model quá tải — thử lại, hoặc đổi model/profile.
- **Không đọc được ảnh**: model phải hỗ trợ vision (bật trong profile) — chọn model có vision.

## Đọc / ghi file

- **Trợ lý không đọc được thư mục cấu hình Obsidian** (`.obsidian/`): bị chặn có chủ đích để bảo vệ key/token. Hỏi về cài đặt → dựa trên tài liệu này.
- **Trợ lý báo không được ghi vào folder X**: xem Cài đặt › Quyền & riêng tư › Phạm vi vault (folder Riêng tư / Chỉ đọc / Folder được ghi) và Chế độ quyền.
- **Note của người dùng có `llm_managed: false`** thì trợ lý không sửa/xoá — đúng thiết kế.

## Skill / nội dung

- **Không thấy skill mới sau khi cập nhật Pro**: chạy `/upgrade` (bù file thiếu). Skill đã có muốn lấy bản mới → "Đồng bộ nội dung từ bản mới" (xem `cai-dat.md`).
- **Bảng skill trong `_agent/skills.md`** là bảng tự sinh từ frontmatter skill — không sửa tay; plugin tự dựng lại khi bảo trì.

## OCR PDF scan không chạy

- **Chưa cài docling**: cài docling rồi bấm Cài đặt › Kết nối › Chạy chương trình trên máy › Dò tìm. Chưa cài thì Pie không OCR.
- **Đã cài mà vẫn không chạy**: chưa bấm Dò tìm, hoặc Chạy chương trình trên máy đang tắt.
- **Windows**: docling chạy không Sandbox nên Pie hiện thẻ xin duyệt trước mỗi lần OCR; không duyệt thì không chạy.
- **Thư mục `out_dir` đã có file**: Pie không ghi đè file có sẵn trong thư mục kết quả. Muốn OCR lại thì dùng thư mục khác hoặc dọn thư mục cũ.
- Chỉ có trên máy tính.

## Thẻ hỏi lệnh shell

- Engine API chạy được lệnh shell trong vault. Mỗi lệnh hiện thẻ nêu nguyên văn lệnh để bạn duyệt; bấm "Luôn" để cho theo mẫu lệnh an toàn, xoá mục ở Cài đặt › Quyền & riêng tư › Chế độ quyền › "Việc đã cho phép luôn luôn" để hỏi lại.
- Lệnh chạy không Sandbox (Windows) thì ô nhập đổi màu đỏ. Lệnh nguy hiểm bị chặn ở chế độ Tự động.
- Ở chế độ Tự động, việc bộ xét chặn (ngoài yêu cầu, không hoàn tác được) làm lượt dừng và hiện thẻ "Bộ xét chặn … Cho chạy lần này?" ở ô nhập. Bấm "Cho chạy" thì việc chạy và trợ lý dùng kết quả ngay trong lượt; bấm "Không" thì trợ lý đi cách khác.
- Thẻ "Việc bị chặn" cuối lượt chỉ còn cho lượt tự chạy không có người (goal, lịch): bấm "Cho chạy" nếu bạn muốn cho.

## Tin chèn giữa lượt không vào

- Không chèn được thì dùng "Dừng và gửi" (dừng lượt hiện tại rồi gửi tin). Các trường hợp: tin bắt đầu bằng `/`, tin có ảnh hoặc tệp đính kèm gửi qua engine CLI, tin có tệp / note / thư mục đính kèm ở engine API, lượt không có người ngồi (goal, lịch, bảo trì).

## Kết nối dịch vụ

- Xem `ket-noi.md` (danh mục dịch vụ, đăng nhập, nhập MCP, thẻ Kết nối lại).

## Khác

- Lỗi mạng tạm thời: bật Cài đặt › Mô hình AI › Hội thoại dài › "Tự thử lại khi lỗi mạng tạm thời" (nằm trong phần gập Nâng cao).
- Tính năng chỉ có trên máy tính: xem mục "Điện thoại" trong `cai-dat.md`.
