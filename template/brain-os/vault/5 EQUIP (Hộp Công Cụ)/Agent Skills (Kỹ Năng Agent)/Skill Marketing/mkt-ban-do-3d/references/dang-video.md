# 5 dạng video bản đồ 3D

Mọi dạng dùng chung một khuôn: `engine/ban-do.html`. Mỗi video chỉ khác 2 tệp:
- `canh.json`: cảnh có gì (tuyến, vùng, điểm, đường, vòng, thẻ HUD).
- `kich-ban.json`: máy quay bay thế nào và thẻ nào hiện lúc nào.

Các lớp có trong `canh.json`:

| Lớp | Khoá | Lấy bằng | Ghi chú |
|---|---|---|---|
| Tuyến | `tuyen[]`: `ten, line, ga[], km_that, toc_do, tau, cau, mo, net_dut, so_toa` | `lay-tuyen.py` | Tuyến đầu tiên là **tuyến chính**: tàu chạy trên đó, HUD đếm theo nó. `mo: true` = tuyến phụ vẽ mờ. `net_dut: true` = nét đứt (tuyến quy hoạch). |
| Vùng | `vung[]`: `id, ten, phu, vien, mau, nhan` | `lay-du-an.py` | Ranh giới dự án: nền tím mờ, viền trắng phát sáng, nhãn tím to. |
| Điểm | `diem[]`: `id, ten, phu, lon, lat` | `lay-du-an.py` | Tiện ích: thẻ tối chữ trắng kèm chấm tím. |
| Đường | `duong[]`: `id, line` | `lay-du-an.py` (OSRM) | Đường lái xe, vẽ dần theo `ve` trong kịch bản. |
| Vòng | `vong[]`: `id, tam, km[]` | `lay-du-an.py` | Vòng bán kính nét đứt, có nhãn "1 km". |
| HUD | `hud[]`: `tag, big, rows[[k,v]]` · `hud_tuyen: true` | viết tay | Thẻ góc trái. `hud_tuyen` thêm thẻ ga n/N · km · tốc độ. |
| Khác | `nha_3d: true` · `mini: false` · `dem_trai` · `ghi_chu` | | `nha_3d`: nhà 3D từ OpenFreeMap (miễn phí), hiện từ zoom 14. `dem_trai`: lề trái dành cho HUD, mặc định 380 px. |

Mốc thời gian trong `kich-ban.json` ghi theo câu: `"b7"` là lúc câu 7 bắt đầu đọc, `"e7"` là lúc câu 7 đọc xong, `"b7+1.5"` là 1,5 giây sau đó, `"het"` là cuối video. Viết theo câu thì đổi giọng không phải sửa giờ.

Máy quay:
- `c: [lon, lat]` là tâm máy quay theo toạ độ, hoặc `km` là tâm theo tuyến chính.
- `tr` là mũi tàu ở km bao nhiêu.
- `z` là zoom: 9–10 thấy cả tỉnh, 12–13 thấy cả quận, 15–16,5 sát công trình.
- `p` là pitch (độ nghiêng), từ 0 tới 70.
- `b` là góc tuyệt đối, hoặc `off` là góc lệch so với hướng tàu (chỉ dùng khi có tuyến chính).

---

## 1. `tuyen` — bay dọc tuyến hạ tầng

**Dùng khi:** tin đường sắt, metro, cao tốc, vành đai, cầu. Mẫu: `vi-du/ha-noi-ha-long/` (video đã đăng ngày 11/11/2026).

**Lời đọc:**
1. Hook 3 bước, vùng khoá là một con số gây sốc.
2. "Ga số 1: …", mỗi ga 2–4 câu.
3. "Giờ nhìn cả tuyến từ trên cao", rồi vốn, chủ đầu tư, vận hành.
4. Tiến độ, kèm số mới nhất có ngày.
5. Câu hỏi mở.

**Máy quay:**
- Mở đầu toàn tuyến: `z 9.4–9.6`, `p 38–46`, `b` cố định.
- Lao xuống tàu ở câu vùng khoá: `z 16.2`, `p 64`, `off -40`.
- Ở mỗi ga: `z 15.4–15.9`, `p 62–65`, `off` đổi dấu giữa các ga để máy vòng qua lại.
- Giữa hai ga có khung bay cao: `z 12.7–13.2`, `p 52–55`. Tàu chạy nhanh lúc này.
- Ga cuối: tàu dừng, `off` quay 70°.
- Nhìn lại toàn tuyến, `b` cố định. Câu "đi hết tuyến N phút" cho tàu chạy lại từ đầu: đặt hai khung cách nhau 0,02 giây để tàu nhảy về km 0.

**Thẻ:** `the_ten` cho mỗi "Ga số N", `the_so` cho mỗi câu có số.

## 2. `du-an` — review một dự án

**Dùng khi:** giới thiệu một dự án hoặc khu đô thị: quy mô, chủ đầu tư, sản phẩm, giá, pháp lý.

**Dữ liệu:**
- `lay-du-an.py --tim "<tên>"` → `vung` (ranh giới OSM, kèm số ha đo được, **chưa phải số chính thức**).
- Bật `nha_3d: true`.
- `hud`: thẻ dự án gồm chủ đầu tư, quy mô ha, số căn, giá từ … (mọi số có nguồn).

