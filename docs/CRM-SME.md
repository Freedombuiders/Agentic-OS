# CRM cho doanh nghiệp dịch vụ

Đánh giá ngày 15/12/2026 trên nhánh `bluewind/main`, sau khi nối CRM với hội thoại Pancake.

**Có thể dùng thử để tiếp nhận khách, theo sát cơ hội và bàn giao khi ký hợp đồng.** Với văn phòng luật, nên tiếp tục lưu hồ sơ vụ việc và hạn quan trọng trong hệ thống đang dùng. Cần xử lý quyền truy cập và hai lỗi công nợ bên dưới trước khi dùng chung cho cả văn phòng hoặc lấy báo cáo làm căn cứ đối soát.

## Chạy một quy trình từ đầu đến cuối

| Việc cần làm | Mức đáp ứng | Cách dùng hoặc phần còn thiếu |
|---|---|---|
| Tiếp nhận khách từ fanpage | Dùng được | Từ hội thoại Pancake, tìm hoặc tạo khách. Khách chưa có SĐT vẫn tạo được. Nhân viên chọn hồ sơ khi có nhiều người trùng số. |
| Quản lý khách cá nhân và doanh nghiệp | Dùng được | Công ty có nhiều đầu mối. Có nguồn, nhãn, vòng đời, trường riêng, tìm bỏ dấu, gộp trùng, nhập và xuất CSV. |
| Theo dõi nhu cầu và chốt dịch vụ | Dùng được | Tạo từng cơ hội theo nhu cầu, gán người phụ trách, đặt giá trị và ngày dự kiến chốt. Đổi được giai đoạn, lưu lý do mất khách, có thể tạo hợp đồng khi thắng. |
| Hẹn tư vấn và gọi lại | Một phần | Có việc theo ngày giờ, người phụ trách và nhóm quá hạn. Chưa thấy lịch hẹn có kiểm tra trùng lịch, nhắc chủ động nhiều mốc hay báo người quản lý khi trễ trong CRM. |
| Báo phí và hợp đồng | Một phần | Có giai đoạn đã báo giá, thông tin hợp đồng, trạng thái, giảm giá và lịch thu. Chưa thấy quy trình lập, gửi và quản lý phiên bản báo giá trong CRM. |
| Thu tiền nhiều đợt | Cần sửa | Ghi nhận đủ từng đợt được. Có thể mất đối soát khi sửa hợp đồng và bỏ sót số còn thiếu của đợt đã thu một phần. |
| Thực hiện dịch vụ | Còn thiếu | Có thể ghi chú và tạo việc theo khách hoặc cơ hội. Cần hồ sơ dịch vụ riêng có trạng thái, bên liên quan, nhóm thực hiện, mốc hạn, tài liệu và kết quả bàn giao. |
| Chăm sóc lại, gia hạn | Một phần | Có thể tạo việc thủ công. Chưa thấy tự tạo việc theo ngày hết hợp đồng, lịch định kỳ hoặc thời gian khách im lặng trong CRM. |
| Báo cáo | Một phần | Có giá trị cơ hội, tỷ lệ thắng, số tiền đã thu và việc đến hạn. Có thể lọc khách đã nối Pancake. Chưa có báo cáo từ từng quảng cáo tới hợp đồng và số thực thu. |

**Ví dụ cho văn phòng luật.** Công ty A nhắn qua hai fanpage về việc soạn hợp đồng và xử lý tranh chấp. Nếu cùng một đầu mối, liên kết hai hội thoại vào cùng người đó. Nếu hai người khác nhau, tạo hai liên hệ cùng công ty. Mở hai cơ hội, mỗi cơ hội có người phụ trách, mức phí và việc tiếp theo riêng. Sau khi ký, mỗi vụ việc cần một hồ sơ độc lập để quản lý tài liệu, các bên, kiểm tra xung đột lợi ích và hạn xử lý. Đặt toàn bộ thông tin này vào trường riêng của khách sẽ trộn lẫn hai việc.

## Liên kết CRM với Pancake

