# 07 — Di trú dữ liệu từ hệ thống cũ

> **Ghi chú (12/2026):** dữ liệu MySpa đã chép xong và nằm ở Postgres. Công cụ `npm run spa:migrate` (mã ở
> `apps/server/src/modules/spa/migration/`) đã gỡ cùng SQLite; cần lại thì lấy từ lịch sử git (commit 5da8adf trở về trước).

Mục tiêu: đưa toàn bộ dữ liệu đang nằm trên `lenxysmp.myspa.vn` sang Lenxy SMP 2.0 mà **không lệch
một đồng công nợ và không lệch một buổi liệu trình**.

Hệ thống cũ không có API. Nó render phía server và chỉ cho lấy dữ liệu ra bằng nút “Xuất danh sách”.
Vì vậy việc này làm theo ba đường, ưu tiên từ trên xuống.

## 1. Ba đường lấy dữ liệu

### Đường 1 — Xuất Excel có sẵn (dùng trước tiên)

Đăng nhập bằng tài khoản chủ rồi bấm từng nút xuất. Các bản xuất có thật trong hệ thống:

| Màn | Nút | Ra cái gì |
|---|---|---|
| Khách hàng | Xuất danh sách | 29 hồ sơ, thông tin cơ bản + tổng chi tiêu |
| Đơn hàng | Xuất danh sách đơn hàng | 104 đơn, tổng tiền, thanh toán, công nợ |
| Báo cáo doanh thu | Xuất doanh thu đơn hàng | doanh thu theo kỳ để đối soát |
| Thẻ liệu trình | Xuất thẻ liệu trình | 19 thẻ, số buổi, giá trị, đơn gốc |
| Combo liệu trình | Xuất danh sách combo liệu trình | 44 gói |
| Dịch vụ | Xuất danh sách · Xuất vật tư tiêu hao | 27 dịch vụ + định mức nếu có |
| Sản phẩm | Xuất danh sách | 23 sản phẩm |
| Kho | Xuất · Xuất cân tồn kho · Lịch sử nhập/xuất | tồn kho và biến động |
| Lịch hẹn | Xuất danh sách lịch hẹn | 24 lịch |
| Nhân viên | Xuất danh sách · Xuất commission | 2 nhân viên + hoa hồng |
| Thu chi | Xuất | phiếu thu/chi theo kỳ |
| Công nợ | Xuất công nợ đơn hàng · Xuất công nợ khách hàng | số dư nợ |
| Thẻ trả trước | Xuất thẻ trả trước · Xuất ví tiền khách hàng | hiện đang rỗng |

Lưu mọi file vào `data/migration/raw/<ngày>/` và **không sửa tay file gốc**. Mọi chỉnh sửa làm trong
bước chuẩn hoá, có mã nguồn, để chạy lại được.

### Đường 2 — Đọc có kiểm soát các trang danh sách

Bản xuất Excel **không có** mấy thứ quan trọng sau:

| Thiếu | Nằm ở đâu | Số trang phải đọc |
|---|---|---|
| Lịch sử từng buổi liệu trình (ngày, đơn, KTV, buổi thứ mấy) | ghi chú đơn hàng + chi tiết đơn | 104 |
| Dòng chi tiết của đơn (dịch vụ/sản phẩm, đơn giá, KTV từng dòng) | chi tiết đơn | 104 |
| Lịch sử thanh toán từng phiếu (mã `#0000144`, PTTT, thời gian) | chi tiết đơn | 104 |
| Hồ sơ y tế (tiền sử, dị ứng, nhu cầu, triệu chứng) | hồ sơ khách, tab Thông tin | 29 |
| Ghi chú và ảnh trước/sau | hồ sơ khách, tab Ghi chú / Hình ảnh | 29 |
| Chi tiết dịch vụ trong từng thẻ liệu trình | chi tiết thẻ | 19 |
| Ma trận quyền từng nhóm | màn cấp quyền | 9 |

Tổng chưa tới 300 trang, chạy một lần là xong.

Cách làm, bằng tài khoản chủ, **chỉ đọc**:

- Dùng phiên đăng nhập của chính chủ phòng khám; chỉ gửi `GET`, không submit form nào.
- Giãn 1 giây một request, chạy ngoài giờ làm việc.
- Lưu nguyên HTML vào `data/migration/raw/html/`, parse offline. Lỗi parse thì sửa code rồi chạy lại
  trên HTML đã lưu, không request lại.

Cấu trúc URL đã xác định được:

