# 03 — Hợp đồng API

Hono, gắn vào `apps/server/src/app.ts` dưới tiền tố `/api/spa`. Mọi schema request/response khai bằng
zod trong `packages/shared/src/spa/` để web và server dùng chung kiểu.

## Quy ước chung

- Xác thực: dùng nguyên cơ chế đang có của AIOS (`apps/server/src/auth`). Mỗi request có `actor` = nhân viên.
- Phân quyền: middleware `requirePerm('order.create')` — danh sách khóa quyền ở `05-permissions.md`.
- Tiền: số nguyên VND. Thời gian: ISO 8601 có offset `+07:00`.
- Phân trang: `?page=1&size=20`, trả `{ items, total, page, size }`.
- Lỗi: `{ error: { code, message, field? } }`, HTTP 400/403/404/409/422.
  - `409 conflict` dùng cho: trùng số điện thoại, trùng giờ KTV, trừ buổi vượt trần.
- Mọi endpoint ghi dữ liệu nhận `Idempotency-Key` tùy chọn; trùng key trong 24h trả lại kết quả cũ.
- Mọi thao tác ghi đều sinh `spa_audit_log`.

## 1. Khách hàng

| Method | Path | Quyền | Ghi chú |
|---|---|---|---|
| GET | `/customers` | `customer.list` | lọc `q, group_id, source_id, owner_staff_id, has_debt, no_visit_days, has_active_card` |
| GET | `/customers/:id` | `customer.view` | hồ sơ gọn |
| GET | `/customers/:id/overview` | `customer.view` | hồ sơ 360: tổng chi tiêu, lượt đến, công nợ, thẻ, lịch sắp tới |
| GET | `/customers/:id/timeline` | `customer.view` | hành trình: đơn, buổi, ghi chú, ảnh — phân trang theo thời gian |
| POST | `/customers` | `customer.create` | 409 nếu trùng `phone` |
| PATCH | `/customers/:id` | `customer.edit` | |
| GET | `/customers/check-phone?phone=` | `customer.create` | trả hồ sơ trùng nếu có |
| POST | `/customers/merge` | `customer.merge` | `{ keep_id, merge_id }` — gộp đơn, thẻ, lịch |
| GET | `/customers/:id/medical` | `customer.medical.view` | |
| PUT | `/customers/:id/medical` | `customer.medical.edit` | |

```ts
// POST /api/spa/customers
{ full_name: string, phone: string, email?: string, gender?: 'nam'|'nu'|'khac',
  birthday?: string, group_id?: string, source_id?: string,
  owner_staff_id?: string, tags?: string[], note?: string }
```

## 2. Lịch hẹn

| Method | Path | Quyền |
|---|---|---|
| GET | `/appointments?from=&to=&staff_id=&status=&kind=` | `appointment.list` |
| GET | `/appointments/board?date=` | `appointment.list` — dạng cột theo KTV |
| POST | `/appointments` | `appointment.create` |
| PATCH | `/appointments/:id` | `appointment.edit` |
| POST | `/appointments/:id/status` | `appointment.edit` — `{ status }` |
| POST | `/appointments/:id/assign` | `appointment.edit` — `{ staff_ids }` |
| POST | `/appointments/:id/create-order` | `order.create` — sinh đơn từ lịch |
| GET | `/appointments/slots?service_ids=&date=` | `appointment.create` — khung giờ trống theo KTV |

`POST /appointments` trả `409 staff_busy` kèm lịch đang chồng.

## 3. Bán hàng

| Method | Path | Quyền |
|---|---|---|
| GET | `/orders?status=&from=&to=&customer_id=&has_debt=` | `order.list` |
| GET | `/orders/:id` | `order.view` |
| POST | `/orders` | `order.create` |
| PATCH | `/orders/:id` | `order.edit` |
| POST | `/orders/:id/payments` | `order.pay` — `method: 'tk_tra_truoc'` bắt buộc `prepaid_card_id` (ví của khách của đơn): trừ ví cùng transaction, không sinh phiếu quỹ. Lỗi 422 `prepaid_card_required` · `prepaid_card_invalid` · `prepaid_card_inactive` · `prepaid_insufficient` |
| DELETE | `/orders/:id/payments/:paymentId` | `order.payment.delete` — ghi đối ứng, không xóa |
| POST | `/orders/:id/refund` | `order.refund`; khoản hoàn > `SPA_REFUND_APPROVAL_THRESHOLD` (mặc định 5.000.000đ) cần thêm `order.refund.approve`, thiếu → 403 `refund_approval_required` kèm `threshold`. Hoàn `tk_tra_truoc` cần `prepaid_card_id`, cộng lại ví |
| POST | `/orders/:id/cancel` | `order.cancel` |
| GET | `/orders/:id/print` | `order.print` — HTML hóa đơn |
| GET | `/orders/:id/commissions` | `order.commission.view` |
| PATCH | `/orders/:id/commissions` | `order.commission.edit` |

```ts
// POST /api/spa/orders
{ customer_id?: string,
  walkin?: { name: string, phone?: string },
  ordered_at?: string,
  lines: Array<{
    kind: 'dich_vu'|'san_pham'|'goi_lieu_trinh'|'the_tra_truoc'|'tru_buoi',
    service_id?: string, product_id?: string, package_id?: string, card_item_id?: string,
    qty: number, unit_price?: number, discount?: number, staff_id?: string, note?: string }>,
  discount_amount?: number, discount_percent?: number,
  service_charge_percent?: number, vat_percent?: number,
  promo_code?: string, room_bed?: string, note?: string,
  payments?: Array<{ method: PayMethod, amount: number }> }
```

