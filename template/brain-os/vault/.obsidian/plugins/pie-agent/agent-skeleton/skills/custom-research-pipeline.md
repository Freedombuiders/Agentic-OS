---
name: custom-research-pipeline
trigger: "research [topic] | nghiên cứu [topic] | tìm hiểu sâu [topic]"
desc: Pipeline 5 bước: tag-select → NLM private knowledge → web crawl → synthesize → dual-save (Obsidian + NotebookLM)
llm_managed: true
version: "1.0"
created: 2026-06-11
target_notebook: ac1f2c7f-4130-4e20-8781-4e26c1f2ac50
slash: research
slash_expand: "research {topic}"
---

# Skill: CUSTOM RESEARCH PIPELINE

Pipeline tổng hợp private knowledge (NotebookLM) + public web → output markdown đồng thời vào Obsidian vault VÀ NotebookLM notebook "Kết quả Research DeerFlow".

---

## TRIGGER

Kích hoạt khi user nói:
- `research [topic]`
- `nghiên cứu [topic]`  
- `tìm hiểu sâu [topic]`
- `deep research [topic]`
- `pipeline research [topic]`
- Hoặc bất kỳ yêu cầu research cần tổng hợp private + public knowledge

---

## ARCHITECTURE

```
[USER QUERY]
     │
     ▼
BƯỚC 1: TAG SELECT
notebooklm_tag(select, query=topic)
→ Tìm notebooks có tags liên quan
→ Trả về: danh sách notebook_id phù hợp
     │
     ▼
BƯỚC 2: PRIVATE KNOWLEDGE EXTRACTION
notebooklm_notebook_query(notebook_id, query) × N notebooks
→ Extract insights từ private sources
→ Trả về: NLM_INSIGHTS (text + citations)
     │
     ▼
BƯỚC 3: WEB RESEARCH  
web_search × 3-5 queries (multi-angle)
web_fetch × 2-3 most relevant URLs
→ Trả về: WEB_INSIGHTS (text + URLs)
     │
     ▼
BƯỚC 4: SYNTHESIS
Merge NLM_INSIGHTS + WEB_INSIGHTS
→ Tạo markdown note (PARA format)
→ Trả về: SYNTHESIS_NOTE (markdown)
     │
     ▼
BƯỚC 5: DUAL SAVE
├─ 5A: filesystem_write_file → Obsidian /3.PROCESS/00.ACTIVE/
└─ 5B: notebooklm_source_add(text) → notebook ac1f2c7f-4130-4e20-8781-4e26c1f2ac50
```

---

## CHI TIẾT TỪNG BƯỚC

### BƯỚC 1 — TAG SELECT

```
notebooklm_tag(action="select", query=<topic>)
```

- Nếu trả về ≥1 notebook → dùng top 3 (hoặc tất cả nếu ≤5)
- Nếu trả về 0 notebook → SKIP bước 2, ghi note "No private knowledge found for this topic"
- Log: `Tìm được N notebooks liên quan: [titles]`

### BƯỚC 2 — PRIVATE KNOWLEDGE EXTRACTION

Với mỗi notebook từ bước 1:
```
notebooklm_notebook_query(
  notebook_id=<id>,
  query=<topic + " - key insights, frameworks, data points">
)
```

- Collect toàn bộ responses + citations
- Tổng hợp thành section `## 🔒 Private Knowledge (NotebookLM)`
- Format: Quote ngắn + citation link
- Parallel calls nếu ≤3 notebooks để tiết kiệm thời gian

### BƯỚC 3 — WEB RESEARCH

Thực hiện 3-5 web_search với góc độ khác nhau:

```
Angle 1: "[topic] overview 2025 2026"
Angle 2: "[topic] practical applications examples"  
Angle 3: "[topic] latest research trends"
Angle 4: "[topic] Vietnam / Vietnamese context" (nếu relevant)
Angle 5: "[topic] challenges limitations criticism"
```

Sau đó web_fetch 2-3 URLs quan trọng nhất để đọc full content.

