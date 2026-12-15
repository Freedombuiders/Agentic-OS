# Kinh nghiệm — mkt-ban-do-3d

## Số đo

### Lần 1 · 11/11/2026 · *Đường sắt cao tốc Hà Nội – Hạ Long*

Máy Windows 11, Chrome bật GPU d3d11.

| Việc | Số đo |
|---|---|
| Tuyến OSM | relation 20449690 · 13 way → chọn 6 way · 122,1 km (chính thức 120,2 km) · 120 km/h ở 18,8 km đầu |
| Lời | 37 câu · 2.137 ký tự đọc → giọng 99,9 giây ở speed 1.12 (ước 104,8 giây) |
| Sửa 1 câu (số mặt bằng) | tạo giọng riêng câu 30: 4,74 giây, ghép vào giây 79,39, mọi mốc phía sau dời +1,119 giây · render lại 671 khung trong 40 giây |
| Render | 3.052 khung · 3 trình duyệt song song · 140–165 ms/khung mỗi trình duyệt · cả bài khoảng 2,5 phút · 0 ô ảnh lỗi |
| Ghép | bản chính 104,3 giây, 208 MB (crf 20, ảnh vệ tinh nhiều chi tiết nên tệp nặng) · bản 25MB 720p · bản đăng 7,5 Mb/s 94 MB · −16,1 LUFS, đỉnh −3,8 dB |
| Đăng | Rocket: tải lên 94 MB trong 31 giây · `publishNow` → lên Facebook sau khoảng 70 giây |

## Lỗi đã gặp

| Lỗi | Cách sửa (đã đưa vào khuôn / script) |
|---|---|
| Relation OSM có đoạn song song và nhánh phụ, nối hết thì ra 243 km, rồi 172 km | `lay-tuyen.py` chọn chuỗi way đi từ ga đầu tới ga cuối, sát các ga nhất, ngắn nhất |
| Ga ở xa tuyến (Yên Tử cách 5,4 km) bị khuôn bắt nhầm sang km 94 | `lay-tuyen.py` ghi sẵn `km` từng ga, khuôn ưu tiên dùng `km` |
| Tàu đúng tỉ lệ thật thì gần như không thấy | Phóng tàu theo zoom: dài × 4·2^(0,6·(16,3−zoom)); bề ngang = 2 × dài; chiều cao tăng chậm hơn (8,8·2^(0,45·Δz)) để cầu không lơ lửng |
| Cầu cạn rộng như một ống trắng ở zoom 13 | Hệ số 0,72 → 0,6, nửa bề rộng mặt cầu 6 → 3,8 lần chiều ngang |
| Nhìn toàn tuyến: nhãn ga đầu bị HUD che, ga cuối tràn mép | Lề trái `padding.left` 380 px; zoom toàn tuyến 120 km khoảng 9,4–9,6; nhãn ga so le trên/dưới; thu nhỏ 0,8 khi zoom < 12 |
| Thỉnh thoảng ô ảnh Esri báo `ERR_CERT_AUTHORITY_INVALID`, khung có ô đen | `render.mjs` đếm request lỗi; có lỗi thì `reloadTiles()` rồi vẽ lại khung đó (tối đa 4 lần) |
| LucyLab trên Windows: in chữ Việt lỗi `cp1252` ngay sau khi tạo export, mất mã export | `tao-giong.py` chạy con bằng `-X utf8`; mất mã thì gửi lại, server báo "in progress" kèm `existingExportId` (không tốn lượt) |
| `getaddrinfo failed` khi gọi LucyLab (DNS chập chờn) | `tao-giong.py` thử lại tới 8 lần |
| Tên tiện ích hoặc dự án gọi Nominatim qua curl trong Git Bash ra kết quả ở Tây Tạng | Gọi bằng Python urllib, thêm `countrycodes=vn` |
| Overpass 502 hoặc quá giờ khi gửi 7 truy vấn liền | `lay-du-an.py` gom 1 truy vấn rồi phân loại trên máy; `overpass.kumi.systems` lỗi SSL trên máy này, nên dùng `overpass-api.de` + `overpass.private.coffee` |
| Số tiến độ lấy lúc viết lời (tháng 7) đã cũ khi đăng (tháng 11) | Luật 4: tìm lại số tiến độ trước khi tạo giọng và trước khi đăng |
| Bản chính 208 MB vượt giới hạn 200 MB của Rocket | `ghep.sh` làm thêm `dang.mp4` 1080p 7,5 Mb/s (khoảng 95 MB) |
| Mã fanpage trên Rocket đổi (`11754105478250496` → `11776306019401728`) | Luôn gọi `list_social_accounts` trước khi đăng, không chép mã cũ |

## Nhật ký

- **v1.0 · 11/11/2026**: tạo skill. Lệnh của Hoàng: "tao 1 skill de tao ra map nhu vay ? tao them cac dang khac cho rieng viec reviw bds". Gom từ video thật *Đường sắt cao tốc Hà Nội – Hạ Long* (cùng ngày, 2 bản; bản 2 sửa số mặt bằng, đã đăng).
  - **Khuôn chung:** `engine/ban-do.html` đọc `canh.json` + `timeline.json`. Có thêm các lớp vùng, điểm, đường vẽ dần, vòng bán kính và nhà 3D OpenFreeMap cho bất động sản.
  - **Script:** `lay-tuyen.py`, `lay-du-an.py`, `lam-timeline.py` (mốc theo câu `bN`/`eN`), `tao-giong.py`, `khoi-tao.sh`, `chup-thu.sh`, `render.sh`, `ghep.sh`.
  - **5 dạng:** `tuyen` · `du-an` · `ket-noi` · `so-sanh` · `don-song`.
  - **Mẫu:** `vi-du/ha-noi-ha-long` (chạy lại bằng khuôn mới, khung giống bản đã đăng) và `vi-du/du-an-ocean-park`.
