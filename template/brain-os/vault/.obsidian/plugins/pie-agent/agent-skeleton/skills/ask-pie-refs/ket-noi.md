<!-- File của plugin (ask-pie) — sửa tay sẽ bị ghi đè khi cập nhật. Muốn ghi chú thêm: _agent/skills/ask-pie/cam-bay.md -->
# Kết nối dịch vụ ngoài (MCP)

Nằm ở Cài đặt › Kết nối › MCP (chi tiết từng mục: `settings.md`).

## Danh mục dựng sẵn

- 13 dịch vụ: Notion, Linear, Atlassian, Canva, Todoist, Airtable, ClickUp, monday, Dropbox, Sentry, Intercom, Stripe, Zapier. Thêm Composio (cổng nối nhiều dịch vụ). Có logo, chọn rồi bấm Thêm.
- Zapier và Composio là dịch vụ bên thứ ba nối tới nhiều dịch vụ khác.

## Đăng nhập

- MCP từ xa đăng nhập bằng OAuth chuẩn, trên máy tính và điện thoại. Không cần dán token.
- Chọn cấu hình mẫu rồi bấm Thêm, hoặc dán cấu hình MCP vào một ô để Pie tự kiểm tra.
- Nhập MCP sẵn có: "Nhập từ ứng dụng khác" → Claude Desktop hoặc Claude Code. Chỉ đọc khi bạn bấm, chỉ lấy danh sách server MCP, không đọc file đăng nhập.

## Trong chat

- Khi trợ lý cần một dịch vụ chưa nối, trong chat hiện thẻ "Kết nối". Hết hạn đăng nhập thì thẻ "Kết nối lại".

## Engine CLI và Pie MCP

- Engine CLI (Claude Code, Codex, Antigravity, OpenCode) dùng đủ tool của Pie (tìm trong vault, đọc note…) qua Pie MCP; tool hiện trên thẻ như lượt thường.
- Engine CLI dùng được kết nối ngoài của Pie qua Pie MCP theo quyền của chế độ; CLI không cầm token của dịch vụ.
- MCP bạn tự cấu hình trong chính CLI: mặc định Pie chặn, bật ở "Cho engine CLI" (`settings.md`).
