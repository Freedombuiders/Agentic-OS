# 05 — Phân quyền

Hệ thống cũ có khoảng 412 quyền chia theo 28 nhóm. Giữ nguyên độ chi tiết đó vì phòng khám đã quen
(nhất là các quyền “ẩn số tiền”, “chỉ xem trong ngày”), nhưng đổi khóa quyền sang dạng
`<đối tượng>.<hành động>` để tra trong mã nguồn.

## 1. Nhóm người dùng mặc định

Seed đúng 9 nhóm đang có:

| Nhóm | Loại | Dùng cho |
|---|---|---|
| Admin | `quan_tri` | chủ phòng khám, toàn quyền |
| Quản lý | `quan_tri` | quản lý cơ sở, trừ cấu hình hệ thống và khóa API |
| Tư vấn viên | `nhan_vien` | lễ tân, tư vấn gói, lên đơn |
| KTV | `nhan_vien` | kỹ thuật viên |
| Marketing | `nhan_vien` | chiến dịch, nguồn khách |
| Kế toán | `nhan_vien` | thu chi, công nợ, hoa hồng |
| KH tiềm năng | `khach_hang` | phân hạng khách, không phải quyền đăng nhập |
| Khách trở lại | `khach_hang` | |
| Khách VIP | `khach_hang` | |

Nhóm `khach_hang` chỉ dùng để phân loại khách, không cấp quyền truy cập hệ thống.

## 2. Ma trận quyền mặc định

`✓` bật sẵn · `–` tắt · `!` quyền nhạy cảm, mặc định tắt cho mọi nhóm trừ Admin.

| Khóa quyền | Admin | Quản lý | Tư vấn | KTV | Marketing | Kế toán |
|---|---|---|---|---|---|---|
| `dashboard.view` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `dashboard.revenue` | ✓ | ✓ | – | – | – | ✓ |
| `customer.list` / `.view` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `customer.create` / `.edit` | ✓ | ✓ | ✓ | – | – | – |
| `customer.delete` | ✓ | ! | – | – | – | – |
| `customer.merge` | ✓ | ✓ | – | – | – | – |
| `customer.phone.view` | ✓ | ✓ | ✓ | – | ✓ | ✓ |
| `customer.spend.view` | ✓ | ✓ | ✓ | – | – | ✓ |
| `customer.medical.view` | ✓ | ✓ | ✓ | ✓ | – | – |
| `customer.medical.edit` | ✓ | ✓ | – | ✓ | – | – |
| `appointment.list` / `.view` | ✓ | ✓ | ✓ | ✓ | ✓ | – |
| `appointment.create` / `.edit` | ✓ | ✓ | ✓ | – | – | – |
| `appointment.delete` | ✓ | ✓ | – | – | – | – |
| `appointment.remind` | ✓ | ✓ | ✓ | – | ✓ | – |
| `order.list` / `.view` | ✓ | ✓ | ✓ | ✓ | – | ✓ |
| `order.create` | ✓ | ✓ | ✓ | – | – | – |
| `order.edit` | ✓ | ✓ | ✓ | – | – | – |
| `order.pay` | ✓ | ✓ | ✓ | – | – | ✓ |
| `order.cancel` | ✓ | ! | – | – | – | – |
| `order.refund` | ✓ | ! | – | – | – | ! |
| `order.payment.delete` | ✓ | ! | – | – | – | – |
| `order.payment.edit_time` | ✓ | ! | – | – | – | ! |
| `order.payment.edit_method` | ✓ | ✓ | – | – | – | ✓ |
| `order.discount` | ✓ | ✓ | ✓ | – | – | – |
| `order.edit_time` | ✓ | ! | – | – | – | – |
| `order.commission.view` | ✓ | ✓ | ✓ | ✓ | – | ✓ |
| `order.commission.net.view` | ✓ | ✓ | – | – | – | ✓ |
| `order.commission.edit` | ✓ | ✓ | – | – | – | – |
| `order.commission.edit_paid` | ✓ | ! | – | – | – | – |
| `order.print` | ✓ | ✓ | ✓ | – | – | ✓ |
| `card.list` / `.view` | ✓ | ✓ | ✓ | ✓ | – | ✓ |
| `card.issue` | ✓ | ✓ | ✓ | – | – | – |
| `card.session.use` | ✓ | ✓ | ✓ | ✓ | – | – |
| `card.session.void` | ✓ | ! | – | – | – | – |
| `card.session.edit_count` | ✓ | ! | – | – | – | – |
| `card.extend` / `card.revoke` | ✓ | ! | – | – | – | – |
| `package.list` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `package.create` / `.edit` | ✓ | ✓ | – | – | – | – |
| `package.delete` | ✓ | ! | – | – | – | – |
| `prepaid.*` | ✓ | ✓ | ✓ (bán) | – | – | ✓ |
| `service.list` / `.view` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `service.create` / `.edit` | ✓ | ✓ | – | – | – | – |
| `service.commission.edit` | ✓ | ✓ | – | – | – | – |
| `service.consumable.edit` | ✓ | ✓ | – | ✓ | – | – |
| `product.list` / `.view` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `product.cost.view` | ✓ | ✓ | – | – | – | ✓ |
| `product.create` / `.edit` | ✓ | ✓ | – | – | – | – |
| `stock.list` / `.move.view` | ✓ | ✓ | ✓ | ✓ | – | ✓ |
| `stock.doc.create` | ✓ | ✓ | – | ✓ | – | – |
| `stock.doc.post` | ✓ | ✓ | – | – | – | ✓ |
| `stock.doc.void` | ✓ | ! | – | – | – | – |
| `category.*` | ✓ | ✓ | – | – | – | – |
| `staff.list` / `.view` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `staff.create` / `.edit` | ✓ | ✓ | – | – | – | – |
| `staff.commission.view` | ✓ | ✓ | – | – | – | ✓ |
| `staff.salary.pay` | ✓ | ! | – | – | – | ✓ |
| `role.view` | ✓ | ✓ | – | – | – | – |
| `role.grant` | ✓ | – | – | – | – | – |
| `cash.list` | ✓ | ✓ | – | – | – | ✓ |
| `cash.create` / `.edit` | ✓ | ✓ | – | – | – | ✓ |
| `cash.delete` | ✓ | ! | – | – | – | – |
| `report.revenue` | ✓ | ✓ | – | – | – | ✓ |
| `report.revenue.year` | ✓ | ✓ | – | – | – | ✓ |
| `report.debt` | ✓ | ✓ | ✓ | – | – | ✓ |
| `report.service` / `.product` | ✓ | ✓ | ✓ | – | ✓ | ✓ |
| `report.commission` | ✓ | ✓ | – | – | – | ✓ |
| `report.customer` | ✓ | ✓ | ✓ | – | ✓ | – |
| `report.card` | ✓ | ✓ | ✓ | – | – | ✓ |
| `export.*` | ✓ | ✓ | – | – | – | ✓ |
| `system.company` | ✓ | – | – | – | – | – |
| `system.settings` | ✓ | – | – | – | – | – |
| `audit.view` | ✓ | ✓ | – | – | – | ✓ |

