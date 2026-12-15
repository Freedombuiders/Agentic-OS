---
name: learning-nguon-toc
desc: "Tham chiếu dùng chung cho curriculum và kho-nguon: lấy nguồn và rút mục lục THẬT bằng tool (NotebookLM, web, file vault, sách PDF/EPUB), ngưỡng mục lục đạt."
llm_managed: true
---

# Lấy nguồn + rút mục lục thật

Mục lục phải lấy bằng TOOL từ chính nguồn. Không bao giờ dựng mục lục từ trí nhớ.

## Theo loại nguồn

- **NotebookLM** → BẮT BUỘC `$$LOAD_SKILL: notebooklm$$` trước. Cú pháp `$$NLM_TOOL: <tool>$$<json>$$END_NLM_TOOL$$`; không có hàm `notebook_find`, không viết dạng `tên_hàm{...}`. Chạy đúng thứ tự, chờ kết quả từng lệnh:
  1. `$$NLM_TOOL: notebook_list$${}$$END_NLM_TOOL$$` → chọn `notebook_id`.
  2. `$$NLM_TOOL: notebook_describe$${"notebook_id":"<id>"}$$END_NLM_TOOL$$` → chọn `source_id` tài liệu chuẩn.
  3. `$$NLM_TOOL: source_get_content$${"notebook_id":"<id>","source_id":"<sid>"}$$END_NLM_TOOL$$` → mục lục nguyên văn (ưu tiên). Tài liệu quá dài → `notebook_query` hỏi danh sách chương/mục (tổng hợp, kém nguyên văn hơn).
- **File `.md` trong vault** → `$$READ$$`; mục lục = các tiêu đề `#`–`###`.
- **Sách PDF/EPUB** → đề xuất skill `book-to-vault` (chuyển sang markdown, giữ ảnh bìa). Chuyển xong → nguồn là file `.md`. Không có skill đó → `kho-nguon` nhánh chuyển sách.
- **Link web** → `$$WEB_FETCH$$`, rút mục lục từ trang.
- **Chưa có nguồn** → `$$LOAD_SKILL: web-research$$`, `$$WEB_SEARCH$$` + `$$WEB_FETCH$$` tìm tài liệu gốc/kinh điển (sách chuẩn, khoá uy tín, docs chính chủ); hoặc đề xuất từ trí nhớ, gắn **"⚠️ chưa kiểm chứng — sếp xác nhận"** + đưa link để sếp tải/nạp NotebookLM.

## Ngưỡng mục lục đạt

- Liệt kê được chương/mục/bài cụ thể, đủ mịn để mỗi dimension/bài trỏ về ≥1 mục.
- Nguồn có mục lục in (sách/docs) → phải là nguyên văn; diễn giải mơ hồ = CHƯA đạt, lấy lại.
- Nguồn không có mục lục in (video, khoá, playlist đã nạp NotebookLM) → danh sách bài/phần lấy qua `notebook_query` là ĐẠT, miễn bám nguồn thật.

## Lưu mục lục vào kho Pie Study

`2 REFINE (Tinh Lọc)/07 Pie Study (Học Tập)/nguon/toc-<id>.md` chỉ gồm các dòng tiêu đề `#`–`###` của mục lục thật. Khuôn kho: `kho-nguon`.
