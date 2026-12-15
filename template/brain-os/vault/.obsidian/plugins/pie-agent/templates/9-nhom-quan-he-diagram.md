---
title: "9 nhóm quan hệ — tham chiếu cho vẽ diagram"
type: reference
status: evergreen
area: knowledge-management
sources:
  - "Mở rộng từ [[7-nhom-quan-he-note]] với 2 nhóm visual-only (sequence, data flow)"
  - "Sequence: Rhetorical Structure Theory (Mann & Thompson 1988), workflow modeling"
  - "Data flow: Yourdon DFD (1979), pipeline computing, ETL paradigm"
created: 2026-06-04
updated: 2026-06-04
llm_managed: true
tags: [reference, diagram, excalidraw, mermaid, relation-types]
aliases: ["9 nhóm quan hệ diagram", "quan hệ vẽ sơ đồ"]
---

# 9 nhóm quan hệ — tham chiếu cho vẽ diagram

> 🧭 **Source of truth** cho mọi edge trong sơ đồ (Mermaid, Excalidraw). Khi vẽ, mỗi arrow phải gán **đúng 1 trong 9 nhóm**. Arrow không gán được → bỏ, không bịa.
>
> **Mở rộng từ** [[7-nhom-quan-he-note]] với 2 nhóm visual-only (sequence ⇒, data flow ▷) — 2 nhóm này **KHÔNG dùng cho link note** vì đã được encode ngầm qua MOC/folgezettel/numbered list trong note.

## 🔒 Bảng 9 nhóm

### Nhóm 1-7: dùng chung với note-linking ([[7-nhom-quan-he-note]])

| # | Nhóm | Ký hiệu | Verb tiếng Việt | Tính chất | Khi nào dùng trong diagram |
|---|---|---|---|---|---|
| 1 | **Cấu trúc** | ⊃ | "thuộc về / là phần của" | Hierarchical | Org chart, taxonomy, system architecture (parent-child) |
| 2 | **Nhân quả** | → | "gây ra / dẫn đến" | Directional | Causal loop, root-cause, failure mode |
| 3 | **Tác động định lượng** | ↑ / ↓ | "làm tăng / làm giảm" | Directional + dấu | System dynamics, feedback loop định lượng |
| 4 | **Đối lập** | ⊥ | "mâu thuẫn / loại trừ" | Symmetric | Trade-off, alternative comparison |
| 5 | **Tương đồng** | ≈ / ↔ | "tương tự / tương đương" | Symmetric | Analogy diagram, equivalence map |
| 6 | **Phụ thuộc** | ⇐ | "cần / phụ thuộc vào" | Directional precondition | Dependency graph, prerequisite tree |
| 7 | **Mục tiêu** | ⇢ | "để / nhằm / phục vụ cho" | Directional intent | Goal tree, OKR map, strategy diagram |

### Nhóm 8-9: chỉ dùng khi vẽ (visual-only)

| # | Nhóm | Ký hiệu | Verb tiếng Việt | Tính chất | Khi nào dùng |
|---|---|---|---|---|---|
| 8 | **Trình tự** (Sequence / Temporal) | ⇒ hoặc ≻ | "trước / sau / tiếp theo / rồi tới" | Directional, KHÔNG nhân quả | Workflow, SOP, process diagram, timeline. Bước i ⇒ bước i+1 trong quy trình. |
| 9 | **Luồng dữ liệu** (Data flow / Transform) | ▷ | "chảy vào / biến đổi thành / đi qua" | Directional transformation | Pipeline (ETL), neural net, signal processing. raw_data ▷ tokenized ▷ embedding. |

## 🔒 Quy tắc tách 2 layer: note vs diagram

| Loại quan hệ | Note (typed link) | Diagram (arrow) |
|---|---|---|
| Cấu trúc | ✓ | ✓ |
| Nhân quả | ✓ | ✓ |
| Định lượng | ✓ | ✓ |
| Đối lập | ✓ | ✓ |
| Tương đồng | ✓ | ✓ |
| Phụ thuộc | ✓ | ✓ |
| Mục tiêu | ✓ | ✓ |
| **Sequence** | **✗** (dùng MOC/folgezettel thay) | ✓ |
| **Data flow** | **✗** (note PKM không có "data") | ✓ |

→ Khi viết note: dùng 7 nhóm.
→ Khi vẽ diagram: dùng 9 nhóm.

## 🔒 Cách phân biệt các cặp dễ nhầm khi vẽ

### Sequence (⇒) vs Nhân quả (→)
- **Sequence**: A đứng trước B trong quy trình **không vì A gây ra B**, chỉ là thứ tự thực hiện.
- **Nhân quả**: A xảy ra **khiến** B xảy ra (có cơ chế).
- Test: "Nếu bỏ A đi thì B có còn không?" — có (chỉ là quy trình khác) → sequence; không → nhân quả.
- Vd: "kiểm thử ⇒ phát hành" (sequence — quy trình); "lỗi memory leak → app crash" (nhân quả — cơ chế).

