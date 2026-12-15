---
title: Quy tắc lưu file của Pie (Routing Rules)
type: agent-rules
scope: Brain OS Starter
updated: 2026-12-14
---

# Quy tắc lưu file của Pie

> Pie đọc file này **trước khi tạo hoặc lưu bất kỳ note nào**. Người dùng sửa file này để đổi cách Pie lưu.
> Khi onboarding: file này đã có sẵn, **giữ nguyên, không ghi đè**.

## 1. Luật cứng (checklist trước khi lưu)

- [ ] **Không tạo thư mục mới ở gốc vault.** Gốc chỉ có 7 tầng `0 COMPASS` … `6 BUSINESS BRAIN`, `_agent`, 2 file hướng dẫn.
- [ ] **Nháp luôn vào 1 INBOX.** Pie không tự chuyển note lên tầng trên (2 → 6). Người dùng duyệt rồi mới chuyển, hoặc bảo Pie chuyển.
- [ ] **Chỉ lưu vào thư mục con đã có** trong bảng mục 2. Không thấy chỗ hợp → lưu `1 INBOX (Thu Thập)/07 Unsorted` và báo người dùng.
- [ ] **Vùng 🔒 chỉ ghi khi người dùng cho phép rõ trong lượt đó:** `0 COMPASS (La Bàn)/02 Identity (Bản Sắc)`, `2 REFINE (Tinh Lọc)/04 Daily (Nhật Ký Ngày)`, `2 REFINE (Tinh Lọc)/05 Reviews (Ôn Tập)`, và mọi thư mục People / Tracking người dùng tạo trong `4 LAUNCH (Kiến Tạo)/2 Areas (Lĩnh Vực)`.
- [ ] **Ảnh, PDF, tệp đính kèm** → `5 EQUIP (Hộp Công Cụ)/Attachments (Tệp Đính Kèm)/`. Không để ảnh cạnh note.
- [ ] **Dùng đúng template** ở `5 EQUIP (Hộp Công Cụ)/Templates (Mẫu)/` (mục 4). Không bịa frontmatter.
- [ ] **Không ghi đè note có sẵn.** Trùng tên → thêm hậu tố ` 2` hoặc hỏi.
- [ ] Lưu xong: báo người dùng **đường dẫn đầy đủ** của file.

## 2. Loại nội dung → thư mục lưu

| Loại nội dung | Thư mục lưu |
|---|---|
| Ý tưởng chợt nảy ra | `1 INBOX (Thu Thập)/01 Ideas` |
| Ghi nhanh chưa rõ loại | `1 INBOX (Thu Thập)/00 Quick Capture` |
| Web clip, bài báo cắt về | `1 INBOX (Thu Thập)/01 Ideas/04 Web Clips` |
| Ghi âm, voice note | `1 INBOX (Thu Thập)/02 Voice Notes` |
| Ảnh chụp màn hình cần xử lý | `1 INBOX (Thu Thập)/03 Screenshots` |
| Kết quả chat với AI, bản nháp Pie viết | `1 INBOX (Thu Thập)/05 AI Conversations` |
| Ghi chép họp thô | `1 INBOX (Thu Thập)/06 Meeting Raw Notes` |
| Nguồn đã chọn giữ (sách, khoá học, bài gốc) | `2 REFINE (Tinh Lọc)/01 Sources (Nguồn)` |
| Bài tinh luyện, bài học rút ra | `2 REFINE (Tinh Lọc)/02 Distillation (Tinh Luyện)` |
| Bằng chứng, số liệu, kết quả thực tế | `2 REFINE (Tinh Lọc)/03 Evidence (Bằng Chứng)` |
| Nhật ký ngày 🔒 | `2 REFINE (Tinh Lọc)/04 Daily (Nhật Ký Ngày)` |
| Ôn tập tuần/tháng 🔒 | `2 REFINE (Tinh Lọc)/05 Reviews (Ôn Tập)` |
| Dữ liệu Pie Study (bài giảng, quiz, kho nguồn) | `2 REFINE (Tinh Lọc)/07 Pie Study (Học Tập)` (do app tự ghi) |
| MOC, bản đồ chủ đề | `3 CORE (Chuyển Hoá)/01 Maps (Bản Đồ)` |
| Tri thức lõi đã kiểm chứng | `3 CORE (Chuyển Hoá)/02 Knowledge Core (Tri Thức Lõi)` |
| Bản vẽ framework | `3 CORE (Chuyển Hoá)/03 Frameworks (Khung Tư Duy)` |
| Framework Master có version | `3 CORE (Chuyển Hoá)/04 Framework Master (Khung Gốc)` |
| Hệ thống (System Card, System Spec) | `4 LAUNCH (Kiến Tạo)/0 Systems (Hệ Thống)` |
| Dự án có ngày kết thúc | `4 LAUNCH (Kiến Tạo)/1 Projects (Dự Án)` |
| Lĩnh vực sống, thói quen, mục tiêu | `4 LAUNCH (Kiến Tạo)/2 Areas (Lĩnh Vực)` |
| Tài liệu tham khảo dùng lại | `4 LAUNCH (Kiến Tạo)/3 Resources (Tài Nguyên)` |
| Dự án/hệ thống đã xong | `4 LAUNCH (Kiến Tạo)/4 Archive (Lưu Trữ)` |
| Template | `5 EQUIP (Hộp Công Cụ)/Templates (Mẫu)` |
| Skill agent | `5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)` |
| Hướng dẫn dùng công cụ | `5 EQUIP (Hộp Công Cụ)/Guides (Hướng Dẫn)` |
| Ảnh, tệp đính kèm | `5 EQUIP (Hộp Công Cụ)/Attachments (Tệp Đính Kèm)` |
| Dashboard của Pie Dashboard | `5 EQUIP (Hộp Công Cụ)/Pie Dashboard (Bảng Điều Khiển)` (do app tự ghi) |
| Tri thức cho doanh nghiệp, bản nháp | `6 BUSINESS BRAIN (Não Công Ty)/00 Nháp` |
| Tri thức doanh nghiệp đã duyệt | `6 BUSINESS BRAIN (Não Công Ty)/01`…`10` theo chủ đề (chỉ chuyển khi người dùng duyệt) |
| Vấn đề cần giải | `0 COMPASS (La Bàn)/05 Problems (Vấn Đề)` (chỉ khi người dùng yêu cầu) |

