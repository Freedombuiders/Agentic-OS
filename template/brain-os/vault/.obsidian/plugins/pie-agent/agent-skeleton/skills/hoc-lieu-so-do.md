---
name: hoc-lieu-so-do
trigger: "gắn học liệu | tìm lại học liệu | vẽ sơ đồ khái niệm | sơ đồ khái niệm cho"
mutates: true
default_read_limit: "note đích + _agent/skills/learning/data-model.md"
desc: "Gắn học liệu (Excalidraw, canvas, Pie Flow, mindmap) vào bài hoặc lộ trình, sửa link học liệu hỏng, vẽ sơ đồ khái niệm cho bài / dimension / lộ trình theo khuôn Pie Study đọc được."
llm_managed: true
---

# Skill: HỌC LIỆU & SƠ ĐỒ KHÁI NIỆM

Field: `learn_materials`, `learn_dimension` (xem `_agent/skills/learning/data-model.md`). Chỉ ghi các field đó và mục `## Sơ đồ khái niệm`; không đụng phần khác của note, không đụng mức hiểu. Mọi lần ghi: xin duyệt trước, log `_agent/log.md`.

## Nhánh `gắn học liệu cho <[[bài]] | [[curriculum-x]]>`

1. Tìm trong vault file liên quan tới bài/lộ trình, chỉ 5 đuôi: `.excalidraw.md`, `.excalidraw`, `.canvas`, `.pieflow.md`, `.smm` (`$$FIND$$`/`$$SEARCH$$` theo tên + chữ bên trong).
2. Đưa danh sách: tên, đường dẫn, vì sao liên quan. Không thấy gì → nói thẳng, không gắn bừa.
3. Duyệt xong → nối vào `learn_materials` của note bài (học liệu của bài) hoặc file lộ trình (học liệu chung). Mỗi phần tử là link **đường dẫn đầy đủ** `"[[thư mục/ten-file.excalidraw]]"` (tránh nhầm file cùng tên khác đuôi). Giữ phần tử cũ, không trùng; giá trị cũ là chuỗi đơn → đổi thành list giữ phần tử đó.

Sếp cũng tự gắn được trong Pie Study (nút "Thêm học liệu") — không cần nhắc lại cách đó trừ khi được hỏi.

## Nhánh `tìm lại học liệu "<đường dẫn>" của <…>` (link hỏng)

Tìm file đã đổi tên/chuyển chỗ (cùng tên gốc, cùng loại). Thấy → đưa sếp duyệt rồi thay đúng phần tử đó. Không thấy → hỏi bỏ link hay giữ.

## Nhánh `vẽ sơ đồ khái niệm cho <đích>, ghi vào mục "## Sơ đồ khái niệm" của "<file>"`

Đích: `[[bài]]` · `dimension [[moc-…]]` · `dimension "<tên>" của [[curriculum-x]]` · `lộ trình [[curriculum-x]]`.

1. Đọc thân note đích. Bài: note bài. Dimension: MOC + các bài có cùng `learn_dimension`. Lộ trình: file lộ trình + các MOC dimension. Chỉ dùng khái niệm có trong đó, không bịa.
2. Cỡ: bài 6–15 khái niệm, 2–3 tầng · dimension 15–50 · lộ trình chỉ tới dimension + 1–2 khái niệm chính mỗi dimension (≤ 25). Pie Study tự ghép sơ đồ các bài thành đồ thị tổng — sơ đồ lộ trình chỉ là dàn ý.
3. **Khuôn bắt buộc** (Pie Study tự đọc và vẽ lại; sai khuôn là không hiện):

```mermaid
flowchart LR
  R["Tên gốc"]:::r
  R --> A["[[ten-note|Khái niệm A]]"]:::a
  A --> A1["Khái niệm chưa có note"]:::b
  classDef r fill:#DCE9F8,stroke:#5B7FA6,color:#1F2A37
  classDef a fill:#E3F2E6,stroke:#5E9A6C,color:#1F2A37
  classDef b fill:#FBEFD9,stroke:#B98A3E,color:#1F2A37
```

   - Mỗi dòng một cạnh `X --> Y`; id chỉ chữ/số/gạch dưới; nhãn trong `["…"]`, không dùng `"` trong nhãn.
   - **Cây**: mỗi khái niệm đúng một cha, không vòng, một gốc. Nhãn ngắn (≤ 6 từ).
   - Không chèn `<br/>` hay thẻ HTML vào nhãn — Pie Study tự xuống dòng tên dài.
   - Khái niệm có note thật → nhãn `[[basename|Tên hiện]]` (chấm đặc, bấm mở note). Chưa có note → chữ thường.
4. Ghi: mục đã có → thay khối mermaid đầu tiên trong mục; chưa có → thêm mục cuối note.
5. Dimension mà các bài chưa có `learn_dimension` → hỏi sếp dimension gồm bài nào → duyệt → gắn `learn_dimension: "[[moc-…]]"` vào từng bài. Dimension chưa có MOC → đề xuất tạo MOC trước.

## Chốt chặn

| Nếu… | thì |
|---|---|
| gắn file ngoài 5 đuôi trên | KHÔNG — Pie Study không hiện |
| link chỉ có tên file | dùng đường dẫn đầy đủ |
| sơ đồ có nút hai cha / vòng / nhiều gốc | sửa thành cây trước khi ghi |
| sửa phần khác của note | KHÔNG |
