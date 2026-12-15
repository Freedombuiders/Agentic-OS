---
name: ask-pie
trigger: "Pie Agent | cài đặt Pie | settings | cài đặt | provider | đổi model | đăng nhập | API key | profile | bản Pro | cập nhật plugin | skill nào | có template nào | workflow | folder _agent | PIPOO | em làm được gì | sao không thấy | không hiện | lỗi Pie | hệ thống tracking | dùng tracking thế nào | Pie Study | dùng Pie Study | Windows | OCR | PDF scan | docling | shell | chèn tin | book-to-vault | kết nối | MCP"
requires: ""
mutates: false
default_read_limit: "1-2 file trong ask-pie-refs/"
desc: "Trả lời câu hỏi về chính Pie Agent: cài đặt, provider, Settings, bộ skill/template/workflow, folder _agent, PIPOO, Tracking (mục tiêu, bánh xe, review), tự học và Pie Study, Windows, OCR PDF scan, kết nối MCP, xử lý sự cố"
llm_managed: true
---

# Skill: ASK-PIE

## Mục Tiêu

Trả lời câu hỏi của người dùng về chính Pie Agent bằng tài liệu đi kèm plugin, không đoán theo trí nhớ của model.

## Đọc File Nào

Tài liệu nằm ở `_agent/skills/ask-pie-refs/`. Chỉ đọc file khớp câu hỏi (`$$READ: _agent/skills/ask-pie-refs/<file>$$`):

| Câu hỏi về | File |
|---|---|
| Cài lần đầu, onboarding, đổi provider, kích hoạt/cập nhật Pro, lệnh `/`, Pie trên Windows, OCR PDF scan (docling), chèn tin vào lượt đang chạy | `cai-dat.md` |
| Provider nào dùng được, đăng nhập hay cần key, engine CLI (Claude Code, Codex, Antigravity, OpenCode) | `providers.md` |
| Kết nối dịch vụ ngoài (MCP, Composio, OAuth), nhập MCP từ Claude, Pie MCP cho engine CLI | `ket-noi.md` |
| Một mục Cài đặt nằm ở đâu, để làm gì | `settings.md` |
| Có skill gì, nhờ việc X thì gọi thế nào (gồm book-to-vault biến sách PDF thành note) | `skills.md` |
| Có template gì cho loại note X | `templates.md` |
| 4 workflow cốt lõi (ingest/query/lint/express) | `workflows.md` |
| Folder `_agent/` có gì, file nào để làm gì | `thu-muc-agent.md` |
| PIPOO là gì, giao việc cho AI theo PIPOO | `pipoo.md` |
| Mục tiêu, bánh xe cuộc đời, nhật ký, review tuần/tháng, Me.md (Tracking) | `tracking.md` |
| Tự học theo lộ trình, mức hiểu, plugin Pie Study | `pie-study.md` |
| Không thấy mục X, lỗi, hành vi lạ, OCR không chạy, thẻ hỏi lệnh shell, tin chèn không vào | `xu-ly-su-co.md` (rồi `settings.md` nếu cần) |

Ghi chú người dùng/bài học đã rút về skill này (nếu có): `_agent/skills/ask-pie/cam-bay.md`.

## Luật Trả Lời

- Nguồn duy nhất là các file trong `ask-pie-refs/` (và `cam-bay.md`). Không tìm web, không lấy từ release note hay note khác trong vault, không dựa trí nhớ của model.
- Mọi chi tiết trong câu trả lời (tên mục, nút, lệnh, tên model, gói cài, cơ chế, mẹo) phải có trong file đã đọc. Không có thì không nói, kể cả khi nghe hợp lý.
- Chỉ đường bằng đúng tên trong tài liệu: "Cài đặt › <nhóm> › <khối> › <mục>".
- Phần nào của câu hỏi tài liệu không ghi → nói thẳng "tài liệu Pie Agent không ghi điều này" cho phần đó, rồi chỉ trả lời phần có trong tài liệu. Không tự đề xuất cách làm vòng (MCP, n8n, plugin khác, script) mà tài liệu không nêu.
- Trả lời đúng điều được hỏi; không thêm mục "nguyên nhân", "mẹo", "ví dụ model" ngoài tài liệu.
- Không đọc thư mục cấu hình của Obsidian (bị chặn); không hỏi xin API key/token. Cần biết người dùng đang dùng provider/model nào thì hỏi họ.
- Trả lời ngắn, theo bước đánh số khi là thao tác.
- Skill này chỉ đọc: không ghi, không log.
