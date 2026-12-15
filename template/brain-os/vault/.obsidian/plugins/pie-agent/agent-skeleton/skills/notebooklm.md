---
name: notebooklm
trigger: "hỏi NotebookLM | tra source sâu"
desc: Gọi NotebookLM MCP tools (chỉ khi đã bật trong settings)
llm_managed: true
slash: nlm
slash_expand: "hỏi NotebookLM: {câu hỏi}"
---

# Skill: NOTEBOOKLM MCP TOOLS

Gọi khi cần tra cứu source sâu từ NotebookLM của user. (Chỉ khả dụng khi đã bật NotebookLM trong settings plugin.)

Cú pháp (Epic 6, ưu tiên): `$$MCP_TOOL: notebooklm.<tool_name>$$<args_json>$$END_MCP_TOOL$$` (cú pháp cũ `$$NLM_TOOL: <tool_name>$$…$$END_NLM_TOOL$$` VẪN chạy).
`args_json` là object JSON các tham số tool. Object rỗng `{}` nếu không có tham số.

⚠️ **Cổng an toàn:** tool đọc (`notebook_list`/`notebook_query`/`*_search`/`*_describe`/`source_get_content`…) tự chạy. Tool tạo/sửa (`*_create`/`source_add`/`note_update`…) sẽ HỎI xác nhận; tool xoá (`*_delete`) và tạo artifact tốn-phí (`studio_create`/`research_start`/`export_*`) LUÔN hỏi. Chỉ emit tool ghi/xoá khi user yêu cầu rõ.

**Tools hữu ích nhất:**
- `notebook_list` — liệt kê notebook user có. Args: `{}`
- `notebook_query` — hỏi 1 notebook (semantic, có citations). Args: `{notebook_id, query}`
- `notebook_describe` — chi tiết 1 notebook. Args: `{notebook_id}`
- `cross_notebook_query` — hỏi đồng thời nhiều notebook. Args: `{notebook_ids: [...], query}`
- `source_describe` — chi tiết 1 source. Args: `{notebook_id, source_id}`
- `source_get_content` — lấy full text 1 source (PDF/article). Args: `{notebook_id, source_id}`
- `notebook_search` — search trong nội dung notebook. Args: `{notebook_id, query}`

Tools đầy đủ (35): notebook_list/create/get/describe/rename/delete/query/search, cross_notebook_query, notebook_share_*, notebook_duplicate, source_add/list_drive/describe/get_content/rename/delete/sync_drive, studio_create/revise/status/delete, download_artifact, export_artifact, note_create/list/update/delete, research_start/import/status, batch, pipeline, tag, refresh_auth, save_auth_tokens, server_info.

## Recipe: query lấy TRÍCH DẪN NGUYÊN VĂN + TÊN SÁCH GỐC + TÁC GIẢ (bắt buộc để điền mục 📎)

Mục tiêu: MỖI lần query để viết note, luôn thu được **câu trả lời tổng hợp + đoạn NGUYÊN VĂN + TÊN SÁCH GỐC + TÁC GIẢ** cho từng ý → điền thẳng vào mục `📎 Trích dẫn gốc` của note.

**1. Dùng `notebook_query` (1 notebook) — KHÔNG dùng `cross_notebook_query` để lấy trích dẫn.**
- `notebook_query` trả về `references[]` chứa `cited_text` = ĐOẠN NGUYÊN VĂN thật của source (+ `citations` map số→source_id, `sources_used`). Đây là thứ cho nguyên văn.
- `cross_notebook_query` CHỈ trả `sources_used` (id), KHÔNG có `cited_text` → không dùng khi cần nguyên văn.
- "1 notebook" nghĩa là **mỗi lệnh query nhắm 1 notebook để LẤY ĐƯỢC nguyên văn** — KHÔNG có nghĩa chỉ được query 1 cái. Query nhiều notebook vẫn OK, miễn mỗi cái là 1 `notebook_query` riêng (chạy song song), đừng gộp thành 1 `cross`.

