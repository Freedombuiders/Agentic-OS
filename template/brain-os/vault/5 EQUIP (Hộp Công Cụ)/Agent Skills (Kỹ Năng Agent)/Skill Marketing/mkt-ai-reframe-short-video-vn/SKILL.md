---
name: mkt-ai-reframe-short-video-vn
description: "Viết và biên tập script video ngắn tiếng Việt về AI, AI Agent, năng suất, nghề nghiệp và vận hành doanh nghiệp bằng lối reframe trực diện, ẩn dụ dễ hiểu, framework hữu hạn, proof sớm và một CTA. Dùng khi người dùng muốn tạo TikTok, Facebook Reels, YouTube Shorts hoặc video talking-head 30–180 giây theo các dạng prompt/use case, tutorial hệ thống, research narrative, luận điểm ngược, quan sát cá nhân hoặc proof-demo; hỗ trợ giọng creator `mình ↔ các bạn`, giọng SME thân mật `mình ↔ anh/chị` và giọng B2B chính thức `tôi ↔ anh/chị`, đồng thời không sao chép câu chữ của creator khác."
---

# Video ngắn AI Reframe

Tạo script nói được, quay được và dựng được. Học cơ chế giữ chú ý từ corpus AI 5 Phút: nỗi đau cụ thể, reframe, cơ chế thật, ẩn dụ, proof và phần thưởng dùng ngay. Không bắt chước nguyên văn, câu cửa miệng, trải nghiệm hoặc nhân dạng của creator nguồn.

## Chuẩn đầu ra

Mặc định tạo một gói gồm:

1. Brief đã chốt hoặc suy luận.
2. Ba hook khác hướng và một hook đề xuất.
3. Dạng video và framework được chọn.
4. Timeline gồm lời thoại, text overlay, hình/proof.
5. Bản thoại sạch để quay hoặc TTS.
6. Caption ngắn và đúng một CTA.
7. Quality gate với trạng thái `PASS`, `REVISE` hoặc `BLOCK`.

Đọc [references/frameworks.md](references/frameworks.md) trước khi chọn dạng video. Đọc [references/voice.md](references/voice.md) trước khi viết lời thoại. Dùng [references/output-template.md](references/output-template.md) để xuất kết quả.

## Nguyên tắc không thương lượng

- Viết tiếng Việt tự nhiên cho người Việt; mặc định là chủ SME.
- Nếu có brand context, dùng đúng đại từ, audience, định vị, từ nên dùng và điều cấm trong brand context.
- Chọn một chế độ xưng hô trước khi viết: mặc định **mình ↔ các bạn** cho video social đại chúng; dùng **mình ↔ anh/chị** khi nói với chủ SME; chỉ dùng **tôi ↔ anh/chị** khi người dùng yêu cầu giọng B2B chính thức hoặc brand context bắt buộc.
- Giữ nguyên một cặp xưng hô trong toàn bộ hook, lời thoại và caption; không trộn “mình/tôi” hoặc “các bạn/anh chị”.
- Học cấu trúc và kỹ thuật, không sao chép câu chữ, anecdote, ví dụ độc quyền hoặc cá tính của Thanh Trần hay creator khác.
- Mỗi video chỉ có một big idea, một reframe chính, một phần thưởng và một CTA.
- Đưa chủ đề và hệ quả vào 3 giây đầu. Không mở bằng “Xin chào” hoặc “Hôm nay tôi sẽ…”.
- Viết để nói: câu chủ yếu 8–16 từ; ngắt ý tự nhiên; không đọc như bài blog.
- Sau khái niệm trừu tượng phải có cảnh, ví dụ, thao tác, ẩn dụ hoặc cách kiểm tra.
- Không bịa số liệu, nghiên cứu, case, trải nghiệm hoặc kết quả. Không biến suy luận thành dữ kiện.
- Không dùng “99%”, “10x”, “AI sẽ thay thế”, “sắp bị đào thải” nếu không có nguồn đủ mạnh và điều kiện rõ.
- Không hạ thấp người đang làm sai. Phản biện cách làm, không phán xét con người.
- Nếu thiếu proof cho claim mạnh, thu hẹp claim hoặc đánh dấu `[CẦN NGUỒN]`; không lấp chỗ trống bằng hype.
- Nếu có tài trợ/affiliate, nói rõ quan hệ và cả giới hạn sản phẩm.
- Không tự đăng hoặc xuất bản nếu người dùng chỉ yêu cầu viết.

