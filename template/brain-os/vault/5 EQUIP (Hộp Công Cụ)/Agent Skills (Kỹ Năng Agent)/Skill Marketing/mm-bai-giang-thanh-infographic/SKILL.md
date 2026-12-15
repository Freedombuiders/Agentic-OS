---
name: mm-bai-giang-thanh-infographic
description: Nhận một file Markdown bài giảng hoặc thư mục bài học, đọc toàn bộ nội dung và các SKILL.md được nhắc tới, kiểm kê ảnh hiện có, dựng Knowledge Model, tạo hoặc bổ sung bộ infographic tiếng Việt theo Style Hồng Tâm, lưu Prompt Manifest và ảnh vào Attachments rồi nhúng đúng vị trí trong note Obsidian. Dùng khi người dùng nói “tạo ảnh cho bài này”, “thêm ảnh hướng dẫn dùng skills”, “vẽ full workflow”, “bài giảng thiếu hình”, “đóng gói bài thành bộ visual”, hoặc gọi `$mm-bai-giang-thanh-infographic` kèm đường dẫn bài học.
---

# Bài Giảng Thành Infographic

Biến **một bài giảng** thành một hệ visual có thể dùng trực tiếp khi đứng lớp. Không tóm tắt chữ rồi trang trí; mỗi ảnh phải giúp học viên định hướng, hiểu cơ chế, thực hành hoặc bàn giao.

## Cú pháp gọi nhanh

```text
$mm-bai-giang-thanh-infographic [ĐƯỜNG DẪN BÀI HỌC]
```

Tùy chọn có thể viết bằng ngôn ngữ tự nhiên:

- `audit và bổ sung ảnh còn thiếu` — mặc định; không ghi đè ảnh cũ.
- `chỉ tạo skill-map` — vẽ chuỗi skill → input → output → cổng duyệt.
- `chỉ tạo full workflow` — vẽ từ chuẩn bị tài sản đến đầu ra cuối.
- `tạo bộ compact` — tối đa năm ảnh cốt lõi.
- `tạo lại [TÊN ẢNH]` — chỉ ghi đè khi người dùng nói rõ.

Nếu người dùng chỉ đưa đường dẫn, dùng chế độ **audit và bổ sung ảnh còn thiếu**.

## Tài nguyên phải đọc trước khi hành động

1. Đọc file bài giảng đến EOF và mọi note nguồn được bài dẫn trực tiếp nếu chúng quyết định logic bài.
2. Tìm và đọc đến EOF mọi `SKILL.md` thực sự được dùng trong bài. Phát hiện từ link tới `SKILL.md`, token `$skill-name`, dòng `Skill:` hoặc command trong code block.
3. Nếu có skill `mm-framework-thanh-infographic`, đọc đầy đủ `SKILL.md` và ba reference mà nó yêu cầu.
4. Đọc skill `imagegen` đầy đủ trước khi tạo ảnh.
5. Đọc skill `obsidian-markdown` đầy đủ trước khi sửa note.
6. Trong Tony Brain, đọc `5. Toolbox/Templates/Style Guide — Infographic Framework Hồng Tâm.md` và dùng hai ảnh style reference của guide.
7. Đọc [lesson-visual-blueprint.md](references/lesson-visual-blueprint.md) để chọn đúng loại ảnh.
8. Đọc [prompt-manifest-template.md](references/prompt-manifest-template.md) trước khi viết manifest.

Không ủy quyền việc đọc hoặc diễn giải các instruction file này cho sub-agent.

## Input contract (hợp đồng đầu vào)

Tối thiểu cần một trong hai:

- đường dẫn tuyệt đối tới file `.md` bài giảng;
- đường dẫn thư mục chứa đúng một bài giảng chính.

Tự suy ra khi có thể:

- vault root;
- course/module/use-case từ đường dẫn;
- thư mục Attachments tương ứng;
- style guide và ảnh tham chiếu;
- các skill được nhắc tới;
- Prompt Manifest và ảnh hiện có.

Chỉ dừng hỏi khi không xác định được bài nguồn, không đọc được file, có nhiều bài chính ngang nhau, hoặc bắt buộc phải ghi đè ảnh mà chưa được phép.

