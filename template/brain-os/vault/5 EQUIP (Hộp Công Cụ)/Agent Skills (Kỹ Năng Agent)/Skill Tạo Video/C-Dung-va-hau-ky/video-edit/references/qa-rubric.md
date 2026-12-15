# Phiếu chấm 10 điểm và phiếu brief trước khi giao

Chuyển thể từ phiếu chấm và phiếu giao việc của kho mẫu (tham khảo, đã viết lại theo quy trình Freedom OS). Dùng ở bước **duyệt cuối của đạo diễn** (chặng D8 trong `steps.md`) và trước khi chuyển video cho chủ kênh. Áp cho mọi video: dựng từ footage, video AI (Flow/Veo), reel tin model, KOL.

## Thang điểm

5 tiêu chí, mỗi tiêu chí **0, 1 hoặc 2 điểm**. Tổng 10.

- **0**: thiếu.
- **1**: có nhưng thiếu bằng chứng hoặc chưa dùng được.
- **2**: đủ và kiểm tra được (chỉ ra được dòng, mốc giây hoặc file làm chứng).

**Đạt từ 8/10 mới được giao chủ duyệt.** Dưới 8: sửa đúng tiêu chí bị trừ rồi chấm lại, ghi lại bản trước sửa và bản sau sửa. Một tiêu chí 0 điểm thì không giao dù tổng đủ 8.

| Tiêu chí | Được 2 điểm khi |
|---|---|
| 1. Đúng mẫu và đúng brief | Ghi rõ mẫu hoặc bài học đã dùng (tên bài, mã mẫu nếu có) và lý do hợp mục tiêu, kênh, người xem. Đã viết lại theo brand (Tony Trieu, Genie, Freedom Builders), không chép nguyên văn mẫu ngoài |
| 2. Đúng nguồn và số liệu | Mọi con số, tên model, ngày, giá, tính năng đều có nguồn (lời người nói, `brief`, trang chính thức) hoặc ghi "chưa xác minh". Không có cam kết kiểu "chắc chắn viral" khi không có số đo. Phần suy luận tách khỏi dữ kiện |
| 3. Dựng được và nghe xuôi | Thứ tự cảnh, thời lượng, hành động, âm thanh, chữ đã rõ. Đọc lại lời sau khi cắt vẫn xuôi, hook trong 3 giây đầu, `plan validate` không còn lỗi, độ dài lệch mục tiêu không quá 15% |
| 4. Nhất quán và đúng luật | Kiểm được ít nhất hai chi tiết liên tục (nhân vật, trang phục, sản phẩm, màu, giọng, font) khớp brief. `keepWords` đúng từng ký tự, đúng luật `taste` của kênh, vùng an toàn nền tảng, bản quyền nhạc/ảnh/clip, không dùng mục `enabled: false` |
| 5. Bàn giao | Có file kết quả và phiên bản, tiêu đề + caption + CTA, ai duyệt, lỗi còn lại và ai xử lý, chi phí đã tiêu hoặc sẽ tiêu. Người nhận mở ra là dùng được, không phải hỏi lại |

## Cách chấm

1. Chấm từng tiêu chí, ghi **một dòng bằng chứng** mỗi tiêu chí (mốc giây, tên file, câu trích). Không ghi "ổn" trống không.
2. Tiêu chí 2 điểm mà không chỉ ra được bằng chứng thì hạ xuống 1.
3. Ghi tổng và quyết định: `giao` (≥8, không có 0) hoặc `sửa` (kèm danh sách sửa).
4. Ghi vào phiếu bằng `log direct "QA <tổng>/10: mẫu <a>, nguồn <b>, dựng <c>, nhất quán <d>, bàn giao <e>; quyết định <giao/sửa>"`.

Lỗi nặng tự động trừ về dưới 8 (sửa xong mới chấm lại): cắt giữa câu, sai tên hoặc sai số, tên model bịa, lộ mặt người thật hoặc mặt trẻ em trong video AI khi brief cấm, nhạc hoặc ảnh không rõ bản quyền, chữ che mặt hoặc rơi ngoài vùng an toàn, hứa trong hook mà video không giao.

## Phiếu brief ngắn cho từng video

Điền khi nhận việc, cập nhật khi bàn giao. Giữ ngắn, mỗi ô một dòng. Phần "Đã duyệt" do chủ điền, không tự điền.

```
## Phiếu video: <tên ngắn> · <mã job> · <ngày>

Mục tiêu và hành động mong đợi:
Người xem / nền tảng / ngôn ngữ:
Dữ kiện đã kiểm (nguồn, ngày kiểm):
Thời lượng / tỷ lệ khung hình / công cụ:
Mẫu hoặc bài học đã dùng:
Chi phí dự kiến (credit hoặc tiền) và ai duyệt chi:

Cảnh (giây · người xem thấy · góc máy, chuyển động · âm thanh, lời):
  0-4:
  4-8:

Prompt hoặc plan cuối: (đường dẫn file)
File kết quả / phiên bản:
Tiêu đề · caption · CTA:
Điểm QA: _/10 (mẫu _, nguồn _, dựng _, nhất quán _, bàn giao _)
Lỗi còn lại và người xử lý:
Trạng thái: nháp / chờ duyệt / đã duyệt (chủ) / đã đăng (chủ)
```

Hai ô luôn phải có nội dung trước khi giao: **dữ kiện đã kiểm** và **trạng thái**. Không ghi "đã duyệt" hay "đã đăng" thay chủ.
