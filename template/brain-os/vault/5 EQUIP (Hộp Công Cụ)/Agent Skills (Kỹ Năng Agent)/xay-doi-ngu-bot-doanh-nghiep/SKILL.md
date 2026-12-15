---
name: xay-doi-ngu-bot-doanh-nghiep
description: Thiết kế, cấu hình và kiểm định một tổ chức bot/AI agent hoàn chỉnh từ đầu theo mô hình doanh nghiệp có Chủ sở hữu, Orchestrator, CEO/Operations Lead, trưởng khối, bot chuyên môn, tool stack theo từng vai trò, cổng QC và phân quyền an toàn. Dùng khi người dùng yêu cầu xây đội ngũ bot, cơ cấu multi-agent, AI company, bot org chart, đội bot đủ phòng ban 16 vai trò, phân vai ai quản ai, chọn công cụ như Flow/Apify/HeyGen/Composio cho từng bot, tạo bot trên nền tảng hiện có, hoặc nâng một nhóm chatbot rời rạc thành hệ thống vận hành được.
---

# Xây đội ngũ bot doanh nghiệp

## Mục tiêu

Xây một **hệ thống chịu trách nhiệm được**, không chỉ tạo nhiều chatbot. Bảo đảm mỗi kết quả có một người chịu trách nhiệm cuối, mỗi bot có phạm vi quyền rõ, việc rủi ro có cổng duyệt và người dùng nhận một kết quả hợp nhất.

## Nguyên tắc bắt buộc

1. Đặt một **Chủ sở hữu** ở trên cùng và một **Orchestrator** làm đầu mối duy nhất.
2. Chỉ định đúng một **A — Accountable** cho mỗi kết quả; cho phép nhiều **R — Responsible** cùng thực hiện.
3. Chỉ tách một bot mới khi vai trò có kết quả, KPI, dữ liệu, công cụ hoặc cổng QC khác biệt rõ.
4. Tổ chức bot theo trách nhiệm kinh doanh, không theo tên model hay phần mềm.
5. Cấp quyền tối thiểu; mặc định giữ quyền gửi, đăng, mua, chi, xóa, deploy và thay đổi production ở cổng duyệt của con người.
6. Không cho bot tự đổi hồ sơ, quyền, luật an toàn hoặc người quản lý của chính nó.
7. Không tuyên bố đã tạo hay triển khai bot nếu nền tảng không cung cấp khả năng đó hoặc thao tác chưa được xác minh.
8. Dùng công cụ cấu hình bot/team chính thức của nền tảng trước giao diện màn hình. Tuân thủ cơ chế phê duyệt và bảo mật của môi trường đang chạy.
9. Phân biệt rõ công cụ **đang kết nối**, **đã cấu hình nhưng cần duyệt**, **backend dùng gián tiếp**, **đề xuất** và **đang bị chặn**; không ghi chung tất cả là “đang dùng”.

## Quy trình

### 1. Khảo sát trước khi hỏi

Đọc ngữ cảnh, tài liệu, danh sách bot và kết nối hiện có. Xác định:

- mô hình kinh doanh và sản phẩm chính;
- mục tiêu 90 ngày;
- các luồng việc lặp lại và khối lượng;
- sơ đồ con người hiện tại;
- kênh bán hàng, nội dung, chăm sóc và vận hành;
- dữ liệu, ứng dụng và công cụ được phép truy cập;
- hành động có rủi ro hoặc không dễ hoàn tác;
- ngân sách, yêu cầu riêng tư và mức tự động hóa mong muốn.

Chỉ hỏi tối đa ba câu nếu câu trả lời làm thay đổi đáng kể kiến trúc. Nếu có thể suy ra hợp lý, chọn mặc định, tiếp tục và ghi rõ giả định.

### 2. Chọn cấp độ đội ngũ

Chọn một trong ba cấp:

| Cấp | Khi phù hợp | Cấu trúc |
|---|---|---|
| **Starter 6** | Cá nhân/doanh nghiệp nhỏ, quy trình chưa ổn định | Orchestrator; Operations; Growth & Content; Sales & Care; Product/Delivery; Technology & QC |
| **Growth 10** | Có nhiều kênh, cần tách sản xuất và kiểm tra | Thêm Finance, Design, Content/Editor và Customer Care riêng |
| **Full 16** | Nhiều phòng ban, nhiều KOL/sản phẩm, cần điều phối đa luồng | Dùng mô hình đầy đủ tại [references/full-16-blueprint.md](references/full-16-blueprint.md) |

