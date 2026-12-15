# 8 Thinking Maps (David N. Hyerle): khung và cách dựng bằng EXCALIDRAW_WRITE

Nguồn: ghi chú "8 Thinking Maps", "The <X> Map is used to…", "<X> Map - …" và các bản vẽ mẫu (Circle / Bubble / Double-Bubble / Tree / Brace / Flow / Multi-Flow / Bridge Map, kèm bản vẽ "… Map Example") của Visual Thinking Workshop (Zsolt Viczián), dựa trên sách "Visual Tools for Transforming Information into Knowledge" của David N. Hyerle. Phần hình học khung đo từ bản vẽ khung của workshop (không có chữ). Phần "dựng bằng EXCALIDRAW_WRITE" là của skill.

Thinking Maps là một ngôn ngữ hình gồm 8 map, mỗi map cho một việc tư duy; ghép tự do được. Mỗi map có một **khung** (khung tham chiếu: hình chữ nhật bao ngoài). Vẽ khung trước, rồi ghi **câu hỏi cốt lõi** ở đỉnh khung. Vẽ xong, người xem phải trả lời được câu hỏi đó.

## Bảng nhanh

| Việc tư duy | Map | Khung (hình học) | Câu hỏi đặt ở đỉnh khung |
|---|---|---|---|
| Định nghĩa trong bối cảnh | Circle | chủ đề ở vòng tròn nhỏ trong cùng, vòng tròn lớn hơn bao quanh chứa các danh từ bối cảnh, hình chữ nhật ngoài cùng = khung tham chiếu (nguồn) | "X là gì, trong bối cảnh nào?" † |
| Mô tả thuộc tính | Bubble | chủ đề ở giữa, các bong bóng quanh nó nối bằng đường, mỗi bong bóng một **tính từ** | "How would you describe X?" · "What are the basic qualities of X?" |
| So sánh, đối chiếu | Double-Bubble | hai chủ đề hai bên; bong bóng **giống nhau** ở giữa nối cả hai; bong bóng **khác nhau** ở hai phía, mỗi cái nối một chủ đề | "Giống và khác nhau ở đâu?" † |
| Phân loại, nhóm, liệt kê | Tree | nhóm lớn ở trên, nhóm con bên dưới, các mục liệt kê dưới mỗi nhóm (đường + chữ rời) | "What types of, or kinds of X…?" (câu mẫu của workshop) |
| Bộ phận của tổng thể | Brace | tổng thể bên trái, ngoặc nhọn sang các phần bên phải, phần con tiếp tục sang phải | "Gồm những phần nào?" † |
| Trình tự | Flow | các bước trái sang phải, bước con nằm dưới bước chính | "Điều gì xảy ra, theo thứ tự nào?" † |
| Nguyên nhân và hệ quả | Multi-Flow | sự kiện ở giữa, nguyên nhân dồn vào từ bên trái, hệ quả toả ra bên phải | "Vì sao sự kiện xảy ra, và dẫn tới gì?" † |
| Ví von, tương tự | Bridge | hai cặp từ nối nhau bằng một nhân tố liên hệ (thường là động từ) trên một đường cầu | "A với B NHƯ C với D" (vd "cry is to sob as job is to chore") |

† Câu hỏi do skill diễn đạt từ câu mô tả mục đích của map trong ghi chú gốc, không phải câu trích nguyên văn. Câu có ngoặc kép là câu mẫu của workshop.

## Dựng chung (mọi map)

1. **Khung:** một rectangle `backgroundColor: "transparent"`, ghi đủ `x, y, width, height`, không ghi `fixed` (khung là hình neo đầu tiên nên chỉ cần x, y; nó là khổ của map; đường kẻ theo frame vừa tạo trong cùng lần gọi bị từ chối, nên dùng rectangle làm khổ). Khung vừa đủ chứa map (khoảng 1100×600 cho map nhiều ô; khung cao hơn hẳn các hình bên trong bị bộ chấm báo "oversize").
2. **Câu hỏi:** text rời `at: {inside: "khung", align: "top"}`.
3. **Hình trong khung:** đặt bằng `at` (`inside` / `rightOf` / `below` / `near`), không tự tính x, y; hình trong khung chồng khung là hợp lệ (nằm trong nhau).
4. **Nối:** mũi tên / đường dùng `start.id`, `end.id` (đường không mũi tên: `type: "line"`).
5. Một nghĩa một màu (xem `color-wheel.md`); tối đa 3 màu; chữ ngắn 1-4 từ mỗi hình.

## Từng map

