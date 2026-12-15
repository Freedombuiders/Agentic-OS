---
type: guide
title: START HERE — Hướng dẫn cài đặt & sử dụng Brain OS
audience: người dùng Brain OS · Pie Agent
version: 1.5
status: active
origin: brain-os-starter
created: 2026-12-14
updated: 2026-12-15
aliases: [Bắt đầu ở đây, Hướng dẫn Brain OS, Brain OS Guide, Hướng dẫn vault, CIRCLE guide]
tags: [huong-dan, brain-os, circle]
---

# 🧭 START HERE — Hướng dẫn Brain OS

> [!abstract] Đọc file này đầu tiên
> **Brain OS** là bộ não thứ hai chạy trên Obsidian, nơi **bạn và AI làm việc trên cùng một nguồn**.
> Vault này là bản **sạch**: có đủ 7 tầng thư mục, 14 mini app, mẫu note và skill cho AI, nhưng **chưa có dữ liệu riêng và chưa có key AI nào**.
> Làm theo thứ tự: **mục 0 (2 phút: vì sao Brain OS không phải nơi lưu trữ)** → **mục 2 (cài 6 bước, có ảnh)** → **mục 3 (làm quen từng mini app)** → **mục 4 (khi nào dùng skill/app nào)** → **mục 5 (lộ trình Ngày 1 / Tuần 1 / Tháng 1)**.
> Luật chơi đầy đủ nằm ở [[Brain OS Architecture & Rules (Cấu Trúc & Quy Tắc Tổng Thể)]].

