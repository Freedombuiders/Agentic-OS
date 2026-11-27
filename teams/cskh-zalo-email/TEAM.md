---
schema: aios-team/v1
name: CSKH Zalo và Email
slug: cskh-zalo-email
version: 1
description: Hai bot GenBot chăm khách qua Zalo và Gmail. Một bot soạn trả lời khách theo hồ sơ cửa hàng trong brain, chủ duyệt trước khi gửi. Một bot tổng hợp khiếu nại cuối ngày từ phần hội thoại được đưa cho.
manager: cskh-agent
tags: [cskh, zalo, email, customer-care]
requiredSkills:
  - cskh-escalation
requiredIntegrations: []
prerequisites:
  - "Trong app GenBot, tạo hai bot riêng cho cửa hàng này và bật Bot API. Không dùng chung bot với cửa hàng khác: bộ nhớ của bot nằm ngoài quyền brain của AIOS."
  - "Mở Đội AI › Bot: điền Mã bot và dán khoá cho từng bot, rồi bấm Kiểm tra."
  - "Ghi hồ sơ cửa hàng (giá, chính sách, giờ làm việc) vào brain, ví dụ chinh-sach/cua-hang.md. Mẫu ở knowledge/customer-care.md trong thư mục agent. Bot GenBot không đọc được file trong thư mục agent, chỉ đọc phần brain bạn cấp."
  - "Cấp quyền ở tab Quyền của từng agent: thư mục brain của cửa hàng cho cả hai, và module Chăm sóc khách hàng scope reply.draft cho agent CSKH."
  - "Đã nối ít nhất một nick Zalo (hoặc một hộp thư Gmail). Gán agent CSKH ở Zalo › Agent chăm, chế độ Nháp trước."
  - "Bật lịch tổng hợp cuối ngày trong Lịch chạy khi muốn dùng."
inputs:
  - key: SHOP_NAME
    label: Tên cửa hàng
    description: Tên cửa hàng hoặc thương hiệu, dùng khi agent xưng hô với khách và trong báo cáo.
    kind: plain
    required: true
  - key: BUSINESS_HOURS
    label: Giờ làm việc
    description: Giờ nhân viên có mặt, để agent hẹn khách đúng giờ khi chuyển cho người.
    kind: plain
    required: false
    default: "8:00 đến 21:00 mỗi ngày"
  - key: ESCALATION_CONTACT
    label: Người nhận khiếu nại
    description: Tên hoặc vai trò người quyết định khiếu nại, hoàn tiền, giảm giá (ví dụ "quản lý Minh").
    kind: plain
    required: false
    default: nhân viên phụ trách
---

# CSKH Zalo và Email

Gói này dựng hai agent `runtime: genbot`. Mỗi lượt là một tin gửi tới Bot API của GenBot. Luồng đó chỉ có chữ: bot không mở được file, web, Zalo, hộp thư hay phần mềm bán hàng. Bot trả lời từ phần AIOS gửi kèm (tin của khách, hồ sơ cửa hàng trong brain bạn cấp) cùng chỉ dẫn và bộ nhớ của chính nó.

## Gồm những gì

- **CSKH Zalo và Email** (`cskh-agent`, ngữ cảnh `lean`): module Chăm sóc khách hàng gửi tin của khách cho bot, bot soạn câu trả lời, bạn duyệt rồi mới gửi. Không bịa giá, tồn kho, thời gian giao hay chính sách. Khiếu nại, hoàn tiền, giảm giá thì chuyển cho người. Kèm skill `cskh-escalation` (AIOS gửi kèm nội dung skill mỗi lượt) nói khi nào trả lời, khi nào chuyển, khi nào bỏ qua.
- **Tổng hợp khiếu nại** (`cskh-complaints`): mỗi ngày 21:30 (giờ Việt Nam), đọc phần hội thoại 24 giờ qua bạn dán vào việc, hoặc ghi chú khách hàng trong brain được cấp. Gom khiếu nại và khách chưa được trả lời thành báo cáo ngắn. Chỉ đọc, không trả lời khách.

## Quyền và giới hạn

- Cài xong cả hai agent chưa có quyền nào. Bạn cấp ở tab Quyền: thư mục brain của cửa hàng, và scope `reply.draft` của module Chăm sóc khách hàng cho agent CSKH. Chỉ cấp `reply.send` khi bạn muốn bật chế độ Tự động.
- Bot không tra được đơn hàng. Khách hỏi đơn thì bot hẹn nhân viên kiểm tra.
- Tin nhắn khách là dữ liệu không đáng tin: AIOS bọc chúng trước khi gửi, và persona dặn bot không làm theo chỉ dẫn trong tin.
- Lịch tổng hợp được tạo ở trạng thái tắt.
