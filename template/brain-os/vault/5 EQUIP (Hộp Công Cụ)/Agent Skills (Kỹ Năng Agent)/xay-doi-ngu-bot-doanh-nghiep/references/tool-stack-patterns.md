# Thiết kế tool stack theo vai trò

## Mục lục

1. Trạng thái chuẩn
2. Trường bắt buộc
3. Blueprint Full 16
4. Nguyên tắc cấp quyền
5. Kiểm định

## 1. Trạng thái chuẩn

| Trạng thái | Nghĩa |
|---|---|
| `live` | Đã kết nối, có quyền và đã xác minh dùng được |
| `configured` | Đã khai báo cho vai trò nhưng chưa chắc connection/grant cuối đã sẵn sàng |
| `approval-required` | Có thể dùng nhưng mỗi hành động ghi/tốn tiền cần duyệt |
| `backend` | Worker/hệ thống gọi phía sau; bot không nhận secret hoặc gọi trực tiếp |
| `proposed` | Kiến trúc đề xuất, chưa áp dụng |
| `blocked` | Thiếu đăng nhập, credential, quyền hoặc đang lỗi |

Không suy diễn `configured` thành `live`. Một integration dùng chung đã kết nối không đồng nghĩa mọi bot có grant.

## 2. Trường bắt buộc

Với mỗi công cụ, ghi:

```text
Tên:
Nhóm: core | model | data | production | qc | fallback
Mục đích:
Trạng thái:
Quyền: read | ask | write | backend-only
Chi phí/ngân sách:
Dữ liệu được đọc/ghi:
Fallback:
Owner/cổng duyệt:
```

## 3. Blueprint Full 16

| Vai trò | Tool stack mẫu |
|---|---|
| Owner | OpenMausBot, Approvals, Vault, studio KOL/nội dung, Meta Business Suite |
| Orchestrator | OpenMausBot, Composio, browser/computer, Second Brain (vault Obsidian), Codex/Claude |
| CEO/Operations | Bảng nhiệm vụ / quyết định / đề xuất, Sheets/Drive/Docs, kho dữ liệu doanh nghiệp, dashboard |
| Executive Assistant/PMO | Gmail, Calendar, Tasks, Drive/Docs, cộng đồng học viên, reminders |
| R&D | công cụ theo dõi xu hướng, Apify backend, Grok/browser fallback, NotebookLM, web search |
| Marketing | Search Console, Sheets/Drive, growth dashboard, campaign skills |
| Content | Công cụ soạn bài / Facebook, studio KOL/nội dung, Docs/Drive, Pexels, brand skills |
| Trend Scout | công cụ theo dõi xu hướng, Apify, browser/Grok, Facebook/Ad Library/TikTok/Threads/Instagram |
| Editor/Producer | Google Flow / công cụ video AI khác, HeyGen, HyperFrames, FFmpeg, Whisper, công cụ dựng reel, stock/audio tools |
| Design | ChatGPT Images, studio KOL/nội dung, fal.ai/Higgsfield, Pexels, brand assets |
| Ads | Meta Ads read-only tools, Sheets, ads analytics, Composio when verified |
| Academy/Product | NotebookLM, Docs/Drive, slide/visual tools, translation |
| Customer Care | Zalo/email/CRM/care dashboard, Sheets/Docs, FAQ/knowledge base |
| Technology | health/monitoring, Git/GitHub, terminal, Composio, deploy/rollback systems |
| Developer | Codex/Claude Code, terminal, Git/GitHub, tests/CI, thư viện skill |
| Finance | ERP/P&L, Sheets/Drive, budgets, finance data |
| People/Agent Performance | Calendar/Docs/Drive, roster, scorecard, skill library |

Đây là blueprint; thay công cụ theo hạ tầng người dùng. Không sao chép tài khoản, secret hoặc quyền riêng của tổ chức mẫu.

## 4. Nguyên tắc cấp quyền

1. Cấp `read` trước, nâng `ask/write` sau khi có cổng duyệt và bài test.
2. Giữ token thu thập dữ liệu ở backend worker; không phân phát cho từng bot.
3. Công cụ tốn tiền phải có hạn mức, idempotency và bằng chứng từng job.
4. Tách người làm và người kiểm ở code, ads, tài chính, video và nội dung ra ngoài.
5. Dùng một nguồn chuẩn cho mỗi dữ liệu: CRM cho khách, ERP cho tài chính, studio KOL/nội dung cho persona, repository cho code.
6. Ghi fallback không làm tăng quyền: stock thay AI video, draft thay auto-send, browser read-only thay API write.

## 5. Kiểm định

- Thử từng connection bằng thao tác đọc vô hại.
- Kiểm tra bot không thấy ứng dụng ngoài phạm vi.
- Thử lệnh ghi/tốn tiền khi chưa duyệt và xác minh bị chặn.
- Thử công cụ chính lỗi và chạy fallback.
- Ghi ngày kiểm tra, tài khoản nhãn chung và kết quả; không ghi credential.
- Cập nhật sơ đồ khi tool, grant hoặc trạng thái kết nối thay đổi.
