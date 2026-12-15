---
name: ingest-batch
trigger: "ingest ≥3 file | quét Clippings | ingest tất cả"
desc: Batch ingest nhiều note song song (concurrency=2)
llm_managed: true
slash: batch
slash_expand: "ingest tất cả {topic} bằng INGEST_BATCH"
---

# Skill: INGEST_BATCH

DÙNG KHI USER MUỐN INGEST ≥3 NOTE 1 LÚC (vd: 'ingest tất cả Gestalt clipping', 'quét hết Clippings/').

Cú pháp:
```
$$INGEST_BATCH$$
[
  {
    "src": "Clippings/source-1.md",
    "dst": "3. PHÁT TRIỂN.../sub-folder/ten-kebab.md",
    "type": "concept",
    "template": "concept.md",
    "title": "Tiêu đề tiếng Việt có dấu",
    "tags": ["tag1", "tag2"],
    "indexEntry": "- [[ten-kebab]] — mô tả 1 dòng — concept — created: YYYY-MM-DD",
    "logEntry": "YYYY-MM-DD HH:MM | INGEST | Tiêu đề | template: concept.md | created: 3. PHÁT TRIỂN.../ten-kebab.md"
  }
  ... (mỗi entry 1 file)
]
$$END_INGEST_BATCH$$
```

Plugin sẽ làm AUTOMATICALLY cho TẤT CẢ entries trong array (concurrency=2):
1. Đọc src + template của entry (`template` = TÊN FILE trong thư mục template vault; không có ở vault → template đi kèm plugin; bỏ trống = `concept.md`) → call LLM headless với template + source content → nhận wiki body markdown. Template chỉ định mà không tìm thấy → entry đó FAIL (không rơi về khung khác).
2. WRITE wiki body vào dst (tự create folder cha)
2b. Tách claim vào sổ cái (ADR-0017): 1 lời gọi LLM riêng đọc thân note + nguồn → tối đa 8 khẳng định kiểm chứng được, mỗi cái kèm đoạn trích NGUYÊN VĂN từ nguồn (không khớp → claim "không nguồn"). Claim luôn là ĐỀ XUẤT (duyệt ở `/ledger-review`), không có bước duyệt trước khi ghi. Tách lỗi không làm hỏng ingest.
3. APPEND indexEntry vào _agent/index.md (mutex serialize)
4. APPEND logEntry vào _agent/log.md (mutex serialize)
5. MOVE src → 1.CAPTURE/<basename> (giữ basename gốc)
→ Trả về summary: ✅ N/M thành công, ❌ failed list

**KHI NÀO DÙNG INGEST_BATCH vs SINGLE INGEST:**
- ≥3 file Clippings cùng topic → INGEST_BATCH (1 turn, parallel) ⭐
- 1-2 file → single INGEST (skill ingest, multi-command 6 lệnh trong 1 reply)

**TRÁCH NHIỆM CỦA BẠN khi dùng INGEST_BATCH:**
- **Chọn template cho TỪNG entry** theo § Chọn Template của `template-system` (hình dạng nội dung + fit check; template user chỉ định chỉ là mặc định). Ghi vào field `template`. TRƯỚC khi emit `$$INGEST_BATCH$$`, trình bảng plan `note · hình dạng · template · lý do nếu lệch mặc định` để user duyệt 1 lần.
- Entry không template nào khớp (cần dựng theo mục đích) → KHÔNG đưa vào batch; viết riêng bằng `$$WRITE$$` + ghi 1 dòng `_agent/template-gaps.md`.
- **Feynman (dễ hiểu)**: note phải viết như giải thích cho người 12 tuổi — từ đời thường, ví dụ cụ thể KHÔNG thuật ngữ/nhãn khái niệm (template concept đã có rule Feynman; plugin generate body theo đó).
- **Trích dẫn gốc (truy vết)**: mỗi note viết từ source phải điền mục `📎 Trích dẫn gốc` cuối note — ý chính → **tên sách/tài liệu gốc + tác giả + nguyên văn** (NotebookLM: `notebook_query` + prompt đòi tên sách/tác giả/nguyên văn, lấy nguyên văn từ `references[].cited_text` — xem skill `notebooklm` mục *Recipe*; KHÔNG dùng `cross_notebook_query`). Không có nguyên văn → tên sách+tác giả+luận điểm + ghi chú, không bịa.
- Tự routing dst theo type + topic (đọc _agent/routing-rules.md nếu chưa rõ)
- Tự đặt tên kebab (kebab-case-khong-dau)
- Tự viết indexEntry (1 dòng mô tả) + logEntry (theo format chuẩn)
- `type` khớp template đã chọn; tags suy từ nội dung source
- LƯU Ý: Plugin tự gọi LLM để generate body — KHÔNG cần bạn viết body trong spec, chỉ cần metadata.
- SAU KHI plugin gửi `[HỆ THỐNG BÁO INGEST_BATCH KẾT QUẢ]`: BẮT BUỘC viết 1 báo cáo gọn cho user (Markdown bullet list): tổng số OK/fail, list từng note đã tạo (link wiki `[[basename]]`) kèm template đã dùng và số claim của note (vd `3 claim (2 supported · 1 tạm · 0 không nguồn)`), nếu có fail thì nêu lý do. KHÔNG được im lặng kết thúc turn.

📁 ROUTING FOLDER ĐÍCH: tự suy đích dựa trên _agent/routing-rules.md (đã sinh riêng cho vault này). Nếu chưa rõ folder đích, `$$READ: _agent/routing-rules.md$$` trước khi quyết định.
