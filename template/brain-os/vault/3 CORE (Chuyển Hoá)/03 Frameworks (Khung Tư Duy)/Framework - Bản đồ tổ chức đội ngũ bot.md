---
title: Framework - Bản đồ tổ chức đội ngũ bot
type: framework
status: template
tags:
  - framework
  - doi-ngu-bot
  - mausbot
related:
  - "[[Bản đồ tổ chức đội ngũ bot]]"
  - "[[xay-doi-ngu-bot-doanh-nghiep/SKILL|Skill xây đội ngũ bot doanh nghiệp]]"
created: 2026-12-14
updated: 2026-12-14
---

# Framework - Bản đồ tổ chức đội ngũ bot

> Khung mẫu để học viên dựng đội bot trên MausBot. Mỗi ô là một vai trò; bạn tự đặt tên bot cho từng vai trò.
> Giải thích chi tiết, bảng quyền hạn và hợp đồng giao việc: [[Bản đồ tổ chức đội ngũ bot]].

![[so-do-to-chuc-doi-ngu-bot.png|900]]

**Nguyên tắc chốt:** một đầu mối cho chủ · một người chịu trách nhiệm cuối cho mỗi kết quả · nhiều cổng QC · hành động ra ngoài luôn chờ chủ duyệt.

`A` = chịu trách nhiệm cuối (chỉ một) · `R` = trực tiếp làm · `G` = cổng kiểm tra · `Owner` = quyết hành động rủi ro.

## Tên vai trò trong sơ đồ và trong skill

Skill [[xay-doi-ngu-bot-doanh-nghiep/SKILL|xay-doi-ngu-bot-doanh-nghiep]] dùng tên tiếng Anh. Bảng này giúp bạn đối chiếu.

| Trong sơ đồ | Trong skill |
|---|---|
| Chủ sở hữu | Owner |
| Trợ lý điều phối | Orchestrator |
| Trợ lý điều hành (PMO) | Executive Assistant / PMO |
| CEO | CEO / Operations Lead |
| Nghiên cứu (R&D) | R&D Lead |
| CMO | Marketing Lead |
| Content | Content Lead |
| Design | Design Lead |
| Ads | Performance Ads |
| Theo dõi xu hướng | Trend Scout |
| Video Editor | Editor / Producer |
| Academy | Academy / Product Lead |
| Chăm sóc khách hàng | Customer / Student Care |
| CTO | Technology Lead |
| Dev | Developer / Automation |
| CFO | Finance Lead |
| HR | People & Agent Performance Lead |

## Bản rút gọn Starter 6 (bắt đầu ở đây)

Sơ đồ trên là bản đủ 16 vai trò. Mới bắt đầu thì dựng 6 bot:

```text
CHỦ SỞ HỮU
└── TRỢ LÝ ĐIỀU PHỐI
    └── CEO
        ├── MARKETING & CONTENT
        ├── BÁN HÀNG & CHĂM SÓC KHÁCH HÀNG
        ├── SẢN PHẨM / ACADEMY
        ├── CÔNG NGHỆ / TỰ ĐỘNG HOÁ
        └── TÀI CHÍNH & KIỂM SOÁT CHẤT LƯỢNG
```

Chỉ tách thêm bot khi một vai trò có đầu vào, KPI, quyền hoặc cổng QC khác biệt rõ.