1. Kết nối page và chờ hội thoại xuất hiện trong **Chăm sóc** theo [hướng dẫn Pancake](PANCAKE.md). Có thể dùng page chỉ đọc.
2. Mở hội thoại, bấm **CRM**. Kiểm tra khách cùng số hoặc tìm theo tên, SĐT. Chọn đúng người rồi bấm **Liên kết**. Nếu cần tạo mới, kiểm tra tên và số gợi ý trước khi bấm **Tạo và liên kết**. Số điện thoại có thể để trống. Khi trùng số, cần xác nhận tạo hồ sơ riêng.
3. Với hội thoại đã nối, nút **CRM** mở hồ sơ. Cột thông tin trên máy tính hiển thị vòng đời, người phụ trách CRM và hạn việc gần nhất nếu có.
4. Đi từ chiều ngược lại bằng **Khách hàng → hồ sơ khách → Liên kết Pancake**. Tìm theo tên, trang hoặc SĐT. Xoá từ khoá để xem tối đa 20 hội thoại chưa gắn gần nhất. Chọn hội thoại và xác nhận. Từ hồ sơ có thể mở lại đúng hội thoại hoặc gỡ liên kết mà vẫn giữ khách và tin nhắn.
5. Nút **Pancake** trong danh sách khách lọc theo liên kết đang có. Bộ lọc **Nguồn khách → Pancake** lọc theo nguồn khách, kể cả sau khi gỡ liên kết. Khách cũ giữ nguồn ban đầu khi gắn thêm hội thoại.

### Dữ liệu và giới hạn

- Mỗi liên kết dùng kênh `pancake`, tài khoản `pk:<page_id>` và mã hội thoại ngoài. Một hội thoại chỉ nối với một khách, mỗi khách có thể nối nhiều hội thoại. Gộp khách sẽ chuyển các liên kết sang hồ sơ giữ lại. Nếu khách bị xoá mềm, mở hồ sơ đã xoá để khôi phục hoặc gỡ liên kết trước khi nối sang người khác.
- CRM hiển thị trang, nền tảng, tên, SĐT, thời điểm tin gần nhất, thẻ hội thoại, người phụ trách Pancake và mã quảng cáo hoặc bài viết khi có. Dữ liệu lấy từ lần đồng bộ Chăm sóc gần nhất khi mở hồ sơ. Nếu Pancake chỉ cho biết có số mà không cung cấp số, CRM để trống.
- Nếu SĐT xuất hiện sau khi nối và hồ sơ đang trống, bấm **Điền số này**, kiểm tra rồi **Lưu**. Người phụ trách và nhãn CRM độc lập với phân công và thẻ hội thoại. Các thao tác liên kết chỉ ghi dữ liệu cục bộ. Việc mở hội thoại vẫn theo quy tắc đánh dấu đã đọc của Chăm sóc.
- Không tự chuyển mọi tin nhắn thành khách mới, không sao chép nội dung chat hay ghi chú riêng của Chăm sóc vào CRM. Dòng thời gian ghi thao tác nối và gỡ. Lần tương tác gần nhất có tính tin nhắn mới. Nếu gỡ page, hồ sơ CRM vẫn còn và liên kết mất nguồn được báo rõ.
- Phạm vi là hội thoại INBOX đã đồng bộ theo [cơ chế Chăm sóc](PANCAKE.md). Chưa nhập toàn bộ danh bạ, bình luận, đơn Pancake POS hay đẩy chỉnh sửa hồ sơ CRM về Pancake.

## Ưu tiên trước khi triển khai rộng

### 1. Giữ nguyên mã đợt thu khi lưu hợp đồng

**Đã tái hiện trên SQLite trong bộ nhớ.** Tạo hợp đồng 10 triệu, ghi đã thu 4 triệu, ghép một dòng sao kê thu 4 triệu và tạo một nháp nhắc nợ. Chỉ đổi ghi chú rồi lưu với danh sách đợt như giao diện gửi. Mã đợt thay đổi, liên kết sao kê thành rỗng, nháp nhắc nợ bị xoá và doanh thu tháng ở Kế toán tăng từ 4 lên 8 triệu.

