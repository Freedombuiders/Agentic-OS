# 06 — Màn hình & giao diện

Bộ thiết kế đầy đủ nằm trên canvas **“Lenxy SMP 2.0 — Bộ thiết kế màn hình”** (23 artboard).
Tài liệu này là bảng tra: màn nào ứng với route nào, dùng component gì.

## 1. Hệ màu & chữ

Lấy từ brand thật `lenxysmp.com` (nền đen ấm, vàng kim), không dùng tông tím của AIOS cho module này.
Khai trong `apps/web/src/features/spa/theme.css` dưới một lớp bọc `.spa-theme` để không ảnh hưởng
phần còn lại của AIOS.

```css
.spa-theme {
  --spa-bg:         #0B0A0C;   /* nền trang */
  --spa-surface:    #121014;   /* thẻ */
  --spa-surface-2:  #17151A;   /* nền chìm, header bảng */
  --spa-sidebar:    #0E0D10;
  --spa-border:     #241F1D;
  --spa-border-sub: #1E1A1C;

  --spa-fg:         #FAEFE0;   /* chữ chính */
  --spa-fg-body:    #D6D0C6;   /* chữ nội dung */
  --spa-fg-muted:   #968C81;   /* chữ mờ — tối đa mờ tới đây */
  --spa-fg-label:   #918779;

  --spa-gold:       #FEB152;   /* nhấn chính */
  --spa-gold-deep:  #BF953F;   /* logo, gradient */
  --spa-ok:         #5FD39A;
  --spa-warn:       #F2834B;
  --spa-danger:     #F2695E;

  --spa-radius:     12px;
  --font-heading:   Montserrat, 'Be Vietnam Pro', sans-serif;
  --font-body:      'Be Vietnam Pro', ui-sans-serif, system-ui, sans-serif;
}
```

Quy tắc dùng màu:

- **Vàng kim chỉ xuất hiện ở 4 chỗ:** mục menu đang mở, nút hành động chính, con số chủ đạo của màn,
  thanh tiến độ. Không dùng cho viền thẻ, icon trang trí hay nền khối.
- Cam `--spa-warn` dành riêng cho tiền đang treo (công nợ, thẻ còn buổi chưa dùng).
  Đỏ dành cho sai lệch dữ liệu (tồn kho âm, lỗi nhập liệu).
- Không gradient toàn trang, không glow, không glass. Chỉ có một lớp ánh sáng ấm rất nhạt ở góc
  trên nền trang — đó là motif của brand, dùng đúng một lần.
- Bo góc: thẻ 12px, nút và ô nhập 9px, pill 999px. Không bo tròn mọi thứ như nhau.
- Đổ bóng: chỉ thanh trên cùng và popover. Thẻ dùng viền 1px, không bóng.

Kiểm tra tương phản đã làm: `#968C81` trên `#121014` ≈ 5,4:1; `#FEB152` ≈ 9,5:1; `#D6D0C6` ≈ 11:1.
Chữ 11px vẫn đạt ≥ 4,5:1.

## 2. Bố cục chung

```
┌────────────┬──────────────────────────────────────────┐
│  sidebar   │  topbar: breadcrumb · nút · người dùng   │
│  248px     ├──────────────────────────────────────────┤
│  4 nhóm    │  body: 20/24px, các thẻ xếp dọc, gap 14  │
└────────────┴──────────────────────────────────────────┘
```

Sidebar có 4 nhóm, đặt module spa cạnh các feature AIOS sẵn có:

- **Workspace** — OS Map, Mission Control (của AIOS)
- **Lenxy SMP** — Tổng quan, Khách hàng, Lịch hẹn, Bán hàng (POS), Thẻ & liệu trình, Dịch vụ, Sản phẩm & kho, Đội ngũ
- **Tăng trưởng** — Marketing, CRM, Chăm sóc (feature AIOS, dùng lại)
- **Tiền** — Thu chi, Báo cáo, Phân quyền

Ở ≤ 900px sidebar xếp xuống dưới; bảng rộng nằm trong hộp `overflow-x: auto`.

## 3. Bảng tra màn hình

