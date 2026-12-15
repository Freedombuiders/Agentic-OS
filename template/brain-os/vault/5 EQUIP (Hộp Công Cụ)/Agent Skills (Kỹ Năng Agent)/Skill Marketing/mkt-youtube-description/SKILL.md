---
name: mkt-youtube-description
description: Viết mô tả YouTube hoàn chỉnh từ video, transcript hoặc bản ghi Fathom, gồm phần mở đầu, lợi ích, một CTA, chapter/timestamp và hashtag. Dùng khi người dùng yêu cầu viết hoặc tối ưu mô tả YouTube, tạo timestamp/chapter từ transcript, hoặc lặp lại định dạng mô tả YouTube của Tony Hoang với CTA nhận bộ skills.
---

# Viết mô tả YouTube có timestamp

## Mục tiêu

Biến transcript dài thành mô tả YouTube sẵn để dán. Bám đúng nội dung video, chia chapter theo lần chuyển chủ đề và dẫn người xem tới đúng một hành động.

## Quy trình

### 1. Thu thập nguồn

- Đọc toàn bộ transcript, tệp đính kèm hoặc trang bản ghi mà người dùng cung cấp.
- Nếu người dùng đưa một URL hoặc yêu cầu thông tin hiện hành, mở nguồn đó để kiểm tra.
- Không bịa nội dung, kết quả, tên công cụ, số liệu hoặc quà tặng không xuất hiện trong nguồn hay brief.
- Sửa lỗi nhận dạng giọng nói khi ngữ cảnh đủ rõ; giữ nguyên khi chưa chắc.

Khi làm trong vault `mkt-automation`, đọc `CLAUDE.md`, `00. Business Context/Hồ Sơ Mô Hình Kinh Doanh.md`, `00. Business Context/Chân Dung Doanh Nghiệp.md` và `00. Business Context/Brand Voice — Giọng Thương Hiệu.md`. Đọc thêm `00. Business Context/Chân Dung CEO — Tony Hoang.md` và `/Users/tonyhoang/Documents/GitHub/Tony Brain/Me.md` khi cần giọng cá nhân.

### 2. Dựng timeline

Chạy công cụ đi kèm khi nguồn là transcript dài hoặc bản ghi Fathom:

```bash
python3 scripts/timeline_candidates.py '<đường-dẫn-hoặc-url-fathom>' --interval 60
```

Dùng `--query` để tìm mốc gần một cụm chủ đề:

```bash
python3 scripts/timeline_candidates.py '<nguồn>' \
  --query 'tạo offer' \
  --query 'OpenRouter' \
  --query 'deploy'
```

- Xem kết quả là danh sách ứng viên, không phải chapter cuối.
- Ưu tiên mốc `exact`. Mốc `estimated` được nội suy theo lượng từ giữa hai timestamp.
- Nếu bản ghi xem được, kiểm tra trực tiếp các mốc nội suy quan trọng trước khi giao.
- Chọn chapter tại điểm đổi chủ đề, bắt đầu demo, chuyển công cụ, tổng kết hoặc hỏi đáp.
- Không chia chapter theo mỗi câu nói hay khoảng thời gian máy móc.
- Đặt tên chapter ngắn, cụ thể và phản ánh đúng phần bắt đầu tại mốc đó.

### 3. Viết mô tả

Dùng cấu trúc mặc định:

1. Hook 1–2 câu: video giúp người xem đạt hoặc hiểu điều gì.
2. Tóm tắt 1 đoạn ngắn.
3. Danh sách 3–6 nội dung chính.
4. Một CTA nổi bật.
5. Khối `TIMESTAMP`.
6. 3–6 hashtag liên quan trực tiếp.

Với thương hiệu Tony Hoang:

- Xưng `tôi`, gọi người xem là `anh/chị`.
- Viết thẳng, dễ hiểu, thực chiến; không hứa quá mức.
- Mặc định CTA khi người dùng chưa thay đổi:
  - Quà tặng: bộ skills dùng trong video.
  - Đường dẫn: `https://tranvanhoang.com/zalo-agents`.
- Giữ đúng một hành động chính: truy cập đường dẫn để vào Zalo và nhận bộ skills.

### 4. Chuẩn hóa chapter

Theo quy tắc YouTube Help đang áp dụng:

- Chapter đầu bắt đầu ở `00:00`.
- Có ít nhất 3 timestamp, theo thứ tự tăng dần.
- Mỗi chapter dài ít nhất 10 giây.
- Dùng `MM:SS` cho video dưới một giờ và `HH:MM:SS` sau mốc một giờ.
- Nếu nội dung thật bắt đầu muộn do chờ phòng họp, vẫn thêm `00:00 Mở đầu và chuẩn bị`, rồi đặt mốc bắt đầu chính xác tiếp theo.

Khi các quy tắc nền tảng có thể đã thay đổi hoặc chapter không hoạt động, kiểm tra lại tài liệu YouTube Help chính thức trước khi kết luận.

### 5. Kiểm tra trước khi giao

- Mô tả phản ánh đúng video, không biến nội dung dự kiến ở buổi sau thành nội dung đã hoàn thành.
- Timestamp nằm trong thời lượng video và tăng dần.
- Chapter không trùng ý, không quá dày và có `00:00`.
- Tên sản phẩm, công cụ, URL và quà tặng viết đúng.
- Chỉ có một CTA.
- Không chèn link bản ghi nguồn vào phần mô tả trừ khi người dùng yêu cầu.

## Định dạng bàn giao

Đưa ra một khối văn bản sẵn để sao chép. Nếu có mốc nội suy chưa kiểm tra trực tiếp, ghi chú ngắn bên ngoài khối rằng timestamp là ước tính từ transcript. Không làm loãng phần mô tả bằng giải thích quy trình nội bộ.