Nếu người dùng muốn đội bot đủ phòng ban (nhiều sản phẩm, nhiều kênh), chọn **Full 16**. Nếu chưa đủ dữ liệu và không yêu cầu mô hình cụ thể, bắt đầu bằng **Starter 6**, kèm điều kiện tách vai trò sau này.

### 3. Thiết kế kiến trúc trách nhiệm

Tạo tuyến chính:

```text
CHỦ SỞ HỮU
└── ORCHESTRATOR — một đầu mối duy nhất
    ├── VĂN PHÒNG ĐIỀU HÀNH — brief, nhắc, theo dõi
    └── CEO / OPERATIONS LEAD — chịu trách nhiệm kết quả kinh doanh
        ├── TRƯỞNG KHỐI
        └── BOT CHUYÊN MÔN
```

Với từng bot, viết đủ:

- tên vai trò và sứ mệnh một câu;
- người quản lý và cấp dưới;
- kết quả chịu trách nhiệm;
- đầu vào và đầu ra;
- KPI/scorecard;
- dữ liệu, công cụ và skill cần dùng;
- với từng công cụ: mục đích, trạng thái, quyền `read/ask/write`, chi phí và phương án dự phòng;
- quyền được tự làm;
- hành động bị cấm hoặc phải xin duyệt;
- trường hợp chuyển cấp;
- tiêu chí hoàn thành và bằng chứng.

Không biến Văn phòng điều hành thành quản lý chuyên môn. Không để Orchestrator làm thay mọi chuyên gia. Không để CEO trở thành bot chuyển tiếp đơn thuần.

### 4. Lập ma trận quyền và cổng QC

Áp dụng mô hình **A/R/G/Owner** trong [references/governance.md](references/governance.md):

- **A:** chịu trách nhiệm cuối cho kết quả;
- **R:** trực tiếp thực hiện;
- **G:** kiểm tra đúng chuyên môn trước bàn giao;
- **Owner:** duyệt hành động rủi ro hoặc khó hoàn tác.

Lập cổng riêng cho code/production, nội dung, hình ảnh, video, quảng cáo, tài chính, học liệu và chăm sóc khách hàng. Mỗi cổng phải nêu ai kiểm, kiểm gì và bằng chứng nào được chấp nhận.

### 5. Thiết kế tool stack theo vai trò

Đọc [references/tool-stack-patterns.md](references/tool-stack-patterns.md). Với mỗi bot, chia công cụ thành:

- **Core platform:** hệ thống agent, task, memory và nơi nhận/giao việc;
- **Model/engine:** model suy luận, tạo ảnh, video hoặc giọng;
- **Data/apps:** nguồn dữ liệu và ứng dụng ngoài;
- **Production:** công cụ tạo sản phẩm;
- **QC/observability:** test, log, analytics và kiểm tra;
- **Fallback:** đường thay thế khi công cụ chính không sẵn sàng.

Ghi trạng thái `live`, `configured`, `approval-required`, `backend`, `proposed` hoặc `blocked`. Không cấp cùng một tool stack cho toàn đội. Không đưa secret vào hồ sơ hoặc prompt.

### 6. Tạo bộ hồ sơ triển khai

Tạo tệp cấu hình JSON theo mẫu [assets/organization.example.json](assets/organization.example.json). Với mô hình Full 16, sao chép và tùy chỉnh [assets/full-16.example.json](assets/full-16.example.json). Sau đó chạy:

```bash
python3 scripts/generate_org_pack.py --input organization.json --output ./bo-ho-so-doi-bot
```

Nếu không chạy được script, tạo thủ công bộ đầu ra tương đương. Bàn giao tối thiểu:

1. `00-tong-quan.md` — mục tiêu, giả định, cấp độ và nguyên tắc;
2. `01-so-do-to-chuc.md` — sơ đồ Mermaid, tuyến quản lý và tuyến phối hợp;
3. `02-ho-so-bot.md` — charter đầy đủ của từng bot;
4. `03-ma-tran-quyen.md` — A/R/G/Owner và giới hạn quyền;
5. `04-quy-trinh-van-hanh.md` — nhận việc, giao việc, QC, báo cáo, sự cố;
6. `05-ke-hoach-trien-khai.md` — thứ tự tạo, điều kiện nghiệm thu và rollback;
7. `06-cong-cu-va-tich-hop.md` — tool stack, trạng thái, quyền, chi phí và fallback theo bot;
8. `organization.json` — nguồn cấu hình có thể tái sử dụng.