### Data flow (▷) vs Nhân quả (→)
- **Data flow**: A **trở thành** B sau khi qua transform. Bản thân A là input cho B.
- **Nhân quả**: A **gây ra** B, B không nhất thiết là biến đổi của A.
- Test: "B có chứa thông tin/chất liệu từ A không?" — có → data flow; không, chỉ trigger → nhân quả.
- Vd: "raw text ▷ tokens" (data flow — text trở thành tokens); "click button → request sent" (nhân quả — click trigger request).

### Sequence (⇒) vs Data flow (▷)
- **Sequence**: focus thứ tự bước, không yêu cầu dữ liệu chảy giữa các bước.
- **Data flow**: focus chuyển hoá dữ liệu, có content truyền giữa các node.
- Vd: "đăng ký ⇒ xác minh email ⇒ hoàn tất" (sequence — bước user flow); "image ▷ resize ▷ encode ▷ embedding" (data flow — biến đổi dữ liệu).

## 🔒 Quy tắc đặt arrow trong diagram

Áp dụng [[diagram-skill]] Phase 1 — ngữ nghĩa trước layout:

1. **Liệt kê node + vai trò** (input / step / output / modulator / conclusion / standalone).
2. **Liệt kê edge spec**: mỗi edge dạng `(from, to, nhóm_quan_hệ, kind)` với `kind ∈ {sequence, branch, loop, modulator}`.
3. **Validate**: mỗi edge gán đúng 1 nhóm trong 9. Không gán được → bỏ.
4. **Sang Phase 2 layout** — vị trí node để minimize arrow crossing.
5. **Sang Phase 3 render** — sinh JSON/Mermaid, mỗi arrow trace ngược về spec Phase 1.

## 🌊 Ký hiệu render theo format

### Mermaid
- Sequence ⇒ : `A --> B` (default arrow) hoặc `A -->|tiếp theo| B`
- Data flow ▷ : `A -->|biến đổi| B` hoặc `A -.->|flow| B`
- Nhân quả → : `A -->|gây ra| B`
- Phụ thuộc ⇐ : `A -.->|phụ thuộc| B`
- Modulator dashed : `A -.-> B`
- Đối lập ⊥ : `A === B` (thick line) hoặc node text "vs"

### Excalidraw JSON
- Sequence/Causal/Data flow: arrow `strokeStyle: "solid"`, `endArrowhead: "arrow"`
- Modulator (định lượng, mục tiêu, phụ thuộc dạng influence): `strokeStyle: "dashed"`
- Đối lập: line không có arrowhead (`endArrowhead: null`), thick stroke
- Tương đồng (2 chiều): `startArrowhead: "arrow"` + `endArrowhead: "arrow"`

## 🌊 Anti-pattern khi vẽ

- **Arrow không có trong spec Phase 1** — bịa lúc render → sai semantic.
- **Sequence vẽ chéo nhiều row/col** — phải dùng L-shape connector ở khe giữa row, hoặc tái cấu trúc layout zig-zag.
- **Modulator vẽ solid** — phải dashed để tách khỏi sequence chính.
- **2 arrow giao nhau giữa canvas** — re-route ít nhất 1.
- **Vẽ arrow cho conclusion box** — kết luận standalone, không nhận arrow vào.

## 🌊 Nguồn gốc 2 nhóm visual-only

- **Sequence (⇒)** — từ:
  - *Rhetorical Structure Theory* (Mann & Thompson 1988) — quan hệ "sequence" giữa các đoạn văn.
  - *Workflow modeling* (BPMN, UML activity diagram).
  - *Folgezettel* (Luhmann) — sequence encode vào ID `1, 1a, 1a1`, không cần typed link.
- **Data flow (▷)** — từ:
  - *Yourdon Data Flow Diagram* (1979) — paradigm cổ điển modeling pipeline.
  - *Unix pipe philosophy* (1973) — `cmd1 | cmd2 | cmd3`.
  - *Tensor/computation graph* (PyTorch, TensorFlow) — node = operation, edge = tensor flow.

## 🔒 Tham chiếu chéo

- [[7-nhom-quan-he-note]] — vocabulary gốc cho note-linking (7 nhóm).
- Skill `_agent/skills/diagram.md` — quy trình 3 phase (ngữ nghĩa → layout → render) sử dụng 9 nhóm này.
- File mẫu render đúng: [[nao-xu-ly-thong-tin.excalidraw]], [[may-tinh-mo-phong-nao-xu-ly-thong-tin.excalidraw]].
