---
name: save
trigger: "lưu câu trả lời này | lưu kết quả này | lưu lại câu trả lời | lưu phần này thành note | save this | /save"
desc: Lưu phần user chọn trong phiên thành note (không cả transcript) + ghi claim khớp nguồn đã đọc vào sổ cái
llm_managed: true
slash: save
slash_expand: "lưu câu trả lời vừa rồi thành note"
---

# Skill: LƯU (save)

Khi user nói "lưu câu trả lời/kết quả này", "save this", `/save`. Mục tiêu: giữ **phần giá trị bền** của phiên thành note wiki, và để sổ cái biết claim nào trong đó **có nguồn đã đọc thật**.

**Luật cứng**
- CHỈ lưu phần user chọn (câu trả lời / kết quả vừa rồi, hoặc đoạn user chỉ rõ) — KHÔNG chép cả transcript.
- Không có giá trị bền (chào hỏi, thao tác một lần, câu hỏi chưa có kết luận) → báo "không có gì đáng lưu" và DỪNG (no-op). Không tạo note rỗng.
- KHÔNG bịa nguồn / trích dẫn. Chỉ ghi `sources:` / link tới thứ THẬT đã READ hoặc WEB_FETCH trong phiên. Lời trong hội thoại (của user hay của {{botName}}) KHÔNG phải bằng chứng.
- Không tự viết `uid`, `confidence` (plugin gắn).

**Bước 1 — Tìm note có sẵn trước khi tạo.** `$$SEARCH$$` theo chủ đề của phần cần lưu. Đã có note đúng chủ đề → **cập nhật hẹp** note đó (thêm mục / sửa đoạn liên quan, `$$REPLACE$$` hoặc `$$WRITE$$` ghi đè có giữ phần cũ) — update hẹp tốt hơn đẻ note trùng.

**Bước 2 — Chưa có → tạo note mới.** Chọn template qua skill `template-system` (concept / method / synthesis… theo nội dung). Giữ nguyên số liệu, tên riêng, mốc thời gian đúng như nguồn; ghi `sources:` là URL / đường dẫn note đã đọc trong phiên (plain string). `$$WRITE$$` như thường.

**Bước 3 — Ghi claim vào sổ cái.** NGAY sau khi WRITE/REPLACE xong, gọi:

`$$SAVE_LEDGER: <đường/dẫn/note-vừa-lưu.md>$$`

Plugin tự gom nguồn đã READ / WEB_FETCH trong phiên, tách claim của note và đối chiếu từng claim với NGUYÊN VĂN các nguồn đó: claim mới khớp → vào sổ (có nguồn đỡ); claim note đã có sẵn trong sổ mà khớp → được gắn thêm nguồn (claim cũ KHÔNG bị gỡ); không khớp nguồn nào → KHÔNG vào sổ. Báo lại user con số plugin trả (N claim mới · K gắn thêm nguồn · M không khớp → bỏ). Phần lưu thuần hội thoại → 0 claim là ĐÚNG, không phải lỗi.

**Bước 4 — Log.** `$$APPEND$$` `_agent/log.md` (action: SAVE) + đảm bảo note mới tìm được từ `_agent/index.md` như mọi note wiki.

**KHÔNG** gọi SAVE_LEDGER cho note mà user không yêu cầu lưu (express / web-research / pipeline khác không tự móc vào sổ cái — muốn vào sổ thì user gọi save).
