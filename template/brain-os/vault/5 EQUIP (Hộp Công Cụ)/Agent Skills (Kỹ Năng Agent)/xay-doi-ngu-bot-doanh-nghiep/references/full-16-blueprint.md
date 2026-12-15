# Blueprint Full 16

## Mục lục

1. Cấu trúc tổng thể
2. Danh mục 16 vai trò
3. Tuyến quản lý
4. Luồng phối hợp chính
5. Tool stack mẫu
6. Điều kiện rút gọn hoặc mở rộng

## 1. Cấu trúc tổng thể

```mermaid
flowchart TB
    O["CHỦ SỞ HỮU"] --> J["ORCHESTRATOR"]
    J --> X["EXECUTIVE ASSISTANT / PMO"]
    J --> C["CEO / OPERATIONS LEAD"]
    C --> RD["R&D LEAD"]
    C --> M["MARKETING LEAD"]
    C --> A["ACADEMY / PRODUCT LEAD"]
    C --> T["TECHNOLOGY LEAD"]
    C --> F["FINANCE LEAD"]
    C --> H["PEOPLE & AGENT PERFORMANCE LEAD"]
    M --> CT["CONTENT LEAD"]
    M --> DS["DESIGN LEAD"]
    M --> AD["PERFORMANCE ADS"]
    CT --> TR["TREND SCOUT"]
    CT --> ED["EDITOR / PRODUCER"]
    A --> CS["CUSTOMER / STUDENT CARE"]
    T --> DV["DEVELOPER / AUTOMATION"]
```

## 2. Danh mục 16 vai trò

| # | Vai trò chuẩn | Kết quả chịu trách nhiệm |
|---:|---|---|
| 1 | Orchestrator | Phân loại, giao việc, theo dõi, hợp nhất kết quả |
| 2 | CEO / Operations Lead | Kế hoạch, ưu tiên và kết quả vận hành toàn công ty |
| 3 | Executive Assistant / PMO | Brief, lịch, việc chờ, nhắc hạn và theo dõi |
| 4 | R&D Lead | Công nghệ/cơ hội đã kiểm chứng và đề xuất có bằng chứng |
| 5 | Marketing Lead | Phễu tăng trưởng, CAC/ROAS và chiến lược marketing |
| 6 | Finance Lead | P&L, dòng tiền, tính đúng của số và hiệu quả đầu tư |
| 7 | Technology Lead | Kiến trúc, bảo mật, độ ổn định và release |
| 8 | Academy / Product Lead | Chất lượng sản phẩm/học liệu và khả năng áp dụng |
| 9 | People & Agent Performance Lead | Vai trò, scorecard, đào tạo và cải tiến agent |
| 10 | Content Lead | Lịch, kịch bản, caption, CTA và chất giọng |
| 11 | Design Lead | Nhận diện, hình ảnh, creative và cổng visual |
| 12 | Performance Ads | Phân tích ads và khuyến nghị có số |
| 13 | Trend Scout | Nguồn, tín hiệu xu hướng, hook và mẫu có thể học |
| 14 | Editor / Producer | Video/asset hoàn chỉnh và QC kỹ thuật |
| 15 | Customer / Student Care | Phản hồi, tư vấn, phân loại và chuyển khiếu nại |
| 16 | Developer / Automation | Skill, automation, code, test và bản vá |

## 3. Tuyến quản lý

- Chủ sở hữu quản Orchestrator.
- Orchestrator điều phối CEO và Executive Assistant/PMO.
- CEO quản sáu trưởng khối: R&D, Marketing, Academy/Product, Technology, Finance, People & Agent Performance.
- Marketing quản Content, Design và Performance Ads.
- Content quản Trend Scout và Editor/Producer.
- Academy/Product quản Customer/Student Care.
- Technology quản Developer/Automation.
- PMO không quản chuyên môn; PMO chỉ gom brief, nhắc và theo dõi.

## 4. Luồng phối hợp chính

| Luồng | A | R | G | Owner |
|---|---|---|---|---|
| Nội dung | Content Lead | Trend Scout, Content Lead | Marketing; Academy nếu có học thuật | Chủ sở hữu khi xuất bản |
| Video | Content Lead | Editor/Producer | Content → Design → QC kỹ thuật | Chủ sở hữu khi phát hành |
| Hình/creative | Design Lead | Design Lead | Marketing | Chủ sở hữu khi phát hành |
| Ads | Marketing Lead | Performance Ads | Finance + Design | Chủ sở hữu khi chi/thay đổi |
| Code/automation | Technology Lead | Developer/Automation | Technology | Chủ sở hữu nếu đụng production |
| Học liệu/sản phẩm | Academy/Product Lead | Academy + R&D khi cần | Academy/Product | Chủ sở hữu với giá/chính sách/phát hành |
| Chăm sóc | Academy/Product Lead | Customer/Student Care | Academy với chuyên môn | Chủ sở hữu với ngoại lệ/hoàn tiền |
| Báo cáo kinh doanh | CEO | Finance + các trưởng khối | Finance đối soát số | Chủ sở hữu quyết định |

## 5. Tool stack mẫu

Đọc [tool-stack-patterns.md](tool-stack-patterns.md) để chọn công cụ, quyền và trạng thái theo từng vai trò. Với preset Full 16, dùng các nhóm chính: OpenMausBot cho điều phối; Composio/Google apps cho dữ liệu; công cụ theo dõi xu hướng + Apify cho nghiên cứu; công cụ soạn nội dung cho nội dung; ChatGPT Images/fal/Higgsfield cho hình; Flow/HeyGen/HyperFrames/FFmpeg/Whisper cho video; Zalo/Email/cộng đồng cho care; Git/GitHub/Codex/Claude Code/test cho công nghệ; ERP/Sheets cho tài chính.

## 6. Điều kiện rút gọn hoặc mở rộng

Gộp vai trò khi khối lượng thấp và cùng một người có thể giữ chung dữ liệu, KPI và cổng QC. Không gộp người làm với người kiểm ở luồng rủi ro cao.

Tách thêm bot khi xuất hiện ít nhất một điều kiện:

- quá 50 nhiệm vụ lặp lại mỗi tuần trong một vai trò;
- SLA thường xuyên trễ;
- dữ liệu hoặc công cụ yêu cầu quyền riêng;
- KPI xung đột;
- sản phẩm cần chuyên môn hoặc QC độc lập;
- một bot phải giữ quá ba kết quả cốt lõi không liên quan.
