# SKILL XÂY ĐỘI NGŨ BOT DOANH NGHIỆP TỪ ĐẦU

## Skill này làm gì?

Skill giúp một AI agent khảo sát doanh nghiệp, thiết kế và — nếu nền tảng cho phép — trực tiếp cấu hình một đội ngũ bot vận hành theo mô hình doanh nghiệp vận hành bằng đội bot:

```text
CHỦ SỞ HỮU
└── ORCHESTRATOR — một đầu mối duy nhất
    ├── VĂN PHÒNG ĐIỀU HÀNH — brief, nhắc và theo dõi
    └── CEO / OPERATIONS LEAD — chịu trách nhiệm kết quả
        ├── CÁC TRƯỞNG KHỐI
        └── CÁC BOT CHUYÊN MÔN
```

Nó không chỉ đặt tên bot. Nó tạo đầy đủ:

- sơ đồ ai quản ai và ai phối hợp với ai;
- sứ mệnh, đầu vào, đầu ra và KPI của từng bot;
- ma trận A/R/G/Owner cho từng luồng công việc;
- quyền được làm, việc phải xin duyệt và đường chuyển cấp;
- cổng QC cho nội dung, hình, video, code, ads, tài chính, học liệu và chăm sóc;
- quy trình nhận việc → giao việc → thực hiện → QC → hợp nhất → duyệt;
- kế hoạch triển khai, bài test đầu-cuối và cách rollback;
- tool stack riêng cho từng bot, gồm trạng thái kết nối, quyền đọc/ghi, chi phí, cổng duyệt và fallback;
- bộ file cấu hình có thể chỉnh sửa hoặc dùng để triển khai lại.

## Ba quy mô có sẵn

| Mức | Phù hợp | Số bot gợi ý |
|---|---|---:|
| Starter | Cá nhân, đội nhỏ, mới chuẩn hóa quy trình | 6 |
| Growth | Nhiều kênh, cần tách sản xuất và QC | 10 |
| Full — đủ phòng ban | Nhiều phòng ban, nhiều sản phẩm/KOL | 16 |

Khi học viên yêu cầu “xây đủ 16 vai trò”, skill mặc định chọn Full 16 gồm: Orchestrator, CEO/Operations, Executive Assistant/PMO, R&D, Marketing, Finance, Technology, Academy/Product, People & Agent Performance, Content, Design, Ads, Trend Scout, Editor/Producer, Customer Care và Developer/Automation.

## Cách học viên sử dụng

Sau khi nhập skill vào bot của mình, học viên có thể gọi:

```text
/xay-doi-ngu-bot-doanh-nghiep
```

Hoặc viết:

```text
Hãy dùng skill xay-doi-ngu-bot-doanh-nghiep để xây cho tôi một đội bot từ đầu.
Doanh nghiệp của tôi bán [sản phẩm], có [số người], mục tiêu 90 ngày là [mục tiêu].
Hãy tự chọn cấu trúc phù hợp, tạo đầy đủ quyền, cổng QC và bộ hồ sơ triển khai.
```

Muốn dựng đủ 16 vai trò:

```text
Hãy dùng skill xay-doi-ngu-bot-doanh-nghiep và triển khai preset Full 16 đủ 16 vai trò, nhưng đổi tên và KPI theo doanh nghiệp của tôi.
```

## Bot sẽ bàn giao gì?

Học viên nhận tám tệp chuẩn:

1. Tổng quan kiến trúc và giả định;
2. Sơ đồ tổ chức Mermaid;
3. Hồ sơ/charter từng bot;
4. Ma trận quyền A/R/G/Owner;
5. Quy trình vận hành và xử lý sự cố;
6. Kế hoạch triển khai và nghiệm thu;
7. Công cụ và integration theo từng bot: mục đích, trạng thái, quyền, chi phí và fallback;
8. File `organization.json` để sửa, tái tạo hoặc nhập lại.

Nếu nền tảng có khả năng quản trị bot/team, skill yêu cầu agent kiểm tra roster rồi cấu hình thật, không tạo trùng và phải xác minh sau khi áp dụng. Nếu nền tảng không hỗ trợ, agent xuất trọn bộ hồ sơ/import pack và nói rõ chưa thể tạo bot thật — không được báo khống.

## Điểm quan trọng nhất để dạy học viên

Một hệ thống agent tốt không được đo bằng số bot. Nó được đo bằng bốn điều:

1. Chủ sở hữu chỉ cần làm việc với một đầu mối;
2. Mỗi kết quả có đúng một người chịu trách nhiệm cuối;
3. Mỗi hành động rủi ro có cổng duyệt;
4. Mỗi lần hoàn thành đều có bằng chứng và khả năng hoàn tác.

## Nguồn và phạm vi

Skill được chuẩn hóa từ một cơ cấu vận hành đội bot thực tế: Chủ sở hữu → Orchestrator → CEO/Operations Lead → trưởng khối → bot chuyên môn, với Executive Assistant ở Văn phòng điều hành. Khi dùng, đặt tên bot, thương hiệu, tài khoản và quyền truy cập theo doanh nghiệp của bạn; chỉ tái sử dụng mô hình quản trị.