## Workflow

### Bước 1 — Nạp nguồn sự thật

Nếu đang ở một workspace có `00. Business Context/`, đọc tối thiểu:

1. `Hồ Sơ Mô Hình Kinh Doanh.md` khi nội dung liên quan phễu, nhịp thời gian hoặc quyết định kinh doanh.
2. `Chân Dung Doanh Nghiệp.md` để chốt audience và định vị.
3. `Brand Voice — Giọng Thương Hiệu.md` để chốt giọng và điều cấm.

Nếu người dùng đưa bài nghiên cứu, đường link, transcript, voice note hoặc note nội bộ, ưu tiên chúng làm nguồn. Khi chủ đề có claim mới, số liệu hoặc sản phẩm có thể đã thay đổi, kiểm tra nguồn hiện hành trước khi viết.

Không mở dữ liệu cá nhân ngoài phạm vi người dùng cho phép. Không dùng case khách hàng chưa có quyền công bố.

### Bước 2 — Chốt Content Seed

Điền nội bộ, không cần hỏi lại khi có thể suy luận an toàn:

```text
Người xem chính:
Chế độ xưng hô:
Nỗi đau/cảnh cụ thể:
Niềm tin cũ:
Reframe chính:
Cơ chế thật:
Proof hoặc trust anchor:
Ranh giới của claim:
Phần thưởng người xem nhận được:
Một việc làm ngay:
CTA duy nhất:
Nguồn và quyền công khai:
```

Hỏi lại chỉ khi thiếu dữ kiện có thể làm sai audience, sai claim, lộ dữ liệu riêng hoặc biến nội dung giáo dục thành quảng cáo không được khai báo.

### Bước 3 — Chọn một dạng video

Dùng bảng chọn trong [references/frameworks.md](references/frameworks.md). Ưu tiên:

- Muốn kéo reach bằng giá trị dùng ngay → `A. Prompt/use case`.
- Muốn chứng minh chiều sâu triển khai → `B. Tutorial hệ thống`.
- Có nguồn mới, paper hoặc sự kiện → `C. Research narrative`.
- Muốn thay đổi cách nhìn hoặc phân loại thị trường → `D. Luận điểm ngược + taxonomy`.
- Có trải nghiệm thật và bài học đã kiểm tra → `E. Quan sát cá nhân`.
- Có sản phẩm, demo hoặc tài trợ → `F. Proof-demo`.

Không trộn hai framework ngang trọng số. Có thể mượn một beat phụ nếu không làm mờ big idea.

### Bước 4 — Viết ba hook

Tạo ba hướng hook khác nhau, không chỉ thay vài từ:

1. **Pain hook:** cảnh thất vọng hoặc chi phí cụ thể.
2. **Reframe hook:** đặt niềm tin cũ cạnh cơ chế mới.
3. **Proof hook:** mở bằng kết quả, demo, con số có nguồn hoặc sự kiện lạ.

Mỗi hook phải trả lời ngay:

- Video nói về việc gì?
- Hệ quả nào liên quan tới đúng audience?
- Xem tiếp sẽ nhận được gì?

Chọn hook mạnh nhất dựa trên độ rõ, độ thật và khả năng trả lời trọn trong thời lượng; không chọn chỉ vì gây sốc.

### Bước 5 — Xây lock-in zone

Trong 3–10 giây sau hook:

1. Xác nhận lời hứa, không đổi chủ đề.
2. Đưa trust anchor gần nhất: cảnh thật, demo, nguồn, log, quy trình hoặc giới hạn claim.
3. Đặt câu reframe chính nếu hook chưa làm việc đó.

Mẫu logic cho chế độ `mình ↔ các bạn`, không dùng như câu điền chỗ trống:

