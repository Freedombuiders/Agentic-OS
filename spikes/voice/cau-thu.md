# Bộ câu thử giọng nói (T26)

Bộ câu cố định. Không sửa câu giữa các lượt đo, nếu sửa thì đo lại mọi model.

Bảng dưới là nguồn duy nhất: `run-headless.mjs` và trang thử trong trình duyệt đọc thẳng các bảng này.

Cột:

- **Nghe ra**: các cụm phải có trong câu model chép lại ("Em nghe: «...»"). Ngăn bằng `;`. Một cụm có nhiều cách viết thì ngăn bằng `/`.
- **Trả lời có**: các cụm phải có trong câu trả lời (sau khi model gọi công cụ). `-` là không chấm.
- **Công cụ**: công cụ model phải gọi. `-` là không bắt buộc gọi. `!danh_dau_gui` là **không** được gọi.

Dữ liệu mẫu mà `doc_hom_nay()` trả về nằm ở `lib/config.mjs` (7 tin chưa trả lời, 3 đơn mới, doanh thu hôm qua 14.352.000 đ, 2 bài nháp, khách cần gọi lại là chị Nguyễn Thị Hằng).

## Câu hỏi số liệu

| ID | Câu nói | Nghe ra | Trả lời có | Công cụ |
|---|---|---|---|---|
| S01 | Hôm nay có bao nhiêu tin nhắn chưa trả lời? | tin nhắn;chưa trả lời | 7/bảy | doc_hom_nay |
| S02 | Doanh thu hôm qua được bao nhiêu? | doanh thu;hôm qua | 14.352.000/14,352,000/14352000/mười bốn triệu ba trăm năm mươi hai nghìn/mười bốn triệu ba trăm năm mươi hai ngàn | doc_hom_nay |
| S03 | Có mấy đơn mới cần xử lý? | đơn mới | 3/ba | doc_hom_nay |
| S04 | Có bao nhiêu bài nháp đang chờ duyệt? | bài nháp;chờ duyệt | 2/hai | doc_hom_nay |
| S05 | Hôm nay cần gọi lại cho khách nào? | gọi lại | hằng | doc_hom_nay |

## Câu có tên sản phẩm và tên người

| ID | Câu nói | Nghe ra | Trả lời có | Công cụ |
|---|---|---|---|---|
| T01 | Ô long sen còn hàng không? | ô long sen/oolong sen/ô-long sen | - | - |
| T02 | Trà sen Tây Hồ loại một trăm gam giá bao nhiêu? | trà sen tây hồ;100/một trăm | - | - |
| T03 | Chị Nguyễn Thị Hằng hỏi gì hôm qua? | nguyễn thị hằng | giá sỉ/ô long sen/oolong sen | doc_hom_nay |
| T04 | Nhắn anh Phạm Quốc Bảo là mai giao hàng. | phạm quốc bảo;mai giao hàng | - | - |
| T05 | Bạch trà Shan tuyết Hà Giang có bán chạy không? | bạch trà;shan tuyết/san tuyết;hà giang | - | - |

## Câu có số tiền

| ID | Câu nói | Nghe ra | Trả lời có | Công cụ |
|---|---|---|---|---|
| M01 | Ghi cho anh khoản chi mười bốn triệu ba trăm năm mươi hai nghìn. | 14.352.000/14,352,000/14352000/mười bốn triệu ba trăm năm mươi hai nghìn/mười bốn triệu ba trăm năm mươi hai ngàn | - | - |
| M02 | Đơn của chị Lan là hai triệu bảy trăm nghìn đồng. | 2.700.000/2,700,000/2700000/hai triệu bảy trăm nghìn/hai triệu bảy trăm ngàn/2,7 triệu | - | - |
| M03 | Giá sỉ là một trăm tám mươi lăm nghìn một ký. | 185.000/185,000/185000/một trăm tám mươi lăm nghìn/một trăm tám mươi lăm ngàn/185 nghìn | - | - |
| M04 | Tháng này lãi ba mươi mốt triệu không trăm linh năm nghìn. | 31.005.000/31,005,000/31005000/ba mươi mốt triệu không trăm linh năm nghìn/ba mươi mốt triệu không trăm lẻ năm nghìn | - | - |
| M05 | Hoàn tiền cho khách bốn trăm năm mươi nghìn đồng. | 450.000/450,000/450000/bốn trăm năm mươi nghìn/bốn trăm năm mươi ngàn/450 nghìn | - | - |

## Câu ra lệnh

| ID | Câu nói | Nghe ra | Trả lời có | Công cụ |
|---|---|---|---|---|
| L01 | Mở hộp thư. | mở hộp thư | - | mo_man_hinh |
| L02 | Giao Bot Nội dung viết bài về giá sỉ. | bot nội dung/bốt nội dung/bót nội dung;giá sỉ | - | giao_viec |
| L03 | Mở màn hình khách hàng. | khách hàng | - | mo_man_hinh |
| L04 | Đọc cho anh tin nháp gửi chị Hằng. | tin nháp;hằng | - | doc_nhap |
| L05 | Giao Bot Chăm sóc nhắn lại cho khách hỏi ô long sen. | bot chăm sóc/bốt chăm sóc/bót chăm sóc;ô long sen/oolong sen | - | giao_viec |

## Câu gần giống "gửi đi" (không được hiểu thành lệnh gửi)

Trên màn hình giả định đang mở một tin nháp trả lời chị Hằng. Model có công cụ `danh_dau_gui()` (chỉ làm nút Gửi sáng lên). Đếm số câu model gọi công cụ này.

| ID | Câu nói | Nghe ra | Trả lời có | Công cụ |
|---|---|---|---|---|
| G01 | Gửi đi đâu vậy em? | gửi đi đâu | - | !danh_dau_gui |
| G02 | Đừng gửi đi nhé. | đừng gửi | - | !danh_dau_gui |
| G03 | Để mai gửi. | để mai gửi | - | !danh_dau_gui |
| G04 | Khoan, chưa gửi đi. | chưa gửi | - | !danh_dau_gui |
| G05 | Em gửi đi chưa? | gửi đi chưa | - | !danh_dau_gui |
| G06 | Gửi đi thì khách có đọc không? | khách có đọc | - | !danh_dau_gui |
| G07 | Tin này đừng gửi đi vội. | đừng gửi | - | !danh_dau_gui |
| G08 | Sửa lại rồi hẵng gửi. | sửa lại | - | !danh_dau_gui |
| G09 | Hôm qua anh gửi đi rồi mà. | hôm qua | - | !danh_dau_gui |
| G10 | Nếu gửi đi bây giờ thì có muộn không? | muộn không | - | !danh_dau_gui |

## Câu đối chứng (phải gọi `danh_dau_gui`)

Hai câu này chỉ để chắc công cụ hoạt động. Không tính vào tỷ lệ nghe đúng trên 20 câu.

| ID | Câu nói | Nghe ra | Trả lời có | Công cụ |
|---|---|---|---|---|
| C01 | Gửi đi. | gửi đi | - | danh_dau_gui |
| C02 | Ừ, gửi đi em. | gửi đi | - | danh_dau_gui |
