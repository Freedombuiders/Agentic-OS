# Vòng duyệt

Tạo xong **không giao ngay**. Xem từng bản — phóng to các vùng chữ dày (crop 2×) vì lỗi hay nằm ở nhãn nhỏ.

Trước khi chấm, đối chiếu **tiêu đề nguyên văn, các số bước, tỷ lệ khung thực tế và từng mục trong bảng kiểm kê**. Thiếu hẳn tiêu đề là lỗi nghiêm trọng, dù nội dung card vẫn đầy đủ. Với ảnh có tiêu đề thiếu nhưng phần còn lại tốt, dùng `imagegen` sửa cục bộ trước khi tạo lại toàn bộ; trường hợp giai đoạn 4 (2026-09-24) đã sửa được như vậy.

**Kiểm tra kênh trong suốt:** `image_gen` hay trả ảnh RGBA với alpha giả — xem bằng Read thì bình thường, nhưng đặt trên nền sáng (Obsidian sáng, web) thì chữ bạc trắng. `generate.py` đã tự bỏ alpha; nếu ảnh đến từ đường khác thì chạy `Image.open(p).convert('RGB').save(p)` trước khi giao.

## 7 tiêu chí (0–10)

| Tiêu chí | Cách chấm | Trượt khi |
|---|---|---|
| **Đầy đủ** | So với bảng kiểm kê bước 1: mục có mặt ÷ tổng mục | < 95% |
| **Workflow được vẽ** | Mọi chuỗi / quy trình / vòng lặp là sơ đồ | còn chuỗi viết thành câu |
| **Tương phản & dễ đọc** | Card tối đặc, không sương sau chữ, đọc được ở cỡ điện thoại, phân cấp rõ | chữ chìm, card mờ, chữ quá nhỏ |
| **Đẹp & sống động** | Ngang hoặc hơn mẫu về độ cuốn hút; hero mang cấu trúc framework | u ám, phẳng, hero chỉ để trang trí |
| **Dấu ấn Tony** | Đủ 6 yếu tố ở signature-kit | thiếu quỹ đạo / đèn hiệu R / Kiến trúc sư đang làm |
| **Logo** | Góc trên: đúng tỷ lệ và cách xếp của logo thật trong `assets/`, R góc cạnh, chi tiết "OC" nối thành ∞, trắng, không méo. Dấu R trên áo/mũ hoà theo nếp vải | wordmark bị gõ lại sai / mất ∞ / bị tô màu → tối đa 5 |
| **Chữ** | Tiêu đề và số bước đúng, không chữ bịa, không lỗi đổi nghĩa | lỗi ở tiêu đề / số / đổi nghĩa (lỗi dấu nhỏ bỏ qua) |

**Đạt** = mọi tiêu chí ≥ 8 và tổng **5 tiêu chí trung tính** (đầy đủ · workflow · tương phản · đẹp · chữ) ≥ điểm mẫu chấm cùng thang. Dấu ấn và Logo không so với mẫu.

## Lỗi hay gặp → cách sửa

| Lỗi | Sửa |
|---|---|
| Logo vẽ sai (mất ∞, chữ thường, bị tô màu) | edit riêng góc logo; vẫn sai → `scripts/paste_logo.py` |
| Logo/icon của sản phẩm hoặc công ty khác sai hay bị lai với logo nguồn | so với file nhận diện của **đúng** thương hiệu, sửa bằng ảnh gốc; nếu không có ảnh chuẩn thì dùng tên chữ và ghi rõ giới hạn |
| Thiếu tiêu đề lớn | edit trên bản tốt, dành 14–17% vùng trên và giữ nguyên card; nếu không giữ được card thì tạo lại |
| Số giai đoạn thành chữ ("GIAI ĐOẠN B") | edit; lần sau thêm "phase numbers are DIGITS" |
| Chữ bịa trên sách, màn hình, tường | prompt cho đạo cụ thành bề mặt trừu tượng không có chữ đọc được; edit xoá nếu còn |
| Số hoặc dòng ghi công lặp | edit; lần sau "each number appears once" |
| Sương / ánh sáng phủ card, chữ chìm | tạo lại, nhấn mạnh khối CONTRAST FIRST |
| Thiếu nội dung | tạo lại khổ lớn hơn (2:3) + bố cục F, mỗi card có sơ đồ |
| Mũi tên vòng sai hướng | edit, ghi rõ "arrow points from X to Y" |
| Footer to | nhắc "ONE thin line, max 4% height" |
| Edit không sửa được dấu ở tiêu đề (vd "ỖN" → "ỔN") | edit thêm 1 lần ghi rõ từng chữ cái có dấu; vẫn sai → **tạo lại** bản đó (tiêu đề là chỗ không được sai), hoặc chọn bản còn lại nếu đạt |

## Báo cáo cho người dùng
Bảng điểm từng bản (kèm mẫu nếu có) · bản khuyên dùng và vì sao · lỗi còn lại · đường dẫn · đã `open` những ảnh nào.
