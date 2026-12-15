---
title: "Diagram references — derived from coleam00/excalidraw-diagram-skill"
type: meta
status: evergreen
created: 2026-06-04
updated: 2026-06-04
llm_managed: true
---

# Diagram references

Reference files cho skill `_agent/skills/diagram.md` — palette màu, element templates JSON và schema.

## Credit & nguồn

Các file `color-palette.md`, `element-templates.md`, `json-schema.md` được **cherry-pick từ**:

**Repo**: [coleam00/excalidraw-diagram-skill](https://github.com/coleam00/excalidraw-diagram-skill)
**Fetched**: 2026-06-04 (commit gần nhất 2026-06-04)
**License**: Repo gốc không khai báo LICENSE (mặc định all-rights-reserved). Nếu coleam00 release với license khác sau, sẽ điều chỉnh.

**Cảm ơn coleam00** vì design methodology + JSON schema reference.

## Khác biệt với upstream

Skill chính `_agent/skills/diagram.md` em viết **không phải copy SKILL.md của coleam00**. Em chỉ mượn 4 ý tưởng:

1. **Visual Pattern Library** (fan-out / convergence / cloud / spiral / timeline / side-by-side)
2. **Container discipline <30%** + "default to free-floating text"
3. **Shape meaning** (ellipse / diamond / rectangle / cloud)
4. **Vòng vẽ → kiểm → sửa**: ở Pie, mỗi lần `EXCALIDRAW_WRITE` plugin tự chấm "Chất lượng: N lỗi" (kèm ảnh render khi có lỗi và model đọc được ảnh) rồi sửa tới 0 lỗi — không cần cài renderer ngoài

Skill em **mở rộng** với những điểm coleam00 thiếu (đã audit):

| Gap coleam00 | Skill em patch |
|---|---|
| Không có taxonomy quan hệ edge | 9 nhóm quan hệ (xem [[9-nhom-quan-he-diagram]]) + verbal test chiều |
| Không có Phase 1 ngữ nghĩa verbalize | Phase 1 spec 3-cột (from→to | nhóm | justification câu) |
| Không có degree-role check | Bảng degree-role (input/step/output/modulator/conclusion) |
| Không có evidence research workflow | Phase 0.5 Evidence với 4 nguồn (vault/Context7/Exa/WebFetch) + citation tracking |
| Không có atomic rule | 1 diagram = 1 ý chính, vi phạm → tách sub-diagram |
| Không Obsidian-aware | Output `.excalidraw.md` với H1 anchor + `%%` wrap, wikilink trong text node |

## Obsidian patches cần áp dụng

File `element-templates.md` từ coleam00 dùng `fontFamily: 3` (Helvetica). Trong Obsidian Excalidraw plugin font 1 (Virgil) hoặc 4 (Local Font) thường dùng hơn — em map lại khi sinh JSON.

## Cần plugin Excalidraw

Pie chỉ vẽ và sửa bản vẽ `.excalidraw.md` qua plugin **Excalidraw** của Obsidian (bản 2.29 trở lên, chỉ trên máy tính). Chưa cài hoặc chưa bật plugin thì Pie sẽ báo cần cài, không tự ghi file bản vẽ (bạn sẽ không mở được). Sơ đồ Mermaid không cần plugin.

## Files

| File | Nguồn | Use case trong skill em |
|---|---|---|
| [color-palette.md](color-palette.md) | coleam00 | Bảng tra cứu màu semantic — load khi Phase 3 chọn color |
| [element-templates.md](element-templates.md) | coleam00 | Template JSON copy-paste cho text/line/dot/rectangle/arrow — Phase 3 |
| [json-schema.md](json-schema.md) | coleam00 | Schema reference Excalidraw — Phase 3 validate |
