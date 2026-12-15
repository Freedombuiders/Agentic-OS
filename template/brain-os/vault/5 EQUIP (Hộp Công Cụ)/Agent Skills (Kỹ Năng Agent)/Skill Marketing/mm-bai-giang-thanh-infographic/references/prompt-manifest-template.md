# Prompt Manifest Template

Dùng template này cho một bài giảng. Giữ manifest hiện có và thêm asset/revision; không xóa lịch sử prompt.

````markdown
---
title: Prompt Manifest — <TÊN BÀI>
type: visual-asset-manifest
status: in-progress
created: YYYY-MM-DD
updated: YYYY-MM-DD
tags: [course, infographic]
up:
  - "[[<TÊN NOTE BÀI GIẢNG>]]"
---

# Prompt Manifest — <TÊN BÀI>

## Knowledge Model (mô hình tri thức)

- **Central thesis:**
- **Learner transformation:**
- **Primitives:**
- **Relationships:**
- **Sequence:**
- **Decision gates:**
- **Failure modes:**
- **Evidence/artefacts:**
- **Exercises/acceptance:**
- **Visual spine:**

## Asset NN — <TÊN ASSET>

- **File:** `NN — <TÊN>.png`
- **Mục tiêu học tập:**
- **Câu hỏi chính:**
- **Động từ:**
- **Ẩn dụ:**
- **Vị trí nhúng:**
- **Nguồn nội dung:** <GỐC/BỔ SUNG/CASE/GIẢ ĐỊNH>

### Prompt

```text
Use case: infographic-diagram.
Asset type: Vietnamese educational infographic for one course lesson.

TITLE EXACTLY: “...”
RED SUBTITLE EXACTLY: “...”

LEARNING GOAL: ...
MAIN QUESTION: ...
MAIN VERB: ...
METAPHOR: ...

LAYOUT:
- Top: ...
- Center: ...
- Left: ...
- Right: ...
- Footer: ...

REQUIRED CONTENT:
1. ...
2. ...
3. ...

EXACT TEXT:
- “...”

STYLE: Infographic Framework Hồng Tâm, landscape 3:2, white paper background, huge navy title, red subtitle, modular rounded cards, flat bold icons, high readability.
COLOR: #FCFCFB, #021743, #01307E, #0F7C41, #E96C01, #B9010C, #340962.
AVOID: fake logos, watermark, invented data, credentials, real private business data, tiny text, decorative clutter.
```

### Trạng thái

- [ ] Đã tạo và kiểm tra ở 1536×1024.
- [ ] Đã copy vào thư mục dự án.
- [ ] Đã nhúng vào bài giảng.
````

## Prompt rules (quy tắc prompt)

1. Quote title, subtitle, skill name, filename và nhãn gate nguyên văn.
2. Dùng tối đa khoảng 8–10 card; ưu tiên ba vùng lớn hơn nhiều ô nhỏ.
3. Dùng icon thay câu dài nhưng không để icon thay mất quan hệ logic.
4. Với workflow, ghi rõ đầu vào, artefact, gate và output cuối.
5. Với skill map, mỗi skill có `KHI NÀO DÙNG`, `INPUT`, `CÂU GỌI`, `OUTPUT`, `GATE`.
6. Với worksheet, chừa vùng viết thật; không biến thành poster chỉ để đọc.
7. Không dùng tên người/công ty thật trừ khi bài là case được phép công khai.

## Status transition (chuyển trạng thái)

Chỉ tick:

- `Đã tạo` sau khi imagegen hoàn tất và ảnh được mở kiểm.
- `Đã copy` sau khi file tồn tại trong Attachments.
- `Đã nhúng` sau khi embed tồn tại trong note và trỏ đúng file.

Đổi frontmatter `status: embedded` khi toàn bộ asset yêu cầu đã đạt cả ba trạng thái.