## 3. Quyền giới hạn phạm vi dữ liệu

Giữ nguyên nhóm quyền “GIỚI HẠN XEM DỮ LIỆU” của hệ thống cũ, cài như một bộ lọc bắt buộc ở tầng
repository (không phải ở UI):

| Khóa | Hiệu lực |
|---|---|
| `scope.order.today_only` | truy vấn đơn tự thêm `ordered_at >= today` |
| `scope.report.today_only` | báo cáo chỉ cho kỳ = hôm nay |
| `scope.cash.today_only` | thu chi chỉ hôm nay |
| `scope.report.year.blocked` | chặn hẳn báo cáo doanh thu năm |
| `scope.branch.own_only` | chỉ dữ liệu chi nhánh mình |
| `scope.appointment.own_only` | KTV chỉ thấy lịch của chính mình |

## 4. Quyền ẩn trường

Các khóa dạng `hide.*` không chặn request mà che giá trị trong response (server trả `null` kèm cờ):

`hide.customer.phone` · `hide.customer.spend` · `hide.order.commission_net` ·
`hide.order.commission_total` · `hide.staff.revenue` · `hide.product.cost` ·
`hide.profile.debt` · `hide.profile.service` · `hide.profile.card` · `hide.profile.note` ·
`hide.profile.prescription` · `hide.profile.appointment`

## 5. Cách cài

```ts
// apps/server/src/modules/spa/perm.ts
export function requirePerm(key: PermKey) {
  return async (c: Context, next: Next) => {
    const actor = c.get('actor')
    if (!actor.perms.has(key)) return c.json({ error: { code: 'forbidden', message: key } }, 403)
    await next()
  }
}
```

- Quyền nạp một lần vào bộ nhớ khi đăng nhập, làm mới khi nhóm quyền đổi.
- Web nhận danh sách khóa quyền qua `GET /api/spa/me` và dùng để ẩn nút — **nhưng server vẫn kiểm lại**.
- Mọi quyền có cờ `sensitive = 1` (các dòng `!`) ghi thêm bản ghi `spa_audit_log` mỗi lần sử dụng,
  kể cả khi chỉ đọc.

## 6. Việc phải làm ngay khi go-live

Hiện cả phòng khám dùng 2 tài khoản chung (NV-00001 và NV-00003), nên mọi thao tác đều quy về
2 người này và không truy trách nhiệm được. Trước khi chạy thật:

1. Tạo tài khoản riêng cho từng người thật sự thao tác.
2. Gán đúng nhóm; không ai ngoài chủ giữ nhóm Admin.
3. Tắt `order.refund`, `order.payment.delete`, `card.session.void` cho tất cả trừ Admin.
4. Bật `audit.view` cho Quản lý và Kế toán để có người soát chéo.
