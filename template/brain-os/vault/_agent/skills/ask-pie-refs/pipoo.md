<!-- File của plugin (ask-pie) — sửa tay sẽ bị ghi đè khi cập nhật. Muốn ghi chú thêm: _agent/skills/ask-pie/cam-bay.md -->
# PIPOO — khung tư duy của Pie Agent (bản tóm gọn)

Bản đầy đủ (nếu vault còn): note `khung-tu-duy-pipoo` và `so-sanh-pipoo-code-para-zettelkasten` trong bộ Nhập môn — tìm bằng `$$SEARCH: pipoo$$`.

## Năm chữ

**Problem → Input → Process → Output → Outcome**, là một vòng lặp: Outcome quay về định nghĩa lại Problem của vòng sau.

| Chữ | Câu hỏi | Ai giữ |
|---|---|---|
| Problem | Đang giải bài toán gì, vì sao đáng giải? | Người |
| Input | Đưa vào dữ liệu, bối cảnh, nguồn nào? | Người |
| Process | Biến đầu vào thành đầu ra thế nào? | Chia đôi: AI xử lý, người phán xét |
| Output | Tạo ra cái gì cụ thể? | AI |
| Outcome | Có thay đổi đáng giá thật không? | Người đánh giá |

## Ý lõi

- **Output ≠ Outcome.** Output là thứ tạo ra (note, bài, code); Outcome là hành vi/giá trị thay đổi nhờ nó. Đếm note, đếm prompt là vanity metric.
- **Hai lỗi PIPOO chống lại:** nhảy vào công cụ trước khi hiểu vấn đề; đo output thay vì outcome. AI làm output rẻ đi nên cả hai lỗi càng nặng.
- **Single-loop vs double-loop:** sửa cách làm để đạt mục tiêu cũ, hay hỏi lại "mục tiêu này còn đúng không". Outcome quay về Problem (không chỉ về Input) là double-loop.
- **Vault là nguồn hỏi trước:** trả lời dựa trên note đã ingest và nguồn gốc đã lưu; LLM là lớp suy luận, không phải nguồn sự thật.
- **Agent bảo trì, người đào sâu:** agent ingest, chuẩn hoá, route, nối link; người chọn vấn đề, đọc, hỏi sâu, đánh giá outcome.

## Luồng vận hành

1. Đặt Problem + outcome mong muốn. 2. Thu nạp nguồn. 3. Agent ingest thành note có cấu trúc. 4. Giữ nguyên nguồn gốc. 5. Tạo output. 6. Đào sâu, áp dụng. 7. Đo outcome, đóng vòng. 8. Review, lưu trữ.

Bộ khởi đầu dùng cấu trúc folder theo tầng (capture → input → process → output, cộng resource, problem hub, archives, track). Vault của từng người có thể khác — folder thật xem `_agent/routing-rules.md`.

## Giao việc cho AI theo PIPOO — 3 câu bỏ túi

1. Trước khi nhờ: outcome thật là **hành vi nào** của ai thay đổi?
2. Khi nhờ: đã đưa đủ Input và yêu cầu trình bày Process chưa?
3. Sau khi có kết quả: output này có dịch chuyển outcome không?

Ví dụ: không nhờ "viết bài giới thiệu sofa", mà "khách xem trang nhưng không nhắn — cần bài làm họ tin chất lượng may đo để hỏi giá" + ảnh đường may, phản hồi khách, giá; sau 1 tuần đo số tin nhắn hỏi giá.