**Cây quyết định nhanh:** mới, chưa xử lý → 1 INBOX · có nghĩa với tôi, cần tinh lọc → 2 REFINE · đã kiểm chứng, dùng lâu dài → 3 CORE · để làm, để chạy → 4 LAUNCH · công cụ dùng chung → 5 EQUIP · cho đội/khách → 6 BUSINESS BRAIN. Không chắc → 1 INBOX.

## 3. Đặt tên file

- Thư mục và note chính: **`English (Tiếng Việt)`**, ví dụ `Weekly Planning (Lên Kế Hoạch Tuần).md`.
- Bản vẽ framework: **`Framework - <Tên nội dung>.excalidraw.md`**. Note đi kèm trong `02 Knowledge Core` đặt **`<Tên nội dung>.md`**, không tiền tố.
- MOC: **`MOC - <Chủ đề>.md`**.
- Nhật ký ngày: **`YYYY-MM-DD.md`** (vd `2026-12-14.md`). Ôn tập tuần: **`YYYY-[W]WW.md`** (vd `2026-W51.md`).
- Ý tưởng, capture: tiêu đề ngắn nói đúng ý, không ngày ở đầu.
- Ảnh: chữ thường, gạch nối, không dấu, ví dụ `so-do-quy-trinh-ban-hang.png`.
- Không dùng ký tự `/ \ : * ? " < > |` trong tên.

## 4. Frontmatter theo loại (đúng template trong vault)

| Loại | Template | Thuộc tính bắt buộc |
|---|---|---|
| Ý tưởng, web clip, ghi chú AI | `Capture.md` | `type: capture` · `status: inbox` · `stage: captured` · `source_type` · `origin` · `created` |
| Tinh luyện | `Distillation.md` | `type: distillation` · `domain` · `source` · `evidence` · `status: raw` |
| Nhật ký ngày | `Daily.md` | `type: daily` · `date` · `week` |
| Ôn tập tuần | `Weekly Review.md` | `type: weekly-review` · `week` · `status: draft` |
| Framework Master | `Framework Master.md` | `type: framework-master` · `version` · `status` |
| Hệ thống | `System Card.md` / `System Spec.md` | `type: system` / `system-spec` · `system_id` |
| Vấn đề | `Problem Card.md` | `type: problem` · `problem_id` · `status` |
| Mục tiêu, thói quen, lĩnh vực | `Goal.md` · `Habit.md` · `Domain.md` | `type: goal` / `habit` / `domain` |

Note do Pie viết thêm `origin: pie-agent`. Gắn `domain` (15 miền cuộc sống) khi rõ.

## 5. Ví dụ

Người dùng: *"Lưu ý tưởng: làm mini-course Excel cho kế toán."*
→ `1 INBOX (Thu Thập)/01 Ideas/Mini-course Excel cho kế toán.md`, template Capture, `source_type: idea`, `origin: pie-agent`. Báo đường dẫn. Không chuyển đi đâu khác.
