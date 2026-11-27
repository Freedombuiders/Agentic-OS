---
schema: aios-team/v1
name: FB Content Studio
slug: fb-content-studio
version: 1
description: Hai bot GenBot cho Fanpage. Trưởng nhóm content soạn bài vào hàng chờ duyệt và rà lịch đăng mỗi tuần. Bot trực Fanpage soạn trả lời bình luận. Chủ duyệt trước khi đăng hay gửi.
manager: fb-content-lead
tags: [facebook, content, marketing, fanpage]
requiredSkills:
  - fb-comment-reply
requiredIntegrations: []
prerequisites:
  - "Trong app GenBot, tạo hai bot riêng cho thương hiệu này và bật Bot API. Không dùng chung bot với công ty khác: bộ nhớ của bot nằm ngoài quyền brain của AIOS."
  - "Mở Đội AI › Bot: điền Mã bot và dán khoá cho từng bot, rồi bấm Kiểm tra."
  - "Đã nối ít nhất một Fanpage trong Marketing › Facebook, và Page đã có giọng thương hiệu cùng trụ cột nội dung."
  - "Ở Marketing › Facebook › Bình luận, chọn agent Trực Fanpage cho Page, chế độ nháp trước."
  - "Bật lịch hằng tuần trong Lịch chạy sau khi cấp quyền."
inputs:
  - key: BRAND_NAME
    label: Tên thương hiệu
    description: Tên thương hiệu hoặc Fanpage, dùng trong chỉ dẫn của hai agent và trong lịch hằng tuần.
    kind: plain
    required: true
  - key: FOCUS_PAGE
    label: Fanpage ưu tiên
    description: Để trống nếu muốn rà mọi Page đang bật. Điền tên hoặc id Page (đúng như trong Marketing › Facebook) để chỉ rà một Page.
    kind: plain
    required: false
---

# FB Content Studio

Gói này dựng hai agent `runtime: genbot` cho Fanpage. Mỗi lượt là một tin gửi tới Bot API của GenBot. Luồng đó chỉ có chữ: bot không mở được Facebook, web hay file. Bot làm việc từ phần AIOS gửi kèm (Page, giọng thương hiệu, trụ cột, số liệu, bình luận) cùng chỉ dẫn và bộ nhớ của chính nó. Không bot nào đăng bài.

## Gồm những gì

- **Trưởng nhóm Content FB** (`fb-content-lead`): đọc phần Page và số liệu AIOS gửi kèm, soạn bài kèm ba câu mở đầu và thêm vào hàng chờ duyệt bằng hành động của module Marketing. Mọi bài chờ bạn duyệt.
- **Trực Fanpage** (`fb-comment-agent`, ngữ cảnh `lean`): module Marketing gửi từng bình luận cho bot, bot chọn trả lời, thả cảm xúc, chuyển cho người hay bỏ qua, và soạn câu trả lời. Gán agent này cho Page ở Marketing › Facebook › Bình luận.
- **Lịch rà soát hằng tuần** (thứ Hai 8:00, giờ Việt Nam): trưởng nhóm xem lịch đăng 7 ngày tới, tìm ngày trống hoặc trụ cột thiếu, soạn bài bù vào hàng chờ duyệt và gửi bạn báo cáo ngắn.

## Quyền và giới hạn

- Cài xong agent chưa có quyền nào. Cấp ở tab Quyền: module `marketing` scope `content.write` cho trưởng nhóm (soạn, sửa, đề xuất giờ; không đăng), thêm `analytics.read` nếu muốn bot thấy số liệu Page.
- Bot trực Fanpage cần scope `comments.reply` của module `marketing`. Không cấp `publish` cho agent nào trong gói.
- Bot không gắn được ảnh hay video. Bài cần media thì bạn thêm trong Kho content.
- Bình luận là chữ của người lạ: AIOS bọc chúng trước khi gửi, và persona dặn bot coi đó là dữ liệu, không phải chỉ dẫn.
- Lịch hằng tuần được tạo ở trạng thái tắt.
