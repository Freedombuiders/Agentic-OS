# 04 — Quy tắc nghiệp vụ

Mọi tiền là số nguyên VND. Làm tròn đến đồng, luôn làm tròn nửa lên (`Math.round`).
Thứ tự tính là cố định — đổi thứ tự sẽ lệch tiền so với hệ thống cũ khi đối soát.

## 1. Tính tiền đơn hàng

```
amount(line)   = round(unit_price × qty) − discount(line)
subtotal       = Σ amount(line)
discount_order = max(discount_amount, round(subtotal × discount_percent / 100))
after_discount = subtotal − discount_order
service_charge = round(after_discount × service_charge_percent / 100)
vat            = round((after_discount + service_charge) × vat_percent / 100)
total          = after_discount + service_charge + vat
paid           = Σ amount(payment)           -- payment âm là hoàn tiền
debt           = max(total − paid, 0)
change         = max(paid − total, 0)        -- tiền thừa trả khách, không ghi vào paid
```

Quy tắc kèm theo:

- `discount_percent` và `discount_amount` loại trừ nhau trong UI, nhưng schema giữ cả hai để di trú được dữ liệu cũ.
- Mã khuyến mại áp vào `discount_order`, không áp từng dòng.
- Dòng `kind = 'tru_buoi'` luôn có `unit_price = 0`, `amount = 0`; đơn chỉ gồm các dòng này thì `total = 0` và `kind = 'tru_buoi'`.
- Giá ghi vào `unit_price` là **giá tại thời điểm bán** (snapshot). Sửa bảng giá sau đó không được làm đổi đơn cũ.
- `name_snapshot` cũng là snapshot: đổi tên dịch vụ không làm đổi hóa đơn đã in.

## 2. Thanh toán & công nợ

- Một đơn có **nhiều phiếu thu**. Mỗi lần thu sinh một `spa_payment` có mã riêng (`#0000144`) và một
  `spa_cash_entry` loại `thu`, danh mục `Bán hàng`.
- `status` đơn suy ra từ tiền, không cho đặt tay:

| Điều kiện | status |
|---|---|
| chưa lưu | `nhap` |
| `paid = 0` và total > 0 | `cho_thanh_toan` |
| `0 < paid < total` | `ghi_no` |
| `paid ≥ total` | `da_thanh_toan` |
| bị hủy | `huy` |

- `debt` của khách = Σ `debt` các đơn chưa hủy. Hiện tại: Chị Hà Thanh 33.030.000đ (ĐH-124),
  Vũ Thị Sóng 35.000.000đ (ĐH-113), Khách lẻ 6.150.000đ (ĐH-118) — tổng 74.180.000đ.
- **Hoàn tiền** là một `spa_payment` có `amount` âm, không bao giờ sửa phiếu thu cũ. Hoàn tiền cần
  quyền `order.refund` và đi qua `approvals` của AIOS nếu số tiền > ngưỡng cấu hình.
- Xóa phiếu thu bị cấm. Phiếu sai thì ghi phiếu đối ứng và nêu lý do.

## 3. Thẻ liệu trình

### 3.1 Phát hành

Khi một dòng đơn có `kind = 'goi_lieu_trinh'` và đơn chuyển sang `cho_thanh_toan` trở đi:

1. Tạo `spa_card` (`value` = giá bán dòng đó, `order_id` = đơn, `expires_at` tính từ `validity_days`).
2. Với mỗi `spa_package_service`, tạo một `spa_card_item` với `total = sessions`, `used = 0`.
3. Gói `unlimited = 1` thì `total = 0` và không kiểm trần số buổi.

Ví dụ thật: ĐH-124 bán "SMP Vi chạm nửa đầu Unlimited" 50.000.000đ → phát hành THE-LT-141, không giới hạn buổi.
ĐH-22 bán 3 gói cho Lê Võ Thủy Tiên → THE-LT-35 (5 buổi), THE-LT-37 và THE-LT-41 (mỗi thẻ 3 dịch vụ × 5 buổi = 15 buổi).

### 3.2 Trừ buổi

Một lần trừ buổi **luôn** gồm 3 bản ghi trong cùng một transaction:

1. `spa_order` mới, `kind = 'tru_buoi'`, `total = 0`, `status = 'da_thanh_toan'`.
2. `spa_order_line` `kind = 'tru_buoi'` trỏ `card_item_id`, có `staff_id` là KTV thực hiện.
3. `spa_card_usage` với `seq = used + 1`, rồi `UPDATE spa_card_item SET used = used + 1`.

Kiểm tra trước khi ghi:

- `card.status = 'active'`
- `card.expires_at IS NULL OR card.expires_at >= now()`
- `card_item.total = 0` (unlimited) **hoặc** `card_item.used < card_item.total`
- Nếu dịch vụ có định mức vật tư, trừ kho theo `spa_service_consumable` và ghi `spa_stock_move` với `ref_kind = 'service_usage'`.

Sau khi trừ, nếu mọi `card_item` của thẻ đều `used >= total` (và không unlimited) thì `card.status = 'done'`.

**Hủy buổi đã trừ:** không xóa. Ghi `voided_at`, `voided_by`, `void_reason` lên `spa_card_usage`, giảm
`used`, và hủy đơn trừ buổi tương ứng. Cần quyền `card.session.void`.

### 3.3 Ghi nhận doanh thu

Tiền ghi nhận **tại lúc bán thẻ**, không rải theo buổi. Vì vậy báo cáo phải tách riêng chỉ số
“tiền đã thu nhưng chưa trả dịch vụ” = Σ `value × (số buổi còn lại / tổng buổi)` của các thẻ `active`.
Hiện tại có 4 thẻ còn buổi, trong đó THE-LT-93 (31.845.000đ) và THE-LT-87 (47.039.000đ) chưa dùng buổi nào.