## Workflow bắt buộc

### 1. Inventory (kiểm kê)

- Đọc frontmatter, heading, callout, bảng, code block, embeds và wikilink.
- Liệt kê ảnh hiện có theo mục tiêu học tập, không chỉ theo filename.
- Đọc Prompt Manifest hiện có nếu có.
- Tạo gap list: học viên đang thiếu ảnh nào để hiểu hoặc thực hành?
- Không tạo lại ảnh đã trả lời tốt cùng câu hỏi.

### 2. Skill discovery (phát hiện skill)

Với mỗi skill trong bài, trích đúng năm trường từ source:

1. Khi nào dùng.
2. Input bắt buộc.
3. Câu gọi hoặc entry point.
4. Output/artefact thật.
5. Cổng con người duyệt.

Không bịa file output. Nếu học viên phải tự chuyển một output thành schema cho skill sau, ghi rõ đó là **adapter thủ công**, không nói skill tự sinh file.

### 3. Knowledge Model (mô hình tri thức)

Viết vào Prompt Manifest trước khi tạo ảnh:

- Central thesis (luận đề trung tâm).
- Learner transformation (chuyển hóa học viên).
- Primitives (thành phần).
- Relationships (quan hệ).
- Sequence (trình tự).
- Decision gates (cổng quyết định).
- Failure modes (lỗi sai).
- Evidence/artefacts (bằng chứng/tệp bàn giao).
- Exercises/acceptance (bài tập/nghiệm thu).

Phân biệt `FACT`, `INFERENCE (suy luận)`, `ASSUMPTION (giả định)` và `HUMAN DECISION (quyết định con người)` khi bài có dữ liệu hoặc claim.

### 4. Chọn visual pack

Dùng ma trận trong [lesson-visual-blueprint.md](references/lesson-visual-blueprint.md).

Bộ compact mặc định chỉ tạo phần còn thiếu trong tối đa năm loại:

1. **Definition (định nghĩa):** đây là gì và không phải là gì.
2. **Overview/framework (tổng quan):** các lớp hoặc thành phần liên hệ ra sao.
3. **Input worksheet (phiếu input):** học viên phải chuẩn bị gì.
4. **Workflow (quy trình):** input → bước → gate → output → feedback.
5. **Skill map (bản đồ skill):** skill nào dùng khi nào, nhận gì, trả gì, ai duyệt.

Chỉ thêm review/scorecard, troubleshooting, case hoặc KPI khi bài thật sự cần. Một ảnh chỉ trả lời một câu hỏi lớn.

### 5. Chọn visual grammar (ngữ pháp hình ảnh)

- Trình tự → dây chuyền/checkpoint.
- Skill handoff → relay (tiếp sức) bằng file artefact.
- Tầng bảo vệ → hồng tâm/layer.
- Input → worksheet/phễu.
- Cổng đạt/rớt → shield/gate + mũi tên quay lại.
- Vòng cải tiến → feedback loop (vòng phản hồi).

Chọn một visual spine (trục hình ảnh) cho cả bài. Che chữ đi vẫn phải thấy trước/sau, nhánh, cổng và điểm hợp nhất.

### 6. Tạo hoặc cập nhật Prompt Manifest

- Đặt manifest trong cùng thư mục ảnh: `Prompt Manifest — <TÊN BÀI>.md`.
- Giữ nội dung manifest cũ; thêm revision hoặc asset mới thay vì xóa lịch sử.
- Mỗi asset phải có filename, mục tiêu học tập, câu hỏi, ẩn dụ, content bắt buộc, text nguyên văn, bố cục, cấm và trạng thái.
- Dùng template trong [prompt-manifest-template.md](references/prompt-manifest-template.md).
- Viết manifest bằng `apply_patch` trước khi gọi imagegen.

### 7. Tạo ảnh

