---
type: system-spec
system_id: SYS-000          # trùng mã System Card
system_card: ""             # "‹System Card của hệ thống›"
framework_master: ""        # "‹Framework Master nguồn›" trong 3 CORE/04 Framework Master
version: 0.1
status: Draft               # Draft | Approved
owner: ""
approved_date: ""
created: {{date}}
---

# {{title}} — SYSTEM SPECIFICATION

Version: 0.1 · Status: Draft | Approved · Parent System: … · Owner: … · Ngày duyệt: …

## 01 System Name (Tên hệ thống)
## 02 Purpose (Mục đích)
## 03 Context (Bối cảnh)
## 04 Desired Outcome (Kết quả mong muốn)
## 05 Problem (Vấn đề) — Problem Statement + Problem Map
## 06 Boundary (Ranh giới) — Bắt đầu khi / Kết thúc khi / KHÔNG chịu trách nhiệm
## 07 Inputs (Đầu vào)
## 08 Outputs (Đầu ra)
## 09 Value Transformation (Chuyển hoá giá trị)
## 10 Capabilities (Năng lực hệ thống)
## 11 Modules (Mô-đun) — mỗi module: Purpose · Input · Process · Output · Không làm
## 12 Master Architecture (Kiến trúc tổng thể) — sơ đồ
## 13 Workflows (Luồng công việc) — ít nhất một end-to-end từ ví dụ thật
## 14 Decision Rules (Quy tắc quyết định) — IF…THEN…
## 15 Human Roles (Vai trò con người)
## 16 AI Roles (Vai trò AI)
## 17 Automation Roles (Vai trò tự động hoá)
## 18 Authority (Quyền hạn) — được / không được / cần phê duyệt
## 19 Data Model (Mô hình dữ liệu)
## 20 Source of Truth (Nguồn chuẩn)
## 21 States (Trạng thái) — state machine
## 22 Exceptions (Ngoại lệ) — Exception → Xử lý an toàn
## 23 Metrics (Chỉ số thành công) — Metric · Ngưỡng · Cách đo
## 24 MVS Scope (Phạm vi phiên bản tối thiểu)
## 25 Technology Architecture (Kiến trúc công nghệ) — Capability → Technology → Tool

## APPROVED DECISIONS (Quyết định đã duyệt)
## OPEN QUESTIONS (Câu hỏi còn mở)
## ASSUMPTIONS (Giả định)
## NON-GOALS (Không nằm trong phạm vi)

## Change Log
| Version | Ngày | Thay đổi | Bằng chứng | Người duyệt |

---
**Quy tắc cho Claude Code khi nhận Spec này:** implement đúng kiến trúc; việc đầu tiên là Implementation Plan; không tự đổi kiến trúc — tạo Architecture Change Request; AI/automation không vượt Authority ở mục 18.