**Lời đọc:**
1. Hook: con số bất ngờ, ví dụ giá hoặc quy mô so với thứ ai cũng biết.
2. Vị trí: "cách Hồ Gươm N km".
3. Quy mô.
4. Sản phẩm và giá.
5. Điểm cộng và điểm trừ (**phải có điểm trừ**, nếu không sẽ thành quảng cáo).
6. Câu hỏi mở.

**Máy quay:**
- Mở từ trung tâm thành phố (`c` ở trung tâm, `z 11`), bay tới dự án (`c` = tâm vùng, `z 14`).
- Bay vòng quanh: 4 khung, `b` tăng mỗi khung 60–90°, `z 15–15.5`, `p 60`.
- Sà xuống một phân khu: `z 16.3`.
- Kéo lên nhìn toàn dự án: `z 13.5`.

**Thẻ:** `the_so` cho ha, số căn, giá. `hien` cho nhãn dự án từ câu nói tên.

## 3. `ket-noi` — tiện ích và kết nối quanh dự án

**Dùng khi:** "ở đây đi đâu mất bao lâu", "bán kính 3 km có gì".

**Dữ liệu:**
- `lay-du-an.py --vong 1,3,5 --duong 5` cho ra:
  - `diem` (tiện ích thật trên OSM, mỗi loại 4 cái gần nhất);
  - `duong` (đường lái xe OSRM, kèm số phút **ước tính, không tính kẹt xe**);
  - `vong`.
- Chọn 4–6 tiện ích đáng nói, xoá bớt điểm thừa trong `canh.json` cho đỡ rối.

**Lời đọc:** mỗi tiện ích một câu, theo dạng "N phút tới <tên> — <ý nghĩa với người mua>". Ghi rõ "lái xe, giờ thấp điểm".

**Máy quay:**
- Đứng trên dự án: `z 13`, `p 50`.
- Từng câu: `ve` đường đi từ `bN` tới `bN+1.8`, `hien` điểm từ `bN`. Máy quay đặt `c` giữa dự án và tiện ích, `z` vừa đủ thấy cả hai (13–14).
- Hiện vòng 1/3/5 km ở câu "bán kính": `hien: {"vong": ["bN","het"]}`.
- Kết: kéo lên thấy cả vòng 5 km.

**Thẻ:** `the_so` = "8 phút", "Vinschool · lái xe".

## 4. `so-sanh` — 2–4 dự án trên một bản đồ

**Dùng khi:** "nên mua A hay B", "3 dự án cùng tầm giá ở phía Đông".

**Dữ liệu:**
- Chạy `lay-du-an.py` cho từng dự án, gộp các `vung` vào một `canh.json`. Đổi `id` thành `du-an-a`, `du-an-b`… và `ten` thành "A · <tên>".
- Thêm `diem` mốc chung (trung tâm thành phố, ga metro).

**Lời đọc:**
1. Hook: cùng tiền, chọn đâu.
2. Mỗi dự án một khối: vị trí, giá/m², điểm mạnh, điểm yếu. Cùng một khung câu cho mọi dự án để người xem dễ so.
3. Bảng tổng kết.
4. Câu hỏi "anh chị chọn đâu".

**Máy quay:**
- Mở thấy tất cả dự án: `z 11–12`.
- Mỗi dự án: bay tới (`z 14.5`), vòng 2 khung.
- Kết: kéo lên thấy tất cả. `the_so` từng dòng: "A · 45 tr/m²", "B · 52 tr/m²"…

## 5. `don-song` — dự án đón sóng hạ tầng

**Dùng khi:** "dự án X hưởng lợi từ tuyến Y sắp mở".

**Dữ liệu:**
- `lay-tuyen.py` cho tuyến hạ tầng. Thêm `net_dut: true` nếu tuyến chưa xây; `tau: true` để vẽ tàu.
- `lay-du-an.py` cho dự án, cùng một `canh.json`.
- Điểm "ga gần nhất", và một `duong` từ dự án tới ga đó.

**Lời đọc:**
1. Hook: "tuyến Y mở năm Z, đất quanh ga …" (phải có số có nguồn; **không hứa tăng giá**).
2. Tuyến Y: dài, tốc độ, tiến độ.
3. Dự án cách ga bao xa, bao nhiêu phút.
4. Rủi ro: tiến độ chậm, giá đã phản ánh chưa.
5. Câu hỏi mở.

**Máy quay:**
- Bay theo tuyến như dạng 1 (rút gọn, 2–3 khung).
- Tới ga gần dự án, quay sang dự án (`c` = tâm vùng).
- `ve` đường từ dự án tới ga.
- Kéo lên thấy cả tuyến lẫn dự án.

---

## Luật nội dung BĐS (thêm vào luật chung)

1. **Không hứa lợi nhuận, không nói "chắc chắn tăng giá".** Chỉ nói số đã có (giá giao dịch, tiến độ) kèm nguồn và ngày.
2. **Ranh giới và diện tích lấy từ OSM chỉ là minh hoạ.** Số ha nói trong lời phải lấy từ quyết định, quy hoạch hoặc chủ đầu tư. Trên hình luôn ghi "Minh hoạ, ranh giới gần đúng".
3. **Thời gian lái xe là ước tính OSRM, không tính kẹt xe.** Trong lời nói "khoảng" và ghi "lái xe".
4. **Có điểm trừ.** Video review không có điểm trừ là quảng cáo. Nếu là video do chủ đầu tư hoặc khách đặt, phải ghi "Hợp tác" trên hình và trong caption.
5. **Giá có ngày:** viết "giá chào bán tháng 10/2026, theo …".
