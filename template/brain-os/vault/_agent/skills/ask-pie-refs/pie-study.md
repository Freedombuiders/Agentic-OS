<!-- File của plugin (ask-pie) — sửa tay sẽ bị ghi đè khi cập nhật. Muốn ghi chú thêm: _agent/skills/ask-pie/cam-bay.md -->
# Tự học theo lộ trình và Pie Study

Pie Agent có bộ skill dạy học theo lộ trình: dựng lộ trình từ nguồn chuẩn, dạy từng bài, chấm mức hiểu có bằng chứng, ghi tiến độ. Pie Study là một plugin Obsidian riêng, cài thêm, để xem bản đồ bài học, ôn thẻ, làm quiz, đọc bài giảng và bấm nút học cùng trợ lý. Bộ skill học chạy được cả khi không cài Pie Study.

## Vòng học

1. Dựng lộ trình: nói "lộ trình mới" hoặc "học lĩnh vực mới" (skill `curriculum`). Trợ lý hỏi mục tiêu, hỏi và lấy nguồn chuẩn (mục lục thật của sách hay tài liệu), chia thành các bài theo mục lục, tạo file lộ trình.
2. Học: nói "học tiếp" hoặc "bắt đầu học" (skill `study`). Trợ lý chọn bài kế, dạy bằng `learning-mode` (hỏi gợi mở, bạn tự giải thích lại, nhớ chủ động), rồi chấm mức hiểu.
3. Ghi: chỉ khi có bằng chứng và bạn duyệt, trợ lý mới ghi mức hiểu vào bài, cập nhật bảng tiến độ và sổ học.
4. Ôn: nói "ôn bài" hoặc "topic nào tới hạn". Bài đạt mức nắm cơ bản thì có lịch ôn kế tiếp.

## Mức hiểu

Mỗi bài có 17 kiểu hiểu (rubric trong `learning-mode`). Đủ 5 kiểu lõi (bản chất, cơ chế, áp dụng, phân biệt, dạy lại) là 🟢 nắm cơ bản. Đủ 17 là ✅ master. Trường `learn_understood` của bài chỉ do skill học ghi, sau khi bạn duyệt.

## Nói gì với trợ lý

| Muốn | Nói (ví dụ) | Skill |
|---|---|---|
| Lộ trình mới cho một lĩnh vực | "lộ trình mới", "học lĩnh vực mới", "tạo curriculum" | `curriculum` |
| Đặt mục tiêu cho lộ trình đã có, soạn bài cho một mục nguồn | "đặt mục tiêu lộ trình", "soạn bài cho mục" | `curriculum` |
| Làm bài kiểm cuối của lộ trình (tự đối chiếu tiêu chí) | "làm bài cuối lộ trình" | `muc-tieu` |
| Học bài kế, ôn, xem tiến độ | "học tiếp", "ôn bài", "tiến độ học" | `study` |
| Kiểm nhanh bài mình nói đã biết, chấm bài tự luận | "tôi biết rồi kiểm tra tôi", "chấm bài tự luận" | `cham-hieu` |
| Đóng gói bài đã học thành quest để ôn | "đóng gói quest", "cập nhật quest" | `quest` |
| Rút mục lục nguồn, kiểm link hỏng, chuyển sách PDF/EPUB vào vault, thêm nguồn | "rút mục lục nguồn", "kiểm lại nguồn", "chuyển sách", "thêm nguồn vào kho" | `kho-nguon` |
| Gắn sơ đồ, canvas, mindmap vào bài, vẽ sơ đồ khái niệm | "gắn học liệu", "vẽ sơ đồ khái niệm cho …" | `hoc-lieu-so-do` |
| Chỉ muốn được giảng kỹ một chủ đề, không theo lộ trình | "bật learning mode", "giải thích đến khi tôi hiểu" | `learning-mode` |

## File nằm ở đâu

| Thứ | Ở đâu |
|---|---|
| Lộ trình | `8.TRACK/Learning/curriculum-<lĩnh vực>.md` |
| Sổ học, sơ đồ của lĩnh vực | `8.TRACK/Learning/<lĩnh vực>/` |
| Bảng tiến độ mọi bài | `8.TRACK/Learning/learning-progress.md` (bảng tự sinh từ frontmatter, đừng sửa tay) |
| Kho nguồn, mục lục nguồn | `2 REFINE (Tinh Lọc)/07 Pie Study (Học Tập)/kho-nguon.json`, `2 REFINE (Tinh Lọc)/07 Pie Study (Học Tập)/nguon/` |
| Bài giảng, quiz, kết quả luyện tập (plugin Pie Study) | `2 REFINE (Tinh Lọc)/07 Pie Study (Học Tập)/lectures/`, `2 REFINE (Tinh Lọc)/07 Pie Study (Học Tập)/quiz/`, `2 REFINE (Tinh Lọc)/07 Pie Study (Học Tập)/practice/` |

Tiến độ của mỗi bài nằm ở các trường `learn_*` trong frontmatter của note bài. Bảng tiến độ và Pie Study đều đọc từ đó.

## Pie Study

- Mở bằng nút mũ tốt nghiệp ở thanh bên hoặc lệnh "Mở Pie Study". Các màn chính: Bản đồ, Tổng quan, Bài học, Sổ học, Lộ trình mới, cùng phần ôn thẻ, quiz, bài giảng.
- Lệnh "Quiz note đang mở" dùng cho note bài học đang xem: đã có quiz thì mở ra, chưa có thì gửi lệnh nhờ trợ lý soạn quiz.
- Nút học cùng trợ lý gửi thẳng lệnh vào khung chat của Pie Agent. Việc này cần Pie Agent bản Pro. Bản Free hoặc chưa cài Pie Agent thì Pie Study chép lệnh vào clipboard để bạn dán vào khung chat.
- Pie Study tự ghi hai file hướng dẫn cho trợ lý: `2 REFINE (Tinh Lọc)/07 Pie Study (Học Tập)/huong-dan-soan-bai-giang.md` và `2 REFINE (Tinh Lọc)/07 Pie Study (Học Tập)/huong-dan-soan-quiz.md`. Đó là khuôn để trợ lý soạn bài giảng và quiz mà Pie Study đọc được.

## Khi có gì lạ

| Thấy | Xử lý |
|---|---|
| Bấm nút trong Pie Study mà khung chat không nhận | Kiểm bản Pro đã kích hoạt (xem `cai-dat.md`). Lệnh đã được chép, dán tay vào khung chat |
| Trợ lý không chịu chia bài | Lộ trình cần mục lục thật của nguồn trước, nhờ "rút mục lục nguồn" (`kho-nguon`) |
| Bài học rồi mà tiến độ không đổi | Trợ lý chỉ ghi mức hiểu khi có bằng chứng và bạn duyệt; nói "tiến độ học" để xem |
| Không thấy skill học | Lấy bản skill mới: Cài đặt › Hệ thống › Bản Pro & cập nhật › "Đồng bộ nội dung từ bản mới" |
