---
name: template-creator
trigger: "tạo template | thêm template | template mới | new template | author template | design template"
requires: ""
mutates: true
default_read_limit: "quy-uoc-tao-note + huong-dan-su-dung-template + 6-nhom-quan-he-note + 1 template tương tự"
desc: "Thiết kế template mới cho {{TEMPLATES_FOLDER}}/, đăng ký vào _agent/templates.md, không phá taxonomy vault"
llm_managed: true
slash: template
slash_expand: "tạo template mới {mô tả}"
---

# Skill: TEMPLATE CREATOR

## Lăng Kính Chính

Skill này lean vào 2 trong 9 persona đã định nghĩa ở [../CLAUDE.md](../CLAUDE.md):

- **Aristotle** — taxonomy chặt. `type`/`status`/`area` phải bám `{{TEMPLATES_FOLDER}}/quy-uoc-tao-note.md`; không bịa field; không đẻ thêm trạng thái như `draft|active|archived` đã có ngoài vocab.
- **Luhmann** — template phải mở chỗ cho backlink theo [[7-nhom-quan-he-note]] (cấu trúc / nhân quả / định lượng / đối lập / tương đồng / phụ thuộc). Template không có section "Liên kết liên quan" = template chết.

## Mục Tiêu

Biến nhu cầu "cần một loại note mới" của user thành một file template chuẩn trong `{{TEMPLATES_FOLDER}}/`, đồng thời đăng ký vào catalog `_agent/templates.md` để {{botName}} biết khi nào load.

## Phạm Vi

- Mỗi lần chạy tạo **1 template**. Nếu user xin nhiều, làm tuần tự từng cái, mỗi cái qua đủ chốt chặn.
- Nguồn template đích **chỉ** là `{{TEMPLATES_FOLDER}}/`. Không tạo template ở folder khác.
- Catalog đích **chỉ** là `_agent/templates.md` (block bảng chính hoặc block `AUTO:TEMPLATES-NEW`).
- Không sửa template user-managed hiện có; nếu user xin "refactor template cũ", thoát skill này và hỏi rõ.
- Không tạo skill mới hộ user (đó là việc khác); chỉ tạo file template Markdown.

## Máy Trạng Thái

```md
BẮT_ĐẦU
  -> XÁC_ĐỊNH_NHU_CẦU
  -> KIỂM_TRA_TRÙNG_TEMPLATE
  -> CHỌN_TYPE_VÀ_AREA
  -> THIẾT_KẾ_SCHEMA
  -> DRAFT_TEMPLATE
  -> QUALITY_GATE
  -> XIN_DUYỆT_USER
  -> WRITE_TEMPLATE
  -> ĐĂNG_KÝ_CATALOG
  -> APPEND_LOG
  -> KẾT_THÚC
```

## Chốt Chặn

- Nếu user chưa nói **mục đích** template (HIỂU / LÀM / DECIDE / LOG / ENTITY / OUTPUT / NAVIGATE), hỏi trước khi draft.
- Nếu nhu cầu thực ra trùng với 1 trong 20+ template có sẵn (concept / method / principle / pattern / framework / tool / problem-driven-* / meeting / project-log / daily / people-profile / book-highlights / moc / minto / ghi-chu-nhanh / github-repo / article-summary / prompt-template-library), **dừng và chỉ user template cũ**. Không tạo trùng.
- Nếu `type` đề xuất nằm ngoài vocab `quy-uoc-tao-note.md`, dừng và hỏi user có muốn mở rộng taxonomy không.
- Nếu `status` đề xuất nằm ngoài `seed|growing|evergreen|todo|doing|done`, dừng.
- Nếu template không có ít nhất một section cho liên kết, dừng — template chết.
- Trước WRITE, **luôn show preview** cho user duyệt; không tự ghi khi user chưa OK.

## Ngân Sách

- Đọc tham chiếu bắt buộc: `$$READ: {{TEMPLATES_FOLDER}}/quy-uoc-tao-note.md$$`, `$$READ: {{TEMPLATES_FOLDER}}/huong-dan-su-dung-template.md$$`, `$$READ: 2.INPUT/.../6-nhom-quan-he-note.md$$`.
- Đọc tối đa **1 template tương tự** làm tham chiếu cấu trúc (vd định tạo `course-note` thì đọc `book-highlights.md`).
- Tìm template trùng: tối đa 1 lệnh `$$SEARCH: <từ khoá>$$` trong `{{TEMPLATES_FOLDER}}/`.
- Đọc catalog: `$$READ: _agent/templates.md$$` (bắt buộc trước khi đăng ký).
- Lấy text cũ để chèn dòng vào bảng chính: emit `$$FIND: _agent/templates.md$$<từ khoá dòng cuối bảng>$$END_FIND$$` trước khi `$$REPLACE$$`.
- Ghi: 1 `$$WRITE$$` cho file template + 1 `$$REPLACE$$` hoặc `$$APPEND$$` cho catalog + 1 `$$APPEND$$` cho log.
- Reply cuối: tối đa 8 bullet.

