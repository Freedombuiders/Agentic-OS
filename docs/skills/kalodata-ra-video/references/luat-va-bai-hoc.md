# Luật và bài học sau 6 lượt (Bluewind, 14–15/12/2026)

Gom theo bước của quy trình. Mỗi dòng là thứ đã gặp thật, kèm cách xử lý đã kiểm.

## ① ② Dữ liệu Kalodata

- Chọn video thắng theo **ROAS**, không theo doanh thu (lượt 0–3 chọn theo doanh thu; lượt 4–5 đổi sang ROAS).
- Hầu hết video doanh thu cao đều chạy ads. Đọc cặp `ad_view_ratio` + `ad_revenue_ratio`. Ví dụ @hai1m74review: 10,5% view
  từ ads nhưng 67% doanh thu từ ads.
- `ad_revenue_ratio` = 80 ở 85/142 video là số trần, không phải số đo.
- Link tải video sống khoảng 5 phút và bị giới hạn tần suất ("exceeding traffic control", "Video is being fetched"):
  lấy link ngay trước khi tải, thử lại cách 12 s (`tai_video.py`).
- Vòng lặp tải bằng bash trên Windows bị ký tự CRLF làm sai id, gọi lấy link mãi: mất khoảng 21 điểm. Dùng Python.
- Video chỉ có nhạc thì Whisper bịa lời ("Hãy subscribe cho kênh"): `giai_ma.py` lọc các câu này; video không lời thì đọc
  chữ trên màn hình thay vì lời.
- Không bấm "Tạo khoá" trên trang Kalodata: key cũ mất hiệu lực. Key chỉ nằm ở `~/.config/kalodata/config.toml`.
- Điều khoản Kalodata hạn chế cào dữ liệu và đưa dữ liệu vào AI nếu không có gói Enterprise: dùng CLI/API chính thức,
  không cào trang.

## ④ Kịch bản và luật thương hiệu

- Chỉ dùng thông tin thật của sản phẩm (Bluewind: size 35–40, đế khoảng 4 cm, da trơn + da lộn, sao đục lỗ, đế gum).
- Không giá, không khuyến mãi, không quà, không "êm/không đau chân" nếu thương hiệu cấm.
- KOL AI không nói đã mang/đã dùng. Lời khuyên "tăng size" ngụ ý đã mang → đổi thành mẹo phối đồ.
- Tối đa 2 con số mỗi clip (V1·3 nói "bốn phân… ba phân… ba lăm đến bốn mươi" thì nói lặp). V11 vẫn lọt 3 số: kiểm khi
  viết, không phải sau khi quay.
- Before/after (chiều cao, dáng) làm bằng AI là bằng chứng bịa: để cho clip quay thật.
- Chữ trên hình phải khớp hình đang hiện (V3 ghi "jean, váy, short" khi chỉ có jean; V4 ghi "đế gum" khi đang thấy hông).

## ⑤ Sản xuất

**79AI**
- Omni Flash 1.2: 360 credit/giây; `references` tối đa 8 ảnh; luôn có `idempotency_key` riêng.
- Ảnh tham chiếu của Nano Banana phải ở `subjects`/`references`; để ở `images` thì model vẽ người khác.
- Tải PNG 2,5 MB lên 79AI lỗi SSL: dùng thẳng link CDN của ảnh do 79AI tạo.
- Omni nói khoảng 3,4–3,9 chữ/giây dù dặn "speaks fast". Video thắng nói 4–5,5 → tăng tốc 1,1–1,2 lần khi dựng.
- Clip dài hơn lời → nói lặp câu. Độ dài ≈ số chữ ÷ 3,9 + 0,8 s.
- Bối cảnh tả bằng chữ thì đổi giữa các clip (giá treo, kệ, ghế). Muốn cùng phòng: ảnh khoá làm khung đầu.
- Clip nói hay làm giày trắng hơn mẫu, da lộn mờ: ảnh hero đầu danh sách tham chiếu + chèn cảnh cận.
- Dạng không nhép môi (lời dẫn) chắc ăn hơn dạng nói: 7/7 clip dùng được.
- `gommo_tts_create` không nhận giọng mẫu: muốn giọng riêng cho KOL thì thiết kế giọng ElevenLabs v4 (`gommo_voice_design_create`,
  có phí) rồi dùng lại.
