# Second brain

Thư mục này là "bộ não thứ hai" của doanh nghiệp: kiến thức viết bằng markdown, người đọc được, AI đọc được, mở được bằng Obsidian hay bất kỳ trình soạn thảo nào.

App Founder Agentic OS đọc thẳng các file ở đây. Sửa file xong, quay lại app là thấy, không cần nhập lại.

## Cấu trúc

```
brain/
├─ README.md            file này
└─ san-pham/            sản phẩm & dịch vụ (trang "Sản phẩm & dịch vụ" trong app, bot bán hàng đọc)
   ├─ README.md         quy ước các trường, cách thêm loại sản phẩm mới
   ├─ _mau/             mẫu theo loại: phan-mem.md, khoa-hoc.md, coaching.md, dich-vu.md…
   └─ <ten-san-pham>/   mỗi sản phẩm một thư mục
      ├─ index.md       bắt buộc: thông tin chính + nội dung bán hàng
      └─ *.md           tuỳ ý: faq.md, xu-ly-tu-choi.md, kich-ban-chot.md, cam-nhan-hoc-vien.md…
```

Thư mục hoặc file bắt đầu bằng `_` hay `.` thì app bỏ qua (trừ `_mau/` là nơi chứa mẫu).

## Đặt thư mục ở chỗ khác

Mặc định thư mục nằm ở `data/brain/` trong repo (không đưa lên git). Muốn dùng vault Obsidian có sẵn, thêm vào file `.env` ở gốc repo:

```
AIOS_BRAIN_DIR=~/Obsidian/CongTy
```

App sẽ đọc `~/Obsidian/CongTy/san-pham/`. Lần đầu chưa có thư mục `san-pham/`, app tự tạo kèm mẫu và ví dụ.
