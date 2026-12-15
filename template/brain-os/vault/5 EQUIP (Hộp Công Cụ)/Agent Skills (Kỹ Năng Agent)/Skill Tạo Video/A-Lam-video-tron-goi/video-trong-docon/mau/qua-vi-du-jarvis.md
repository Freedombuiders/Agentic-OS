Quà từ **Trọng Docon** cho các anh/chị đã bình luận **JARVIS** 👇

**OpenJarvis** là dự án mã nguồn mở của phòng nghiên cứu AI Stanford (Hazy Research và Scaling Intelligence Lab, Stanford SAIL). Nó biến laptop của mình thành một trợ lý kiểu Jarvis: bộ não AI chạy ngay trên máy, chỉ gọi lên cloud khi thật cần. Giấy phép Apache-2.0, dùng miễn phí. Lúc mình kiểm tra (04/12/2026) repo có hơn 20 nghìn sao trên GitHub.

👉 **Repo chính chủ:** https://github.com/open-jarvis/OpenJarvis
👉 **Tài liệu:** https://open-jarvis.github.io/OpenJarvis/

## Cách 1 · Không phải dân code: nhờ Claude Code cài giùm

1. Mở Claude Code (bản trên máy tính hoặc dòng lệnh).
2. Dán link repo ở trên rồi gõ: `Install this for me, then set up the morning-digest preset`
3. Claude Code sẽ hỏi trước khi chạy lệnh. Đọc qua rồi bấm cho phép.

## Cách 2 · Tự cài bằng một dòng lệnh (khoảng 3 phút)

- **macOS · Linux · WSL2:** `curl -fsSL https://open-jarvis.github.io/OpenJarvis/install.sh | bash`
- **Windows:** `irm https://open-jarvis.github.io/OpenJarvis/install.ps1 | iex`
- **Muốn có giao diện:** tải bản cài .dmg / .exe ở https://github.com/open-jarvis/OpenJarvis/releases/latest

Bộ cài tự lo Python, Ollama và một model khởi đầu. Gõ `jarvis` để bắt đầu trò chuyện; `jarvis doctor` để xem tình trạng cài.

## Dựng bản tin buổi sáng như trong video

```
jarvis init --preset morning-digest-mac --force
jarvis connect gdrive      # một lần đăng nhập Google: Gmail, Lịch, Tasks
jarvis connect oura        # nhẫn Oura để đọc giấc ngủ (không có thì bỏ qua)
jarvis digest --fresh      # tạo và đọc bản tin đầu tiên
jarvis digest --schedule "0 6 * * *"   # tự chạy 6 giờ sáng mỗi ngày
```

Máy Linux dùng `morning-digest-linux`. Trên Mac, iMessage và Apple Music đọc được luôn, không cần cài thêm. Khi trò chuyện, chỉ cần nói "Good morning" là Jarvis đọc bản tin.

## Muốn đúng 0 đồng thì để ý giọng đọc

Bộ não AI (model Qwen chạy qua Ollama) chạy trên laptop nên không tốn tiền. Riêng **giọng đọc** mặc định dùng dịch vụ cloud (Cartesia, OpenAI hoặc ElevenLabs), cần API key và có thể tính phí. Hai cách giữ 0 đồng:
- Đặt `tts_backend = "kokoro"` trong mục `[digest]` để đọc bằng giọng chạy ngay trên máy.
- Hoặc dùng `jarvis digest --text-only` để chỉ đọc chữ.

Giọng cloud còn gửi nội dung bản tin (có thể có email, lịch của mình) lên nhà cung cấp, nên dùng Kokoro cũng an toàn dữ liệu hơn.

## Ba lưu ý trước khi cài

1. Jarvis đọc được email, lịch, tin nhắn của mình. Thử trên máy cá nhân trước, chưa nối tài khoản công ty.
2. Đăng nhập Google cần một OAuth client ID riêng; làm theo hướng dẫn trong tài liệu: https://open-jarvis.github.io/OpenJarvis/user-guide/morning-digest/
3. Model càng lớn thì càng cần RAM. Máy yếu thì giữ model khởi đầu bộ cài đã chọn.

Với doanh nghiệp, đây là bước đầu của một **Agentic OS**: trợ lý gom việc mỗi sáng, rồi đến đội agent cho từng phòng ban. Anh/chị dựng xong bản tin đầu tiên thì bình luận dưới bài này để cả cộng đồng cùng học nhé.

📚 **Học thêm miễn phí trong mục Courses:** đã vào cộng đồng Freedom Builders là bạn học được các khoá 7 ngày xây bộ não thứ hai với Obsidian, 7 ngày học Claude, 7 ngày dùng ChatGPT, 7 ngày xây kênh Facebook, AI Affiliate Marketing và Vận hành nội dung Facebook với Muse. Bấm **Courses** ở thanh bên trái để bắt đầu.