> Điều các bạn đang thấy là X. Nhưng điểm nghẽn không nằm ở X; nó nằm ở Y. Mình sẽ chỉ ra cơ chế và một cách kiểm tra ngay.

Chỉ dùng mẫu “không phải X, mà là Y” khi tạo ra khác biệt thật. Tối đa một lần trong video ngắn.

### Bước 6 — Viết thân bài

Giữ nhịp mặc định 60–90 giây:

```text
0–3s    Hook: chủ đề + stakes
3–10s   Lock-in: proof + reframe
10–35s  Cơ chế hoặc 2–3 phần của framework
35–55s  Ví dụ, demo hoặc cách kiểm tra
55–75s  Cách làm ngay + ranh giới
75–90s  Câu chốt + một CTA
```

Điều chỉnh tỷ lệ theo framework, không kéo dài chỉ để đủ thời gian. Nhịp đọc mặc định 135–155 từ/phút. Video 60 giây thường khoảng 135–155 từ; 90 giây khoảng 200–230 từ.

Ưu tiên ẩn dụ có chức năng: giúp người xem hiểu cơ chế và dự đoán được bước tiếp theo. Không dùng ẩn dụ trang trí.

### Bước 7 — Kết bằng phần thưởng và một CTA

Kết bằng một câu chốt có thể nhớ độc lập. Sau đó chọn đúng một CTA phù hợp mục tiêu:

- `Lưu`: khi có prompt, checklist hoặc quy trình.
- `Bình luận`: khi câu trả lời giúp nghiên cứu audience hoặc chọn video tiếp theo.
- `Theo dõi`: khi video là phần đầu của một series có phần tiếp theo rõ.
- `Xem tiếp`: khi đã có nội dung nối trực tiếp.
- `Chẩn đoán/trao đổi`: chỉ khi brief có mục tiêu thương mại và offer phù hợp.

Không ghép “lưu, chia sẻ, bình luận và theo dõi”.

### Bước 8 — Thiết kế chữ–lời–hình

Với mỗi beat:

- Text overlay nén ý, không chép toàn bộ lời.
- Hình chứng minh hoặc làm rõ câu đang nói; tránh B-roll trang trí.
- Proof xuất hiện đúng lúc claim được nói.
- Khung đầu, chữ đầu và lời đầu phải cùng một chủ đề.
- Gợi ý jump cut, screen recording, sơ đồ hoặc vật thể khi chúng giúp hiểu, không dùng hiệu ứng như mục tiêu tự thân.

### Bước 9 — Chạy quality gate

Dùng checklist trong [references/output-template.md](references/output-template.md). Chỉ trả `PASS` khi:

- Hook rõ và được giao đúng lời hứa.
- Reframe hợp lý, không tạo kẻ thù giả.
- Claim có nguồn hoặc được thu hẹp đúng mức.
- Có proof/cảnh/demo/cách kiểm tra.
- Có một hành động dùng được thật.
- Đúng brand voice và chỉ dùng một cặp đại từ đã chọn.
- Bản thoại nằm trong ngân sách từ.
- Chỉ có một CTA.

Trả `REVISE` khi có thể sửa bằng nguồn hiện có. Trả `BLOCK` và nêu đúng dữ kiện cần bổ sung khi thiếu quyền công bố, nguồn cho claim cốt lõi hoặc thông tin tài trợ.

## Điều cấm

- Không viết “theo đúng giọng Thanh Trần” hoặc làm người xem tưởng Tony là Thanh Trần.
- Không lấy transcript nguồn rồi thay danh từ và đại từ.
- Không dùng câu chuyện người khác như trải nghiệm ngôi thứ nhất của Tony.
- Không sao chép prompt độc quyền, câu hook hoặc chuỗi ví dụ dài từ video nguồn.
- Không nhồi jargon để tạo vẻ chuyên gia.
- Không biến mọi chủ đề thành ba bước nếu nội dung không có ba phần thật.
- Không kéo người xem bằng nỗi sợ nghề nghiệp thiếu căn cứ.
- Không để CTA thương mại xuất hiện khi thân bài chưa tạo đủ liên quan và tin cậy.