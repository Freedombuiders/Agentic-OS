# 12 template dạng video (Bluewind German Trainer, 14–15/12/2026)

Mỗi thư mục gồm:
- `prompts.json`: prompt thật đã chạy, đúng tham số. Đường dẫn ảnh đổi thành `ref/<tên>`, ảnh 79AI đổi thành chỗ điền
  (`<ANH_SP_HERO>`, `<ANH_SP_DE>`, `<ANH_SP_MAU_2>`, `<ANH_KOL_MAT>`, `<ANH_KOL_TOAN_THAN>`, `<ANH_KHOA_...>`).
- `dung.json`: cấu hình dựng đúng bản giao (giây cắt, phụ đề, chữ, từ khoá tô vàng, nhạc). Clip đổi thành `clips/<tên>`.
- `kich-ban.md` (11, 12): kịch bản bám video gốc, từng giây.

Đổi sản phẩm: sửa đoạn tả sản phẩm trong prompt (giữ câu "Do not redesign"), lời và phụ đề; giữ nguyên cấu trúc cảnh.

| # | Dạng | Học từ video thắng (Kalodata VN, 30 ngày) | Máy | Thành phẩm | Credit | Độ chắc ăn |
|---|---|---|---|---|---|---|
| 01 | **Cận tay, sờ chất, lật đế** (KOL nói, 3 clip) | @nnqa208: 250 tr đồng, 936 nghìn view | 79AI | 28 s | 14.800 | Cao; clip số nhiều dễ nói lặp |
| 02 | **Máy đặt sàn, hai người trên sofa** (có lời) | @hai1m74review: 84,7 tr, 1,15 tr view, ROAS 3,07 | 79AI | 23 s | 11.200 | Vừa; chuyển động nhiều nhịp hay sai |
| 03 | **POV cầm giày cạnh chân → mang lên** (nhạc + chữ) | @antuephat: 64,4 tr, 205 nghìn view | Flow | 13 s | 48 | Cao nếu chỉ một động tác chân |
| 04 | **Giơ đôi giày, xoay khoe đế** (nhạc + chữ) | @kickz.store11: 60,4 tr, 99% view từ ads | Flow | 16 s | 48 | Rất cao |
| 05 | **KOL mở hộp, có lời** + chèn cận đế | @nnqa208 (mở hộp tại shop) | Flow | 19 s | 114 | Vừa; hộp hay còn đủ đôi khi đã lấy ra |
| 06 | **Hai đôi trên sàn, nhìn từ trên: be hay hồng?** | @_banhmi.99: 157,6 tr, 1,05 tr view | Flow | 10 s | 48 | Cao nếu bày sẵn, chỉ máy di chuyển |
| 07 | **Ba kiểu phối trước gương** (KOL nói) | @antuephat ("jean, váy hay short đều cân") | Flow | 14 s | 72 | Cao |
| 08 | **Hai đứa hai màu** (sofa, mỗi người một clip, cận chân) | @hai1m74review | Flow | 16 s | 72 | Cao khi tách mỗi người một clip |
| 09 | **Soi chi tiết, chỉ sản phẩm, máy lướt cận** | @manhgiaylive2 (mở hộp soi từng chi tiết) | Flow | 21 s | 72 | Rất cao: 4/4 clip đạt lần đầu |
| 10 | **Trả lời bình luận** (khung câu hỏi + KOL nói + chèn cận) | Dạng phổ biến trên TikTok Shop | Flow | 12 s | 48 | Cao |
| 11 | **W1: cầm sát mặt + chân mang giày từ sàn**, lời liền qua 10 cảnh | @hametsaumuoi: ROAS 2,57, 59,4 tr | 79AI | 21 s | 16.200 | Vừa; phòng đổi giữa clip nói |
| 12 | **W2: hook lạ + lời dẫn có vần + cắt 2,1 s** | @linh_og: ROAS 3,61 (cao nhất trong các video giày đã quét), 179,9 tr | 79AI | 27 s | 12.415 | Cao: 7/7 clip không lời dùng được |

## Chọn dạng nào

- Ngân sách ít, cần nhiều video: 04, 09 (chỉ sản phẩm, gần như không hỏng), rồi 03, 06.
- Cần người nói để tạo tin tưởng: 01, 07, 10 (ngắn), 11 (bám công thức có ROAS).
- Muốn khác biệt, dừng lướt mạnh: 12. Đổi "vật lạ" ở khung đầu theo sản phẩm (đế gum → bánh flan).
- Hai màu sản phẩm: 06, 08, 12 (chốt bằng cảnh KOL cầm cả hai màu).

