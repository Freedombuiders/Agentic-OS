---
name: kho-nguon
trigger: "rút mục lục nguồn | kiểm lại nguồn | chuyển sách | thêm nguồn vào kho | kho nguồn"
mutates: true
default_read_limit: "2 REFINE (Tinh Lọc)/07 Pie Study (Học Tập)/kho-nguon.json + _agent/skills/learning/nguon-toc.md"
desc: "Quản kho nguồn của Pie Study (2 REFINE (Tinh Lọc)/07 Pie Study (Học Tập)/kho-nguon.json): rút mục lục thật cho một nguồn, kiểm lại link hỏng, chuyển sách PDF/EPUB vào vault, thêm nguồn."
llm_managed: true
---

# Skill: KHO-NGUỒN — kho nguồn của Pie Study

Mỗi lệnh chỉ đụng ĐÚNG một dòng nguồn trong kho. Không dạy, không sửa bài học, không đụng mức hiểu.

## Khuôn `2 REFINE (Tinh Lọc)/07 Pie Study (Học Tập)/kho-nguon.json`

```json
{ "version": 1, "sources": [ { "id": "<slug>", "title": "...", "by": "<tác giả>", "kind": "vault | notebooklm | web",
  "ref": "<đường dẫn | tên notebook | link>", "toc": "<file mục lục .md, tuỳ chọn>", "cover": "<ảnh trong vault, tuỳ chọn>",
  "paths": ["<domain>"], "status": "ready | pending | broken", "added": "<ISO>", "checked": "<ISO, tuỳ chọn>" } ] }
```

## Bước 0 — làm trước tiên

Bước 1–2 chung cho MỌI nhánh. Bước 3 chỉ cho ba nhánh có `"<ref>"` (rút mục lục, kiểm lại, chuyển sách); nhánh thêm nguồn bỏ qua bước 3.

1. `$$READ$$` `2 REFINE (Tinh Lọc)/07 Pie Study (Học Tập)/kho-nguon.json`. File chưa có → nhánh thêm nguồn tạo mới (luật ghi); ba nhánh `"<ref>"` báo "kho nguồn chưa có, chưa có nguồn nào", DỪNG.
2. **Soi cú pháp JSON** (lệnh đọc trả chữ thô, không tự báo lỗi — phải tự soi): dấu phẩy ngay sau `[`/`{` hoặc ngay trước `]`/`}`, ngoặc mở/đóng không khớp, chuỗi thiếu nháy, hai mục không có phẩy ngăn. Thấy một dấu hiệu → **DỪNG**, báo sếp "kho nguồn bị hỏng ở đoạn …", KHÔNG ghi, KHÔNG làm tiếp (kể cả mở link).
3. (Chỉ ba nhánh `"<ref>"`.) Tìm dòng có `ref` đúng chuỗi trong ngoặc kép của lệnh. **Không có → báo "nguồn này chưa có trong kho", DỪNG** — không mở link, không thêm dòng (muốn thêm thì sếp nhờ nhánh thêm nguồn).

**Luật ghi (mọi nhánh):**
- Chỉ sửa dòng đang xử lý; giữ nguyên các dòng khác. File chưa có → tạo với `version: 1` (chỉ nhánh thêm nguồn). File có mà JSON hỏng → KHÔNG ghi đè.
- Nguồn đã có (cùng `ref`) → chỉ thêm `<domain>` vào `paths`, không tạo dòng trùng. Nguồn mới → `id` = slug không dấu, không trùng.
- `kind: vault` + `ref` là `.md` → bỏ trống `toc` (Pie Study tự đọc tiêu đề), `status: ready`.
- `kind: notebooklm`/`web` → ghi `2 REFINE (Tinh Lọc)/07 Pie Study (Học Tập)/nguon/toc-<id>.md`, điền `toc`, `status: ready`.
- PDF/EPUB chưa chuyển → `kind: vault`, `ref` = file `.pdf`/`.epub`, `status: pending`.
- Xin duyệt trước khi ghi. Log `_agent/log.md`.


## Nhánh `rút mục lục nguồn "<ref>" vào kho`

1. `$$READ$$` `_agent/skills/learning/nguon-toc.md` rồi rút mục lục THẬT theo loại nguồn (PDF/EPUB → chuyển sách trước, nhánh dưới).
2. Đạt ngưỡng → ghi `2 REFINE (Tinh Lọc)/07 Pie Study (Học Tập)/nguon/toc-<id>.md`, điền `toc`, `status: ready`, `checked`.
3. Không rút được mục lục thật → giữ `pending`, nói rõ vì sao. Không bịa.

## Nhánh `kiểm lại nguồn "<ref>"` (link `status: broken`)

1. `$$WEB_FETCH$$` lại `ref`. Mở được → `status` về `ready` (có `toc`) hoặc `pending`, cập nhật `checked`, dừng.
2. Không mở được → tìm bản thay CÙNG nội dung (cùng tác giả + tiêu đề: trang mới của tác giả/nhà xuất bản, bản lưu web.archive.org). Không lấy bài khác chủ đề cho "gần giống".
3. Có bản thay → đưa sếp: link cũ, link mới, vì sao cùng nội dung. Duyệt xong mới đổi `ref`, `checked`. Mục lục đổi → rút lại (nhánh trên); không đổi → giữ `toc`.
4. Không tìm được → giữ `broken`, cập nhật `checked`, nói đã thử ở đâu.

## Nhánh `chuyển sách "<ref>" vào vault` (PDF/EPUB `status: pending`)

- Có skill `book-to-vault` → chạy skill đó cho file `ref` (nó tự cập nhật kho: `ref` sang `.md`, `cover`, `status: ready`).
- Không có → chuyển tối thiểu: `$$READ$$` file sách, ghi bản chữ ra `.md` cạnh file gốc, giữ đủ tiêu đề chương `#`–`###`; đổi `ref` sang file `.md`, `status: ready`. Sách scan không đọc được chữ → giữ `pending`, nói rõ.
- Sách dài tốn nhiều lượt → báo trước, xin duyệt.

## Nhánh thêm nguồn (sếp nhờ trong chat)

Hỏi loại nguồn + lộ trình dùng nguồn → thêm dòng theo luật ghi → loại nào chưa có mục lục thì chạy nhánh rút mục lục.

## Chốt chặn

| Nếu… | thì |
|---|---|
| định dựng mục lục từ trí nhớ | KHÔNG — giữ `pending`, nói rõ |
| kho hỏng JSON | DỪNG ở Bước 0, không ghi đè, không mở link |
| `ref` không có trong kho (nhánh rút mục lục / kiểm lại / chuyển sách) | DỪNG ở Bước 0, không mở link |
| định thay link bằng trang "gần giống" | KHÔNG — chỉ bản cùng nội dung, sếp duyệt |
| định sửa bài học / `learn_*` | KHÔNG — việc của `curriculum` |