```
/ManageUser/member_list                     danh sách khách
/ManageUser/view_member?member_id=<b64>     hồ sơ khách   (b64 = base64 của id số, 35 -> "MzU")
/ManageOrder/order_list                     danh sách đơn
/ManageOrder/add_order?order_id=<b64>       chi tiết đơn  (124 -> "MTI0")
/ManageMBS/service_card                     thẻ liệu trình
/ManageMBS/service_card_value               combo liệu trình
/ManageMBS/prepay_card, prepay_card_value   thẻ trả trước
/ManageAppointment/list                     lịch hẹn
/ManageServices/service_list                dịch vụ
/ManageProduct/product_list, instock_list   sản phẩm, kho
/ManageUser/staff_list                      nhân viên
/ManageSystem/user_group_access?user_group=<b64>   ma trận quyền
/ManageIncomeOutcome/income_outcome_list?from_date=dd/mm/yyyy&to_date=dd/mm/yyyy
```

Mã buổi trong chi tiết đơn có dạng `THE-LT-41_DV-43`: phần trước là mã thẻ, phần sau là dịch vụ
trong thẻ. Ghi chú đơn có dạng `Sử dụng thẻ liệu trình <tên dịch vụ> 4/5. (Mã Thẻ: THE-LT-41_DV-43)`
— đây chính là nguồn dựng lại `spa_card_usage`.

### Đường 3 — Nhập tay

Chỉ dùng cho tập rất nhỏ, làm sau cùng và ghi rõ ai nhập:

- 3 danh mục dịch vụ, 3 danh mục sản phẩm, 3 nhãn hiệu
- 1 mệnh giá thẻ trả trước (MEMBER)
- 9 nhóm quyền và quyền mặc định (dùng bảng ở `05-permissions.md`)
- Thông tin công ty, chi nhánh

## 2. Ánh xạ trường

Giữ nguyên mọi mã cũ (`KH-00035`, `ĐH-124`, `THE-LT-141`, `DV-00075`, `SP-00071`, `NV-00001`) để
nhân viên không phải học lại mã, và ghi thêm `legacy_id` để đối soát.

### Khách hàng → `spa_customer`

| Hệ thống cũ | Mới | Xử lý |
|---|---|---|
| Họ tên | `full_name` | bỏ khoảng trắng thừa, giữ nguyên cách viết hoa |
| Số điện thoại | `phone` | chuẩn hoá: bỏ dấu cách, `+84` → `0`. **Cảnh báo:** `014182715998` (12 số) không hợp lệ — giữ nguyên vào `phone` và đánh dấu `needs_review` |
| Mã khách hàng | `code` | giữ nguyên |
| Mã khách hàng 2 | `code2` | |
| Ngày sinh | `birthday` | `dd/mm/yyyy` → `YYYY-MM-DD`. Giá trị rác như `NS: -0001` → NULL |
| Nhóm KH / Nguồn KH | `group_id` / `source_id` | tạo trước danh mục, map theo tên |
| NV liên hệ / NV phụ trách | `contact_staff_id` / `owner_staff_id` | map theo tên nhân viên |
| Tiền sử bệnh lý… | `spa_medical_record.*` | 7 trường, chuyển nguyên văn |
| Tổng tiền chi tiêu | **không nhập** | tính lại từ đơn hàng |

### Đơn hàng → `spa_order` + `spa_order_line` + `spa_payment`

| Cũ | Mới |
|---|---|
| Mã đơn hàng | `code` |
| Ngày giờ | `ordered_at` |
| Trạng thái “Đã thanh toán / Ghi nợ / Chờ thanh toán” | `status` = `da_thanh_toan` / `ghi_no` / `cho_thanh_toan` |
| Đơn có nhãn “Liệu trình”, tổng tiền 0 | `kind = 'tru_buoi'` |
| Đơn giá, VAT, Giảm giá, Tổng tiền, Thanh toán, Công nợ | `subtotal`, `vat`, `discount`, `total`, `paid`, `debt` |
| Được tạo bởi | `created_by` |
| Dòng chi tiết | `spa_order_line` — `kind` suy từ loại: dịch vụ, sản phẩm, gói, trừ buổi |
| Lịch sử thanh toán (`#0000144`, PTTT, số tiền) | `spa_payment` |

**Phương thức thanh toán**: map theo tên. Riêng “Phương thức khác” (178.830.000đ của năm 2026) giữ
nguyên `method = 'khac'` và ghi `note = 'di trú: không xác định được phương thức'` để sau này còn lọc ra đối soát.

### Thẻ liệu trình → `spa_card` + `spa_card_item` + `spa_card_usage`

