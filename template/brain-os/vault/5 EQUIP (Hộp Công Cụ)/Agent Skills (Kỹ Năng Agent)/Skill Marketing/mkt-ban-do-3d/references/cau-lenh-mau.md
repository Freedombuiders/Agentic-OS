# Câu lệnh mẫu — quà chữ khoá BẢN ĐỒ

Đây là quà gửi người bình luận **BẢN ĐỒ** dưới video *Toàn cảnh đường sắt tốc độ cao Hà Nội – Hạ Long qua bản đồ 3D* (đăng ngày 11/11/2026, https://www.facebook.com/reel/2993319377708004/).

- Người nhận dán nguyên khối dưới vào Claude Code (hoặc Codex) trên máy có Node, Python, ffmpeg và Chrome.
- Câu lệnh này không phụ thuộc skill của Tony.
- Sửa dòng trong [ngoặc vuông] cho tuyến của mình.

Tin nhắn riêng gửi kèm (giọng Tony):

> Chào anh chị, Tony gửi câu lệnh làm video bản đồ 3D như video tuyến Hà Nội – Hạ Long. Anh chị mở Claude Code, dán nguyên khối dưới, sửa tên tuyến trong ngoặc vuông là máy tự dựng. Ảnh vệ tinh và dữ liệu tuyến đều miễn phí. Nhớ ghi nguồn số liệu khi đăng nhé.

---

```text
Làm cho tôi một video bản đồ 3D, khổ 1920×1080, 30 khung/giây, dài khoảng [90] giây: bay dọc tuyến [đường sắt tốc độ cao Hà Nội – Hạ Long] trên ảnh vệ tinh, có đoàn tàu 3D chạy trên cầu cạn.

Dữ liệu (chỉ dùng nguồn miễn phí, không cần khoá API):
1. Hướng tuyến: tìm relation OpenStreetMap của tuyến qua Overpass API (overpass-api.de). Relation thường có cả đoạn song song và nhánh phụ, nên chọn chuỗi way liền nhau đi từ ga đầu tới ga cuối và sát các ga nhất. Báo tôi chiều dài và số way đã chọn.
2. Vị trí ga: tìm trên OSM hoặc Nominatim (gọi bằng Python urllib, thêm countrycodes=vn). Ga nào cách tuyến hơn 1 km thì báo tôi.
3. Số liệu (chiều dài, tốc độ, vốn, tiến độ): tìm trên báo chính thống, ghi link nguồn cho từng con số, không tự bịa số.

Dựng hình — một trang HTML:
- MapLibre GL JS 4.7.1 với nền ảnh vệ tinh Esri World Imagery dạng raster. Giảm bão hoà màu −0,4 và độ sáng tối đa 0,72 cho chữ nổi.
- Tuyến làm mượt Chaikin 3 lần, vẽ 2 lớp: lớp phát sáng tím #6F00FF mờ phía dưới, lớp lõi #C9A7FF phía trên. Phần tàu đã đi qua phủ thêm vạch trắng.
- Three.js 0.169 qua custom layer (renderingMode 3d): đoàn tàu 8 toa trắng có sọc tím, mũi thuôn ở cả hai đầu, chạy trên cầu cạn có mặt cầu, vách và trụ.
  - Phóng to tàu theo zoom (chiều dài × 4·2^(0,6·(16,3−zoom))) để luôn nhìn rõ trên màn hình.
  - Chỉ dựng phần cầu nằm quanh máy quay.
- Chữ trên hình (font Be Vietnam Pro):
  - Thẻ ga ở góc trái: ga n/N, km đã đi, tốc độ đoạn đang chạy.
  - Bản đồ nhỏ góc phải trên.
  - Nhãn tên ga trên bản đồ.
  - Thẻ số to bên phải theo lời đọc.
  - Phụ đề chữ trắng 46px trong hộp tối ở đáy.
  - Dòng ghi nguồn "Ảnh vệ tinh: Esri, Maxar · Hướng tuyến: OpenStreetMap · Minh hoạ".
- Viết hàm window.renderAt(t) vẽ đúng khung ở giây t, rồi chờ map 'idle' và mọi ô ảnh tải xong.
- Máy quay: một danh sách khung (giây, km mũi tàu, km tâm máy quay, zoom, pitch, góc lệch so với hướng tàu), nội suy bằng PCHIP cho mượt, không vọt lố. Kịch bản:
  - mở đầu nhìn cả tuyến từ cao;
  - lao xuống sát đoàn tàu;
  - tới mỗi ga thì bay thấp, vòng quanh;
  - đoạn giữa hai ga thì bay cao, tàu chạy nhanh;
  - cuối nhìn lại cả tuyến.

Lời đọc: viết lời thoại tiếng Việt khoảng [90] giây, mỗi câu một đoạn, cho tôi duyệt trước khi tạo giọng. Đặt mốc máy quay theo giây bắt đầu của từng câu trong tệp SRT của giọng đọc. [Nếu chưa có giọng thì chia đều thời gian.]

Xuất video:
- Chụp từng khung bằng puppeteer-core với Chrome có sẵn trên máy (headless, bật GPU). Chạy 3 trình duyệt song song.
- Ô ảnh nào tải lỗi thì tải lại rồi chụp lại khung đó. Khung đã có thì bỏ qua để chạy lại được.
- Ghép bằng ffmpeg (libx264 crf 20, yuv420p) với giọng đọc và nhạc nền nhỏ hơn giọng khoảng 15 dB, chỉnh về −16 LUFS.

Trước khi render cả bài: chụp thử 6 khung ở các mốc chính, ghép thành một tờ để tôi xem, rồi sửa cho tới khi ổn.
```