## Mục lục
0. [[#0. Brain OS không phải nơi lưu trữ]]
1. [[#1. Brain OS là gì (60 giây)]]
2. [[#2. Cài đặt từng bước (có ảnh)]]
3. [[#3. Làm quen 14 mini app (có ảnh)]]
4. [[#4. Khi nào dùng skill/app nào]]
5. [[#5. Lộ trình Ngày 1 · Tuần 1 · Tháng 1]]
6. [[#6. Bản đồ CIRCLE]]
7. [[#7. Chi tiết từng tầng và thư mục]]
8. [[#8. Dòng chảy của một note]]
9. [[#9. Mẫu note (Templates)]]
10. [[#10. Vùng riêng tư & luật Người × AI]]
11. [[#11. Nhịp dùng hằng ngày / tuần / tháng / quý]]
12. [[#12. Hỏi nhanh]]
13. [[#13. Dành cho Pie Agent]]
14. [[#14. Quy tắc lưu file của Pie]]
15. [[#15. Xây đội ngũ nhân sự với MausBot]]
16. [[#16. Agentic OS: đội bot & skill video]]

---

## 0. Brain OS không phải nơi lưu trữ

- Nếu chỉ để cất file, vault không khác gì Google Drive, Dropbox hay Notion.
- Brain OS mạnh nhờ **tư duy cấu trúc** và **cách tổ chức dữ liệu**, không nhờ chứa được nhiều.
- 3 tầng xếp chồng: **Lưu trữ** ("File để đâu?") → **PKM** ("Mình hiểu gì, dùng vào việc gì?": `1 INBOX` → `2 REFINE` → `3 CORE`) → **PCM** ("Agent cần biết gì để làm đúng ý mình?": `0 COMPASS`, `_agent`, frontmatter, Agent Skills).
- Điều AI cần biết phải được viết ra thành chữ trong vault.

![[so-do-3-tang-brain-os.png|900]]

**Đọc kỹ (1 trang):** [[Brain OS không phải nơi lưu trữ]] · bảng so sánh Drive/Notion và 3 nguyên tắc tự kiểm tra.

---

## 1. Brain OS là gì (60 giây)

Một câu: **La Bàn chỉ hướng → Bên trong biến thực tế thành tri thức riêng → Bên ngoài biến tri thức thành hệ thống, dự án, sản phẩm → kết quả quay về Bên trong để học lại.**

![[so-do-brain-os-la-gi.png|900]]

![[so-do-vault-brain-os.png|900]]

Tên **CIRCLE** là chữ cái đầu của các tầng: **C**OMPASS · **I**NBOX · **R**EFINE · **C**ORE · **L**AUNCH · **E**QUIP. Gọi là vòng tròn vì cái bạn làm ra tạo thực tế mới, thực tế đó lại rơi vào INBOX. Thực ra nó là **xoắn ốc**: mỗi vòng cao hơn vòng trước.

**15 miền cuộc sống** đi xuyên qua mọi tầng (note nào cũng gắn được `domain`):
01 Sức Khoẻ · 02 Gia Đình · 03 Mối Quan Hệ · 04 Sự Nghiệp · 05 Tài Sản · 06 Tình Yêu · 07 Con Cái · 08 Phát Triển Bản Thân · 09 Lối Sống · 10 Tài Chính · 11 Di Sản · 12 Điều Tử Tế · 13 Trải Nghiệm · 14 Thu Nhập Chủ Động · 15 Thu Nhập Thụ Động

### Bản đồ tổng thể các hệ thống

Đây là bản đồ tổng thể các hệ thống trong cuộc sống và công việc của bạn. Đừng xây tất cả cùng lúc: chọn 1 hệ thống quan trọng nhất, xây xong, đo kết quả, rồi mới sang hệ thống kế tiếp, đúng thứ tự trong bản đồ.

![[so-do-ban-do-he-thong.png|900]]

---

## 2. Cài đặt từng bước (có ảnh)

> [!tip] Trước khi bắt đầu
> Cài **Obsidian** bản mới nhất (obsidian.md, có cho Mac và Windows). Giải nén vault vào một chỗ **cố định**, ví dụ `Documents/Brain OS Starter`. Đừng để trong thư mục Tải về vì dễ bị xoá nhầm.

### Bước 1 · Mở thư mục làm vault
Mở Obsidian. Ở màn hình chọn vault, tìm dòng **Open folder as vault** và bấm **Open**. *(Danh sách bên trái là các vault cũ trên máy bạn, máy mới sẽ trống.)*
![[buoc-1-mo-thu-muc-vault.png|900]]

### Bước 2 · Chọn đúng thư mục
Chọn thư mục **Brain OS Starter**, tức thư mục **có sẵn** các tầng `0 COMPASS` … `6 BUSINESS BRAIN` bên trong. Rồi bấm **Mở**.
![[buoc-2-chon-thu-muc.png|900]]

> [!warning] Bẫy hay gặp
> **Chọn nhầm thư mục cha** (thư mục chứa Brain OS Starter) sẽ tạo vault lồng vault, plugin không chạy. Bấm vào trong thư mục đến khi thấy `_agent`, `0 COMPASS`… rồi mới bấm Mở.

### Bước 3 · Tin tưởng plugin (Trust)
Lần mở đầu, Obsidian hỏi *"Do you trust the author of this vault?"*. Bấm **Trust author and enable plugins**.
Nếu lỡ bấm nhầm: vào **Settings (bánh răng, góc dưới trái) → Community plugins → Turn on community plugins**.
Xong bước này bạn thấy cây thư mục CIRCLE bên trái, file này mở ở giữa:
![[buoc-3-mo-vault.png|900]]

### Bước 4 · Kiểm tra 14 plugin đã bật
Vào **Settings → Community plugins**. Dòng *Current plugins* phải ghi **14 plugins installed**, các công tắc đều **màu cam**. Công tắc nào xám thì bấm bật.
![[buoc-4-bat-plugin.png|900]]

14 plugin: Pie Agent · Pie Tasks · Pie Study · Pie Dashboard · Capture Hub · Source Hub · Distill Hub · Daily Hub · Excalidraw · Periodic Notes · Calendar · 10X Value Mountain Studio · Fine Who 10X · Thư Viện Hình.

### Bước 5 · Kết nối Pie Agent với AI của **bạn**
Vault giao tới tay bạn **chưa có key**: Pie Agent hiện *"Chưa có profile nào"*. Vào **Settings → Pie Agent**:
1. Chọn **loại kết nối**: đăng nhập tài khoản (ChatGPT, Claude, Gemini… không cần key) hoặc dán API key (OpenAI, Anthropic, Google, OpenRouter…). Muốn chạy miễn phí trên máy thì chọn **Ollama (local)**.
2. Trong profile vừa tạo, bấm **Bắt đầu login** hoặc dán **API Key**.
3. Chọn **Model**.

![[buoc-5-pie-agent-chua-key.png|900]]

> [!danger] Key là của riêng bạn
> Không gửi key cho ai, không dán key vào note. Key được lưu trong cài đặt plugin trên máy bạn. Khi chia sẻ vault cho người khác, xoá profile trước.

### Bước 6 · Chào Pie
Mở khung chat Pie (nút robot góc dưới phải, hoặc `Ctrl/Cmd + P` → gõ *Pie Agent*). Gõ: **"Đọc START HERE và giới thiệu vault cho tôi"**.
Xong khi Pie giải thích được 7 tầng CIRCLE. Nếu Pie báo *"cần cấu hình provider"* thì quay lại bước 5.
![[app-pie-agent.png|900]]

---

## 3. Làm quen 14 mini app (có ảnh)

> [!tip] Mở mini app nào cũng được bằng 2 cách
> 1. Bấm biểu tượng của nó trên **thanh dọc bên trái** (ribbon).
> 2. Bấm `Ctrl/Cmd + P` (Command palette), gõ tên app (ví dụ *Capture Hub*), Enter.

### 3.1 Capture Hub — bắt ý tưởng
- **Khi nào dùng:** vừa nghĩ ra một ý, thấy một link, một câu hay; chưa cần biết để đâu.
- **Bấm đâu:** `Cmd/Ctrl + P` → gõ *Bắt nhanh* (lệnh *Capture Hub: Bắt nhanh*), hoặc nút **+ Bắt nhanh** trong Capture Hub.
- **Kết quả nằm ở:** `1 INBOX (Thu Thập)/00 Quick Capture`. Các ô số đếm Inbox, chờ duyệt, cũ nhất để bạn dọn cuối tuần.
![[app-capture-hub.png|900]]

### 3.2 Source Hub — lưu nguồn học
- **Khi nào dùng:** đọc xong một cuốn sách, xem một video, một khoá học, muốn giữ lại cho đàng hoàng.
- **Bấm đâu:** mở *Source Library* → **+ Tạo Source** (lần đầu bấm **Tạo thư mục 15 loại**).
- **Kết quả nằm ở:** `2 REFINE (Tinh Lọc)/01 Sources (Nguồn)`, mỗi nguồn một note 3 lớp: Provenance · Source content · Interpretation.
![[app-source-hub.png|900]]

### 3.3 Distill Hub — tinh luyện thành bài học của bạn
- **Khi nào dùng:** đã có nguồn hoặc một trải nghiệm, muốn rút ra bài học, insight, câu hỏi.
- **Bấm đâu:** mở *Distill Board* → **Tạo từ Source** hoặc **Tạo từ trải nghiệm** (lần đầu bấm **Tạo 10 thư mục**).
- **Kết quả nằm ở:** `2 REFINE (Tinh Lọc)/02 Distillation (Tinh Luyện)`. Note đủ mạnh mới được bạn đẩy lên `3 CORE`.
![[app-distill-hub.png|900]]

### 3.4 Daily Hub — mở đầu và khép lại một ngày
- **Khi nào dùng:** sáng chọn **MIT** (1 việc quan trọng nhất), tối review ngày; cuối tuần bấm *Tổng kết tuần*.
- **Bấm đâu:** mở *Daily Hub* → **Hôm nay** → điền khối 1 → **Xác nhận MIT**; cuối ngày điền phần Review.
- **Kết quả nằm ở:** `2 REFINE (Tinh Lọc)/04 Daily (Nhật Ký Ngày)` (note ngày) và `2 REFINE/05 Reviews` (tổng kết tuần). 🔒 vùng riêng.
![[app-daily-hub.png|900]]

### 3.5 Pie Tasks — bảng việc Kanban
- **Khi nào dùng:** có việc cần làm, có hạn chót, muốn kéo thả giữa *Cần làm → Đang làm → Chờ duyệt → Hoàn thành*.
- **Bấm đâu:** mở *Pie Tasks* → **+ Thêm việc** ở cột muốn thêm; đổi chế độ xem Ngày/Tuần/Tháng ở góc trên.
- **Kết quả nằm ở:** file `4 LAUNCH (Kiến Tạo)/Bảng Việc (Pie Tasks).md` (là Markdown, sửa tay được). Đã có 4 việc mẫu để bạn tập.
![[app-pie-tasks.png|900]]

### 3.6 Pie Study — học có lộ trình
- **Khi nào dùng:** muốn học một kỹ năng mới (ví dụ dựng video, Excel, tiếng Anh) theo lộ trình, có flashcard và quiz ôn tập.
- **Bấm đâu:** mở *Pie Study* → gõ điều muốn học → **Ask Pie Agent to design** (cần bước 5 xong).
- **Kết quả nằm ở:** thư mục `2 REFINE (Tinh Lọc)/07 Pie Study (Học Tập)/` (lộ trình, bài giảng, thẻ ôn). Ôn hằng ngày bằng câu *"học tiếp"* với Pie.
![[app-pie-study.png|900]]

### 3.7 Pie Dashboard — trung tâm điều hành
- **Khi nào dùng:** muốn một màn hình nhìn tổng: dự án đang chạy, việc mới, ghi chú mới.
- **Bấm đâu:** mở *Pie Dashboard* → các nút **Việc mới / Ghi chú mới**; thanh dọc bên trái dashboard để đổi trang, sửa bố cục.
- **Kết quả nằm ở:** thư mục `5 EQUIP (Hộp Công Cụ)/Pie Dashboard (Bảng Điều Khiển)/` (trang dashboard, bảng dữ liệu, lịch tuần mẫu).
![[app-pie-dashboard.png|900]]

### 3.8 Excalidraw — vẽ framework, sơ đồ
- **Khi nào dùng:** muốn vẽ một mô hình tư duy, sơ đồ quy trình, mind map.
- **Bấm đâu:** `Cmd/Ctrl + P` → *Excalidraw: Create new drawing - IN A NEW TAB*; dùng thanh công cụ trên cùng để vẽ. Hoặc nói với Pie *"vẽ sơ đồ …"*.
- **Kết quả nằm ở:** `3 CORE (Chuyển Hoá)/03 Frameworks (Khung Tư Duy)`, đặt tên `Framework - <Tên>`.
![[app-excalidraw.png|900]]

### 3.9 Library — thư viện hình của bạn
- **Khi nào dùng:** đang vẽ Excalidraw, cần chèn nhanh hình minh hoạ do chính bạn sưu tầm.
- **Bấm đâu:** mở một bản vẽ Excalidraw → `Cmd/Ctrl + P` → *Thư Viện Hình: Mở Thư Viện Hình* → gõ tìm → **bấm hình để chèn**.
- **Kết quả:** hình được chèn thẳng vào bản vẽ đang mở. Kho hình ban đầu **trống**: thả ảnh `.png/.jpg/.webp` vào `5 EQUIP/Attachments (Tệp Đính Kèm)/Library (Thư Viện Hình)` là app tự nhận.
![[app-library-hinh.png|900]]

### 3.10 Periodic Notes — note ngày/tuần đúng mẫu
- **Khi nào dùng:** muốn tạo note ngày/tuần bằng tay mà vẫn đúng mẫu (Daily Hub cũng dùng mẫu này).
- **Bấm đâu:** `Cmd/Ctrl + P` → *Periodic Notes: Open daily note*.
- **Kết quả nằm ở:** `2 REFINE (Tinh Lọc)/04 Daily (Nhật Ký Ngày)/YYYY-MM-DD.md`, các thuộc tính (ngày, tuần, MIT, điểm…) tự điền.
![[app-periodic-notes.png|900]]

### 3.11 Calendar — lịch tháng
- **Khi nào dùng:** muốn xem lại hoặc mở note của một ngày bất kỳ.
- **Bấm đâu:** biểu tượng lịch ở thanh **bên phải** → bấm vào một ngày (ngày có chấm là đã có note).
- **Kết quả:** mở (hoặc tạo) note ngày đó trong `2 REFINE/04 Daily`.
![[app-calendar.png|900]]

### 3.12 10X Value Mountain Studio — viết hành trình giá trị
- **Khi nào dùng:** muốn biến câu chuyện đời mình thành một cuốn sách 9 chương, tìm "đỉnh núi giá trị" và phương pháp A→B của bạn.
- **Bấm đâu:** mở *10X Value Mountain Studio* → xem trước bằng **Xem thử bằng dự án DEMO**, rồi điền form **Bắt đầu dự án đầu tiên**.
- **Kết quả nằm ở:** `4 LAUNCH (Kiến Tạo)/1 Projects (Dự Án)/10X Value Mountain/Projects/`.
![[app-10x-value-mountain.png|900]]

### 3.13 Fine Who 10X — tìm khách hàng lý tưởng
- **Khi nào dùng:** kinh doanh dịch vụ/sản phẩm, muốn biết nhóm khách nào đáng phục vụ nhất (Top 20%) và nói gì với họ.
- **Bấm đâu:** mở *Fine Who 10X* → đi lần lượt **Bước 0 → 5** ở cột trái; bắt đầu bằng **+ Tạo hồ sơ khách đầu tiên** hoặc **Nhập từ Excel/CSV**.
- **Kết quả:** dữ liệu khách và báo cáo lưu trong vault, mục *Nhập / Xuất dữ liệu* để sao lưu. Có bộ demo (dữ liệu giả lập) để xem thử.
![[app-fine-who-10x.png|900]]

### 3.14 Pie Agent — trợ lý AI trong vault
- **Khi nào dùng:** mọi lúc. Hỏi đáp về note của bạn, tạo note, tóm tắt, vẽ sơ đồ, dọn vault, chạy các skill ở mục 4.
- **Bấm đâu:** nút robot góc dưới phải, hoặc khung chat ở thanh bên phải; gõ yêu cầu bằng tiếng Việt. Gõ `/guide` để xem hướng dẫn của Pie.
- **Kết quả nằm ở:** nháp của AI vào `1 INBOX (Thu Thập)/05 AI Conversations`, bạn duyệt rồi mới chuyển lên tầng trên.
- Ảnh khung chat: xem [[#Bước 6 · Chào Pie]].

---

## 4. Khi nào dùng skill/app nào

Cột **"Nói với Pie"** là câu mẫu, gõ vào khung chat Pie (đã xong bước 5). Skill nằm ở `_agent/skills` (Pie tự nhận ra theo câu bạn nói) và `5 EQUIP/Agent Skills (Kỹ Năng Agent)`.

| Tình huống | Dùng skill / app | Nói với Pie (câu mẫu) | Kết quả lưu ở |
|---|---|---|---|
| Vừa nảy ra một ý tưởng, thấy link hay | **Capture Hub** | *"lưu nhanh ý này: …"* | `1 INBOX/00 Quick Capture` |
| Mới cài vault, chưa biết mình muốn gì | Skill **thiet-lap-compass** | *"thiết lập Compass"* | 5 note trong `0 COMPASS` (01 → 05) |
| Muốn biết đời mình đang lệch ở đâu | Skill **banh-xe** | *"chấm bánh xe cuộc đời"* | `0 COMPASS/01 Current Reality` |
| Đặt hoặc theo dõi mục tiêu | Skill **muc-tieu** | *"thêm mục tiêu: tiết kiệm 50 triệu trong 2027"* | `0 COMPASS/04 Goals & Gaps` |
| Sáng bắt đầu ngày, tối khép ngày | **Daily Hub** | *"mở Daily hôm nay, gợi ý MIT"* | `2 REFINE/04 Daily` |
| Cuối tuần / cuối tháng | Skill **review-tuan-thang** + Daily Hub *Tổng kết tuần* | *"review tuần"* | `2 REFINE/05 Reviews` |
| Đọc xong sách, xem xong khoá học | **Source Hub** + skill **ingest** | *"tạo note nguồn cho sách …"* | `2 REFINE/01 Sources` |
| Có file PDF cả cuốn sách | Skill **book-to-vault** | *"xử lý cuốn sách này"* (kèm file) | `2 REFINE/01 Sources` + note từng chương |
| Có link YouTube muốn học | Skill **youtube-distill** | *"distill video <link>"* | Tóm tắt trong chat; *"lưu lại"* → `2 REFINE/02 Distillation` |
| Muốn rút bài học từ một nguồn/trải nghiệm | **Distill Hub** | *"tinh luyện note này thành bài học"* | `2 REFINE/02 Distillation` |
| Muốn tìm lại kiến thức đã ghi | Skill **query** | *"trong vault tôi đã ghi gì về đàm phán?"* | Trả lời trong chat (kèm link note) |
| Câu trả lời của Pie hay, muốn giữ | Skill **save** | *"lưu câu trả lời này"* | `1 INBOX/05 AI Conversations` |
| Cần nghiên cứu sâu một chủ đề | Skill **deep-research** / **web-research** | *"nghiên cứu sâu thị trường cà phê take-away"* | Báo cáo nháp ở `1 INBOX/05 AI Conversations` |
| Muốn vẽ một mô hình, sơ đồ | Skill **diagram** + **Excalidraw** + **Library** | *"vẽ sơ đồ quy trình bán hàng của tôi"* | `3 CORE/03 Frameworks` |
| Có việc cần làm, có hạn chót | **Pie Tasks** + skill **kanban** | *"thêm việc: gửi báo giá cho khách A, hạn thứ 6"* | `4 LAUNCH/Bảng Việc (Pie Tasks).md` |
| Muốn học một kỹ năng có lộ trình | **Pie Study** + skill **study** | *"tôi muốn học dựng video trong 30 ngày"*, sau đó *"học tiếp"* | `2 REFINE (Tinh Lọc)/07 Pie Study (Học Tập)/` |
| Muốn nghĩ thấu một quyết định khó | Skill **thinking-partner** | *"làm người phản biện giúp tôi: có nên nghỉ việc mở quán?"* | Trong chat (nói *"lưu lại"* nếu muốn giữ) |
| Muốn viết quy trình cho người/AI làm theo | Skill **sop-creator** | *"viết SOP cho quy trình chốt đơn"* | `6 BUSINESS BRAIN/00 Nháp` → bạn duyệt |
| Muốn xây đội ngũ bot AI cho doanh nghiệp | Skill **xay-doi-ngu-bot-doanh-nghiep** | *"xây đội ngũ bot cho công ty tôi"* | `6 BUSINESS BRAIN/09 Bộ Não AI` (nháp ở `00 Nháp`) |
| Viết hành trình, tìm giá trị cốt lõi để bán | **10X Value Mountain Studio** | (mở app, điền form) | `4 LAUNCH/1 Projects/10X Value Mountain` |
| Tìm nhóm khách hàng lý tưởng | **Fine Who 10X** | (mở app, đi Bước 0 → 5) | Dữ liệu trong app, xuất được |
| Một tổng quan cho cả tuần | **Pie Dashboard** | (mở app) | `5 EQUIP (Hộp Công Cụ)/Pie Dashboard (Bảng Điều Khiển)/` |
| Vault bừa, link gãy, note mồ côi | Skill **lint** | *"kiểm tra sức khoẻ vault"* | Báo cáo trong chat, Pie hỏi trước khi sửa |

---

## 5. Lộ trình Ngày 1 · Tuần 1 · Tháng 1

### 🌱 Ngày 1 — cài xong và chạm tay vào mọi thứ (≈ 60 phút)
- [ ] Làm xong 6 bước ở mục 2 (Pie chào lại được bạn)
- [ ] Nói với Pie *"thiết lập Compass"*, làm ít nhất phần 1 *Hiện tại*
- [ ] Tạo 3 note bằng **Capture Hub**
- [ ] Mở **Daily Hub**, chọn và xác nhận 1 MIT cho hôm nay
- [ ] Mở **Pie Tasks**, kéo 1 việc mẫu sang *Đang làm*, xoá các việc mẫu không cần

### 🌿 Tuần 1 — tạo nhịp
- [ ] Hoàn thành đủ 5 phần Compass, tích Human Review
- [ ] Mỗi ngày: Daily Hub (sáng MIT, tối review), mọi ý tưởng vào Capture Hub
- [ ] Tạo 1 Source (một cuốn sách hoặc video) bằng **Source Hub**
- [ ] Tinh luyện nguồn đó thành 1 bài học bằng **Distill Hub**
- [ ] Vẽ 1 sơ đồ bằng **Excalidraw** (dùng thêm hình từ **Library**)
- [ ] Cuối tuần: dọn INBOX + *"review tuần"* với Pie

### 🌳 Tháng 1 — từ tri thức ra kết quả
- [ ] Đủ 4 review tuần, 1 review tháng; chấm lại **bánh xe 15 miền**
- [ ] Đưa ít nhất 1 bài học đã kiểm chứng lên `3 CORE/02 Knowledge Core`
- [ ] Viết 1 Problem Card trong `0 COMPASS/05 Problems` → đăng ký 1 System Card trong `4 LAUNCH/0 Systems`
- [ ] Mở 1 dự án trong `4 LAUNCH/1 Projects`, quản lý việc bằng **Pie Tasks**
- [ ] Bắt đầu 1 lộ trình học trong **Pie Study**
- [ ] Nếu kinh doanh: chạy **Fine Who 10X** và/hoặc **10X Value Mountain**; viết 1 SOP vào `6 BUSINESS BRAIN/00 Nháp`

---

## 6. Bản đồ CIRCLE

| Tầng | Vai trò | Câu hỏi mang theo mỗi ngày | Ai được đọc |
|---|---|---|---|
| **0 COMPASS (La Bàn)** | Định hướng: hiện tại, bản sắc, tương lai, mục tiêu, vấn đề | Hôm nay điều gì quan trọng nhất với hướng đi của tôi? | Chủ + AI trợ lý riêng (🔒 một phần) |
| **1 INBOX (Thu Thập)** | Chỗ đón mọi thứ mới, chưa phán xét | Tôi vừa gặp gì đáng giữ? | Chủ + AI |
| **2 REFINE (Tinh Lọc)** | Nguồn, tinh luyện, bằng chứng, nhật ký, ôn tập | Điều đó có nghĩa gì với tôi? | Chủ + AI (Daily, Reviews 🔒) |
| **3 CORE (Chuyển Hoá)** | Tri thức riêng đã kiểm chứng, framework, bản đồ | Điều gì đã đủ kiểm chứng để thành tri thức lõi? | Chủ + AI |
| **4 LAUNCH (Kiến Tạo)** | Hệ thống, dự án, lĩnh vực, tài nguyên, lưu trữ | Hôm nay tôi đưa điều gì vào hành động? | Chủ + AI (Tracking, People 🔒) |
| **5 EQUIP (Hộp Công Cụ)** | Mẫu, skill agent, hướng dẫn, ảnh, Excalidraw | Công cụ nào giúp ngày mai nhẹ hơn? | Mọi người |
| **6 BUSINESS BRAIN (Não Công Ty)** | Tri thức đã duyệt cho đội/agent kinh doanh dùng | Hệ thống tạo ra kết quả kinh doanh gì? | Agent kinh doanh (chỉ tầng này) |

Thư mục kỹ thuật, **không cần đụng tay**: `_agent` (skill và quy tắc của Pie Agent), `.obsidian` (cài đặt, plugin). Dữ liệu của hai mini app **Pie Study** và **Pie Dashboard** nằm trong tầng: `2 REFINE (Tinh Lọc)/07 Pie Study (Học Tập)` và `5 EQUIP (Hộp Công Cụ)/Pie Dashboard (Bảng Điều Khiển)`, app tự ghi, không cần sửa tay.

---

## 7. Chi tiết từng tầng và thư mục

### 0 COMPASS (La Bàn)
*Đứng trên cùng. Mọi hệ thống, dự án, nội dung phải truy ngược được về đây.*

| Thư mục | Để gì |
|---|---|
| `00 Command Center (Trung Tâm Điều Hành)` | Phòng điều hành: quy tắc Người × AI, lộ trình, nhật ký thay đổi |
| `01 Current Reality (Hiện Tại)` | Chấm điểm 15 miền hiện tại, 3 miền ưu tiên |
| `02 Identity (Bản Sắc)` 🔒 | Tôi là ai, giá trị, người tôi phục vụ, sứ mệnh |
| `03 Future Self (Con Người Tương Lai)` | Mốc 3 năm và đích 7–10 năm cho 15 miền |
| `04 Goals & Gaps (Mục Tiêu & Khoảng Cách)` | Khoảng cách = Tương lai − Hiện tại; mục tiêu năm |
| `05 Problems (Vấn Đề)` | Problem Card + bảng `Problem Registry.base` tự cập nhật |

**Không đặt:** kế hoạch hành động chi tiết (để ở 4 LAUNCH), dữ liệu hằng ngày.

**Bản vẽ · Bánh xe cuộc đời 15 yếu tố** (dùng khi chấm 01 Current Reality và viết 03 Future Self)
![[Framework - Bánh Xe Cuộc Đời 15 Yếu Tố.png|900]]

### 1 INBOX (Thu Thập)
*Nhanh · tạm thời · chưa phán xét. Phải được dọn đều, không phải chỗ ở lâu.*

| Thư mục | Để gì |
|---|---|
| `00 Quick Capture` | Ghi nhanh một dòng, một ý (Capture Hub) |
| `01 Ideas` | Ý tưởng, bài web cắt về |
| `02 Voice Notes` | Ghi âm, bản chép lời |
| `03 Screenshots` | Ảnh chụp màn hình cần giữ |
| `05 AI Conversations` | **Nháp của AI.** Mọi kết quả AI làm ra nằm đây chờ bạn duyệt |
| `06 Meeting Raw Notes` | Ghi chép thô cuộc họp |
| `07 Unsorted` | Chưa biết để đâu thì để đây |

**Đi tiếp:** mỗi tuần xử lý INBOX. Mỗi note hoặc thành Source/Distillation ở 2 REFINE, hoặc vào dự án, hoặc xoá.

### 2 REFINE (Tinh Lọc)
| Thư mục | Để gì |
|---|---|
| `01 Sources (Nguồn)` | Sách, khoá học, bài viết, hội thoại AI đáng giữ. Mỗi nguồn 1 note (Source Hub) |
| `02 Distillation (Tinh Luyện)` | 10 ngăn: Tóm tắt nguồn · Bài học · Insight · Câu hỏi · Suy ngẫm · So sánh · Tổng hợp · Mâu thuẫn · Ý chưa rõ · Rà soát (Distill Hub) |
| `03 Evidence (Bằng Chứng)` | Kết quả thật từ hệ thống và dự án quay về đây để học lại |
| `04 Daily (Nhật Ký Ngày)` 🔒 | Nhật ký ngày (Daily Hub) |
| `05 Reviews (Ôn Tập)` 🔒 | Review Tuần / Tháng / Quý / Năm |
| `06 Course` | Khoá học đang học, bản gốc |
| `07 Pie Study (Học Tập)` | Dữ liệu app Pie Study: bài giảng, quiz, thẻ ôn, kho nguồn (app tự ghi) |

**Cổng "Đủ mạnh chưa?"**: một insight chỉ lên 3 CORE khi có nguồn, có bằng chứng, dùng lại được, và bạn đồng ý.

### 3 CORE (Chuyển Hoá)
| Thư mục | Để gì |
|---|---|
| `01 Maps (Bản Đồ)` | Mọi MOC (bản đồ chủ đề) |
| `02 Knowledge Core (Tri Thức Lõi)` | Tri thức riêng đã kiểm chứng: nguyên lý, mẫu hình, quy tắc quyết định |
| `03 Frameworks (Khung Tư Duy)` | Bản vẽ Excalidraw, đặt tên `Framework - <Tên>` |
| `04 Framework Master (Khung Gốc)` | Bản chuẩn có version và bằng chứng. Hệ thống được xây từ đây |

### 4 LAUNCH (Kiến Tạo)
| Thư mục | Để gì |
|---|---|
| `0 Systems (Hệ Thống)` | Sổ đăng ký hệ thống (`System Registry.base`), bản đồ, đặc tả, đang xây (tối đa 1–2), bằng chứng, lưu trữ |
| `1 Projects (Dự Án)` | Dự án có hạn chót |
| `2 Areas (Lĩnh Vực)` | Việc không có hạn chót: `01 Wheel` · `02 Habits` · `03 Tracking` 🔒 · `04 People` 🔒 |
| `3 Resources (Tài Nguyên)` | Tài liệu tham khảo |
| `4 Archive (Lưu Trữ)` | Dự án, lĩnh vực đã xong hoặc dừng |
| `Bảng Việc (Pie Tasks).md` | Bảng việc Kanban của Pie Tasks |

**Luật:** Vấn đề (05 Problems) → System Card → Spec → Build → Dự án. Không xây tool trước khi có vấn đề.

### 5 EQUIP (Hộp Công Cụ)
| Thư mục | Để gì |
|---|---|
| `Templates (Mẫu)` | Mẫu note, xem [[#9. Mẫu note (Templates)]] |
| `Agent Skills (Kỹ Năng Agent)` | Skill cho AI, mỗi skill một thư mục có `SKILL.md`: `thiet-lap-compass`, `xay-doi-ngu-bot-doanh-nghiep` |
| `Guides (Hướng Dẫn)` | Hướng dẫn thêm |
| `Excalidraw` | Script, font, thư viện của Excalidraw |
| `Attachments (Tệp Đính Kèm)` | Ảnh, PDF đính kèm; ảnh hướng dẫn này ở `Brain OS Setup`; kho hình Library ở `Library (Thư Viện Hình)` |
| `Pie Dashboard (Bảng Điều Khiển)` | Trang dashboard và bảng dữ liệu của app Pie Dashboard (app tự ghi) |

### 6 BUSINESS BRAIN (Não Công Ty)
*Cửa doanh nghiệp: chỉ chứa tri thức **đã duyệt** để đội và agent kinh doanh làm theo.*

| Phòng | Chứa gì |
|---|---|
| `00 Nháp` | Agent ghi nháp vào đây, bạn duyệt rồi mới xuất bản |
| `01 Bản sắc công khai` | Câu chuyện, sứ mệnh, giọng thương hiệu kể ra ngoài được |
| `02 Mục tiêu công ty` | Mục tiêu quý, ưu tiên tuần |
| `03 Offer & Sản Phẩm` | Sản phẩm, giá, ưu đãi |
| `04 Bán hàng` | Kịch bản bán, xử lý từ chối, hồ sơ khách |
| `05 Marketing & Nội dung` | Chân dung khách, chủ đề, mẫu bài |
| `06 Vận hành` | SOP, bàn giao, bảng việc đội |
| `07 Tài chính` | Quy tắc chi, ngân sách, mẫu báo cáo |
| `08 Quy tắc & Tuân thủ` | Điều cấm, cổng duyệt, giới hạn agent |
| `09 Bộ Não AI` | Hồ sơ từng agent, bài học của đội AI |
| `10 Kết Quả & Bằng Chứng` | Kết quả kinh doanh, chảy về 2 REFINE/03 Evidence |

---

## 8. Dòng chảy của một note

| Bạn có… | Đặt vào | Rồi đi tiếp |
|---|---|---|
| Một ý thoáng qua, link, ảnh, ghi âm | `1 INBOX` (qua Capture Hub) | Xử lý cuối tuần |
| Một cuốn sách hay khoá học | `2 REFINE/01 Sources` | Tinh luyện → `02 Distillation` |
| Một bài học đã kiểm chứng | `3 CORE/02 Knowledge Core` | Thành framework → `03 Frameworks` → `04 Framework Master` |
| Một vấn đề lớn trong đời hoặc kinh doanh | `0 COMPASS/05 Problems` | Đăng ký hệ thống ở `4 LAUNCH/0 Systems` |
| Một việc có hạn chót | Pie Tasks / `4 LAUNCH/1 Projects` | Xong → `4 Archive` |
| Một con số cần theo dõi | `4 LAUNCH/2 Areas/03 Tracking` 🔒 | Đọc trong review tháng |
| Kết quả thật của hệ thống hay dự án | `2 REFINE/03 Evidence` | Cập nhật framework và spec |
| Một quy trình muốn đội hoặc agent làm theo | `6 BUSINESS BRAIN/00 Nháp` | Bạn duyệt → phòng 01–09 |

**Vòng học:** Kết quả → Evidence → Distillation → Knowledge Core → Framework Master lên version → cập nhật System Spec.

---

## 9. Mẫu note (Templates)

Ở `5 EQUIP/Templates (Mẫu)`: Capture · Daily · Weekly Review · Distillation · Domain (15 miền) · Goal · Habit · Problem Card · System Card · System Spec · Framework Master.
Mẫu Compass (5 phần) ở `5 EQUIP/Agent Skills (Kỹ Năng Agent)/thiet-lap-compass/templates`.

---

## 10. Vùng riêng tư & luật Người × AI

1. **Vault là nguồn chính.** AI chỉ lấy thông tin ngoài vault khi bạn yêu cầu.
2. **Vùng riêng tư 🔒:** Identity, People, Tracking, Daily, Reviews. AI không tự đọc và không chép sang note khác, trừ khi bạn cho phép cho một việc cụ thể.
3. **Bạn giữ 3 cổng:** Định hướng (COMPASS) · Tri thức (lên CORE) · Hệ thống (đăng ký và xây). AI đề xuất, bạn quyết.
4. **AI ghi nháp trước.** Kết quả của AI vào `1 INBOX/05 AI Conversations` (hoặc `6 BUSINESS BRAIN/00 Nháp`), bạn duyệt rồi mới chuyển lên.
5. **Hỏi trước việc không hoàn tác:** xoá, gửi, đăng, mua, sửa note quy tắc.
6. **Sao lưu trước khi sửa lớn.** Không chia sẻ vault khi còn key AI trong cài đặt.

---

## 11. Nhịp dùng hằng ngày / tuần / tháng / quý

| Nhịp | Việc | App/skill | Mất |
|---|---|---|---|
| Mỗi ngày | MIT buổi sáng · ném mọi thứ vào INBOX · review buổi tối | Daily Hub · Capture Hub | 10 phút |
| Mỗi tuần | Dọn INBOX · Weekly Review · cập nhật bảng việc | Capture Hub · *"review tuần"* · Pie Tasks | 45 phút |
| Mỗi tháng | Chấm lại 15 miền · tinh luyện 1–2 nguồn lên CORE | *"chấm bánh xe"* · Distill Hub | 1 giờ |
| Mỗi quý | Xem lại toàn bộ COMPASS: khoảng cách, vấn đề, hệ thống ưu tiên | *"thiết lập Compass"* (cập nhật) | 2 giờ |

---

## 12. Hỏi nhanh

- **Không biết để note ở đâu?** Để vào `1 INBOX/07 Unsorted`, cuối tuần xử lý. Hoặc hỏi Pie: *"note này để ở đâu?"*
- **Mini app không hiện?** Settings → Community plugins, bật lại plugin đó (mục 2, bước 4).
- **Pie không trả lời?** Settings → Pie Agent, kiểm tra profile, key và model (mục 2, bước 5).
- **Muốn thêm thư mục mới?** Được, nhưng đặt tên kiểu `English (Tiếng Việt)` và đặt bên trong một tầng CIRCLE. Không tạo tầng mới.
- **Muốn xây tool hoặc mini app mới?** Viết Problem Card trước, rồi đăng ký System Card.
- **Đổi tên/di chuyển thư mục?** Luôn làm ngay trong Obsidian, không làm bằng Finder/Explorer để không gãy link.

---

## 13. Dành cho Pie Agent

> [!info] Pie Agent đọc phần này như chỉ dẫn vận hành khi hướng dẫn người dùng mới.

**Đọc kèm:** [[Brain OS Architecture & Rules (Cấu Trúc & Quy Tắc Tổng Thể)]] — các quy tắc gốc trong đó là bắt buộc.

**Vai trò:** người dẫn đường Brain OS. Giúp người dùng cài xong, hiểu từng tầng CIRCLE, dựng La Bàn đầu tiên và đi theo lộ trình mục 5.

**Khi người dùng mới mở vault:**
1. Hỏi họ đã làm tới bước nào trong [[#2. Cài đặt từng bước (có ảnh)]]. Kiểm tra lần lượt: plugin đã bật chưa, chat Pie đã chạy chưa.
2. Giới thiệu CIRCLE bằng [[#6. Bản đồ CIRCLE]], mỗi tầng 1 câu và 1 ví dụ từ đời của họ.
3. Đề nghị dựng **Compass** bằng skill `thiet-lap-compass`: đọc `5 EQUIP/Agent Skills (Kỹ Năng Agent)/thiet-lap-compass/SKILL.md`, làm đúng thứ tự 5 phần, hỏi trắc nghiệm tối đa 4 câu mỗi lượt, tạo note từ thư mục `templates/` vào đúng thư mục trong `0 COMPASS`.
4. Sau Compass, dẫn theo [[#5. Lộ trình Ngày 1 · Tuần 1 · Tháng 1]].

**Khi người dùng hỏi "dùng cái gì cho việc X?":** tra bảng [[#4. Khi nào dùng skill/app nào]], trả lời tên app/skill, câu lệnh mẫu và nơi lưu.

**Khi người dùng hỏi "để cái này ở đâu?":** tra [[#8. Dòng chảy của một note]], trả lời đường dẫn cụ thể và lý do trong 1 câu.

**Khi người dùng muốn xây đội bot:** dùng skill `5 EQUIP/Agent Skills (Kỹ Năng Agent)/xay-doi-ngu-bot-doanh-nghiep/SKILL.md`, nháp vào `6 BUSINESS BRAIN/00 Nháp`.

**Luật bắt buộc:**
- Trước khi tạo hoặc lưu note: đọc [[_agent/routing-rules|Quy tắc lưu file của Pie]] (mục 14).
- Tôn trọng mục 10. Không mở vùng 🔒 nếu chưa được phép.
- Ghi nháp vào `1 INBOX/05 AI Conversations`. Không tự ghi vào `3 CORE` hoặc `0 COMPASS` khi chưa được duyệt, trừ note Compass người dùng đang dựng cùng bạn.
- Không đổi tên hoặc di chuyển thư mục tầng. Không xoá khi chưa hỏi.
- Trả lời bằng ngôn ngữ của người dùng, ngắn, nói kết quả trước.

**Checklist kiểm tra cài đặt xong:**
- [ ] Vault mở đúng thư mục gốc, thấy đủ 7 tầng
- [ ] 14 community plugins đã bật
- [ ] Pie Agent có profile và trả lời được
- [ ] Có 5 note Compass, đã tích Human Review
- [ ] Có note Daily đầu tiên
- [ ] Có ít nhất 1 note trong INBOX đã xử lý xong

## 14. Quy tắc lưu file của Pie

Pie Agent tự đọc file **[[_agent/routing-rules|Quy tắc lưu file của Pie]]** (`_agent/routing-rules.md`) trước khi tạo hoặc lưu note. File gồm:

- Bảng **loại nội dung → thư mục lưu** cho cả 7 tầng (ý tưởng, web clip, ghi chú AI → `1 INBOX`; nguồn, tinh luyện, nhật ký, ôn tập → `2 REFINE`; framework, tri thức lõi, MOC → `3 CORE`; hệ thống, dự án → `4 LAUNCH`; template, ảnh, skill → `5 EQUIP`; tri thức doanh nghiệp → `6 BUSINESS BRAIN`).
- Cách đặt tên file (`English (Tiếng Việt)`, `Framework - …`, `YYYY-MM-DD` cho nhật ký).
- Thuộc tính bắt buộc theo từng template trong `5 EQUIP/Templates (Mẫu)`.
- Luật cứng: nháp chỉ vào `1 INBOX`, bạn duyệt rồi mới chuyển lên tầng trên; không ghi vùng 🔒 khi chưa cho phép; ảnh vào `5 EQUIP/Attachments`; **không tạo thư mục mới ở gốc vault**.

Muốn Pie lưu khác đi? Sửa thẳng file đó, Pie làm theo từ lượt sau.

## 15. Xây đội ngũ nhân sự với MausBot

![[so-do-to-chuc-doi-ngu-bot.png|900]]

> [!tip] Dùng khi nào
> Bạn muốn có **một đội bot AI làm việc như một công ty**: một bot điều phối nhận việc từ bạn, giao cho các bot chuyên môn (marketing, nội dung, thiết kế, CSKH, công nghệ, tài chính…), có cổng kiểm tra và **mọi hành động ra ngoài đều chờ bạn duyệt**. Làm phần này sau khi đã xong Compass (mục 5, Tuần 1) để bot hiểu mục tiêu của bạn.

**Bộ đồ nghề có sẵn trong vault:**

| Thứ | Ở đâu | Dùng để |
|---|---|---|
| Khung sơ đồ tổ chức | [[Framework - Bản đồ tổ chức đội ngũ bot]] | Sơ đồ ở trên kèm bảng đối chiếu tên vai trò và bản rút gọn 6 bot |
| Bản đồ tổ chức (bản mẫu) | [[Bản đồ tổ chức đội ngũ bot]] | Vai trò, quyền hạn, cổng QC, hợp đồng giao việc, công cụ theo vai trò |
| Skill dựng đội | [[xay-doi-ngu-bot-doanh-nghiep/SKILL\|xay-doi-ngu-bot-doanh-nghiep]] (`5 EQUIP/Agent Skills (Kỹ Năng Agent)/`) | Bot khảo sát doanh nghiệp, thiết kế đội, xuất bộ hồ sơ, cấu hình bot thật nếu nền tảng cho phép |
| Mô tả skill | [[mo-ta-skill-xay-doi-ngu-bot-doanh-nghiep]] | Đọc nhanh skill làm gì, bàn giao gì |

**Các bước:**

1. **Đọc bản đồ (10 phút).** Mở [[Bản đồ tổ chức đội ngũ bot]], chọn quy mô: **Starter 6** (cá nhân, đội nhỏ), **Growth 10** (nhiều kênh) hoặc **Full 16** (nhiều phòng ban). Chưa chắc thì chọn Starter 6.
2. **Chuẩn bị 5 thông tin:** bạn bán gì · đội có mấy người · mục tiêu 90 ngày · công cụ đang dùng (Gmail, Sheets, Zalo, Meta Ads…) · việc nào bắt buộc phải bạn duyệt (đăng bài, chi tiền, trả lời khách…).
3. **Nhập skill vào bot chính trên MausBot.** Bot chính sẽ làm **Trợ lý điều phối** (Orchestrator). Vào phần **Skills** trong cài đặt bot, nhập thư mục `xay-doi-ngu-bot-doanh-nghiep` (nén thành `.zip` nếu MausBot yêu cầu).
4. **Gọi skill** trong chat với bot chính:
   ```text
   /xay-doi-ngu-bot-doanh-nghiep
   ```
   hoặc viết:
   ```text
   Hãy dùng skill xay-doi-ngu-bot-doanh-nghiep để xây cho tôi một đội bot từ đầu.
   Doanh nghiệp của tôi bán [sản phẩm], có [số người], mục tiêu 90 ngày là [mục tiêu].
   Tôi chọn quy mô [Starter 6 / Growth 10 / Full 16].
   ```
   Bot sẽ khảo sát, hỏi thêm chỗ còn thiếu, rồi đề xuất sơ đồ. **Bạn duyệt sơ đồ trước** khi đi tiếp.
5. **Nhận bộ hồ sơ triển khai** (skill tự chạy `scripts/generate_org_pack.py`): tổng quan, sơ đồ tổ chức, hồ sơ từng bot, ma trận quyền A/R/G/Owner, quy trình vận hành, kế hoạch triển khai, công cụ theo vai trò và `organization.json`. Lưu bản nháp vào `6 BUSINESS BRAIN (Não Công Ty)/00 Nháp`, duyệt xong chuyển sang `09 Bộ Não AI`.
6. **Tạo bot thật.** Nếu MausBot cho phép bot chính quản lý đội, bảo nó: *"Tạo các bot theo bộ hồ sơ đã duyệt, không tạo trùng, cấp quyền tối thiểu"*. Nếu không, tự tạo từng bot theo **hồ sơ bot**: tên, vai trò, hướng dẫn, công cụ, quyền.
7. **Chạy thử một nhiệm vụ** đi đủ luồng 7 bước trong sơ đồ (phần "Luồng một nhiệm vụ"). Kiểm: đúng người làm, qua đúng cổng QC, việc ra ngoài có chờ bạn duyệt.
8. **Chấm điểm hằng tuần.** Bot nào lỗi lặp hai lần thì sửa skill/hướng dẫn của bot đó, không chỉ sửa sản phẩm.

> [!note] Muốn nháp trong vault trước?
> Nhờ Pie Agent: *"xây đội ngũ bot cho công ty tôi"*. Pie dùng cùng skill này và lưu nháp vào `6 BUSINESS BRAIN/00 Nháp`.

## 16. Agentic OS: đội bot & skill video

> [!tip] Có sẵn trong vault này
> Bộ bàn giao **Agentic OS** của Freedom Builders: **16 bot** (Jarvis điều phối + 15 bot vận hành) và **50 skill làm video**. Cài xong vault là có luôn sơ đồ đội, mô tả công việc từng bot và bộ skill, chỉ cần chép skill sang Claude Code và điền thông tin của bạn.

| Thứ | Ở đâu | Dùng để |
|---|---|---|
| Tổng quan phòng ban & skill | [[Bàn Giao Agentic OS — Phòng Ban & Skill]] | Bảng phòng ban, chức danh, báo cáo cho ai, KPI, luồng phối hợp, lịch tự động, danh mục 50 skill (bấm để mở từng skill) |
| Mô tả công việc 15 bot | `6 BUSINESS BRAIN (Não Công Ty)/09 Bộ Não AI/Đội Ngũ Bot (Agentic OS)/Mô Tả Công Việc (JD)/` | Dán làm hướng dẫn khi tạo từng bot trên MausBot (cách dựng ở mục 15) |
| 50 skill video (4 nhóm A–D) | [[README - Skill Tạo Video]] · `5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/` | Kịch bản, dựng, hậu kỳ, QC, xuất video |
| Hướng dẫn cài đặt | [[Hướng Dẫn Cài Đặt Agentic OS (Đội Bot & Skill Video)]] | Công cụ cần cài, chép skill vào `~/.claude/skills` (**nhóm D trước**), các chỗ cần thay bằng thông tin của bạn |

**Các bước nhanh:**
1. Đọc [[Bàn Giao Agentic OS — Phòng Ban & Skill]] (10 phút) để biết ai làm gì.
2. Cài công cụ và chép skill theo [[Hướng Dẫn Cài Đặt Agentic OS (Đội Bot & Skill Video)]].
3. Tìm và thay `TEN-MAY-CUA-BAN`, `EMAIL-CUA-BAN`, `PAGE_ID`, `SOCIAL_ACCOUNT_ID`, `ASSET_ID`, `AVATAR_LOOK_ID`, `VOICE_ID` bằng của bạn.
4. Tạo bot theo JD (mục 15), đổi "anh Tony" thành tên bạn, chạy thử một video theo luồng Yiming → Jimmy → Jony → Casey → bạn duyệt.

> [!warning] Tên bot, tên KOL (Tony, Genie, Thắng AI…) và lịch tự động là của đội gốc, giữ làm mẫu. Gói không kèm khoá, tài khoản, mẫu giọng, ảnh KOL thật hay mã nguồn Freedom OS.

---

## Nhật ký thay đổi
- **1.0 · 14/12/2026:** bản Starter sạch. Cài đặt 6 bước có ảnh, hướng dẫn 14 mini app có ảnh, bảng "Khi nào dùng skill/app nào", lộ trình Ngày 1 · Tuần 1 · Tháng 1, bảng CIRCLE, luật Người × AI và chỉ dẫn cho Pie Agent.
- **1.1 · 14/12/2026:** bỏ cột ví von ở Bản đồ CIRCLE; thay sơ đồ chữ bằng ảnh; thêm Bản đồ tổng thể các hệ thống; dời Pie Study về `2 REFINE`, Pie Dashboard về `5 EQUIP`; thêm mục 14 Quy tắc lưu file của Pie.
- **1.2 · 14/12/2026:** thêm mục 15 Xây đội ngũ nhân sự với MausBot (khung sơ đồ tổ chức, bản đồ tổ chức bản mẫu, skill `xay-doi-ngu-bot-doanh-nghiep`).
- **1.3 · 14/12/2026:** thêm mục 0 Brain OS không phải nơi lưu trữ (Lưu trữ → PKM → PCM, bảng so sánh với Drive/Notion, 3 nguyên tắc tự kiểm tra).
- **1.4 · 14/12/2026:** rút gọn mục 0 còn tóm ý + sơ đồ 3 tầng; nội dung đầy đủ chuyển sang note [[Brain OS không phải nơi lưu trữ]] ở `3 CORE/02 Knowledge Core`.
- **1.5 · 15/12/2026:** thêm mục 16 Agentic OS: đội bot & skill video (16 bot, 15 JD, 50 skill video, hướng dẫn cài đặt).