1. Từ bản xuất thẻ: tạo `spa_card` (mã, khách, gói, giá trị, ngày tạo, đơn gốc, hạn dùng).
2. Từ chi tiết thẻ: tạo `spa_card_item` cho từng dịch vụ với `total` và `used`.
3. Từ ghi chú đơn + dòng đơn: dựng `spa_card_usage`, mỗi lần trừ một bản ghi, `seq` lấy từ `n` trong
   `n/5`, `order_id` là đơn chứa ghi chú đó, `staff_id` lấy từ cột NV thực hiện nếu có.
4. Thẻ `Unlimited` (`0/0`, `5/Không giới hạn`): `total = 0`, `unlimited = 1` trên gói.

Sau bước này phải đúng: `spa_card_item.used` = số `spa_card_usage` dựng được. Lệch thì **dừng**, không nạp tiếp.

### Dịch vụ, sản phẩm, kho

- Dịch vụ: `duration_min` trong bản xuất đều bằng 0. Nạp vào `0` nhưng gắn cờ `needs_duration = 1`
  và chặn tạo lịch hẹn với dịch vụ chưa có thời lượng. Chủ phòng khám điền 27 giá trị này trước khi go-live.
- Sản phẩm: `cost_price` bị che (`****`) nên **không có** giá nhập. Nạp NULL, không đoán.
- Kho: tồn hiện tại đang âm 13 mã (tổng âm 57 đơn vị) vì chưa từng có phiếu nhập. Cách nạp:
  - Tạo một phiếu `kiem_ke` ngày cắt chuyển, ghi đúng số tồn thực đếm tại kho (đếm tay, không lấy số âm từ hệ thống cũ).
  - `spa_stock.opening_qty` = số đếm được; `spa_stock_move` ghi một dòng `ref_kind = 'migration'`.
  - Nếu chưa kịp đếm: nạp đúng số âm hiện có, đánh dấu `needs_count = 1`, và hiển thị cảnh báo trên màn kho.

### Lịch hẹn, nhân viên, quyền

- Lịch hẹn: 24 bản ghi, map trạng thái 1-1 (`Xác nhận`→`xac_nhan`, `Đã đến`→`da_den`, `Không đến`→`khong_den`, `Hủy`→`huy`, `Đặt online`→`dat_online`, `Chưa xác nhận`→`chua_xac_nhan`), loại lịch 1-1 (`Lịch chăm sóc`→`cham_soc`, `Lịch liệu trình`→`lieu_trinh`, `Lịch điều trị`→`dieu_tri`, `Mặc định`→`mac_dinh`). `end_at` không có trong dữ liệu cũ → tạm đặt `start_at + 60 phút`, đánh dấu `needs_review`.
- Nhân viên: 2 người. **Không di trú mật khẩu.** Tạo tài khoản mới, gửi link đặt mật khẩu.
- Quyền: dựng lại từ bảng ở `05-permissions.md`, không copy máy móc 412 cờ của hệ thống cũ.

## 3. Thứ tự nạp

Phụ thuộc khoá ngoại nên phải theo đúng thứ tự này:

```
1  chi nhánh, nhóm KH, nguồn KH, danh mục dịch vụ, danh mục sản phẩm, nhãn hiệu, loại thu chi
2  nhân viên, nhóm quyền, gán quyền
3  dịch vụ (+ định mức vật tư), sản phẩm, kho + tồn đầu kỳ
4  combo liệu trình (spa_package + package_service + package_product)
5  khách hàng (+ hồ sơ y tế, tags)
6  đơn hàng (spa_order + order_line)
7  thẻ liệu trình (spa_card + card_item)  — cần đơn ở bước 6
8  lịch sử trừ buổi (spa_card_usage)      — cần cả đơn lẫn thẻ
9  phiếu thanh toán (spa_payment) + phiếu thu chi (spa_cash_entry)
10 hoa hồng (spa_commission) — tính lại từ cấu hình, không bê số cũ
11 lịch hẹn
12 ghi chú, ảnh trước/sau
```

Mỗi bước là một lệnh chạy lại được (idempotent, khoá theo `legacy_id`):

```bash
npm run spa:migrate -- --step=customers --dry-run
npm run spa:migrate -- --step=customers
npm run spa:migrate -- --step=all --from=1 --to=12
npm run spa:verify                       # chạy toàn bộ đối soát ở mục 4
```

Mã nguồn đặt tại `apps/server/src/modules/spa/migration/`:

```
extract/      đọc file xuất + HTML đã lưu -> JSON thô
transform/    chuẩn hoá, map enum, sinh id
load/         ghi vào SQLite theo đúng thứ tự trên
verify/       các phép đối soát
```

## 4. Đối soát — những con số phải khớp tuyệt đối

Chạy sau mỗi lần nạp. Lệch bất kỳ dòng nào thì **không được cắt chuyển**.

