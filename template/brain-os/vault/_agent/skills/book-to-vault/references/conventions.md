# Quy ước note sách — book-to-vault

## map

```markdown
---
title: "Sơ đồ: <chủ đề Part> (<Tên sách>, Part <N>)"
type: map
sources:
  - "1.CAPTURE/<A - T>/<A - T>.md"
created: YYYY-MM-DD
updated: YYYY-MM-DD
llm_managed: true
tags: [<sách>, <chủ đề>]
---

# 📊 Sơ đồ: <chủ đề Part> (<Tên sách>, Part <N>)

> Conceptual map cho Part <N> — <2–3 câu: Part này trả lời câu hỏi gì, gồm chương nào>.

## Sơ đồ tổng
```mermaid
graph LR
  ROOT["<Part>"]:::root
  ROOT --> C1["Ch<k> · <tên chương>"]:::grp
  C1 --> C1a["<ý chính>"]:::key
  …   (ĐỦ mọi chương và ý chính — một hình nhìn được toàn cảnh; rộng cũng được)
  <palette classDef — dán nguyên 7 dòng>
```

## Sơ đồ <Chữ> — Chương <k>: <tên>
… (sơ đồ chi tiết bên dưới, mỗi chương / cụm chương một sơ đồ — drill-down của sơ đồ tổng)

## Quan hệ chéo giữa các ý (không vẽ để cây giữ một chiều)
**Trong Part <N>:** - **A (Ch) ⟷ B (Ch)** — vì sao liên quan.
**Nối về Part trước / note vault:** - … [[note-co-san]] …

## Highlight của anh trong Part <N>
- "<đoạn ==…== rút gọn>" (Ch<k>) — hoặc "Không có đoạn nào được tô trong Part <N>."

## Atomic note đã bóc
- [[ten-note]] — sơ đồ <Chữ>, nhánh "<…>" (<type>)
- Ý không bóc: "<ý>" — <lý do: quá mỏng / trùng [[note]]>.
```

Palette (bắt buộc, cuối mỗi khối mermaid):
```
  classDef default fill:#f5f7fa,color:#1a1a1a,stroke:#9fb3c8,stroke-width:1px;
  classDef root fill:#bcd3ea,color:#102a43,font-weight:bold,stroke:#5b8db8;
  classDef grp fill:#dbe9f6,color:#102a43,stroke:#7fa8cc;
  classDef key fill:#f7d2dc,color:#5a0b1e,font-weight:bold,stroke:#c9819a;
  classDef focus fill:#f6c9b3,color:#5a2306,font-weight:bold,stroke:#cc8a5e;
  classDef opt fill:#e6e8eb,color:#3a3f44,stroke:#a8b0b8;
  classDef next fill:#cde7d8,color:#0d3b22,font-weight:bold,stroke:#7bbf97;
```
`root` gốc · `grp` nhánh chương/nhóm · `key` ý cốt lõi · `focus` kết luận/điểm nhấn · `opt` ví dụ/chuyện bên lề · `next` mũi tên sang sơ đồ kế · `default` còn lại.
Nhãn: ≤ ~45 ký tự/dòng, xuống dòng bằng `<br/>`; không mở đầu `1. `; trích tiếng Anh ngắn trong nháy đơn `'…'`.

## atomic

Frontmatter chung (điền theo template của type; ví dụ principle):
```yaml
---
title: "Nguyên tắc: <phát biểu ngắn>"
type: principle            # concept | method | principle | framework | case | evidence
status: seed
problem: ""
strength: "guideline"      # chỉ principle: hard-rule | guideline | heuristic
domain: "<lĩnh vực>"
area: "<problem-solving | career | organization | …>"
sources:
  - "1.CAPTURE/<A - T>/<A - T>.md"
created: YYYY-MM-DD
updated: YYYY-MM-DD
confidence: dang-cung-co
last_reviewed: YYYY-MM-DD
llm_managed: true
tags: [<sách>, <chủ đề>, <type>]
aliases: ["<tên tiếng Anh trong sách>", "<cách gọi khác>"]
---
```
Thân: theo template (`5.RESOURCE/template/<type>.md`) — khối 🔒 bắt buộc, khối 🌊 chỉ khi nguồn có; bỏ heading rỗng.

