# Sản phẩm & dịch vụ

Mỗi sản phẩm là một thư mục. Tên thư mục là mã sản phẩm: chữ thường không dấu, nối bằng gạch ngang (`khoa-hoc-ai-ban-hang`).

Bot bán hàng trên Zalo đọc các sản phẩm có `trang_thai: dang-ban` hoặc `sap-mo` để tư vấn và báo giá. Viết sao cho một nhân viên mới đọc xong là tư vấn được: khách là ai, đau ở đâu, sản phẩm giải quyết thế nào, giá bao nhiêu, khách hay hỏi gì, khách hay từ chối vì sao.

## index.md

Phần đầu file nằm giữa hai dòng `---` (frontmatter). Phần sau là nội dung bán hàng viết tự do.

```yaml
---
ten: Tên sản phẩm                # bắt buộc
loai: khoa-hoc                   # trùng tên một file trong _mau/
nhan_loai: Khoá học              # tên loại hiện trong app (tuỳ chọn)
trang_thai: dang-ban             # dang-ban | sap-mo | tam-dung | ngung
gia: 2990000                     # số, không dấu chấm cũng được: "2.990.000"
gia_goc: 4990000                 # giá trước giảm (tuỳ chọn)
don_vi: khoá                     # hiện sau giá: 2.990.000đ/khoá
mo_ta_ngan: Một câu nói sản phẩm giúp ai làm được gì
doi_tuong: Khách phù hợp nhất
link: https://trang-dang-ky      # bot gửi link này khi khách muốn mua
tags: [ai, ban-hang]
thu_tu: 1                        # số nhỏ hiện trước
anh: anh-bia.jpg                 # ảnh bìa trong thư mục sản phẩm (tuỳ chọn)
thong_tin:                       # nhãn tự do, viết tiếng Việt có dấu thoải mái
  Hình thức: Online qua Zoom
  Số buổi: 8 buổi
goi:                             # các gói giá (tuỳ chọn)
  - ten: Cơ bản
    gia: 2990000
    mo_ta: Học nhóm, xem lại video
---
```

Lưu ý: giá trị nào có dấu hai chấm kèm khoảng trắng (`: `) ở giữa câu thì bọc trong ngoặc kép, ví dụ `mo_ta_ngan: "Làm từ A đến Z: viết, cài, bàn giao"`. Không bọc thì app báo "YAML lỗi" và sản phẩm không hiện.

Gợi ý các mục trong phần nội dung (dùng `##`): Vấn đề khách gặp, Kết quả sau khi dùng, Bao gồm những gì, Vì sao chọn mình, Bảo hành / cam kết, Câu hỏi thường gặp, Xử lý từ chối.

Chỉ ghi khuyến mãi, quà tặng, cam kết mà mình thật sự giữ được. Bot chỉ được hứa những gì có trong file.

## Ảnh bìa

Đặt file `anh-bia.png` (hoặc `.jpg`, `.webp`) vào thư mục sản phẩm là app tự hiện, không cần khai báo `anh`. Chưa có ảnh thì mở sản phẩm trong app, bấm "Tạo ảnh bằng Codex": Codex vẽ ảnh theo tên và mô tả, cùng một phong cách cho cả danh mục, lưu thành `anh-bia.png`. Cần đã chạy `codex login` trên máy.

## File thêm trong thư mục sản phẩm

Mọi file `.md` khác `index.md` hiện thành một tab trong app và bot cũng đọc. Dòng `# Tiêu đề` đầu file là tên tab. Ví dụ: `faq.md`, `xu-ly-tu-choi.md`, `kich-ban-chot.md`, `cam-nhan-khach.md`.

## Ngành khác: tự thêm loại sản phẩm

App không cố định loại. Muốn bán bất động sản, spa, nha khoa, đồ handmade…:

1. Tạo file `_mau/<ma-loai>.md`, ví dụ `_mau/spa.md`. Chép một mẫu có sẵn rồi sửa: đặt `loai: spa`, `nhan_loai: Liệu trình spa`, đổi các nhãn trong `thong_tin` cho hợp ngành (Thời gian một buổi, Số buổi trong liệu trình, Phù hợp loại da…), đổi các mục `##` gợi ý.
2. Mở app, bấm "Thêm", loại mới đã có trong danh sách.

Nhờ AI làm hộ cũng được. Đưa nó file README này và nói: "Tạo mẫu `_mau/<ma-loai>.md` cho ngành <ngành của bạn>, giữ đúng các trường frontmatter, đổi `thong_tin` và các mục nội dung cho hợp ngành, rồi tạo 1 sản phẩm ví dụ."
