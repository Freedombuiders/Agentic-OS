# Giải mã công thức thắng: lượt 4–5 (15/12/2026)

Nguồn: 142 video bán giày nữ trong 30 ngày (Kalodata, `kalodata/tong-hop.json`).

## 1. Chọn video theo bằng chứng chuyển đổi

Lượt 0–3 chọn video theo doanh thu, nhưng doanh thu lớn thường chỉ do đốt nhiều tiền quảng cáo. Lần này mình chọn theo
**ROAS quảng cáo** (tiền bán được trên mỗi đồng chạy ads). Đây là số đo trực tiếp nhất cho câu hỏi "video này có làm người ta
mua không". Điều kiện thêm:
- doanh thu từ 40 triệu đồng;
- ưu tiên video có tỷ lệ view từ quảng cáo thấp, vì khi đó chính nội dung kéo được người xem.

Chú ý: Kalodata ghi `ad_revenue_ratio` = 80 cho 85/142 video. Đây là số trần chứ không phải số đo, nên không dùng để tính
doanh thu tự nhiên.

| Video | Kênh | Doanh thu | View | ROAS | % view từ ads | Dạng |
|---|---|---|---|---|---|---|
| 7714989331726830854 | @linh_og | 180 tr | 2,22 tr | **3,61** | 15% | W2: khung đầu gây sốc, lời dẫn liền, cắt nhanh |
| 7712866291886902546 | @qhuy_2901 | 213 tr | 2,98 tr | 3,50 | 7% | Chỉ nhạc, 10 s, góc nhìn từ trên xuống chân trong xe tối |
| 7684640020765936917 | @duongnguyendaily.review | 196 tr | 1,64 tr | 3,16 | **1%** | Hai người đối đáp "đoán giá", một cảnh liền 60 s |
| 7682292939795549461 | @depnamdepgiare.vip | 418 tr | 4,36 tr | 3,20 | 20% | Chỉ nhạc + 2 dòng chữ, tay xoay giày trên mặt đường |
| 7705337157426236679 | @truccc899 | 165 tr | 2,72 tr | 2,86 | 14% | Chỉ chân bước, không lời, 18 s một cảnh |
| 7684917236577996052 | @dung.vy.xinh | 83 tr | 0,99 tr | 2,63 | 17% | Tay cầm giày + lời dẫn nói giá, cắt 2,4 s |
| 7707709874100260103 | @hametsaumuoi | 59 tr | 0,82 tr | 2,57 | 15% | **W1**: người nói cầm giày cạnh mặt + chân mang giày từ sàn (giày JSNB, gần German Trainer nhất) |

Các dạng đối đáp đoán giá, "giá làm giật mình" và "bấm giỏ vàng, giá rẻ" đều xoay quanh giá. Luật Bluewind cấm nói giá, nên
loại. Còn lại 2 công thức có lời nói, dùng được cho Kim Ly:
- **W1**: cùng loại giày, ROAS 2,57.
- **W2**: ROAS cao nhất trong cả 142 video, 3,61.

## 2. W1: "Cầm sát mặt + chân mang giày từ sàn" (@hametsaumuoi, 44,8 s, 8 cảnh)

| Giây | Hình | Lời (tóm tắt) | Vai trò |
|---|---|---|---|
| 0–1,1 | Ngồi, cầm 1 chiếc giày sát má; chiếc kia đặt trên bàn trước mặt | "Chính thức từ bỏ giày fake nha mọi người" | Mở đầu bằng một lập trường, có lời ngay từ 0,0 s |
| 1,1–5,4 | **Cắt sang chân mang giày, máy đặt sát sàn quay ngước lên**, bước dậm tại chỗ | Lời vẫn chạy: "vì giày chính hãng vừa đẹp vừa xinh…" | Cho thấy giày lên chân trông thế nào ngay giây thứ 1 |
| 5,4–11 | Về lại cảnh ngồi, giơ giày lên | Tên hãng, giá trên kênh | Lý do tin |
| 11–13,2 | Chân, góc sàn | (lời chạy tiếp) | Nhịp lại |
| 13,2–18,4 | Cận giày đưa sát máy: da lộn, đường may, lật đế | "nhìn chất lượng cỡ này: da lộn, đường kim mũi chỉ gọn" | Chứng minh bằng chi tiết |
| 18,4–21,1 | Chân xoay một vòng khoe dáng | | Nhịp lại |
| 21–44,8 | Cảnh ngồi dài, tay chỉ đôi giày, cầm dây giày | **Mẹo thật**: "form nhỏ, tăng 1 size"; quà kèm 3 cặp dây; dùng đi học, đi làm; chốt giá | Tăng niềm tin rồi kêu gọi mua |

