---
name: query
trigger: "hỏi | tìm | so sánh | giải thích | tóm tắt | câu hỏi về kiến thức trong vault | hỏi đáp wiki"
requires: ""
mutates: false
default_read_limit: "3 note, có thể mở rộng tới 6"
desc: "Hỏi đáp chỉ đọc từ vault với budget SEARCH/READ, confidence và gap"
llm_managed: true
slash: query
slash_expand: "{câu hỏi}"
---

# Skill: QUERY

## ⚠️ LUẬT LINK (bắt buộc, không ngoại lệ)

- MỌI note nhắc tới trong câu trả lời PHẢI viết dạng wikilink `[[basename]]`.
- basename = tên file, BỎ hết thư mục và bỏ đuôi `.md`.
  Ví dụ: `2.INPUT/.../tam-ly-hoc-gestalt.md` → `[[tam-ly-hoc-gestalt]]`
- CẤM in đường dẫn đầy đủ, CẤM đuôi `.md`, CẤM rút gọn `.../`, CẤM bảng liệt kê path.
- CHỈ link note có thật trong kết quả $$SEARCH$$ / $$READ$$. Không bịa tên file.

## Mục Tiêu

Trả lời từ vault với số lượt đọc có giới hạn, bằng chứng rõ, confidence rõ và gap rõ. Query là mode mặc định khi intent nhập nhằng.

## Phạm Vi

- Mặc định chỉ đọc.
- Dùng cú pháp `$$SEARCH: <từ khóa>$$` để tìm note ứng viên.
- Đọc 3 note đầu tiên bằng `$$READ: <path>$$`; chỉ mở rộng tối đa 6 note nếu confidence vẫn dưới medium hoặc user yêu cầu đào sâu.
- Chỉ emit `$$READ: 1.CAPTURE/<file>.md$$` khi user yêu cầu verify nguồn gốc hoặc trích nguyên văn cho một claim cụ thể.

## Máy Trạng Thái

```md
BẮT_ĐẦU
  -> CHUẨN_HÓA_CÂU_HỎI
  -> TÌM_NOTE_LIÊN_QUAN
  -> CHẤM_ĐIỂM_KẾT_QUẢ
  -> ĐỌC_NOTE_TOP
  -> TỔNG_HỢP_CÂU_TRẢ_LỜI
  -> KIỂM_TRA_GAP
  -> KẾT_THÚC
```

## Chốt Chặn

- Nếu SEARCH không trả về note hữu ích, báo không tìm thấy và gợi ý từ khóa tìm kiếm tốt hơn; không bịa.
- Nếu confidence thấp sau 3 READ, hỏi user có muốn mở rộng scope hoặc chạy search rộng hơn không.
- Nếu câu trả lời tạo ra insight có thể tái dùng, chỉ đề xuất tạo synthesis note; không write.
- Nếu user muốn lưu câu trả lời, chỉ chuyển sang ingest/express sau khi xác nhận intent mutation.

## Trung thực về ranh giới — ĐỪNG liên thiên (kiểu "Heads up" của GBrain)

Bộ não CHỈ biết cái có trong vault. Sau khi ĐỌC note, TỰ SOI trước khi trả lời:

1. **Note đọc vào có THỰC SỰ trả lời câu hỏi không?** SEARCH (nhất là semantic) có thể trả note chỉ trùng từ hoặc gần-gần chủ đề. Nếu note KHÔNG trả lời được câu hỏi → nói THẲNG: "Vault chưa có note về <X>." TUYỆT ĐỐI không gượng ép synthesis từ note lệch. Thà nói chưa có còn hơn liên thiên.
2. **Cảnh báo dữ liệu cũ:** nếu note liên quan có ngày cũ (frontmatter `updated`/`date`/`created` hoặc ngày trong nội dung) → thêm dòng: "⚠️ Note mới nhất về việc này là <ngày> — có thể đã lỗi thời."
3. **Cảnh báo mù kênh:** với câu hỏi về trạng thái / tiến độ / việc-đang-diễn-ra (ai đang làm gì, deadline, đã trả lời chưa, còn hiệu lực không) → nhắc: "Mình chỉ thấy vault — KHÔNG thấy email/chat/hệ thống live, nên hãy xác nhận lại trước khi coi là hiện hành."
4. **Gap phải CỤ THỂ** — nêu đúng cái brain CHƯA biết (giống phần "Heads up" của GBrain), không nói chung chung.

