# Chép dữ liệu thô từ lenxysmp.myspa.vn

Hệ thống cũ không có API xuất dữ liệu. Bản thô `data/legacy-myspa/_bundle.json` được chép **trong trình duyệt của chủ**
(chủ tự đăng nhập; không ai gõ hay lưu mật khẩu), chỉ bằng request GET, không bấm lưu/sửa/xoá gì.

| Phần | Trang (GET) | Ghi vào `_bundle.json` |
|---|---|---|
| Danh sách | khách, dịch vụ, sản phẩm, tồn kho, thẻ trả trước (JSON); nhân viên, admin, mệnh giá, thẻ liệu trình, combo, lịch hẹn, đơn, danh mục, nhãn hiệu, loại thu chi, sổ quỹ (HTML, mọi trang phân trang) | `lists.*` |
| Đơn hàng | `/ManageOrder/load_order?load_order=yes&order_id=<base64 id>` (dòng đơn, khách, hồ sơ y tế) + bảng `#tbl_payment_history` ở trang `add_order` (lịch sử thanh toán) | `orders[id].load`, `orders[id].pays` |
| Khách | `/ManageUser/view_member?member_id=<base64>` (form chi tiết) | `members[id].form` |
| Thẻ | `/ManageMBS/edit_card?card_id=<base64>` (số buổi từng dịch vụ) | `cards[id].form` |
| Combo | `/ManageMBS/form_service_card_value?card_id=<id>` | `extra.combos` |
| Dịch vụ / sản phẩm | `/ManageServices/view_service`, `/ManageProduct/view_product` | `extra.services`, `extra.products` |

Dịch vụ và combo đã xoá (đơn/thẻ cũ vẫn trỏ tới) chép tay vào `_supplement.json` từ cùng các trang `view_service` /
`form_service_card_value`.

Ô bảng HTML lưu dạng chuỗi (`"a | b"`) hoặc `{ t: [chữ], ids: { "<hàm>.<tham số>": số } }`: id trong liên kết đã giải
base64 thành số. Không lưu URL, không lưu cookie.

Không có: ảnh trước/sau (chỉ tải qua POST, không gọi), ảnh sản phẩm (hệ thống cũ không có), ghi chú khách (trống).

Ngày cắt chuyển (mục 5, T 20:15): chép lại theo bảng trên, thay `_bundle.json`, rồi
`npx tsx apps/server/src/modules/spa/migration/cli.ts --step=extract` và chạy nạp.