- Dùng built-in `imagegen`, một call cho mỗi asset; tối đa bốn call song song.
- Mặc định landscape 3:2, 1536×1024, Style Hồng Tâm.
- Dùng hai ảnh reference trong Style Guide nếu tồn tại.
- Title/subtitle và nhãn quan trọng phải được quote nguyên văn trong prompt.
- Nhãn 2–6 từ; bullet tối đa khoảng 12 từ; giảm chữ thay vì thu font.
- Không dùng logo giả, số liệu giả, tên đối thủ thật, credential, token hoặc dữ liệu doanh nghiệp thật trong giáo án dùng chung.
- Không gửi web request chỉ để tìm hình trang trí; ưu tiên icon và ẩn dụ tạo mới.

### 8. QA từng ảnh

Mở từng ảnh ở detail `original` và kiểm:

- title/subtitle đúng dấu và đúng nghĩa;
- trình tự, tỷ lệ, nhánh và gate đúng source;
- skill name, input và output không bị bịa;
- chữ đọc được ở cửa sổ Obsidian bình thường;
- không có watermark, logo giả, credential hoặc dữ liệu thật;
- người mới nhìn 30 giây biết bước tiếp theo.

Sai title, sai logic, sai gate, mất module hoặc chữ chính vô nghĩa → tạo lại riêng ảnh đó. Không giữ ảnh “đẹp nhưng dạy sai”.

### 9. Lưu và nhúng

Trong Tony Brain, mặc định mirror (phản chiếu) đường dẫn bài học dưới:

```text
5. Toolbox/Attachments/<COURSE>/<MODULE>/<LESSON>/
```

Quy tắc:

- Copy ảnh từ `$CODEX_HOME/generated_images/...` vào thư mục dự án; giữ bản gốc generated.
- Đặt filename `00`, `01`, `02`…; không ghi đè ngoài phạm vi được phép.
- Dùng embed từ vault root: `![[5. Toolbox/Attachments/.../file.png]]`.
- Đặt ảnh ngay dưới heading liên quan, không dồn cuối bài.
- Dùng `apply_patch` khi sửa Markdown.
- Thêm tối đa một callout ngắn để giảng viên biết cách diễn giải hoặc phân biệt lỗi dễ nhầm.
- Cập nhật checkbox trạng thái trong Prompt Manifest sau khi file và embed đều tồn tại.

### 10. Verify và bàn giao

Kiểm bằng lệnh đọc-only:

- mọi embed trỏ tới file tồn tại;
- kích thước ảnh đúng;
- skill link tồn tại;
- manifest liệt kê đúng filename;
- không còn placeholder hoặc trạng thái “chưa nhúng”.

Bàn giao ngắn gọn: số ảnh, ảnh nào tạo lại, bài giảng, thư mục ảnh, manifest và generation mode.

## Hard rules (quy tắc cứng)

1. Không đưa dữ liệu kinh doanh thật của tác giả khóa học vào giáo án dùng cho nhiều học viên; dùng placeholder hoặc ví dụ generic.
2. Không biến metric tương quan thành quan hệ nhân quả hoặc doanh thu nếu source không có dữ liệu.
3. Không dán token/API key vào prompt, ảnh, manifest hoặc bài giảng.
4. Không nói một skill tạo ra artefact mà source `SKILL.md` không cam kết.
5. Không chạy skill sau trước khi artefact/gate của skill trước đạt, nếu bài mô tả handoff tuần tự.
6. Không ghi đè ảnh cũ trừ khi người dùng yêu cầu tạo lại hoặc ảnh sai logic nghiêm trọng và việc thay thế nằm rõ trong yêu cầu sửa.
7. Không hoàn tất khi ảnh chỉ nằm dưới generated images mà chưa copy vào project.
8. Không dùng Python/HTML để vẽ thay imagegen khi người dùng yêu cầu ảnh raster infographic.

## Ví dụ trigger

```text
$mm-bai-giang-thanh-infographic /abs/path/Use Case 1.md
Audit ảnh hiện có và bổ sung phần còn thiếu.
```

```text
$mm-bai-giang-thanh-infographic /abs/path/Use Case 4.md
Chỉ tạo một skill-map hướng dẫn gọi các skills và nhúng vào bài.
```

```text
Dùng mm-bai-giang-thanh-infographic cho folder bài này.
Vẽ full workflow từ setup một lần đến review và đăng đa nền tảng.
```