Bắt buộc ở mọi atomic note:
- **Ranh giới / phản ví dụ / dễ nhầm với** — kể cả giới hạn bằng chứng ("kinh nghiệm một người, cuối thập niên 1990").
- **Ví dụ**: ưu tiên ví dụ trong sách (kể lại, có tên người/việc); ví dụ tự đặt ghi *(ví dụ của mình)*; ẩn dụ/so sánh tự thêm cũng ghi rõ.
- **Mọi thứ sách không nói đều đánh dấu** — không chỉ ví dụ: ranh giới/phản ví dụ tự nghĩ → *(ranh giới của mình)*; bước tự thêm vào quy trình → *(bước của mình)*; cách diễn giải, gán nhãn, nối ý → *(cách hiểu của mình)*; self-check tự đặt → *(của mình)*. Đây là lỗi reviewer bắt nhiều nhất (McKinsey Mind: >20 chỗ ở Part 1–2). Ranh giới viết ra mà không có câu gốc đỡ thì hoặc tìm câu gốc, hoặc đánh dấu.
- **Giữ nguyên độ chắc của câu gốc**: không bỏ từ rào đón (sometimes, perhaps, generally, chances are, at least, most, can) và điều kiện ("in the case of McKinsey", "when resources are limited"); không biến câu hỏi tu từ thành khẳng định; lời của nhân vật trong sách ghi rõ ai nói, đừng viết như lời tác giả. Rà toàn bộ *The McKinsey Mind* tìm ra ~40 chỗ kiểu này.
- **Chức danh và quan hệ người–người**: dịch đúng cấp (vd "a director of McKinsey's Cleveland office" = *một director ở văn phòng*, không phải *giám đốc văn phòng*); ai nói với ai, bao nhiêu lần — tra lại câu gốc.
- **Không nhúng ảnh từ capture** (`![[fig-….png]]` là link vào `1.CAPTURE/`): ghi chú bằng chữ "Hình X nằm trong capture, chương …".
- **Liên kết** theo 7 nhóm quan hệ (`5.RESOURCE/template/7-nhom-quan-he-note.md`), chỉ dùng nhóm có thật; ≥1 link `[[_map-…]]`.
- **📎 Trích dẫn gốc** cuối note:
```markdown
## 📎 Trích dẫn gốc — truy vết nguồn
> [!quote]- Nguồn cho từng ý chính (bấm để mở)
> *<Tên sách>* — <Tác giả>, chương <k>, "<tên chương>":
> - **Ý:** <ý ngắn>
>   ↳ "<MỘT câu/cụm nguyên văn, ≤ ~30 từ>"
> *(<ghi chú phần nào là của mình, nếu có>)*
```
  - Mỗi `↳` một chuỗi liên tục có trong capture (được lược bằng `…`/`...` hoặc chèn `[chữ]`). Không ghép nhiều câu bằng " · ".
  - 2–6 trích dẫn/note, phủ các ý chính.

Đặt tên file: khái niệm ngắn, không dấu, gợi nội dung (`phep-thu-wall-street-journal`, `dau-tu-nang-vao-tuyen-dung`); tránh trùng basename với note vault (Grep trước).

## moc

Template `5.RESOURCE/template/moc.md`, `type: moc`, không có `sources`/`confidence`. Mục:
- Blockquote đầu: "5 sơ đồ theo Part + N atomic note (a concept · b framework · c method · d principle)" — số từ script.
- `## Bản đồ kiến thức` (code block `text`, cây Part → dòng chương, mỗi Part kèm số note + link map).
- `## Câu hỏi cốt lõi` — 1 câu mỗi Part.
- `## 0)` MOC dùng để làm gì + câu tác giả tự chắt cả cuốn (nếu có).
- `## 1) Entry point` 3–4 cửa.
- `## 2) Concept nền` theo Part · `## 3) Method` theo nhóm việc (mỗi dòng: khi nào dùng) · `## 4) Framework & Nguyên tắc` theo Part.
- `## 5) Case study` (hoặc ghi không có case note riêng) · `## 6) Sub-MOC` (các map, số sơ đồ, số note).
- `## 7) Reading path` 5–7 nhánh, phủ mọi Part · `## 8) Liên kết ngang` (MOC/cluster vault có thật, chia Cấu trúc / Tương đồng / Đối lập) · `## 9) Gap` · `## 10) Log cập nhật cluster`.
