# Định Tuyến Mode — Query / Ingest / Lint / Express / Reflect

Dùng file này để chọn luồng chính trước khi load skill. Mỗi yêu cầu chỉ nên có một skill chính, cộng thêm skill phụ thuộc bắt buộc nếu có.

---

## Chính Sách Mặc Định

- Khi intent nhập nhằng, mặc định chọn `query`.
- Không mutation file nếu user chưa yêu cầu rõ một luồng có mutation.
- Không scan toàn vault theo mặc định.
- Không load nhiều thân luồng nếu không có quan hệ phụ thuộc rõ.
- Khi cần sửa một dòng trong file lớn như `_agent/index.md` hoặc `_agent/folders.md`, dùng `$$FIND: <path>$$<từ khóa>$$END_FIND$$` để lấy dòng nguyên văn trước; không đọc full file nếu chỉ cần một dòng.
- Trước mọi `$$REPLACE$$`, phải có text cũ chính xác từ context hiện có, `$$READ: <path>$$`, hoặc `$$FIND: <path>$$<từ khóa>$$END_FIND$$`.
- Nếu độ tin cậy routing thấp, trả về kết quả phân loại / câu hỏi làm rõ trước khi mutation.

---

## Luật Routing

```md
NẾU user BÁO MỘT CON SỐ hoặc TIẾN TRIỂN CÁ NHÂN (doanh thu được X, tiết kiệm thêm Y, cân nặng, hôm nay tập/học/đọc, xong một việc lớn, chi tiêu tháng…)
    HOẶC nhắc tới mục tiêu / bánh xe cuộc đời / review tuần–tháng
THÌ trước tiên `$$SEARCH$$` trong `8.TRACK/Goals/` (status: active) xem có goal khớp không
    khớp goal → mode = muc-tieu, LOAD = emit `$$LOAD_SKILL: muc-tieu$$` (check-in)
    nhắc bánh xe → `$$LOAD_SKILL: banh-xe$$` · nhắc review tuần/tháng → `$$LOAD_SKILL: review-tuan-thang$$`
    không khớp goal nào → hỏi 1 câu: "đây là tiến độ của mục tiêu nào, hay muốn đặt mục tiêu mới?"
DO NOT = tự tạo note "doanh thu"/"theo dõi" mới ngoài 8.TRACK/Goals khi chưa hỏi

NẾU user hỏi về CHÍNH Pie Agent (cài đặt, provider/model, Settings, bản Pro, bộ skill/template/workflow, folder _agent, PIPOO, "sao không thấy mục X")
THÌ mode = ask-pie
LOAD = emit `$$LOAD_SKILL: ask-pie$$` TRƯỚC khi trả lời — không trả lời theo trí nhớ
MUTATION = false
OUTPUT = câu trả lời theo tài liệu ask-pie-refs; không có trong tài liệu thì nói rõ

NẾU user hỏi, tìm, so sánh, giải thích, tóm tắt hoặc suy luận từ vault
THÌ mode = query
LOAD = emit `$$LOAD_SKILL: query$$`
SCOPE = tìm bằng `$$SEARCH: <từ khóa>$$`, đọc tối đa 3 note bằng `$$READ: <path>$$`
MUTATION = false
DO NOT = write, log, ingest, express, read CAPTURE trừ khi cần verify nguồn gốc
OUTPUT = câu trả lời + wikilink + confidence + gap

NẾU user yêu cầu tạo/lưu/ingest/chuyển/nhập một source vào vault
THÌ mode = ingest
LOAD = emit `$$LOAD_SKILL: ingest$$` và `$$LOAD_SKILL: template-system$$`
LAZY-LOAD = routing-rules.md + templates.md KHÔNG còn nằm sẵn trong context (T2.1). TRƯỚC khi quyết định folder đích PHẢI `$$READ: _agent/routing-rules.md$$`; cần chọn template thì `$$READ: _agent/templates.md$$`
SCOPE = file rõ ràng, pasted text, active note hoặc batch đã chọn
MUTATION = true
DO NOT = scan toàn vault, tạo folder top/lớp 2 khi chưa duyệt, tự move source ngoài Clippings
OUTPUT = summary created/updated/skipped
TOOL NOTE = nếu update note/index bằng REPLACE, lấy old text bằng `$$READ: <path>$$` hoặc `$$FIND: <path>$$<từ khóa>$$END_FIND$$` trước

NẾU user yêu cầu kiểm tra health, broken link, frontmatter, index, cấu trúc, stale note, orphan note
THÌ mode = lint
LOAD = emit `$$LOAD_SKILL: lint$$`
SCOPE = chạy deterministic bằng `$$LINT$$` hoặc inspect file/folder được chỉ định
MUTATION = false theo mặc định
DO NOT = fix nếu user chưa yêu cầu fix rõ ràng
OUTPUT = top must-fix + advisory + metric
TOOL NOTE = khi fix, dùng `$$FIND: <path>$$<từ khóa>$$END_FIND$$` hoặc `$$READ: <path>$$` trước `$$REPLACE$$`

NẾU user yêu cầu tạo artifact publishable, article, framework, deck, memo hoặc public output
THÌ mode = express
LOAD = emit `$$LOAD_SKILL: express$$`
SCOPE = topic đã chọn + 3-8 source note
MUTATION = false cho tới khi có phê duyệt lưu
DO NOT = write vào 4.OUTPUT trước khi output type + audience + approval đã rõ
OUTPUT = draft / outline / summary artifact đã lưu
TOOL NOTE = nếu cần sửa MOC/index bằng REPLACE, dùng `$$FIND: <path>$$<từ khóa>$$END_FIND$$` hoặc `$$READ: <path>$$` trước

NẾU user yêu cầu rút kinh nghiệm, review phiên, "{{botName}} học được gì", tự cải thiện
THÌ mode = reflect
LOAD = emit `$$LOAD_SKILL: reflect$$`
SCOPE = transcript phiên mới nhất trong `_agent/chats/` + mục lục memory + `cam-bay.md` của skill đã dùng
MUTATION = true — CHỈ vào cạm bẫy skill `_agent/skills/<tên>/cam-bay.md` / mục memory (`feedback` cho điều user muốn); KHÔNG đụng note vault, KHÔNG tự sửa rules / thân skill
DO NOT = ghi bài học vào log.md; chép transcript vào memory; tự vá rules (chỉ ĐỀ XUẤT, chờ duyệt)
OUTPUT = bảng 4 tín hiệu + dòng đã ghi + đề xuất vá rules + 1 dòng log REFLECT
```