Server **tự tính lại** `subtotal/total/paid/debt`; giá trị client gửi lên chỉ dùng để đối chiếu, lệch thì trả `422 amount_mismatch`.

## 4. Thẻ liệu trình & gói

| Method | Path | Quyền |
|---|---|---|
| GET | `/packages` | `package.list` — combo đem bán |
| POST | `/packages` | `package.create` |
| PATCH | `/packages/:id` | `package.edit` |
| GET | `/cards?customer_id=&status=&remaining=` | `card.list` |
| GET | `/cards/:id` | `card.view` — kèm items và lịch sử buổi |
| POST | `/cards/:id/use` | `card.session.use` |
| POST | `/cards/:id/usages/:usageId/void` | `card.session.void` |
| POST | `/cards/:id/extend` | `card.extend` — `{ expires_at }` |
| POST | `/cards/:id/revoke` | `card.revoke` |
| GET | `/cards/unused-value` | `report.card` — tiền đã thu chưa trả dịch vụ |

```ts
// POST /api/spa/cards/:id/use
{ items: Array<{ card_item_id: string, staff_id: string, note?: string }>,
  appointment_id?: string, used_at?: string }
// -> { order_id, usages: [{ id, card_item_id, seq }] }
```

## 5. Thẻ trả trước

| Method | Path | Quyền |
|---|---|---|
| GET | `/prepaid-values` / POST / PATCH | `prepaid.value.*` |
| GET | `/prepaid-cards?customer_id=` | `prepaid.list` |
| POST | `/prepaid-cards` | `prepaid.sell` |
| GET | `/prepaid-cards/:id/txns` | `prepaid.view` |

Không có endpoint tiêu ví riêng: dùng ví trả đơn luôn đi qua `POST /orders/:id/payments` (phiếu thu + sổ ví cùng transaction, 04-business-rules.md mục 4).

## 6. Dịch vụ, sản phẩm, kho

| Method | Path | Quyền |
|---|---|---|
| GET/POST/PATCH | `/services`, `/services/:id` | `service.*` |
| GET/PUT | `/services/:id/consumables` | `service.consumable.edit` |
| GET/PUT | `/services/:id/commission` | `service.commission.edit` |
| GET/POST/PATCH | `/products`, `/products/:id` | `product.*` |
| GET | `/products/:id/cost` | `product.cost.view` — tách riêng vì là dữ liệu nhạy cảm |
| GET | `/stock?warehouse_id=&negative_only=` | `stock.list` |
| POST | `/stock/docs` | `stock.doc.create` — `{ kind, warehouse_id, lines[] }` |
| POST | `/stock/docs/:id/post` | `stock.doc.post` |
| POST | `/stock/docs/:id/void` | `stock.doc.void` |
| GET | `/stock/moves?product_id=&from=&to=` | `stock.move.view` |
| GET/POST/PATCH/DELETE | `/categories/service`, `/categories/product`, `/brands` | `category.*` |

## 7. Đội ngũ & quyền

| Method | Path | Quyền |
|---|---|---|
| GET/POST/PATCH | `/staff`, `/staff/:id` | `staff.*` |
| GET | `/staff/:id/commissions?from=&to=` | `staff.commission.view` |
| GET | `/roles` · POST · PATCH | `role.*` |
| GET | `/permissions` | `role.view` — toàn bộ cây quyền |
| PUT | `/roles/:id/permissions` | `role.grant` — `{ keys: string[] }` |

## 8. Thu chi & báo cáo

| Method | Path | Quyền |
|---|---|---|
| GET | `/cash?from=&to=&kind=&method=&category_id=` | `cash.list` |
| POST | `/cash` | `cash.create` |
| GET | `/reports/revenue?from=&to=` | `report.revenue` |
| GET | `/reports/debt?from=&to=` | `report.debt` |
| GET | `/reports/service?from=&to=` | `report.service` |
| GET | `/reports/product?from=&to=` | `report.product` |
| GET | `/reports/commission?from=&to=&staff_id=` | `report.commission` |
| GET | `/reports/customer?from=&to=` | `report.customer` |
| GET | `/reports/cards?from=&to=` | `report.card` |

```ts
// GET /api/spa/reports/revenue
{ period: { from, to },
  orders:  { count, paid, debt, deposit, fee_ecom },
  cards:   { count, paid, debt },
  total:   { count, paid, debt },
  by_method: Record<PayMethod, number>,
  cash:    { in: number, out: number },
  tip:     { count: number, amount: number },
  summary: { in: number, out: number, profit: number },
  by_month: Array<{ month: string, gross: number }> }
```

## 9. Xuất file

Dùng `exceljs` đã có trong `apps/server`. Mọi endpoint xuất đều là `GET .../export` trả `.xlsx`,
cùng bộ lọc với endpoint danh sách tương ứng, và cần quyền `export.<đối tượng>`.

## 10. Cho agent AIOS

Đăng ký các tool đọc-chỉ cho agent trong `apps/server/src/mcp`:

- `spa_customers_needing_care` — khách chưa quay lại > N ngày, kèm dịch vụ gần nhất
- `spa_cards_with_remaining_sessions` — thẻ còn buổi chưa đặt lịch
- `spa_open_debts` — công nợ đang mở
- `spa_revenue_summary` — doanh thu theo kỳ

Agent **không** được cấp tool ghi tiền (tạo đơn, thu tiền, trừ buổi) ở v1.
