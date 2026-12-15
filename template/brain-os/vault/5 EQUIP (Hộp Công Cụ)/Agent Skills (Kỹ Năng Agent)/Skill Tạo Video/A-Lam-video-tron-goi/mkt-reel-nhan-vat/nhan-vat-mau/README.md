# Bộ nhân vật mẫu — Tony Hoang

> **Chỉ để chạy thử và xem cách bộ được sắp xếp.** Đây là nhân vật gốc vẽ từ chân dung của Tony Hoang. Video bạn đăng công khai dùng **nhân vật của bạn** — tạo theo `references/tao-nhan-vat.md`, cùng cấu trúc thư mục này.

Nhân vật gốc của Tony Hoang (không chép nhân vật kênh khác): Codex vẽ ngày 29/10/2026 từ ảnh chân dung đã duyệt. Vest navy `#131628`, sơ mi xanh nhạt, ghim cài áo tím `#6F00FF`; nét viền navy dày, đổ bóng 2 tông, đầu hơi to, nửa người cắt ngang ngực để đứng ở đáy khung 9:16.

Dùng trong skill `mkt-reel-nhan-vat` (Reel danh sách có nhân vật dẫn). Video đầu tiên: *9 repo GitHub thay phần mềm trả phí*.

## Thư mục

| Thư mục | Có gì |
|---|---|
| `bo/<tư thế>-goc.png` | Tư thế đã cắt, khung vuông 1024, nền trắng, đáy người chạm đáy khung — ảnh gốc để Codex sửa miệng / mắt |
| `bo/<tư thế>.png` | Thân, nền trong — lớp dưới cùng khi dựng |
| `bo/<tư thế>-mieng-<dạng>.png` · `-mat-nham.png` | Miếng vá RGBA chỉ vùng miệng / mắt, mép mờ theo đúng vùng đổi — bật / tắt từng hình để nhép môi, chớp mắt |
| `bo/vung.json` | Toạ độ từng miếng vá trong khung 1024 · `_neo` = tâm miệng từng tư thế (đặt các tư thế cùng một chỗ) |
| `bo/cat.json` | Hệ số phóng khi cắt từ tờ gốc (đầu trên tờ gốc cùng cỡ → cỡ hiện = hằng số / hệ số) |

## Tư thế đang có (15 có miệng)

| Tư thế | Dạng miệng | Mắt nhắm | Dùng khi |
|---|---|---|---|
| `gioi-thieu` | 8 | có | ngửa tay giới thiệu — câu mô tả |
| `chi-len` | 8 | có | chỉ tay lên nội dung — câu gọi tên mục |
| `like` | 8 | có | giơ ngón cái — chốt mục, câu cuối |
| `vay-chao` | 4 | có | vẫy chào mở đầu |
| `buon` | 4 | có | chuyện tốn tiền, khó khăn |
| `soc` | 4 | có | con số gây sốc, "wow" |
| `an-mung` | 4 | không (mắt đã híp) | tin vui, kêu gọi |
| `nhun-vai` | 4 | có | lưu ý, "chưa nên vội" |
| `xuc-dong` | chưa cắt miệng | — | (tay đặt lên ngực) — cắt khi cần |
| `cam-dien-thoai` | 4 | có | giơ điện thoại (màn trống) + chỉ vào — mở video về app / điện thoại |
| `dien-thoai-wow` | 4 | có | hai tay cầm điện thoại, ngạc nhiên — "nó tự làm được" |
| `dien-thoai-like` | 4 | có | cầm điện thoại + like — kêu gọi bình luận |
| `gio-ngon` | 4 | có | giơ một ngón — "một lưu ý", "theo số liệu…" |
| `chi-ngang` · `khoanh-tay` | chưa cắt miệng | — | chỉ sang trái · khoanh tay tự tin (chỉ có `-goc.png`) — cắt khi cần |
| `dieu-khien-tv` | 4 | có | cầm điều khiển TV chĩa lên trái — các bước làm trên TV |
| `chi-xuong` | 4 (khép = ảnh gốc) | có | chỉ xuống trái — laptop / terminal góc trái dưới |
| `ba-ngon` | 4 (khép = ảnh gốc) | có | giơ 3 ngón — "bước ba", "3 bước" |
| `suy-nghi` · `ok-tay` | chưa cắt miệng | — | tay chống cằm suy nghĩ · ra dấu OK (chỉ có `-goc.png`) — cắt khi cần |

8 dạng miệng (theo mốc Rhubarb A–H): `dong` khép · `he` hé · `mo` mở vừa · `tron` tròn · `rang` lộ răng (i/e/s) · `chu` chu môi (u/w) · `rang-moi` răng chạm môi (ph/v) · `luoi` thấy lưỡi (l/n). Tư thế 4 dạng dùng dạng gần nhất cho 4 dạng còn lại.

**Kiểu miệng doanh nhân** — Tác giả dặn 29/10/2026: “miệng đang hơi to quá rồi, làm cho giống doanh nhân ý”: miệng nhỏ, không thấy lưỡi (trừ `luoi` rất nhẹ), không chu môi kiểu hôn. Bản miệng to cũ (`mieng-he`, `mieng-mo`, `mieng-tron` v1) không dùng.

Thêm tư thế / dạng miệng: `references/tao-nhan-vat.md` mục 12.