**Chọn notebook nào để query?** `notebook_list` (1 lần đầu phiên) → nhìn tên + `source_count`:
- **Đoán được từ tên** (tâm lý → "Tâm lý học 2 Full"/"Bộ não"; nudge/thói quen → "Nudge"…) → `notebook_query` thẳng notebook đó. Phần lớn trường hợp, KHÔNG cần dò trước.
- **Không chắc / chủ đề rải nhiều notebook** → `notebook_query` trên **2–3 notebook ứng viên SONG SONG** (mỗi cái vẫn trả nguyên văn) rồi gộp nguồn tốt nhất. KHÔNG cần cross trước.
- **Muốn quét rộng xem chủ đề nằm ở notebook nào** (không cần nguyên văn ngay) → `cross_notebook_query` để dò → SAU ĐÓ `notebook_query` lại đúng notebook thắng để lấy `cited_text`.
→ Không có bước "query nhiều rồi mới query một" bắt buộc; chỉ `notebook_list` để định tuyến là đủ.

**2. Prompt PHẢI đòi rõ tên sách + tác giả + nguyên văn.** Mẫu:
> "[Tóm tắt 2–4 ý chính cần hỏi]. Trả lời ngắn gọn theo TỪNG ý, và với MỖI ý NÊU RÕ TÊN TÀI LIỆU/CUỐN SÁCH + TÁC GIẢ nguồn, kèm TRÍCH NGUYÊN VĂN đoạn tương ứng."

→ `answer` sẽ tự nêu "Theo cuốn *X* của tác giả Y…"; lấy **tên sách + tác giả** từ `answer`, **nguyên văn** từ `references[].cited_text`.

**3. Ghép vào mục 📎 theo đúng format** (mỗi ý một dòng, mỗi nguồn một `↳`):
```
> Tài liệu thật NotebookLM "<tên notebook>" đã trích (kèm nguyên văn):
> - **Ý:** <ý chính>
>   ↳ ***Tên sách* — Tác giả** — *"đoạn nguyên văn… (rút gọn bằng … nếu dài)"*
```

**4. Fallback TRUNG THỰC:** nếu lượt query trả `references` rỗng (answer có tên sách nhưng không kèm `cited_text`) → ghi **tên sách + tác giả + luận điểm** và thêm 1 dòng ghi chú "lần này NLM không trả kèm nguyên văn". TUYỆT ĐỐI không bịa câu nguyên văn.

**5. Tác giả/khái niệm KHÔNG nằm trong notebook:** nếu mình nêu 1 tác giả gốc (vd Aristotle, James Clear) mà notebook lại chống lưng bằng sách khác → ghi rõ ở dòng *Ghi chú* cuối mục, KHÔNG gán nguyên văn cho tác giả không có trong source.

**6. Web/sách ngoài NotebookLM:** cùng nguyên tắc — ghi **tên tài liệu + tác giả + URL/trang + nguyên văn**, format: `↳ [Tác giả (năm) — qua Tên trang (URL)] — "nguyên văn"`.

**QUAN TRỌNG:**
- KHÔNG gọi tool destructive (notebook_delete, source_delete, studio_delete, note_delete) trừ khi user explicit yêu cầu.
- KHÔNG gọi notebook_create / source_add / studio_create / note_create tự động — chỉ khi user explicit.
- Workflow INGEST với NotebookLM: trước WRITE wiki note, gọi notebook_list để identify notebook phù hợp → notebook_query với câu hỏi cụ thể → dùng answer + citations để enrich section 1 (Nguồn gốc) và section 4 (Cấu tạo). Cite source path từ notebook vào frontmatter `sources:`.
- Lệnh đầu tiên trong session có thể delay ~2s (lazy-start subprocess Python).
- Nếu tool fail với 'auth'/'cookie'/'expired' → báo user chạy 'nlm login' lại trong terminal.
