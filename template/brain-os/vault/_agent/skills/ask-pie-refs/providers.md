<!-- FILE TỰ SINH bởi scripts/gen-ask-pie-refs.cjs — file của plugin, sửa tay sẽ bị ghi đè khi cập nhật. Muốn ghi chú thêm: _agent/skills/ask-pie/cam-bay.md -->
# Provider (nhà cung cấp model)

Mỗi profile = 1 provider + model + key/đăng nhập. Tạo ở Cài đặt › Mô hình AI › Profile › "Thêm profile mới", chọn preset bên dưới rồi đăng nhập hoặc dán key. Danh sách model lấy trực tiếp từ provider nên không liệt kê ở đây.

| Preset | Loại provider | Cách kết nối |
|---|---|---|
| ChatGPT Subscription (OAuth) | `chatgpt-oauth` | Đăng nhập tài khoản gói thuê bao (OAuth), không cần API key |
| Muse (Meta) — gói Muse hoặc API key | `muse` | Gói Muse (đăng nhập) hoặc API key |
| Grok (xAI Subscription OAuth) | `grok-oauth` | Đăng nhập tài khoản gói thuê bao (OAuth), không cần API key |
| Gemini Code Assist (OAuth) | `gemini-oauth` | Đăng nhập tài khoản gói thuê bao (OAuth), không cần API key |
| Antigravity (OAuth) | `antigravity-oauth` | Đăng nhập tài khoản gói thuê bao (OAuth), không cần API key |
| OpenAI | `openai-compatible` | API key của nhà cung cấp |
| Anthropic Claude | `anthropic` | API key của nhà cung cấp |
| Anthropic Claude (Subscription OAuth) | `anthropic-oauth` | Đăng nhập tài khoản gói thuê bao (OAuth), không cần API key |
| Google Gemini | `google` | API key của nhà cung cấp |
| Ollama (local) | `ollama` | Chạy model trên máy (cài Ollama), không cần key |
| OpenRouter | `openai-compatible` | API key của nhà cung cấp |
| Groq | `openai-compatible` | API key của nhà cung cấp |
| DeepSeek | `openai-compatible` | API key của nhà cung cấp |
| OpenCode Go | `opencode-go` | API key của nhà cung cấp |
| OpenCode Zen | `opencode-zen` | Model miễn phí: không cần key |
| Custom OpenAI-compatible | `openai-compatible` | Tự nhập Base URL + API key (dịch vụ chuẩn OpenAI) |

## Engine CLI (Claude Code, Codex, Antigravity, OpenCode)

- Dùng được tool của Pie (tìm trong vault, đọc note…) qua Pie MCP; tool hiện trên thẻ như lượt thường. Xem `ket-noi.md`.
- Chạy được ở chế độ Tự động: việc ngoài phạm vi đi qua bộ xét, hành động không hoàn tác được luôn hỏi. Engine API và CLI dùng chung một bảng quyền (Cài đặt › Quyền & riêng tư › Chế độ quyền).
- Cửa sổ context của engine CLI tự lấy từ CLI; có ô để chỉnh tay trong profile.
- Trên Windows Pie tự tìm 4 engine này nếu cài bằng installer chính thức (xem `cai-dat.md`).