## Cấu trúc từng dạng (giây thành phẩm)

**01** 0–9 KOL nhấc giày khỏi hộp đưa sát máy rồi hạ thấy mặt + câu khen | 9–19 ngón tay vuốt da lộn, xoay thấy sao đục lỗ, lật đế
| 19–28 đặt cả đôi, giơ một chiếc cạnh mặt, kêu gọi bình luận.

**02** 0–9 góc sàn thấp, hai người vắt chân, giày to tiền cảnh, hỏi chọn màu | 9–19 KOL tháo giày đưa sát máy, chỉ chi tiết
| 19–23 hai người đứng dậy, khung thấp thấy hai đôi.

**03** 0–4 POV cầm đôi giày cạnh chân trên vỉa hè (chữ: tên màu + phối gì) | 4–13 chân đã mang giày, bước nhẹ (chữ: chất liệu, kêu gọi).

**04** 0–4 tay giơ đôi trước phông ấm (chữ: tên màu, câu hỏi) | 4–8 xoay từ hông sang đế | 8–16 cận đế riêng (chữ: đế + kêu gọi).

**05** 0–6 KOL mở hộp "hàng về rồi" | 6–11 chỉ chi tiết | 11–19 cận đế + chốt. Clip 2–3 lấy khung clip 1 làm tham chiếu.

**06** 0–2,4 đôi be một mình trên sàn gỗ | 2,4–10 máy lùi thấy cả hai đôi, chữ "be hay hồng?".

**07** ba cảnh trước gương: jean | váy trắng | short, mỗi cảnh một câu của KOL.

**08** 0–4 bạn be trên sofa duỗi chân | 4–8 bạn hồng | 8–12 cận bàn chân | 12–16 mặt đế + câu hỏi chọn màu.

**09** máy lướt cận da lộn → sao đục lỗ → cận đế be → cận đế hồng, nhạc + chữ từng chi tiết.

**10** khung "Bạn hỏi · Ly trả lời" (không bịa tên người hỏi) | KOL nói size | chèn cận đế khi nói "đế".

**11** xem `11-.../kich-ban.md`. Lời KOL là một dải liền, cảnh chân/cận chèn đè hình bằng khoá `chen`:
0 người nói cầm giày sát má → 0,9 chân mang giày từ sàn → về người nói → cận da lộn/sao → lật đế → chân xoay (mẹo phối)
→ chân hồng đúng chữ "hồng phấn" → chốt size + giỏ hàng.

**12** xem `12-.../kich-ban.md` và `cat_theo_loi.py`. 7 clip không lời 4–5 s + lời dẫn đọc liền, cắt hình theo mốc chữ:
hook đĩa đế gum (0) → chân bước tới (2,7) → bật cười → thìa trên đế → bước chân be → vuốt da lộn → sao đục lỗ
→ be trên bàn → đặt hồng cạnh → chân hồng váy xếp ly → nhấc đôi → KOL cầm hai màu "flan này không ăn được đâu nha".

## Lỗi hay gặp theo dạng

| Dạng | Lỗi | Cách tránh |
|---|---|---|
| 01, 11 | Omni nói lặp câu/số, tự cắt cảnh | Clip vừa đủ số chữ; ≤ 2 số mỗi clip |
| 02 | "Đứng lên, bước tới, dừng" thành đứng rồi ngồi lại | Một động tác; hoặc ảnh khung đầu + khung cuối |
| 03 | Chân bắt chéo, tay lạ sau giây 5 | "feet stay side by side", chỉ dùng 0–5 s |
| 05 | Lấy một chiếc ra mà hộp vẫn đủ đôi | Cận đế làm clip riêng; chọn đoạn trước khi lỗi |
| 06 | Đặt đôi hồng cạnh đôi be làm mất một chiếc be | Bày sẵn hai đôi, chỉ máy di chuyển |
| 08 | Hai người chung khung trên Flow treo 2/2 lần | Mỗi người một clip, ảnh tham chiếu nửa người |
| 11 | Phòng đổi giữa clip nói; giày trắng hơn mẫu | Ảnh khoá làm khung đầu từng clip; ảnh hero đầu danh sách |
| 12 | Tay người khác, thìa bay vào, chiếc hồng trôi vào | Soi 4 khung/giây, lấy đoạn sạch; dư 20% cảnh |