**Circle.** Khung → vòng lớn `ring` (ellipse, `at: {inside: "khung", align: "center"}`, 560×560) → vòng nhỏ `core` (ellipse 220×220, `at: {inside: "ring", align: "center"}`, label = chủ đề) → các danh từ bối cảnh là text / hình nhỏ `at: {inside: "ring", align: "top" | "top-left" | "top-right" | "left" | "right" | "bottom-left" | "bottom" | "bottom-right", pad: 30}` (tối đa 8) → nguồn / khung tham chiếu ghi ở `at: {inside: "khung", align: "bottom-left"}`.

```json
{"elements":[
 {"id":"khung","type":"rectangle","x":0,"y":0,"width":760,"height":760,"backgroundColor":"transparent"},
 {"id":"cau-hoi","type":"text","text":"Chủ đề là gì, trong bối cảnh nào?","at":{"inside":"khung","align":"top"}},
 {"id":"ring","type":"ellipse","width":560,"height":560,"backgroundColor":"transparent","at":{"inside":"khung","align":"center"}},
 {"id":"core","type":"ellipse","width":220,"height":220,"label":{"text":"Chủ đề"},"at":{"inside":"ring","align":"center"}},
 {"id":"b1","type":"text","text":"Danh từ 1","at":{"inside":"ring","align":"top","pad":30}},
 {"id":"b2","type":"text","text":"Danh từ 2","at":{"inside":"ring","align":"right","pad":30}}
]}
```

**Bubble.** Khung → chủ đề `core` ở giữa → 4-8 bong bóng ellipse quanh nó bằng `at: {rightOf | leftOf | above | below: "core", gap: 60}` (mỗi bong bóng một **tính từ**; phần còn lại dùng `near` + `side` góc) → mỗi bong bóng một `line` `start: core`, `end`: bong bóng.

**Double-Bubble.** Khung → hai chủ đề `a`, `b` (ellipse, `b` `rightOf a`, gap 360) → cột bong bóng GIỐNG nhau xếp `below` nhau ở giữa hai chủ đề, mỗi cái nối `line` tới cả `a` và `b` → bong bóng KHÁC nhau xếp cột bên ngoài (`leftOf a` cho khác của a, `rightOf b` cho khác của b), mỗi cái nối một `line` tới chủ đề của nó. Bước theo workshop: chọn hai chủ đề, ghi điểm giống ở giữa nối cả hai, ghi điểm khác ở hai phía nối một bên, rồi thêm chi tiết.

**Tree.** Khung → nhóm lớn `root` (rectangle) ở trên → nhóm con `rightOf` nhau dưới `root` (`below: "root"` cho cái đầu, các cái sau `rightOf` cái trước) → mỗi nhóm con nối `line` từ `root` → mục liệt kê là text rời `below` nhóm con, nối `line` từ nhóm con. Dùng đường + chữ rời, đừng bọc mọi mục trong hộp.

**Brace.** Khung → tổng thể `whole` (rectangle) bên trái → các phần `p1…pn` xếp `below` nhau bên phải (`rightOf: "whole"` cho `p1`, gap 160) → mỗi phần nối `line` từ `whole` (vẽ thành càng cua; Pie không có hình ngoặc nhọn, cần thì thêm text "{" cỡ lớn giữa `whole` và các phần) → phần con của một phần: `rightOf` phần đó, nối `line`.

**Flow.** Khung → các bước rectangle `rightOf` nhau (gap 80), mũi tên `start`/`end` nối từng cặp → bước con `below` bước chính, nối `line` ngắn. Hợp với storyboard, lịch dự án, luồng lập luận của một cuốn sách hay bài báo.

**Multi-Flow.** Khung → sự kiện `event` ở giữa (rectangle, `at: {inside: "khung", align: "center"}`) → các NGUYÊN NHÂN xếp `below` nhau ở cột `leftOf: "event"` (gap 140), mỗi cái một mũi tên `start` nguyên nhân `end` `event` → các HỆ QUẢ xếp cột `rightOf: "event"`, mỗi cái một mũi tên `start` `event` `end` hệ quả.
**Bridge.** Khung → một đường cầu ngang (`line`, `at: {spanX: "khung", pos: 0.5}`) → hàng trên: các vế đầu của từng cặp (text `above` đường), hàng dưới: các vế sau (text `below` đường) → nhân tố liên hệ (thường là động từ) ghi một lần, text `at: {inside: "khung", align: "center"}` + `allowOverlap: true` (nằm trên đường cầu) → các cặp ngăn nhau bằng chữ "NHƯ". Mở rộng được thành nhiều cặp: "Flow Map dùng cho trình tự NHƯ Brace Map dùng cho các phần của tổng thể NHƯ Tree Map dùng cho phân loại…".
