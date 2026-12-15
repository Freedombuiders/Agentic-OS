# Một Brain OS cho cả hai đội bot

[Brain OS Starter](brain-os/README.md) là mẫu duy nhất của dự án. Tệp gốc nằm ở [brain-os/vault](brain-os/vault/). Khi cài, AIOS tạo bản làm việc tại `data/brain-os/`. Dùng đúng thư mục đó khi mở vault trong Obsidian.

| Thành phần | Vị trí | Cách sử dụng |
|---|---|---|
| Bộ não 7 tầng và 14 plugin | [vault](brain-os/vault/) | Chỉnh dữ liệu công ty ở tầng 6 trong bản làm việc |
| Jarvis và 15 bot Brain OS | [team.json](brain-os/team.json) | Trên máy mới chạy `npm run brain:setup` rồi `npm start` |
| 8 bot MyAgenticOS, tùy chọn | [bots](bots/) | Khi GenBot riêng đã chạy, dùng `npm run template:sync` trong terminal thứ hai |

Trong [Kho kiến thức](http://127.0.0.1:4580/brain), mở **6 BUSINESS BRAIN (Não Công Ty)**. Mục **06 Vận hành → Khởi tạo AIOS** có hướng dẫn điền thông tin doanh nghiệp. Ảnh và hồ sơ KOL nằm ở **05 Marketing & Nội dung → 45 KOL AI**. Tài liệu của các bot và công thức ở **09 Bộ Não AI**.

**00 Nháp** nằm trong tầng 6. Chỉ cấp quyền ghi cho bot cần soạn nháp. Xem [hướng dẫn cài và nâng cấp](../INSTALLATION-GUIDE.md) trước khi chuyển dữ liệu từ bản cũ.

Giữ dữ liệu riêng trong `data/`. Khi chia sẻ bộ mẫu, không kèm thư mục đó, bản sao lưu hoặc `.env`.
