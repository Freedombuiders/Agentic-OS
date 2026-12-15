# Thương hiệu của bạn — điền một lần, AI đọc trước mỗi video

AI đọc tệp này ở bước 0 của `SKILL.md`. Cột *Ví dụ* là thương hiệu của tác giả (Tony Hoang) — thay bằng của bạn. Chưa điền thì AI hỏi bạn từng ô, kèm gợi ý a / b / c.

## 1. Màu và tên — máy đọc (`thuong-hieu.json`)

| Ô trong `thuong-hieu.json` | Dùng ở đâu | Ví dụ |
|---|---|---|
| `ten` | tên trên thẻ tin nhắn, chữ cái avatar | Tony Hoang |
| `nhan` | nhãn góc trên suốt video, dạng `TÊN / CHỦ ĐỀ` | TONY HOANG / AI & GROWTH |
| `mau_chinh` | khối tô từ khoá, nút, điểm nhấn — màu chính thương hiệu | `#6F00FF` (tím) |
| `mau_chinh_nhat` | nền nhạt của khối nhấn | `#F1E8FF` |
| `mau_chinh_sang` | màu nhấn trên nền tối (nét cảm xúc, chữ) | `#C9A7FF` |
| `mau_chinh_vua` | màu nhấn phụ (viền, chấm) | `#8A5CFF` |
| `mau_dam` | chữ, viền, phụ đề hộp — màu đậm thương hiệu | `#131628` (navy) |

Có `<project>/thuong-hieu.json` thì `build/dung.py` đổi các màu, tên mặc định sang của bạn lúc ghi `index.html`; không có tệp thì giữ thương hiệu mặc định. Màu khác trong khuôn (xám, đỏ báo lỗi, màu logo hãng) giữ nguyên.

Font: khuôn chỉ dùng **Be Vietnam Pro** (miễn phí, đủ dấu tiếng Việt, `tai-san.sh` tự tải).

## 2. Giọng văn — AI đọc khi viết lời

| Mục | Điền gì | Ví dụ |
|---|---|---|
| Xưng / gọi | người dẫn xưng gì, gọi người xem là gì | xưng **Tony**, gọi **anh chị** — không "tôi / mình / bạn" |
| Chức danh / một câu giới thiệu | | Kiến Trúc Sư Hệ Thống Tăng Trưởng |
| Ba nét giọng | | gần gũi · thực chiến · có hệ thống |
| Từ không dùng | | "cổ chai" → nói "điểm nghẽn" |
| Câu kêu gọi chữ khoá | mẫu câu cuối video | "Bình luận **REPO**, Tony gửi anh chị đủ 9 link." · "Lưu lại để dùng dần nhé!" |

## 3. Nhân vật, giọng đọc, đoạn kết

| Mục | Ở đâu | Ví dụ |
|---|---|---|
| Bộ nhân vật | thư mục `bo/` của bạn (tạo theo `references/tao-nhan-vat.md`) | `nhan-vat-mau/bo/` (chỉ để chạy thử) |
| Giọng đọc | `LUCYLAB_API_KEY` + `LUCYLAB_VOICE_ID` trong `<skill>/.env` | giọng LucyLab đã chọn, speed 1.12 |
| Đoạn kết 3 giây | `<skill>/assets/outro.mp4` (tuỳ — không có thì bỏ qua) | avatar + "+ Theo dõi" + "Để nhận tin tức AI mới nhất" |
| Thư mục lưu video | `<THƯ MỤC VIDEO>` — máy, Google Drive, Dropbox… | `My Drive/Hoang Video/` |