Số đo:
- Nói 5,5 chữ mỗi giây, nhanh và không có khoảng lặng.
- Trung bình 5,6 s một cảnh. Riêng 21 s đầu có 7 lần cắt, khoảng 3 s một lần, rồi mới về cảnh nói dài.
- Âm lượng -6,7 LUFS (rất to).
- Không có chữ trên màn hình.

Vì sao W1 chuyển đổi:
1. **Mặt người cùng sản phẩm** trong khung đầu, sản phẩm chiếm khoảng 1/3 khung.
2. **Cảnh chân mang giày hiện ngay giây thứ 1.** Người xem thấy giày lên chân trông ra sao trước cả khi nghe giới thiệu.
3. **Lời chạy liền qua các cảnh cắt.** Hình đổi liên tục nhưng câu nói không ngắt, nên người xem không có chỗ để lướt đi.
4. **Bằng chứng chi tiết** đưa sát máy: chất da, đường may, đế.
5. **Một lời khuyên trung thực** (tăng size). Nghe như người đã dùng thật, nên đáng tin hơn quảng cáo.

## 3. W2: "Khung đầu gây sốc + lời dẫn + cắt 2,2 s" (@linh_og, 42,5 s, 19 cảnh)

| Giây | Hình | Lời | Vai trò |
|---|---|---|---|
| 0–0,9 | Mặt mở to mắt, giơ chiếc dép **nhét đầy tiền** sát máy | "Một tờ này mà mẹ không cho mua hả?" | Hình lạ ngay khung 0 khiến người xem dừng lướt |
| 0,9–4,3 | Chạm tay vào dép trên bàn (bàn ướt, có giọt nước) | "Không cho mua thì xin cha đi" | Câu đùa |
| 4,3–19,7 | Cắt khoảng 2 s một lần: cầm cả đôi, chân mang, tay cầm charm, gắn charm | Kể bằng vần: "tờ xanh lá → tờ hồng" (nói giá bằng màu tiền), quà charm | Giá trị, quà |
| 19,7–34 | Đi ngoài trời, cận đế, bóp thân dép | "nhựa EVA đúc nguyên khối… khỏi lo bị xẹp" | Chứng minh bằng chất liệu |
| 34–42,5 | Cầm cả đôi trước ngực, chữ thương hiệu | "tranh thủ vào chốt giá…" | Kêu gọi mua |

Số đo:
- Trung bình 2,24 s một cảnh, cắt 18 lần.
- Lời dẫn đọc đè lên hình (không phải khớp môi), 4,1 chữ mỗi giây.
- Có vần, có giọng đùa.

Vì sao W2 chuyển đổi:
1. Khung 0 là một hình bất thường mà ai lướt qua cũng phải nhìn.
2. Lời dẫn là **một câu chuyện liền mạch có vần**, không phải liệt kê tính năng.
3. Mỗi cảnh chỉ cho thấy một điều.
4. Nhịp cắt nhanh hơn mức mắt quen, nên không có lúc nào nhàm.

Để dùng được cho Bluewind:
- Không nói giá được, nên móc "tiền" phải đổi sang một hình bất thường khác.
- Bluewind không có quà tặng nên không được nhắc quà.
- Chứng minh bằng đế: gum, núm tròn, cao 4 cm.

## 4. Những gì mọi video thắng đều có (đã đo)

| Đặc điểm | 7/7 | Lượt 0–3 của mình |
|---|---|---|
| Có hình hoặc lời ngay từ 0,0 s, không có phần chào | 7/7 | Có |
| Sản phẩm hiện trong khung đầu, chiếm từ 1/3 khung trở lên | 7/7 | Có |
| Cho thấy giày lên chân trong 5 s đầu | 5/7 | V1–V2 không, V8 có |
| Video có lời: lời liền qua các cảnh cắt | 4/4 | **Không**: mỗi clip nói xong mới cắt |
| Có lời: nói từ 4 chữ mỗi giây | 4/4 | Kim Ly khoảng 3,5 |
| Âm lượng to hơn -14 LUFS | 3/7 | -14 |
| Kéo dài trên 40 s | 4/7 | 10–28 s |

Ba chỗ lượt 0–3 thiếu so với video thắng: chưa cho thấy giày lên chân ngay đầu video, lời bị ngắt ở mỗi chỗ cắt, và nói chậm
hơn.
