# 01 — Nghiệp vụ & phạm vi

## 1. Vì sao viết lại

Hệ thống đang dùng là bản SaaS dùng chung của MySpa (`lenxysmp.myspa.vn`, version 6.29.82), render
phía server, front-end jQuery + Bootstrap + `bower_components`. Nó chạy được nhưng:

- **Không sở hữu dữ liệu.** Mọi thứ nằm trên hạ tầng bên thứ ba, không có API công khai, chỉ xuất
  được file Excel.
- **Không gắn được với AIOS-Lite.** Phòng khám đã có agent sale/marketing trên AIOS; dữ liệu khách
  và lịch hẹn nằm ngoài nên agent không dùng được.
- **Thừa chức năng, thiếu chiều sâu ngách.** Có Lucky Wheel, vòng quay, locker… nhưng không có
  phác đồ SMP, không theo dõi được tiến triển theo vùng da đầu, không có ảnh trước/sau theo buổi.
- **Chất lượng dữ liệu đang hỏng thật:** 27/27 dịch vụ để thời lượng 0 phút nên không xếp lịch tự
  động được; 13 mã tồn kho âm, tổng âm 57 đơn vị, vì xuất dùng mà không có phiếu nhập; 70% tiền thu rơi vào phương thức
  “Phương thức khác” nên không truy vết được dòng tiền.

## 2. Mục tiêu phiên bản 1

| Mục tiêu | Đo bằng |
|---|---|
| Thay thế hoàn toàn hệ thống cũ trong vận hành hằng ngày | Lễ tân không mở `myspa.vn` trong 2 tuần liên tiếp |
| Không mất dữ liệu khi chuyển | Đối soát khớp 100% số dư công nợ và số buổi còn lại của 19 thẻ |
| Trừ buổi không sai | 0 khiếu nại về số buổi trong 1 tháng đầu |
| Dòng tiền truy vết được | Tỉ lệ giao dịch gắn phương thức thanh toán cụ thể ≥ 95% |
| Agent AIOS dùng được dữ liệu spa | Agent chăm sóc đọc được danh sách khách chưa quay lại > 90 ngày |

**Ngoài phạm vi v1:** thương mại điện tử/đặt lịch public, Lucky Wheel, điểm thưởng, quản lý tài sản,
chấm công bằng vân tay, hóa đơn điện tử ký số, đa chi nhánh thật (chuẩn bị schema nhưng chỉ chạy 1 chi nhánh).

## 3. Vai trò người dùng

| Vai trò | Ai | Việc chính trong ngày |
|---|---|---|
| Quản trị | Chủ phòng khám | Xem doanh thu, công nợ, duyệt hoàn tiền, cấu hình giá và hoa hồng |
| Quản lý | Quản lý cơ sở | Xếp lịch, xử lý công nợ, cân kho, xem báo cáo |
| Lễ tân / Tư vấn viên | Tiếp đón | Tạo hồ sơ khách, đặt lịch, lên đơn, thu tiền, tư vấn gói |
| KTV | Kỹ thuật viên | Nhận lịch, check-in khách, trừ buổi, ghi nhận tình trạng + ảnh trước/sau |
| Kế toán | Kế toán | Phiếu thu/chi, đối soát ngân hàng, báo cáo công nợ, hoa hồng |
| Marketing | Marketing | Nguồn khách, chiến dịch ZNS/SMS, khách chưa quay lại |

Hiện tại cả phòng khám đang dùng chung 2 tài khoản. V1 phải tách tối thiểu 4 tài khoản: chủ, quản lý,
lễ tân, KTV.

## 4. Module & user story

### 4.1 Khách hàng

- Là **lễ tân**, tôi tạo hồ sơ khách chỉ với tên + số điện thoại để không giữ chân khách ở quầy.
- Là **lễ tân**, khi nhập số điện thoại đã tồn tại, hệ thống cảnh báo trùng và mở hồ sơ cũ.
- Là **KTV**, tôi xem được hồ sơ y tế (tiền sử bệnh, dị ứng, nhu cầu) trước khi làm.
- Là **chủ**, tôi lọc được khách còn công nợ, khách chưa quay lại > 90 ngày, khách đang có thẻ còn buổi.
- Là **chủ**, tôi mở hồ sơ 360 thấy toàn bộ hành trình: đơn, buổi đã dùng, thẻ, lịch hẹn, công nợ, ảnh, ghi chú.

**Nghiệm thu:** tạo hồ sơ ≤ 15 giây; trùng số điện thoại bị chặn; hồ sơ 360 tải ≤ 1 giây với khách có 12 lượt đến.

### 4.2 Lịch hẹn