## 4. Thẻ trả trước (ví khách)

- `balance` giảm khi dùng, không bao giờ âm.
- Dùng ví để trả đơn = một `spa_payment` với `method = 'tk_tra_truoc'` **và** một `spa_prepaid_txn` âm tương ứng.
- Thẻ hết hạn: `status = 'expired'`, `balance` còn lại chuyển vào chỉ số “số dư khả dụng hết hạn”, không xóa.

## 5. Hoa hồng

Khi đơn chuyển sang `da_thanh_toan` hoặc `ghi_no` lần đầu, sinh `spa_commission` cho từng dòng:

```
với mỗi line, với mỗi role có spa_commission_rule(target=line.kind, target_id=line.*_id, role):
  basis = 'tien_tour'  -> amount = rule.amount × qty
  basis = 'phan_tram'  -> amount = round(line.amount × rule.rate / 100)
  revenue = line.amount
  staff_id = line.staff_id nếu role = 'ktv', ngược lại lấy người phụ trách tương ứng trên đơn
```

- Sửa hoa hồng của đơn **đã thanh toán** cần quyền riêng (`order.commission.edit_paid`) và ghi audit.
- Hoa hồng tính trên `line.amount` (sau giảm giá dòng), không trên `total` đơn.

## 6. Kho

- `spa_stock.qty` **chỉ** thay đổi qua `spa_stock_move`. Không UPDATE trực tiếp ở bất kỳ chỗ nào khác.
- Nguồn sinh move: phiếu nhập/xuất (`stock_doc`), bán sản phẩm trên đơn (`order`), định mức dịch vụ
  (`service_usage`), kiểm kê (`adjust`), di trú (`migration`).
- Quy đổi đơn vị: `qty_base = qty_sub / sub_ratio`. Ví dụ thật SP-00001 Dầu gội detox Gyerimdang:
  `base_unit = chai`, `sub_unit = ml`, `sub_ratio = 100` → tồn −8 chai hiển thị “−8,00 Chai (−800,00 Mililit)”.
- Cho phép tồn âm nhưng **phải cảnh báo**: hiện 13 mã đang âm (tổng âm 57 đơn vị) vì hệ thống cũ không có phiếu nhập.
  Màn kho hiển thị số mã âm và nút cân kho.
- Phiếu `draft` không sinh move; chỉ `posted` mới sinh. `void` một phiếu đã posted thì sinh move đảo dấu.

## 7. Lịch hẹn

- `end_at = start_at + Σ duration_min` của các dịch vụ trong lịch. Dịch vụ `duration_min = 0` làm phép tính vô
  nghĩa → **bắt buộc > 0 khi tạo dịch vụ** (khác hệ thống cũ, nơi 27/27 dịch vụ đang để 0).
- Một KTV không có 2 lịch chồng giờ. Kiểm tra khi tạo và khi đổi KTV.
- `dat_online` là lịch khách tự đặt, chưa có KTV. Phải hiện riêng ở đầu màn lịch cho tới khi được gán.
- `repeat_rule`: lịch lặp sinh sẵn 12 kỳ tới; sửa một kỳ chỉ ảnh hưởng kỳ đó.
- Chuyển `da_den` có thể tạo đơn ngay (nút “Tạo đơn hàng” trên lịch).

## 8. Máy trạng thái

```mermaid
stateDiagram-v2
    direction LR
    [*] --> nhap
    nhap --> cho_thanh_toan: lưu đơn
    cho_thanh_toan --> ghi_no: thu một phần
    cho_thanh_toan --> da_thanh_toan: thu đủ
    ghi_no --> da_thanh_toan: thu nốt
    da_thanh_toan --> ghi_no: hoàn tiền một phần
    cho_thanh_toan --> huy: hủy đơn
    ghi_no --> huy: hủy đơn (cần quyền)
    huy --> [*]
    da_thanh_toan --> [*]
```

```mermaid
stateDiagram-v2
    direction LR
    [*] --> chua_xac_nhan
    [*] --> dat_online: khách tự đặt
    dat_online --> chua_xac_nhan: nhân viên nhận
    chua_xac_nhan --> xac_nhan: gọi xác nhận
    xac_nhan --> da_den: khách tới
    xac_nhan --> khong_den: quá giờ
    chua_xac_nhan --> huy
    xac_nhan --> huy
    da_den --> [*]
    khong_den --> [*]
    huy --> [*]
```

```mermaid
stateDiagram-v2
    direction LR
    [*] --> active: phát hành từ đơn
    active --> done: dùng hết buổi
    active --> expired: quá hạn
    active --> revoked: thu hồi (cần quyền)
    done --> active: hủy một buổi đã trừ
    done --> [*]
    expired --> [*]
    revoked --> [*]
```

## 9. Bất biến phải giữ

1. `spa_order.total` luôn bằng công thức ở mục 1 tính lại từ các dòng.
2. `spa_order.paid` luôn bằng Σ `spa_payment.amount` của đơn đó.
3. `spa_card_item.used` luôn bằng số `spa_card_usage` chưa `voided_at` của item đó.
4. `spa_stock.qty` luôn bằng `opening_qty` + Σ `spa_stock_move.qty`.
5. Không bản ghi tiền hay buổi nào bị xóa cứng; chỉ hủy có dấu vết.

Viết test kiểm 5 bất biến này chạy trên toàn bộ dữ liệu sau mỗi lần di trú và mỗi đêm
(`apps/server/src/modules/spa/invariants.test.ts`).
