# Lenxy SMP 2.0 — Bộ tài liệu phát triển

Viết lại phần mềm quản lý phòng khám tóc Lenxy (đang chạy trên nền `lenxysmp.myspa.vn`) thành
một module của **AIOS-Lite**, giữ nguyên nghiệp vụ thẻ liệu trình – POS – công nợ, và mang toàn
bộ dữ liệu hiện có sang.

## Đọc theo thứ tự này

| File | Dùng khi |
|---|---|
| `01-business-requirements.md` | Hiểu nghiệp vụ, phạm vi, user story, tiêu chí nghiệm thu |
| `02-data-model.md` | Dựng schema database, migration đầu tiên |
| `03-api-spec.md` | Viết route Hono ở `apps/server`, hook React Query ở `apps/web` |
| `04-business-rules.md` | Viết logic tính tiền, trừ buổi, công nợ, hoa hồng, trạng thái |
| `05-permissions.md` | Dựng bảng quyền, middleware kiểm quyền, ẩn/hiện UI |
| `06-ui-screens.md` | Dựng màn hình, map với bộ design trên canvas |
| `07-data-migration.md` | Lấy dữ liệu hệ thống cũ sang, đối soát, cắt chuyển |
| `08-roadmap.md` | Thứ tự làm theo tuần, chốt chặn không được bỏ |
| `09-google-login.md` | Nhân viên đăng nhập Google (Better Auth): luật, cách tạo OAuth client, redirect URI |

## Nền tảng kỹ thuật

Kế thừa nguyên monorepo AIOS-Lite (`/Users/tonyhoang/orca/AIOS-Lite`):

- `apps/server` — Hono, Node 22+, cổng 4480
- `apps/web` — React 19 + Vite + Tailwind v4 + shadcn/radix + lucide + recharts + react-router + TanStack Query, cổng 5273
- `packages/shared` — zod schema dùng chung server/web
- Quy ước sẵn có: tài liệu và chú thích tiếng Việt; giao diện song ngữ qua `apps/web/src/i18n/*.ts`

Module mới đặt tại:

```
apps/web/src/features/spa/          # màn hình Lenxy SMP
apps/web/src/i18n/spa.ts            # chuỗi en/vi
apps/server/src/modules/spa/        # route + service + repo
packages/shared/src/spa/            # zod schema dùng chung
```

Module `spa` dùng lại các feature sẵn có của AIOS thay vì viết lại: `crm` (nguồn khách, chiến dịch),
`care` (chăm sóc sau dịch vụ), `marketing` (ZNS/SMS), `ke-toan` (đối soát thu chi), `approvals`
(duyệt hoàn tiền, duyệt sửa đơn đã thanh toán).

## Thiết kế giao diện

Bộ artboard đầy đủ 23 màn: **canvas “Lenxy SMP 2.0 — Bộ thiết kế màn hình”**.
Theme lấy từ brand thật `lenxysmp.com`: nền đen ấm `#0B0A0C`, nhấn vàng kim `#FEB152`,
chữ Montserrat (tiêu đề) + Be Vietnam Pro (nội dung). Chi tiết token ở `06-ui-screens.md`.

## Ảnh chụp dữ liệu hệ thống cũ (08/12/2026)

Mọi con số trong bộ tài liệu này lấy trực tiếp từ hệ thống đang chạy, không phải số giả định.

| Thực thể | Số lượng | Ghi chú |
|---|---|---|
| Khách hàng | 29 | 3 hồ sơ còn công nợ |
| Đơn hàng | 104 | 62 đơn là đơn trừ buổi (giá trị 0đ) |
| Thẻ liệu trình đã phát hành | 19 | 4 thẻ còn buổi chưa dùng |
| Combo liệu trình (gói bán) | 44 | mệnh giá từ 1.620.000đ đến 1.457.280.000đ |
| Thẻ trả trước | 0 | mới có 1 mệnh giá “MEMBER” 5.000.000đ |
| Dịch vụ | 27 | **toàn bộ đang để thời lượng 0 phút** |
| Sản phẩm / vật tư | 23 | **13 mã tồn kho âm, tổng âm 57 đơn vị** |
| Danh mục dịch vụ | 3 | Lenxy Detox, Lenxy Regrowth, Lenxy SMP |
| Danh mục sản phẩm | 3 | Vật tư tiêu hao Lenxy Detox / Regrowth / SMP |
| Nhãn hiệu | 3 | Genosys, Gyerimdang, Rausch |
| Nhân viên | 2 | NV-00001 Ninh Hồng Trúc Khanh, NV-00003 Kỹ Thuật Viên |
| Nhóm quyền | 9 | 2 quản trị, 4 nhân viên, 3 nhóm khách hàng |
| Lịch hẹn | 24 | — |
| Doanh thu 2026 | 329.452.000đ tổng doanh số · 255.272.000đ thực thu · 74.180.000đ ghi nợ | |
| Quỹ thu chi | đầu kỳ 12/2026: 868.089.500đ | chưa từng ghi nhận phiếu chi |

## Nguyên tắc khi làm

1. **Không mất tiền.** Mọi thay đổi liên quan đến đơn hàng, công nợ, thẻ liệu trình đều ghi nhật ký
   bất biến (ai, lúc nào, giá trị trước/sau).
2. **Buổi liệu trình là tiền đã thu.** Trừ buổi sai = tranh chấp với khách. Mọi thao tác trừ buổi phải
   có đơn hàng đối ứng và không được xóa cứng.
3. **Số liệu thật hoặc để trống.** Không sinh dữ liệu mẫu trong môi trường production.
4. **Tiếng Việt là ngôn ngữ gốc** của dữ liệu và giao diện; tiếng Anh là bản dịch.