- Giọng "Vy" đọc giọng Bắc; Whisper nghe "xám" thành "sám", "Xai"..., không phải lỗi giọng. Phụ đề dùng chữ kịch bản.

**Google Flow (flow-mcp)**
- Rẻ hơn 79AI khoảng 50 lần (24 credit Flow clip 8 s, 30 credit clip 10 s 720p).
- Tạo song song được: `parallel: true`, tối đa 4 cảnh; mỗi ô về đúng cảnh nhờ prompt Flow lưu.
- Nghỉ giữa hai lần tạo đặt ở `~/.flow-mcp/pause-seconds` (3–8 s).
- flow-mcp nhớ ảnh tham chiếu đã tải lên mỗi dự án: cảnh sau không tải lại.
- Đã từng nhận nhầm clip cũ (giống từng byte): bản vá chỉ nhận ô nằm trên ô cũ đầu tiên, khớp prompt ≥ 80%. Kiểm byte
  khi nghi ngờ.
- Cảnh hai người dùng chung một ảnh tham chiếu bị treo 2/2 lần: tách mỗi người một clip.
- Hộp "Asset list" không đóng che nút Settings: cảnh hỏng trước khi bấm Start, không tốn credit.

**Chung cho prompt**
- Một động tác mỗi clip; "one continuous shot with no cuts"; "No subtitles, no text".
- Chân: "feet stay side by side", tránh bắt chéo.
- Cảnh đế: clip cận đế riêng, cầm sẵn mặt đế, không lật.
- Vật đặt sát vật có sẵn hay bị nuốt: bày sẵn, chỉ máy di chuyển.
- Máy đi ngang qua hai đôi đứng sát nhau làm chân này chen trước chân kia: giữ hai đôi cách xa hoặc quay từng đôi.
- Lấy khung của clip trước làm tham chiếu cho clip sau: áo, tóc, phòng giữ y nguyên.

## Dựng

- `dung.py` khoá `chen` từng treo ffmpeg (overlay nhiều lớp, framesync giữ 1 GB khung hình 22 phút): đã đổi sang cắt
  hình thành đoạn theo số khung rồi nối, tiếng clip chính giữ nguyên.
- File ra đã có không có nghĩa là dựng xong: ffmpeg tạo file ngay khi bắt đầu mã hoá. Chờ dòng "xong" trong log.
- `dung_nhac.py` chuẩn âm hai lượt + giới hạn đỉnh (bản một lượt ra đỉnh +0,1 dBFS, vỡ tiếng).
- Phụ đề đặt ngang ngực (`y: 0.34`) khi quay toàn thân để không che mặt.
- Cần dư khoảng 20% cảnh so với thời lượng: V12 thiếu cảnh chốt, phải tạo thêm 1 clip 4 s.

## ⑥ Kiểm

- `kiem.py` đổi số đọc bằng chữ về chữ số trước khi so lời ("ba lăm" = 35): V1·3 từ 76% lên 98%.
- Điểm khớp lời dưới 90% với giọng Bắc thì đọc bản chép, đừng làm lại ngay.
- Dạng chữ trên hình: `--khung-nguyen` (kiểm dải phụ đề không thấy chữ ở trên).
- Đo lại theo luật của video thắng sau khi dựng: bắt được lỗi mà xem lướt không thấy (giày lên chân 8,1 s).
- Chưa nghe trực tiếp thì ghi rõ. Đọc kỹ chữ dễ sai: "đức huấn" (Whisper nghe "đức hồn").

## Số đo so với video gốc (lượt 4–5)

| Tiêu chí | W1 gốc | V11 | W2 gốc | V12 |
|---|---|---|---|---|
| Giày lên chân | 1,1 s | 0,92 s | 4,3 s | 2,7 s |
| Chữ/giây | 5,5 | 3,8 | 4,1 | 3,9 |
| Số cảnh / giây mỗi cảnh | 8 / 5,6 | 10 / 2,1 | 19 / 2,24 | 13 / 2,1 |
| Độ dài | 44,8 s | 20,9 s | 42,5 s | 27,4 s |

Còn thiếu: nói chưa đủ nhanh, video ngắn hơn bản gốc (4/7 video thắng dài trên 40 s), chưa có giọng riêng cho KOL.
