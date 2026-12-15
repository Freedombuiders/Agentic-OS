<!-- FILE TỰ SINH bởi scripts/gen-ask-pie-refs.cjs — file của plugin, sửa tay sẽ bị ghi đè khi cập nhật. Muốn ghi chú thêm: _agent/skills/ask-pie/cam-bay.md -->
# Bộ template

Template cài vào thư mục template của vault (mặc định `5.RESOURCE/template`, đổi được trong hồ sơ người dùng). Cài bằng lệnh cài template hoặc nhờ trợ lý; tạo note mới thì trợ lý chọn template phù hợp (skill `template-system`).

## Template note

| Template | Dùng khi | File |
|---|---|---|
| Concept — Khái niệm | Định nghĩa "X là gì": bản chất, cơ chế, ví dụ, phạm vi. | `concept.md` |
| Pattern — Mẫu hình | Giải pháp lặp lại đủ mạnh (rule of 3) để dùng lại. | `pattern.md` |
| Framework — Khung | Khung cấu trúc để phân tích/quyết định/triển khai (vd SWOT, OKR). | `framework.md` |
| Method — Phương pháp | Quy trình các bước "làm thế nào" (HOW), có input → output. | `problem-driven-method.md` |
| Principle — Nguyên tắc | Luật bất biến để ra quyết định (DECIDE), dạng câu mệnh lệnh. | `problem-driven-principle.md` |
| Tool — Công cụ | Phần mềm/SaaS cụ thể: pricing, pros/cons, alternatives để adopt/drop. | `problem-driven-tool.md` |
| Symptom — Triệu chứng | Dấu hiệu đang gặp, chưa rõ nguyên nhân gốc. | `problem-driven-symptom.md` |
| Problem — Vấn đề mới | Vấn đề cần giải, có outcome đo được ("giải xong trông thế nào"). | `problem-driven-new-problem.md` |
| Hub — Cụm vấn đề | Điều hướng 1 cluster gồm nhiều problem cùng area. | `problem-driven-hub.md` |
| Hub cha — Area lớn | Gom nhiều hub con cho một lĩnh vực lớn. | `problem-driven-hub-cha.md` |
| Daily — Nhật ký ngày | Ghi chép hằng ngày: việc quan trọng, capture, review. | `daily-note.md` |
| Meeting — Biên bản họp | Mỗi quyết định có owner + deadline để đẩy thành task. | `meeting-note.md` |
| Project log — Log dự án | Theo dõi dự án: milestones, cập nhật hằng tuần. | `project-log.md` |
| People — Hồ sơ người | Profile 1 người + lịch sử tương tác để nhớ context. | `people-profile.md` |
| Book — Tóm tắt sách | Highlights + ý giữ lại để promote thành concept. | `book-highlights.md` |
| GitHub repo | Track repo open-source: health signals, license, intent adopt/fork. | `github-repo.md` |
| MOC — Map of Content | Bản đồ điều hướng cho một cluster note. | `moc.md` |
| Ghi chú nhanh — Capture | Capture thô vào inbox, chưa atomic; promote sau. | `ghi-chu-nhanh.md` |
| Prompt template — Prompt tái dùng | Đóng gói 1 prompt tái sử dụng: mục đích, input, template, output, debug checklist. | `prompt-template.md` |
| YouTube — Bóc tách video | Distill transcript video: TL;DR, luận điểm, framework, mốc thời gian cần xem hình, phản biện. | `youtube-distill.md` |
| Minto — Output thuyết phục | Viết theo Minto Pyramid: pitch, report, proposal. | `minto-note.md` |
| Goal — Mục tiêu | Một mục tiêu cá nhân (7 kiểu đo); trường tiến độ do $$GOAL_CALC$$ tính. | `goal.md` |
| Wheel — Chiều bánh xe | Một chiều của bánh xe cuộc đời: điểm hiện tại, lý tưởng, gap. | `wheel-dimension.md` |
| Wheel — Bản chấm | Bản chấm bánh xe tại một ngày, để so lịch sử. | `wheel-snapshot.md` |
| Review tuần | Gom daily + mục tiêu của một tuần (ISO, thứ Hai đầu tuần). | `weekly-review.md` |
| Review tháng | Gộp các review tuần + chấm bánh xe + quyết mục tiêu. | `monthly-review.md` |
| SOP — Quy trình vận hành | Quy trình lặp lại có owner, tần suất, 6 trụ, failure mode và tiêu chí xong đo được; tạo qua skill sop-creator. | `sop.md` |
| Me — Hồ sơ bản thân | Hồ sơ 'tôi là ai' để AI hiểu user; tạo qua skill tao-me. | `me.md` |

## Tài liệu tham chiếu đi kèm

| Tên | Nội dung | File |
|---|---|---|
| Quy ước tạo note (taxonomy) | Tham chiếu: giá trị type/status/area/tags hợp lệ. | `quy-uoc-tao-note.md` |
| Hướng dẫn dùng template | Tham chiếu: decision tree chọn template + so sánh. | `huong-dan-su-dung-template.md` |
| 7 nhóm quan hệ (linking) | Tham chiếu: 7 nhóm quan hệ semantic để justify link giữa các note. | `7-nhom-quan-he-note.md` |
