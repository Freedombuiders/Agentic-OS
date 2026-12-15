<!-- File của plugin (ask-pie) — sửa tay sẽ bị ghi đè khi cập nhật. Muốn ghi chú thêm: _agent/skills/ask-pie/cam-bay.md -->
# Folder `_agent/` — bộ não của trợ lý

Tạo lúc `/onboarding`. Người dùng đọc được hết; nên để trợ lý/plugin tự ghi các file đánh dấu *(máy)*.

## Luật & điều hướng

| File | Để làm gì |
|---|---|
| `CLAUDE.md` | Khế ước vận hành: tính cách, luật bất biến của vault. Người dùng sửa được. |
| `mode-routing.md` | Chọn luồng (query/ingest/lint/express…) và skill cho từng loại yêu cầu. |
| `workflows.md` | 4 workflow cốt lõi + quy ước ghi log. |
| `routing-rules.md` | Bảng chọn folder đích cho note mới (theo cấu trúc vault của bạn). |
| `templates.md` | Danh mục template và khi nào dùng. |
| `source-tiers.md` | Độ tin cậy của các nguồn (người dùng tự bồi đắp). |

## Skill

| Đường dẫn | Để làm gì |
|---|---|
| `skills/<tên>.md` | Thân một skill — trợ lý nạp khi cần. |
| `skills.md` | Bảng skill *(máy — tự sinh từ frontmatter, không sửa tay)*. |
| `skills/<tên>/cam-bay.md` | Cạm bẫy/bài học của skill đó (vòng tự cải thiện hoặc người dùng ghi). |
| `skills/ask-pie-refs/` | Tài liệu về chính Pie Agent *(máy — tự cập nhật theo plugin)*. |

## Bản đồ vault & nhật ký *(máy)*

| File | Để làm gì |
|---|---|
| `index.md` | Danh sách note wiki để tra nhanh (trợ lý tìm trong đó, không nạp hết). |
| `folders.md` | Cấu trúc folder chi tiết. |
| `log.md` | Nhật ký mọi thay đổi trợ lý làm — append-only, để truy vết. |
| `maintenance-report.md` | Báo cáo đợt bảo trì gần nhất. |

## Trí nhớ

| Đường dẫn | Để làm gì |
|---|---|
| `memory/` (bản cũ: `memory.md`) | Điều trợ lý ghi nhớ về người dùng và cách làm việc — xem/xoá được. |
| `user.md` | Bản cache hồ sơ người dùng của tính năng Honcho cũ (đã gỡ) — Pie không còn đọc hay ghi, xoá được. |
| `ledgers/`, `ledger-state.md` | Sổ cái claim: nguồn của từng ý trong note, tính `confidence` *(máy)*. |

## Dữ liệu chạy *(máy)*

| Đường dẫn | Để làm gì |
|---|---|
| `chats/` | Lưu hội thoại. |
| `context-archive/` | Phần hội thoại dài đã cất khỏi prompt khi nén. |
| `backups/` | Bản sao trước khi trợ lý sửa/đè file (`.bak`). |
| `pie-schedules/` | Kết quả các lịch tự chạy. |
| `projects/` | Cấu hình tab dự án (chỉ sửa qua giao diện plugin). |
| `images/` | Ảnh tạo ra (mặc định). |
| `live-voice/kich-ban/` | Kịch bản luyện Live Voice (người dùng tự sửa). |

Không xoá cả folder `_agent/`: trợ lý sẽ mất luật, skill và trí nhớ — phải `/onboarding` lại.
