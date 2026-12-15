# Bố cục đo từ mẫu (khung 1080x1920, 30 fps)

## Nền
- Giấy kẻ ô sáng, màu nền ≈ #ECEBE8 có vân giấy nhẹ, ô lớn chu kỳ **245 px** (đường dọc chính x = 48, 293, 538, 783, 1029), ô nhỏ 49 px, nét ô lớn đậm hơn ô nhỏ; vài cung tròn mảnh như giấy vẽ kỹ thuật ở góc trên.
- Nền **cuộn dọc chậm** liên tục (khoảng 20–30 px/giây) — làm bằng 1 lớp lặp `background-position` tween theo thời gian.

## Bốn loại khung
| Mã | Khi nào | Bố cục |
|---|---|---|
| **S** | câu số liệu, hook | Thẻ trình duyệt trên (x 105–975, y ≈170–650), phụ đề tâm **y 1062**, khung chọn **x 105–975, y 1335–1920** nền xám studio, Tony tách nền đè lên, **đỉnh đầu y ≈ 1140**, đầu rộng ~300–330 px |
| **F** | câu chốt hook, CTA | Tony toàn màn hình, cận mặt (zoom 1.35 neo y 500), phụ đề trắng có bóng tâm y ≈ 1310 |
| **B** | "Number one: X", câu lợi ích | Thanh "Plugin No N" (chữ đậm ~40 px, tâm y ≈ 130) + hàng ô số 1..N (ô 56 px bo 10: đã qua = đen, đang nói = xanh #128AFB, chưa tới = xám nhạt); thẻ trình duyệt lớn x 0–1080 hoặc 105–975, y ≈ 200–1290; phụ đề tâm **y ≈ 1412** |
| **C** | CTA | chữ "comment" BoldItalic ~72 px màu mực, dưới là chữ khoá trong hộp xanh |

Chuyển giữa các khung là **cắt thẳng**, không hiệu ứng chuyển. Mở đầu 0–0,37 s: Tony tách nền đứng trên nền giấy, khung chọn mọc từ nhỏ (góc dưới trái) lên đủ cỡ, giữ tỉ lệ ~1.49.

## Khung chọn (S)
- Viền **#128AFB**, dày 5 px; tay nắm vuông trắng 18 px viền xanh 3 px ở 2 góc trên, giữa cạnh trên, giữa 2 cạnh bên.
- Bên trong là khung hình Tony (nền xám) cùng phép biến đổi với Tony tách nền → nhìn như Tony bước ra khỏi khung.
- Thứ tự lớp: nền giấy → khung Tony trong khung chọn → viền + tay nắm → Tony tách nền → phụ đề.

## Thẻ trình duyệt
- Bo góc 14 px, bóng mềm (0 18px 40px rgba(0,0,0,.18)), thanh tiêu đề sáng có 3 chấm đỏ-vàng-xanh, 1 tab (favicon + tiêu đề trang), thanh địa chỉ có URL thật.
- Nội dung: ảnh chụp 2x hoặc clip cuộn trang. Hiệu ứng trong thẻ: cuộn chậm, **tô chọn chữ xanh** đúng câu đang nói (nền #128AFB, chữ trắng), zoom vào số liệu (vd "61.1k stars" trong hộp xanh), con trỏ chuột di và click.

## Phụ đề
- Be Vietnam Pro Bold (bản EN mẫu dùng font không chân đậm tương tự) **83 px**, màu mực #171818 trên nền giấy; 1–3 từ một cụm, theo mốc từng từ.
- Từ khoá (tên công cụ, số, chữ khoá CTA, "one…five") trong **hộp xanh #128AFB bo 16, đệm 20 px, chữ trắng**; từ khoá luôn kết thúc cụm.
- Trên khung F: chữ trắng có bóng đen nhẹ.

## SFX gợi ý (lấy từ thư viện `media-use` qua `tai-san.sh`)
- click nhẹ: mỗi lần con trỏ click, mỗi lần đổi ô số Plugin No
- whoosh ngắn: mỗi lần cắt sang mục mới
- pop: hộp từ khoá xuất hiện (không quá 1 lần / 1,5 s)
- swoosh lên: khung chọn mọc lúc mở đầu
- Mức SFX thấp hơn giọng 10–14 dB; nhạc nền lo-fi/tech nhẹ thấp hơn giọng ~24 dB.