- Là **lễ tân**, tôi xem lịch theo ngày, cột là KTV, kéo thả để đổi giờ hoặc đổi người.
- Là **lễ tân**, tôi thấy ngay lịch khách tự đặt online chưa ai nhận.
- Là **hệ thống**, tôi gửi SMS/ZNS nhắc trước giờ hẹn theo cấu hình.
- Là **KTV**, trên điện thoại tôi thấy lịch của riêng mình và bấm “khách đã đến”.

**Nghiệm thu:** không cho đặt 2 lịch trùng giờ cùng một KTV; lịch “Đặt online” hiện trong ≤ 10 giây.

### 4.3 Bán hàng (POS)

- Là **lễ tân**, tôi lên đơn gồm dịch vụ, sản phẩm, thẻ liệu trình trong cùng một giỏ.
- Là **lễ tân**, tôi chia tiền trên nhiều phương thức thanh toán trong một đơn.
- Là **lễ tân**, tôi ghi nợ phần còn thiếu và hệ thống tự tạo khoản phải thu.
- Là **kế toán**, mỗi lần thu tiền sinh một phiếu thu có mã riêng.

**Nghiệm thu:** tổng tiền đơn = Σ thành tiền dòng − giảm giá + phụ thu + VAT, sai số 0đ; đơn ghi nợ luôn có bản ghi công nợ đối ứng.

### 4.4 Thẻ liệu trình

- Là **lễ tân**, bán một combo liệu trình thì hệ thống tự phát hành thẻ cho khách với đủ số buổi từng dịch vụ.
- Là **KTV**, tôi trừ đúng 1 buổi của đúng dịch vụ trong đúng thẻ, hệ thống sinh đơn trừ buổi giá trị 0đ.
- Là **chủ**, tôi thấy thẻ nào còn buổi mà khách lâu chưa quay lại (tiền đã thu, dịch vụ chưa trả).

**Nghiệm thu:** không trừ được quá số buổi; thẻ “Unlimited” không giới hạn nhưng vẫn ghi nhận từng buổi.

### 4.5 Dịch vụ, sản phẩm, kho

- Là **chủ**, tôi đặt giá, thời lượng, và hoa hồng theo từng vai trò cho mỗi dịch vụ.
- Là **chủ**, tôi khai định mức vật tư tiêu hao cho mỗi dịch vụ để kho tự trừ khi làm dịch vụ.
- Là **kho**, mọi thay đổi tồn kho đều qua phiếu nhập/xuất, không sửa tay số tồn.

**Nghiệm thu:** tồn kho không âm nếu có phiếu nhập; mọi biến động tồn đều truy được về một phiếu hoặc một đơn.

### 4.6 Đội ngũ, hoa hồng, phân quyền

- Là **chủ**, tôi cấu hình hoa hồng theo vai trò (Kế toán, KTV, Marketing, Tư vấn viên) theo tiền tour hoặc % doanh thu.
- Là **chủ**, tôi bật/tắt từng quyền cho từng nhóm, kể cả quyền nhạy cảm như hoàn tiền hay sửa commission đơn đã thanh toán.
- Là **nhân viên**, tôi chỉ thấy dữ liệu trong phạm vi quyền của mình.

### 4.7 Báo cáo & thu chi

- Là **chủ**, tôi xem doanh thu theo kỳ, tách thực thu / ghi nợ / theo phương thức thanh toán.
- Là **kế toán**, tôi lập phiếu thu/chi ngoài bán hàng (lương, mặt bằng, vật tư) để số “lợi nhuận” có nghĩa.

## 5. Khác biệt so với hệ thống cũ (phần làm sâu cho ngách SMP)

| Mới | Lý do |
|---|---|
| Phác đồ theo vùng da đầu (nửa đầu / nguyên đầu / theo vùng) gắn vào thẻ liệu trình | Toàn bộ gói hiện tại đã phân theo vùng nhưng hệ thống cũ chỉ coi là tên gói |
| Ảnh trước/sau bắt buộc theo từng buổi, so sánh theo mốc thời gian | Hệ thống cũ có tab Hình ảnh nhưng không gắn vào buổi |
| Cảnh báo “tiền đã thu nhưng chưa trả dịch vụ” | 4 thẻ đang còn buổi, trong đó 2 thẻ chưa dùng buổi nào |
| Thời lượng dịch vụ bắt buộc khi tạo | 27/27 dịch vụ hiện để 0 phút |
| Phương thức thanh toán bắt buộc chọn cụ thể, hạn chế “Phương thức khác” | 178.830.000đ trong 2026 rơi vào nhóm này |
| Agent AIOS đọc được dữ liệu spa | Tận dụng sale/marketing agent đã có |