| Phép kiểm | Giá trị phải ra |
|---|---|
| Số khách hàng | 29 |
| Số đơn hàng | 104 |
| Số thẻ liệu trình | 19 |
| Số combo liệu trình | 44 |
| Số dịch vụ | 27 |
| Số sản phẩm | 23 |
| Số lịch hẹn | 24 |
| Số nhân viên | 2 |
| Tổng doanh số 2026 | 329.452.000đ |
| Tổng thực thu 2026 | 255.272.000đ |
| Tổng ghi nợ 2026 | 74.180.000đ |
| Công nợ ĐH-124 | 33.030.000đ |
| Công nợ ĐH-113 | 35.000.000đ |
| Công nợ ĐH-118 | 6.150.000đ |
| Quỹ đầu kỳ 01/12/2026 | 868.089.500đ |
| Quỹ cuối kỳ 31/12/2026 | 893.089.500đ |
| Tổng chi tiêu KH-00005 | 62.214.000đ · 12 lượt |
| Buổi đã dùng THE-LT-41 | 15/15, mỗi dịch vụ 5/5 |
| Buổi đã dùng THE-LT-63 | 19/60 |
| Buổi đã dùng THE-LT-52 | 37/40 |
| Thẻ trả trước | 0 thẻ, 1 mệnh giá |

Ngoài ra kiểm 5 bất biến ở `04-business-rules.md` mục 9 trên toàn bộ dữ liệu đã nạp.

## 5. Kịch bản cắt chuyển

Chọn ngày phòng khám vắng khách nhất.

| Mốc | Việc |
|---|---|
| T−14 ngày | Chạy nạp thử lần 1 vào môi trường staging. Đối soát. Chủ phòng khám điền 27 thời lượng dịch vụ. |
| T−7 | Nạp thử lần 2. Lễ tân và KTV thao tác thật trên staging 3 ngày. Sửa lỗi map. |
| T−2 | Đếm kho thật, ghi vào biểu mẫu đếm kho. |
| T−1 chiều | Thông báo nội bộ: từ 20:00 hôm nay không tạo đơn/lịch mới trên hệ thống cũ. |
| **T 20:00** | Khoá ghi trên hệ thống cũ (thông báo miệng + đặt hệ thống cũ ở chế độ chỉ xem với mọi tài khoản trừ chủ). |
| T 20:15 | Xuất lần cuối toàn bộ danh sách + chạy đọc trang chi tiết. |
| T 21:00 | Chạy nạp đầy đủ vào production mới. |
| T 22:00 | Chạy `spa:verify`. Toàn bộ bảng ở mục 4 phải khớp. |
| T 22:30 | Chủ phòng khám kiểm tay 5 hồ sơ: KH-00005, KH-00035, ĐH-124, THE-LT-41, quỹ tháng 12. |
| **T+1 08:00** | Chạy thật trên hệ thống mới. Hệ thống cũ để chế độ chỉ xem. |
| T+1 → T+14 | Mỗi tối đối soát doanh thu ngày giữa sổ tay quầy và hệ thống mới. |
| T+90 | Tải bản sao lưu cuối cùng của hệ thống cũ, lưu offline, rồi mới ngừng gia hạn. |

**Không chạy song song hai hệ thống.** Nhập đơn ở cả hai nơi là cách chắc chắn nhất để lệch số.

## 6. Nếu phải quay lại

- Trước khi nạp production: sao lưu file `data/aios.db` (`cp aios.db aios.db.pre-migration`).
- Hệ thống cũ không bị xoá gì trong suốt quá trình (chỉ đọc), nên quay lại = dừng dùng hệ thống mới
  và mở lại quyền ghi ở hệ thống cũ.
- Mọi đơn đã tạo trên hệ thống mới trong ngày đầu phải nhập lại tay vào hệ thống cũ nếu quay lại —
  đây là lý do mốc kiểm tra ở T+1 08:00 phải có người chịu trách nhiệm.

## 7. Việc phải làm ngay sau khi chuyển xong

1. Điền 27 thời lượng dịch vụ (nếu chưa làm ở T−14).
2. Đếm và chốt tồn kho, lập phiếu nhập cho 13 mã đang âm.
3. Nhập chi phí tháng (lương, mặt bằng, vật tư) để chỉ số lợi nhuận có nghĩa.
4. Tách tài khoản theo người thật, bỏ dùng chung 2 tài khoản.
5. Đặt lại phương thức thanh toán cho các giao dịch “Phương thức khác” nếu còn tra được chứng từ.
6. Gọi 2 khách đang giữ thẻ chưa dùng buổi nào (THE-LT-93, THE-LT-87 — tổng 78.884.000đ) để đặt lịch.