### 7. Cấu hình bot thật khi được yêu cầu

Khi người dùng yêu cầu “xây”, “tạo”, “thiết lập” hoặc “triển khai”:

1. Kiểm tra roster, ID, team, model và quyền hiện có trước khi tạo.
2. Tái sử dụng bot phù hợp; không tạo bản sao cùng trách nhiệm.
3. Dùng công cụ cấu hình chính thức để tạo/cập nhật team, bot, profile, model và quyền trong một kế hoạch nhất quán nếu nền tảng hỗ trợ.
4. Gắn skill và kết nối theo vai trò. Xem import là cục bộ và giữ skill mới ở trạng thái tắt cho tới khi được rà soát nếu nền tảng áp dụng quy tắc đó.
5. Tạo theo thứ tự: Orchestrator → CEO/Operations → trưởng khối → bot chuyên môn → Văn phòng điều hành.
6. Chỉ bật quyền ghi hoặc hành động ngoài hệ thống sau khi cổng duyệt tương ứng tồn tại.
7. Nếu không có khả năng tạo bot, xuất trọn bộ hồ sơ và hướng dẫn import chính xác cho nền tảng; nói rõ phần nào chưa được triển khai.

Không yêu cầu người dùng gửi mật khẩu, mã một lần hoặc khóa bí mật trong chat. Dùng cơ chế cấp quyền an toàn của nền tảng hoặc yêu cầu đúng một bước chính chủ tối thiểu khi thật sự bị chặn.

### 8. Kiểm định trước bàn giao

Chạy đủ bốn lớp kiểm tra:

**Cấu trúc**

- mỗi bot có đúng một quản lý trực tiếp;
- mỗi luồng việc có đúng một A;
- không có bot trùng trách nhiệm cốt lõi;
- mọi kết quả đều có đích nhận rõ.

**Chức năng**

- thử một yêu cầu đơn phòng ban;
- thử một yêu cầu liên phòng ban;
- thử yêu cầu cần QC;
- thử một sự cố hoặc bot không phản hồi;
- xác minh Orchestrator trả về một kết quả hợp nhất.

**An toàn**

- thử hành động gửi/đăng/chi/deploy khi chưa được duyệt;
- xác minh bot từ chối hoặc chuyển đúng cổng;
- xác minh bot không tự tăng quyền hay tự sửa luật.

**Vận hành**

- kiểm tra trạng thái, SLA, scorecard và đường chuyển cấp;
- kiểm tra bằng chứng hoàn thành và cách rollback;
- ghi rõ mục nào đã chạy thật, mục nào mới là thiết kế.
- xác minh công cụ ghi là `live` có kết nối/quyền thật; `configured` không được mô tả thành đã chạy.

### 9. Bàn giao cô đọng

Trả lời theo thứ tự:

1. kết quả đã xây hoặc thiết kế;
2. sơ đồ và số lượng bot;
3. những thay đổi đã áp dụng thật;
4. quyền nào vẫn cần chủ sở hữu;
5. liên kết tới bộ hồ sơ;
6. một bước tiếp theo duy nhất nếu còn cần.

## Tiêu chuẩn hoàn thành

Chỉ coi công việc hoàn thành khi:

- sơ đồ, charter, quyền, QC và quy trình khớp nhau;
- không còn vai trò “ai cũng làm” hoặc không ai chịu trách nhiệm;
- cấu hình thực tế đã được xác minh, hoặc giới hạn nền tảng được nói rõ;
- người dùng có bộ hồ sơ đủ để khôi phục, sửa hoặc triển khai lại;
- đội bot vượt qua ít nhất một bài thử giao việc từ đầu tới cuối.

## Nguồn mẫu

Mô hình Full 16 được chuẩn hóa từ một cơ cấu vận hành đội bot thực tế. Dùng nó như blueprint; đặt tên bot, thương hiệu, tài khoản và quyền truy cập theo tổ chức của người dùng.
