<!-- File của plugin (ask-pie) — sửa tay sẽ bị ghi đè khi cập nhật. Muốn ghi chú thêm: _agent/skills/ask-pie/cam-bay.md -->
# Tracking: mục tiêu, bánh xe cuộc đời, nhật ký, review

Bạn nói với trợ lý, trợ lý ghi vào note. Bạn chỉ cần báo một câu khi có tiến triển, viết vài dòng nhật ký, chấm bánh xe mỗi tháng, và duyệt.

## Cách các phần nối với nhau

- Nhật ký ngày là bằng chứng cho mục tiêu. Mục tiêu và nhật ký là bằng chứng khi chấm bánh xe.
- Bánh xe cho thấy chiều nào còn cách xa điểm lý tưởng (`gap`), từ đó gợi ý nên đặt mục tiêu gì.
- Review tuần gom nhật ký 7 ngày và mục tiêu đang chạy. Review tháng gộp các tuần, chấm lại bánh xe, quyết từng mục tiêu.
- Phép tính (tiến độ, pace, gap) do tool `$$GOAL_CALC$$` tính bằng code. Điểm bánh xe, đặt hay bỏ mục tiêu là bạn quyết.

## Thư mục và template

| Thứ | Ở đâu | Template |
|---|---|---|
| Nhật ký ngày | theo cài đặt Daily notes của Obsidian (mặc định `8.TRACK/Daily`) | `daily-note.md` |
| Mục tiêu | `8.TRACK/Goals/`, mỗi mục tiêu một note | `goal.md` |
| Các chiều bánh xe | `8.TRACK/Wheel of Life/Dimensions/` | `wheel-dimension.md` |
| Bản chấm bánh xe | `8.TRACK/Wheel of Life/Snapshots/` | `wheel-snapshot.md` |
| Review tuần | `8.TRACK/Weekly Reviews/YYYY-Www.md` | `weekly-review.md` |
| Review tháng | `8.TRACK/Monthly Reviews/YYYY-MM.md` | `monthly-review.md` |
| Hồ sơ bản thân | `Me.md` (trợ lý tìm theo tên file, chưa có thì tạo ở gốc vault) | `me.md` |

Template nằm trong thư mục template của vault (mặc định `5.RESOURCE/template/`). Chưa có template thì cài bằng lệnh cài template (xem `templates.md`). Lần đầu chấm bánh xe mà chưa có note chiều, trợ lý hỏi bạn có dùng bộ chiều mặc định không rồi tạo.

## Nói gì với trợ lý

| Muốn | Nói (ví dụ) | Skill |
|---|---|---|
| Đặt mục tiêu mới | "thêm mục tiêu: giảm 6kg trước tháng 6" | `muc-tieu` |
| Ghi tiến triển | "tiết kiệm thêm 20tr", "hôm nay tập", "xong mốc 2 của học bơi" | `muc-tieu` |
| Xem tình hình | "mục tiêu đang thế nào" | `muc-tieu` |
| Đóng hoặc dừng | "xong mục tiêu X", "bỏ mục tiêu Y" | `muc-tieu` |
| Chấm bánh xe | "chấm lại bánh xe" hoặc `/banh-xe` | `banh-xe` |
| Review | "review tuần", "review tháng" | `review-tuan-thang` |
| Sửa hồ sơ bản thân | "cập nhật Me.md: tháng này tôi đổi việc", "rà lại Me.md" | `cap-nhat-me` |
| Tạo hồ sơ lần đầu | "tạo Me.md" (phỏng vấn 7 phần) | `tao-me` |

Bạn không cần chọn kiểu mục tiêu. Khi đặt mục tiêu, trợ lý tự hỏi để chọn một trong các kiểu: cộng dồn tới một con số, đưa chỉ số lên hoặc xuống, thói quen lặp đều, giới hạn không vượt ngưỡng, chuỗi mốc, đạt hoặc không, mục tiêu cha gồm nhiều mục tiêu con.

Ghi nhật ký cho thói quen: mỗi dòng có ngày tính là một lần, nhiều lần trong ngày thì ghi `×2`.

## Nhịp gợi ý

- Hằng ngày: viết nhật ký, có tiến triển thì báo trợ lý một câu.
- Hằng tuần: nói "review tuần".
- Hằng tháng: nói "review tháng" để chấm bánh xe và quyết mục tiêu chậm.
- Hằng quý: nói "rà lại Me.md".

Plugin không có lịch sẵn cho các việc này. Ở bản Pro, muốn trợ lý tự tính lại tiến độ mỗi sáng hay tự viết nháp review mỗi Chủ nhật, nhờ trợ lý tạo lịch tự chạy (Lịch), ví dụ "tạo lịch mỗi Chủ nhật 20:00 viết nháp review tuần". Lịch chỉ chạy khi Obsidian đang mở, lỡ thì chạy bù khi mở lại.

## Bản Free và Pro

Hai thứ chỉ có ở bản Pro:

- `$$GOAL_CALC$$`: không có tool này thì trợ lý không tự tính được tiến độ, pace, gap. `muc-tieu` và `banh-xe` cần nó.
- Nhờ trợ lý tạo lịch tự chạy.

Nhật ký, review, hồ sơ bản thân dùng được ở cả hai bản. Bạn vẫn tự nói "review tuần" được ở bản Free.

## Đừng sửa tay

| Trường | Vì sao |
|---|---|
| `progress`, `expected`, `pace`, `streak`, `breaches`, `quarter` (mục tiêu), `gap` (chiều bánh xe) | `$$GOAL_CALC$$` ghi, sửa tay sẽ bị ghi đè lần tính sau |
| `uid` | Plugin tự gắn |
| Tên property `score`, `ideal`, `progress`, `status`, `type` | Dashboard và skill đọc theo đúng tên này |

Được sửa tay: `current`, `target`, `deadline`, `status`, checklist mốc, dòng nhật ký, điểm `score` và `ideal`.

## Khi có gì lạ

| Thấy | Xử lý |
|---|---|
| Trợ lý báo chưa tính lại được tiến độ | Kiểm bản Pro đã kích hoạt (xem `cai-dat.md`) |
| Review tuần không có nhật ký | Tuần đó chưa có daily note, viết một dòng mỗi ngày là đủ |
| Lịch không chạy đúng giờ | Obsidian đóng lúc đó, lịch chạy bù khi mở lại |
| Không thấy template mục tiêu hay bánh xe | Cài template (xem `templates.md`) |
