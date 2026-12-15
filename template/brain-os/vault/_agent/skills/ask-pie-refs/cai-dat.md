<!-- File của plugin (ask-pie) — sửa tay sẽ bị ghi đè khi cập nhật. Muốn ghi chú thêm: _agent/skills/ask-pie/cam-bay.md -->
# Cài đặt & các tình huống thường gặp

## Mở Pie Agent

- Mở bảng chat ở cạnh phải (icon Pie Agent trên thanh công cụ). Cài đặt của Pie Agent: Cài đặt Obsidian › Pie Agent.
- Nói tiếng Việt tự nhiên, hoặc gõ `/` để hiện menu lệnh nhanh (`/help` xem toàn bộ lệnh).

## Lần đầu dùng

1. Tạo profile model: Cài đặt › Mô hình AI › Profile › "Thêm profile mới" → chọn preset (xem `providers.md`) → đăng nhập hoặc dán API key → chọn model.
2. Chạy `/onboarding`: trợ lý hỏi tên, cách xưng hô, vault dùng để làm gì, rồi tạo bộ não `_agent/` (luật, skill, workflow, bản đồ folder). Xem `thu-muc-agent.md`.
3. Từ đó cứ nói việc cần làm. Trợ lý có hỏi duyệt trước khi ghi/sửa vault hay không tuỳ Cài đặt › Quyền & riêng tư › Chế độ quyền › "Chế độ quyền mặc định": Hỏi trước / Tự sửa note / Tự động.

## Đổi provider / model

- Thêm profile mới cho provider mới (bước 1 ở trên), rồi chọn ở Cài đặt › Mô hình AI › Profile › "Profile đang dùng" hoặc dropdown trên header chat.
- Danh sách model lấy trực tiếp từ provider; thiếu model mới thì mở profile, bấm «⟳ Fetch models».

## Bản Pro

- Kích hoạt: Cài đặt › Hệ thống › Bản Pro & cập nhật › nhập "Member key" → "Cập nhật lên bản Pro mới".
- Có bản mới: thông báo hiện trong Obsidian, bấm "Cập nhật Pro ngay" (hoặc nút "Cập nhật lên bản Pro mới"). Skill/template MỚI tự được thêm vào vault; tài liệu của skill này tự cập nhật.
- Skill/template đã có trong vault KHÔNG tự đè (vì có thể đã sửa): muốn lấy bản mới → Cài đặt › Hệ thống › Bản Pro & cập nhật › "Đồng bộ nội dung từ bản mới" (Nâng cao), tick từng mục; bản cũ được backup.
- `/upgrade`: bù các file mới còn thiếu (không ghi đè).

## Lệnh hay dùng

- `/onboarding` thiết lập lại · `/upgrade` bù file thiếu · `/sync-context` sinh CLAUDE.md + AGENTS.md ở gốc vault cho AI khác đọc · `/reflect` rút kinh nghiệm phiên.
- Ghi note: `/concept` `/note` `/daily` `/book` `/meeting`; nguồn: `/url` `/yt` `/active` `/folder` `/batch`.
- Bảo trì: `/lint` · xuất bài: `/express` · việc cá nhân: `/task` `/done` `/tasks` `/report` (cần trỏ file bảng việc trong hồ sơ).

## Windows

- Pie chạy trên Windows. Với 4 engine CLI (Claude Code, Codex, Antigravity, OpenCode) cài bằng installer chính thức, Pie tự tìm ra chương trình, không cần chỉ đường tay.
- Lệnh shell trên Windows chạy bằng Git Bash nếu máy có; không có thì dùng PowerShell. Trên Windows lệnh chạy không có Sandbox, nên mỗi lệnh đều hiện thẻ nêu nguyên văn lệnh để bạn duyệt.
- Note có đường dẫn tiếng Việt đọc ghi bình thường. Thay đổi file trong vault của một lượt hoàn tác được; thứ ngoài vault thì không.

## OCR PDF scan (docling)

- Đính kèm một PDF scan (ảnh chụp trang, không có lớp chữ): nếu máy có docling, Pie tự OCR, chia khúc cho sách dày, chạy nền và nhớ kết quả nên lần sau đọc ngay. Máy chưa có docling thì không OCR được.
- Cài docling (pip), rồi Cài đặt › Kết nối › Chạy chương trình trên máy › Chương trình › bấm "Dò tìm". Trên Windows, Dò tìm thấy cả python và docling cài bằng pip.
- Trên Windows docling chạy không có Sandbox,, nên mỗi lần OCR hiện thẻ xin duyệt.
- Hành động `pdf.ocr` dùng chung cho đính kèm PDF và skill `book-to-vault` (xem `skills.md`).

## Chèn tin vào lượt đang chạy

- Khi trợ lý đang làm, gõ thêm rồi nhấn Enter: tin được chèn vào lượt đang chạy để trợ lý đọc ở bước kế tiếp. Trên thẻ hàng chờ có nút "Dừng và gửi" khi tin không chèn được.
- Chèn được với cả 4 engine CLI (Claude Code, Codex, Antigravity, OpenCode) và engine API.
- Không chèn được (dùng "Dừng và gửi"): tin bắt đầu bằng `/` (lệnh), tin có ảnh hoặc tệp đính kèm gửi qua engine CLI, tin có tệp / note / thư mục đính kèm ở engine API, và lượt không có người ngồi (goal, lịch, bảo trì).

## Điện thoại

- Pie Agent chạy trên Obsidian mobile. Tính năng cần chương trình trên máy (Ollama, whisper.cpp local, chạy lệnh trên máy, yt-dlp) chỉ có trên máy tính — trên điện thoại chọn engine/provider qua mạng. Google Workspace chạy được trên điện thoại (token đi theo Obsidian Sync); MCP từ xa đăng nhập OAuth cũng dùng được trên điện thoại.