| # | Artboard | Route | Quyền | Thành phần chính |
|---|---|---|---|---|
| 1 | `Main` | `/spa` | `dashboard.view` | Danh sách việc cần xử lý, thực thu hôm nay, công nợ, biểu đồ 12 tháng, lịch sắp tới, thẻ đang chạy |
| 2 | `KhachHang-DanhSach` | `/spa/customers` | `customer.list` | Chip phân khúc, bộ lọc, bảng (cột đầu: còn nợ, gặp gần nhất) |
| 3 | `KhachHang-HoSo` | `/spa/customers/:id` | `customer.view` | Dải nhận diện, 8 tab, hành trình điều trị, thẻ, hồ sơ y tế |
| 4 | `KhachHang-Form` | `/spa/customers/new` | `customer.create` | Form tiệm tiến, trạng thái lỗi, kiểm tra trùng số |
| 5 | `LichHen-Lich` | `/spa/appointments` | `appointment.list` | Lịch ngày theo cột KTV, dải lịch chưa gán |
| 6 | `LichHen-DanhSach` | `/spa/appointments/list` | `appointment.list` | Bảng + panel tạo lịch |
| 7 | `POS` | `/spa/pos` | `order.create` | Catalog 4 tab, giỏ hàng, tính tiền, chia phương thức thanh toán |
| 8 | `DonHang-DanhSach` | `/spa/orders` | `order.list` | Bảng đơn, cột đầu là còn nợ |
| 9 | `DonHang-ChiTiet` | `/spa/orders/:id` | `order.view` | Dòng đơn, hoa hồng, lịch sử thanh toán, nhật ký |
| 10 | `TheLieuTrinh-DanhSach` | `/spa/cards` | `card.list` | Bảng thẻ kèm thanh tiến độ buổi |
| 11 | `TheLieuTrinh-ChiTiet` | `/spa/cards/:id` | `card.view` | Dịch vụ trong thẻ, lịch sử từng buổi, hành động |
| 12 | `ComboLieuTrinh-Form` | `/spa/packages/:id` | `package.edit` | Dịch vụ + sản phẩm trong gói, giá, hoa hồng, xem trước thẻ |
| 13 | `TheTraTruoc` | `/spa/prepaid` | `prepaid.list` | Trạng thái rỗng, bảng mệnh giá, ví khách |
| 14 | `DichVu-DanhSach` | `/spa/services` | `service.list` | Cảnh báo thời lượng 0 phút, bảng dịch vụ |
| 15 | `DichVu-Form` | `/spa/services/:id` | `service.edit` | Thông tin, hoa hồng 4 vai trò, định mức vật tư |
| 16 | `DanhMuc` | `/spa/categories` | `category.*` | 3 bảng danh mục/nhãn hiệu |
| 17 | `SanPham-DanhSach` | `/spa/products` | `product.list` | Cảnh báo tồn âm, tab loại sản phẩm |
| 18 | `Kho-TonKho` | `/spa/stock` | `stock.list` | Tồn kho, đơn vị quy đổi, panel phiếu nhập |
| 19 | `ThuChi` | `/spa/cash` | `cash.list` | 4 ô kỳ, bảng phiếu, theo phương thức |
| 20 | `NhanVien-DanhSach` | `/spa/staff` | `staff.list` | Bảng nhân viên, form hồ sơ, cảnh báo rủi ro tài khoản chung |
| 21 | `PhanQuyen` | `/spa/roles` | `role.view` | 9 nhóm, ma trận 412 quyền, nhóm quyền nhạy cảm |
| 22 | `BaoCao-DoanhThu` | `/spa/reports/revenue` | `report.revenue` | 5 phần đúng thứ tự báo cáo cũ, biểu đồ 12 tháng |
| 23 | `Mobile-KTV` | `/spa/m` | `appointment.list` | App KTV: ca, lịch hôm nay, buổi đang làm, trừ buổi |

## 4. Component

Dùng shadcn/radix đã có trong `apps/web`, không tự viết lại:

| Mẫu trong thiết kế | Component |
|---|---|
| Thẻ | `Card` |
| Nút chính / phụ | `Button` variant `default` / `outline` |
| Pill trạng thái | `Badge` + biến thể màu theo `04-business-rules.md` |
| Bảng | `Table` + TanStack Table cho sắp xếp, phân trang |
| Chip lọc | `ToggleGroup` |
| Tab | `Tabs` |
| Ô nhập, chọn | `Input`, `Select`, `Combobox` |
| Panel bên | `Sheet` |
| Hộp thoại xác nhận | `AlertDialog` — bắt buộc cho hoàn tiền, hủy buổi, xóa phiếu |
| Thông báo | `sonner` toast |
| Biểu đồ | `recharts` |
| Icon | `lucide-react` |

Lịch hẹn: tự dựng bằng CSS grid (cột = KTV, hàng = khung 30 phút), không kéo thư viện lịch ngoài.

## 5. Trạng thái phải có cho mọi màn

Mỗi danh sách cần 4 trạng thái, thiết kế đã vẽ sẵn ở màn `TheTraTruoc` làm mẫu:

1. **Đang tải** — skeleton đúng hình dạng bảng, không phải spinner giữa màn.
2. **Rỗng lần đầu** — nói rõ chưa có gì, vì sao, và một nút để bắt đầu.
3. **Rỗng do bộ lọc** — nói rõ bộ lọc nào đang chặn, kèm nút xóa lọc.
4. **Lỗi** — nói cái gì hỏng và làm gì tiếp, có nút thử lại.

## 6. Tiếng Việt / tiếng Anh

Mọi chuỗi đi qua `apps/web/src/i18n/spa.ts` theo đúng mẫu các file i18n hiện có. Tiếng Việt là bản gốc.
Định dạng số: `1.234.567đ` (dấu chấm ngăn nghìn). Ngày: `dd/MM/yyyy`, giờ `HH:mm`.
Dùng `font-variant-numeric: tabular-nums` cho mọi cột số để các hàng thẳng cột.

## 7. Thứ tự dựng màn

Làm theo luồng tiền, không làm theo menu:

1. Khách hàng (danh sách + form + hồ sơ)
2. Dịch vụ, sản phẩm, danh mục
3. POS + đơn hàng + thanh toán
4. Thẻ liệu trình + trừ buổi
5. Lịch hẹn
6. Kho
7. Báo cáo + thu chi
8. Đội ngũ + phân quyền
9. App KTV mobile