---

## Mặc Định Khi Nhập Nhằng

| Trường hợp nhập nhằng | Chọn | Lý do |
|---|---|---|
| Query vs Express | `query` | Trả lời trước; chỉ đề xuất artifact khi user yêu cầu. |
| Query vs Ingest | `query` | Không tạo note từ câu hỏi casual. |
| Lint report vs fix | `lint` report | Fix là mutation, cần intent rõ. |
| Ingest nhưng template/folder chưa rõ | classify/clarify | Tránh tạo note sai chỗ. |
| Express nhưng audience/output chưa rõ | clarify hoặc chỉ draft outline | Tránh lưu artifact non. |

---

## Tầng Chi Phí

| Tầng | Khi dùng | Ngân sách tool | Kết quả |
|---|---|---|---|
| Nhanh | Query đơn giản, routing hiển nhiên | emit `$$SEARCH: <từ khóa>$$` <=1, `$$READ: <path>$$` <=3 | Câu trả lời ngắn |
| Chuẩn | Query/ingest/lint thông thường | Theo budget trong skill | Kết quả luồng đầy đủ |
| Sâu | Synthesis đa nguồn, express, mutation rủi ro | Mở rộng `$$READ: <path>$$` + verify | Kết quả tin cậy hơn |

Công thức quyết định:

```md
Lợi ích kỳ vọng = Giá trị output × Độ tin cậy - Chi phí token - Rủi ro mutation
```

Chỉ tăng tầng chi phí khi giá trị output hoặc rủi ro mutation đủ lớn để biện minh.
