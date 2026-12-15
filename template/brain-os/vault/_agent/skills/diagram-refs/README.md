---
title: "Diagram references — derived from coleam00/excalidraw-diagram-skill"
type: meta
status: evergreen
created: 2026-06-04
updated: 2026-06-04
llm_managed: true
---

# Diagram references

Reference files cho skill `_agent/skills/diagram.md` — palette màu, element templates JSON, schema, và renderer Playwright.

## Credit & nguồn

Các file `color-palette.md`, `element-templates.md`, `json-schema.md` được **cherry-pick từ**:

**Repo**: [coleam00/excalidraw-diagram-skill](https://github.com/coleam00/excalidraw-diagram-skill)
**Fetched**: 2026-06-04 (commit gần nhất 2026-06-04)
**License**: Repo gốc không khai báo LICENSE (mặc định all-rights-reserved). Em copy với mục đích **personal/internal use** trong vault PKM của Kalix, không redistribute. Nếu coleam00 release với license khác sau, sẽ adjust.

**Cảm ơn coleam00** vì design methodology + Playwright renderer + JSON schema reference.

## Khác biệt với upstream

Skill chính `_agent/skills/diagram.md` em viết **không phải copy SKILL.md của coleam00**. Em chỉ mượn 4 ý tưởng:

1. **Visual Pattern Library** (fan-out / convergence / cloud / spiral / timeline / side-by-side)
2. **Container discipline <30%** + "default to free-floating text"
3. **Shape meaning** (ellipse / diamond / rectangle / cloud)
4. **MANDATORY render-view-fix loop** với Playwright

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

File `render_excalidraw.py` đọc `.excalidraw` JSON thuần — để render được `.excalidraw.md` của Obsidian cần extract JSON block từ markdown trước khi render. Có wrapper trong skill chính.

## Renderer setup — đã cài (ngoài vault)

Renderer đã được install **NGOÀI vault** tại `~/.local/share/excalidraw-render/` để vault sạch:

```
~/.local/share/excalidraw-render/
├── .venv/                              # 135MB Python deps (playwright)
├── render_excalidraw.py                # Renderer script
├── render_template.html                # Browser template
└── pyproject.toml                      # uv deps

~/Library/Caches/ms-playwright/         # 534MB Chromium binary (Playwright default)
```

**Patch đã apply** (cần cho 2026-06-04 trở đi):
- `render_template.html`: pin `@excalidraw/excalidraw@0.18.0` (upstream dùng `?bundle` không pin → 404 deps `@braintree/sanitize-url` trên esm.sh)

## Cách dùng

Render `.excalidraw.md` → PNG:

```bash
# 1. Extract JSON từ .excalidraw.md
python3 -c "
import re,json,sys
src=sys.argv[1]; out=sys.argv[2]
with open(src) as f: c=f.read()
s=c.find('\`\`\`json\n'); e=c.find('\n\`\`\`',s+8)
data=json.JSONDecoder(strict=False).decode(c[s+8:e])
data['appState']={'viewBackgroundColor':'#141211','gridSize':None}  # nền tối chuẩn — xem color-palette.md
with open(out,'w') as f: f.write(json.dumps(data,ensure_ascii=False))
" /path/to/file.excalidraw.md /tmp/out.excalidraw

# 2. Render
cd ~/.local/share/excalidraw-render
uv run python render_excalidraw.py /tmp/out.excalidraw --output /tmp/out.png
```

Output PNG mặc định 1920px wide, 2x scale → ~5000×3000 chất lượng cao.

## Re-install (nếu cần)

```bash
cd ~/.local/share/excalidraw-render
uv sync
uv run playwright install chromium
```

Mỗi lần Excalidraw có version mới breaking, có thể cần update pin trong `render_template.html`.

## Files

| File | Nguồn | Use case trong skill em |
|---|---|---|
| [color-palette.md](color-palette.md) | coleam00 | Bảng tra cứu màu semantic — load khi Phase 3 chọn color |
| [element-templates.md](element-templates.md) | coleam00 | Template JSON copy-paste cho text/line/dot/rectangle/arrow — Phase 3 |
| [json-schema.md](json-schema.md) | coleam00 | Schema reference Excalidraw — Phase 3 validate |
| [render_excalidraw.py](render_excalidraw.py) | coleam00 | Renderer Playwright → PNG — Phase 4 MANDATORY loop |
| [render_template.html](render_template.html) | coleam00 | Browser template cho renderer |
| [pyproject.toml](pyproject.toml) | coleam00 | Python deps (playwright) |
