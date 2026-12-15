<!-- FILE TỰ SINH bởi scripts/gen-ask-pie-refs.cjs — file của plugin, sửa tay sẽ bị ghi đè khi cập nhật. Muốn ghi chú thêm: _agent/skills/ask-pie/cam-bay.md -->
# Workflow cốt lõi

Bản đầy đủ (gồm quy ước ghi `_agent/log.md`): `_agent/workflows.md`.

| Workflow | Trigger | Skill (nạp qua `$$LOAD_SKILL: <name>$$`) |
|---|---|---|
| **INGEST** — nạp tài liệu mới → wiki atomic note | "ingest [X]", "tạo note/concept/daily/profile/vấn đề" | `ingest` (+ `template-system`); ≥3 file → `ingest-batch` |
| **QUERY** — hỏi đáp từ wiki, tổng hợp đa nguồn | câu hỏi bất kỳ về kiến thức trong vault | `query` |
| **LINT** — kiểm tra sức khoẻ wiki (deterministic) | "lint wiki" / "kiểm tra sức khoẻ" | `lint` |
| **EXPRESS** — produce artifact từ vault → OUTPUT | "express [topic]" / "tạo artifact từ X" | `express` |

Phụ trợ: `mocfix` (chuẩn hoá 1 MOC), `notebooklm` (tra NotebookLM), `kanban` (quản task). Manifest đầy đủ: `_agent/skills.md`.