## Quy Trình

1. **Xác định nhu cầu**: user muốn note **loại gì**, dùng để **trả lời câu hỏi gì** ("là gì" / "làm thế nào" / "khi nào nên" / "đang gặp vấn đề gì" / "log ngày" / "hồ sơ ai"), tần suất dùng, có cần neo Problem Hub không.
2. **Đọc 3 reference bắt buộc**: `quy-uoc-tao-note.md`, `huong-dan-su-dung-template.md`, `6-nhom-quan-he-note.md`. Không bỏ qua kể cả khi tự tin.
3. **Kiểm tra trùng** trong `{{TEMPLATES_FOLDER}}/`. Nếu trùng → dừng, chỉ user template cũ.
4. **Chọn `type` + `area`** từ vocab cố định. Nếu không có vocab phù hợp, đề xuất user mở rộng `quy-uoc-tao-note.md` trước (không tự sửa).
5. **Thiết kế schema**:
   - Frontmatter tối thiểu: `title`, `type`, `status`, `area` (nếu áp dụng), `sources` (plain string), `created`, `updated`, `tags`, `aliases`, `llm_managed: true`. Field optional thêm khi có lý do (`problem`, `hub_level`, `methodology_used`, `audience`).
   - Body có 3 khối cố định: **(a)** mục đích/định danh, **(b)** nội dung chính chia 3-6 section theo loại note, **(c)** liên kết — đặt tên rõ theo 6 nhóm quan hệ (vd "Cấu trúc thuộc về", "Nhân quả", "Đối lập"...).
   - Placeholder dùng đúng cú pháp Obsidian: `{{title}}`, `{{date:YYYY-MM-DD}}`, `{{time:HH:mm}}`.
6. **Draft** template ra trong chat — đầy đủ frontmatter + body.
7. **Quality gate** (tự kiểm trước khi xin duyệt):
   - frontmatter có `llm_managed: true`;
   - `type`/`status`/`area` nằm trong vocab;
   - không bịa field;
   - có ít nhất 1 section liên kết theo 6 nhóm quan hệ;
   - placeholder syntax đúng;
   - body ≤ 60 dòng (nếu dài hơn, justify hoặc cắt);
   - filename đề xuất là `kebab-case-khong-dau.md`.
8. **Xin duyệt user** với preview đầy đủ + 3 metadata: tên file đề xuất, trigger để đăng ký vào catalog, "dùng khi" 1 câu.
9. **WRITE** chỉ khi user OK: `$$WRITE: {{TEMPLATES_FOLDER}}/<slug>.md$$<nội dung>$$END_WRITE$$`.
10. **Đăng ký catalog** `_agent/templates.md`:
    - Nếu trigger + "dùng khi" đã đủ rõ → emit `$$FIND$$` lấy dòng cuối bảng chính rồi `$$REPLACE$$` chèn dòng mới ngay trên `> Không match trigger nào...`.
    - Nếu chưa đủ rõ → `$$APPEND$$` vào block `<!-- AUTO:TEMPLATES-NEW:START -->` ... `<!-- AUTO:TEMPLATES-NEW:END -->` để xử lý sau.
11. **Append log**: `$$APPEND: _agent/log.md$$<YYYY-MM-DD HH:mm> | template-creator | created <slug>.md + registered$$END_APPEND$$`.

## Không Làm

- Không scan toàn vault tìm "best template format". Mọi quyết định bám 3 reference trên.
- Không tự sửa `quy-uoc-tao-note.md` để hợp lý hoá taxonomy mới — phải hỏi user.
- Không tự rename / xoá template cũ.
- Không tạo template chỉ vì "đẹp" — phải có nhu cầu thực, chưa có template phục vụ.
- Không ép user dùng plugin (Dataview / Templater / QuickAdd). Template phải plain Markdown chạy được không plugin.
- Không tạo frontmatter có > 10 field nếu user không yêu cầu.
- Không bỏ qua bước xin duyệt — đây là mutation lên zone bảo vệ (`5.RESOURCE/`).
- Không tự tạo folder con mới trong `{{TEMPLATES_FOLDER}}/`.

## Hợp Đồng Output

Báo cáo cuối:
- created: `{{TEMPLATES_FOLDER}}/<slug>.md`;
- type / status / area;
- trigger đã đăng ký vào catalog (bảng chính hay AUTO block);
- "dùng khi" 1 câu;
- section liên kết đã wire theo 6 nhóm quan hệ (liệt kê);
- log entry đã append;
- gap còn lại (vd cần user bổ sung ví dụ, cần {{botName}} ingest thử 1 note để stress-test).

## Kiểm Chứng

Template chỉ coi là production khi:
- file tồn tại ở `{{TEMPLATES_FOLDER}}/`;
- xuất hiện trong `_agent/templates.md` (bảng chính hoặc AUTO block);
- ingest thử 1 note thật bằng template này pass quality gate của `ingest` + `template-system`;
- log entry tương ứng có trong `_agent/log.md`.