[Giao diện hợp đồng](../apps/web/src/features/crm/screens/contracts/contract-sheet.tsx) gửi lại danh sách đợt. Hàm `writePayments` trong [CRM](../apps/server/src/crm/repo.ts) xoá rồi tạo mới. [Khoá ngoại kế toán](../apps/server/src/migrations/032_ke_toan.sql) xoá liên kết và nháp. [Báo cáo doanh thu](../apps/server/src/ke-toan/finance.ts) cộng cả giao dịch vừa mất liên kết.

Cần cập nhật theo ID thuộc đúng hợp đồng, giữ nguyên những đợt không đổi, chặn xoá nhầm đợt đã đối soát. Kiểm thử lưu lại hai lần vẫn giữ mã đợt, nháp và doanh thu 4 triệu.

### 2. Tính nợ theo số còn thiếu của từng đợt

**Đã tái hiện bằng API.** Đợt 10 triệu đã quá hạn, thu 4 triệu. Tổng còn lại trên hợp đồng và Kế toán đều là 6 triệu, nhưng bộ đếm quá hạn CRM trả 0. [Danh sách công nợ](../apps/web/src/features/crm/screens/contracts/debts.tsx) loại mọi đợt có ngày thu. Nút thu trên giao diện hiện ghi nhận đủ đợt.

Cần dùng cùng cách tính số dư với [Kế toán](../apps/server/src/ke-toan/receivables.ts), cho phép ghi nhiều lần thu và lưu lịch sử từng lần. Sau lần thu đầu phải còn một đợt trễ 6 triệu, sau khi nhận đủ mới hết trễ.

### 3. Tách quyền theo người thực hiện và hồ sơ

[Chính sách](../apps/server/src/auth/policy.ts) chỉ giới hạn quyền ghi cài đặt CRM cho quản trị. [Các API CRM](../apps/server/src/crm/routes.ts) chưa giới hạn theo người phụ trách. Thành viên có thể xem và xuất dữ liệu, ghi nhận hoặc huỷ thu. Trường người phụ trách hiện là tên. Dòng thời gian có thể bị chỉnh sửa và xoá.

Cần phân quyền thực sự ở máy chủ cho danh sách, tìm kiếm, chi tiết, xuất dữ liệu, nội dung chat và giao dịch. Gắn quyền vào tài khoản thay vì tên. Tách quyền thu tiền và quyền xuất hàng loạt. Lưu nhật ký thay đổi có người thực hiện. Thử với hai nhóm độc lập để xác nhận một nhóm không thấy hồ sơ và hội thoại của nhóm kia qua bất kỳ màn hình nào.

### 4. Làm rõ hạn việc và quy trình sau ký

[Máy chủ](../apps/server/src/crm/repo.ts) xét đến phút trong khi [màn Việc cần làm](../apps/web/src/features/crm/screens/tasks/index.tsx) phân nhóm theo ngày. Việc lúc 9 giờ, đến 14 giờ cùng ngày có thể được tính trễ ở Tổng quan nhưng vẫn nằm trong nhóm Hôm nay. Cần dùng chung cách tính và bổ sung nhắc trước hạn, giao người dự phòng, cảnh báo quá hạn.

Tiếp theo, ưu tiên hồ sơ dịch vụ dùng chung cho luật, tư vấn và kế toán. Cho phép tạo hồ sơ từ hợp đồng đã ký, gắn nhiều bên theo vai trò, danh sách giấy tờ còn thiếu, mốc xử lý và người chịu trách nhiệm. Sau đó thêm mẫu quy trình từng ngành và nhắc gia hạn.

## Kiểm tra lại phần liên kết

```sh
npm run build -w @aios/shared
npm run typecheck
npm run test -w @aios/server -- src/crm src/pancake src/care src/ke-toan src/auth src/commerce src/zalo-oa
```

Các ca [CRM ↔ Pancake](../apps/server/src/crm/pancake.test.ts) chạy trên SQLite trong bộ nhớ. [Kiểm thử đồng bộ](../apps/server/src/pancake/pancake.test.ts) dùng Pancake giả lập, bao gồm trường hợp chỉ nhận được SĐT trong lần quét tiếp theo. Không cần token page thật.