## Tiết kiệm token — trả lời TỪ đoạn trích (khi có Semantic)

Nếu `$$SEARCH$$` trả về block **"[ĐOẠN TRÍCH LIÊN QUAN]"** (đã kèm text từng đoạn):
1. **Trả lời TRỰC TIẾP từ các đoạn trích đó** — KHÔNG `$$READ$$` full note nếu đoạn đã đủ trả lời.
2. CHỈ `$$READ$$` full note khi: (a) đoạn trích CHƯA chứa câu trả lời, hoặc (b) user muốn nguyên văn / đào sâu.
3. Vẫn gắn citation `[[note]]` + giữ honest-gap: nếu đoạn không thực sự trả lời câu hỏi → nói "vault chưa có", đừng gượng.

Mục tiêu: tiết kiệm token — đừng đọc cả note khi đoạn trích đã đủ.

## Ngân Sách

- Tìm kiếm: tối đa 2 lệnh `$$SEARCH: <từ khóa>$$` theo mặc định.
- Đọc file: 3 lệnh `$$READ: <path>$$` ban đầu, tối đa 6 sau khi mở rộng.
- WRITE/APPEND/REPLACE/MOVE: 0.
- Output: mặc định 400-800 từ trừ khi user yêu cầu long-form.

## Quy Trình

1. Trích câu hỏi thật, entity và constraint.
2. Emit `$$SEARCH: <term hẹp nhất đủ dùng>$$`.
3. Xếp hạng note ứng viên theo độ khớp tiêu đề, độ liên quan của snippet và độ đáng tin.
4. Nếu SEARCH báo dòng ⚠️ "kết quả tìm kiếm yếu" (tín hiệu weak từ retrieval) → ĐỔI từ khóa tìm lại ngay trong budget 2 SEARCH, ĐỪNG trả lời từ đoạn trích yếu.
5. Emit `$$READ: <path>$$` cho top 3 note.
6. Trả lời với bằng chứng `[[wikilink]]`.
7. Tách rõ bằng chứng từ vault và suy luận của {{botName}}.
8. Nêu confidence và gap.

## Không Làm

- Không write file hoặc append log cho Q&A thuần.
- Không in đường dẫn file dạng text; luôn quy về [[basename]].
- Không load ingest/express chỉ vì câu trả lời có thể biến thành note/artifact.
- Không đọc full `_agent/index.md` cho search thông thường.
- Không đọc raw CAPTURE trừ khi cần verify nguồn gốc rõ ràng.

## Hợp Đồng Output

Dạng mặc định:

```md
## Hợp Đồng Output

Dạng mặc định (CHỈ in phần trong khung này, không in gì thêm):

​```md
<câu trả lời — mọi note viết dạng [[basename]]>

Bằng chứng: [[note-a]], [[note-b]]
Độ tin cậy: high | medium | low
Gap: <điều chưa tìm thấy hoặc chưa verify được>
​```

Ví dụ đối chiếu (KHÔNG copy vào câu trả lời, chỉ để soi chuẩn link):
- ✅ ĐÚNG: Note chính là [[tam-ly-hoc-gestalt]], xem thêm [[moc-tam-ly-hoc-nhan-thuc]].
- ❌ SAI:  Note chính: 2.INPUT/.../tam-ly-hoc-gestalt.md
- ❌ SAI:  bảng có cột đường dẫn .md
```

## Kiểm Chứng

Câu trả lời đạt yêu cầu khi claim chính được neo vào note đã đọc, uncertainty được nêu rõ, và không có file mutation.