Format output: section `## 🌐 Web Research`
- Mỗi finding kèm `[citation:Title](URL)`

### BƯỚC 4 — SYNTHESIS

Tạo markdown note với structure:

```markdown
---
title: Research: [TOPIC]
date: YYYY-MM-DD
tags: [topic-tags, research, pipeline-output]
sources_nlm: [notebook titles used]
sources_web: [URLs used]
notebook_target: ac1f2c7f-4130-4e20-8781-4e26c1f2ac50
---

# Research: [TOPIC]

> **TL;DR**: [2-3 câu tóm tắt key finding]

## 🔒 Private Knowledge (NotebookLM)
[Insights từ NLM notebooks + citations]

## 🌐 Web Research  
[Findings từ web + citations]

## 🔀 Synthesis — Key Insights
[Cross-referenced insights combining both sources]

## 💡 Actionable Takeaways
[3-5 điểm thực tế có thể áp dụng]

## ❓ Open Questions
[Gaps, unknowns, follow-up research needed]

## 📚 Sources
### NotebookLM Sources
- [Notebook title] — [key quote]
### Web Sources  
- [citation:Title](URL) — [why relevant]
```

### BƯỚC 5A — SAVE TO OBSIDIAN

```
filesystem_write_file(
  path="/mnt/obsidian-vault/3.PROCESS/00.ACTIVE/Research - [TOPIC] - YYYY-MM-DD.md",
  content=<SYNTHESIS_NOTE>
)
```

Naming convention: `Research - [Topic Clean] - YYYY-MM-DD.md`
Sau đó append log vào `_agent/log.md`:
```
YYYY-MM-DD HH:MM | INGEST | Research: [topic] | Pipeline 5-step, N NLM notebooks, M web sources
```

### BƯỚC 5B — SAVE TO NOTEBOOKLM

```
notebooklm_source_add(
  notebook_id="ac1f2c7f-4130-4e20-8781-4e26c1f2ac50",
  source_type="text",
  title="Research: [TOPIC] — [YYYY-MM-DD]",
  text=<SYNTHESIS_NOTE>
)
```

- Luôn dùng `source_type="text"` để paste markdown trực tiếp
- Title format: `Research: [Topic] — YYYY-MM-DD`
- Sau khi add thành công → confirm với user: "✅ Đã lưu vào notebook Kết quả Research DeerFlow"

---

## OUTPUT FORMAT (Confirm to user)

Sau khi hoàn thành pipeline, báo cáo:

```
✅ RESEARCH PIPELINE COMPLETE
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📌 Topic: [topic]
🔒 NLM Sources: N notebooks → M insights
🌐 Web Sources: P articles crawled
📝 Obsidian: /3.PROCESS/00.ACTIVE/Research - [Topic] - YYYY-MM-DD.md
📓 NotebookLM: "Kết quả Research DeerFlow" → Source added ✓
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
[TL;DR của research]
```

---

## XỬ LÝ EDGE CASES

| Tình huống | Xử lý |
|-----------|-------|
| Tag select trả về 0 notebooks | Skip bước 2, ghi "No private sources" vào note |
| NLM query timeout | Retry 1 lần, nếu vẫn fail → skip, ghi warning |
| web_fetch credit exhausted | Dùng search snippets thay full content |
| Synthesis quá dài (>5000 words) | Tóm tắt trước khi save vào NLM source |
| Notebook NLM đã đầy | Báo user, hỏi có muốn tạo notebook mới không |

---

## NOTES

- Pipeline này là **ADDITIVE** — không xóa/sửa bất kỳ source nào đã có
- Kết quả research lưu vào `3.PROCESS/00.ACTIVE/` (đang active, chưa processed thành OUTPUT)
- Sau khi user review, họ có thể dùng `EXPRESS` workflow để convert sang artifact (article, report, etc.)
- Tags trong NLM phải được apply trước (session tag-tagging) để bước 1 hoạt động tốt
- Target notebook cố định: `ac1f2c7f-4130-4e20-8781-4e26c1f2ac50` ("Kết quả Research DeerFlow")
