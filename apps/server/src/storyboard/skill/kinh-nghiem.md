# Kinh nghiệm Storyboard Video

Mỗi gạch đầu dòng một bài học, kèm bằng chứng. Thêm vào cuối sau mỗi việc (ngày · clip · con số · làm gì).

## 04/12/2026: tập 01 Sơn Toàn Cầu "Sơn đón Tết" (việc mẫu sb_000000000001)

- Flow nói ~3,8 âm tiết/giây, không chừa chỗ trống. C1 viết 62 âm tiết cho 15 s, mất "được lăn lớp đầu tiên" (5 âm tiết cuối). Rút còn ≤ 57 thì C2 nói đủ 57. Trần: 15 s → 57, 7 s → 26.
- Bản v1/v2 (12 clip 8 s, 1 người nói mỗi clip, cắt phóng 115%) nhịp chậm, ít cảnh. Bản v3/v4: 1 clip 15 s = 6–8 cảnh, mỗi cụm lời một cảnh, ~1,7–2 s/cảnh như Tiến Nga (30 cảnh/49 s).
- Khoảng một nửa cảnh là cảnh minh hoạ không mặt đúng danh từ đang nói ("bong cả mảng" → mảng sơn bong; "hàng pha nước" → sơn chảy loãng từ que khuấy; "trời mưa" → mưa trên cửa sổ). Giữ người xem, tiếng người nói vẫn chạy.
- Tờ storyboard làm ảnh tham chiếu thứ 3 làm cú cắt thật bám kế hoạch rất sát (C1: kế hoạch 8 cú cắt, thật 0,79 / 4,12 / 5,58 / 8,0 / 8,62 / 10,42 / 12,29 / 13,5, lệch ≤ 0,1–0,3 s so với mốc theo âm tiết).
- Nhưng Flow đôi khi chép tờ giấy lên màn: C1 0–0,79 s là trang storyboard. Sửa lúc dựng bằng cover {from 0, to 0,79, takeFrom 3,2, zoom 1,2}; tiếng "Khoan chú Tư!" giữ nguyên.
- Flow vẽ ô chữ kiểu storyboard ở đáy khung: C3 ở 1,79–3,29 s và 4,62–7,1 s. Sửa bằng crops keep 0,76 và 0,88 (ô to thì keep thấp). Prompt phải nói "never show a grid, panel borders, numbers, paper or printed text".
- Đuôi lời bị cắt: C1 dừng sau "hẳn" (chữ kế "mới" bị cụt). Cắt ở chỗ chữ kế tiếp BẮT ĐẦU, không cắt giữa chữ. Máy nghe có thể ghi "mới" là chữ cuối còn nghe; kiểm tay trước khi chốt endAfter.
- Whisper hay nghe sai: "phồng rộp" → "phòng rột", "Giêng" → "viên", "củ/cũ", "móc/mốc". So khớp lỏng bỏ dấu; phụ đề sau cùng phải dùng chữ đã sửa tay.
- Clip 03/04 của bản v3 hỏng vì cửa sổ Chrome Flow bị đóng giữa chừng (scene-03/04). Hỏng lúc gõ prompt thì chưa tốn credit; trước khi tạo lại xem lưới Flow (assets) để không trả hai lần.
- Flow nhận tối đa 3 ảnh tham chiếu: 2 nhân vật (asset:Chị Oanh, asset:Chú Tư) + tờ storyboard. Việc > 45 s trả task_id, dùng wait.
- Credit Omni 1.2 Flash 720p: 15 s = 60, 7 s = 21 (3/giây tới 10 s, sau đó 6/giây). Tập 01: 3×60 + 21 = 201 credit.
- `codex exec` vẽ tờ storyboard phải đóng stdin (stdin ignore), nếu không treo chờ "Reading additional input from stdin".
- Tờ storyboard 9:16, lưới 4 cột khi ≥ 7 cảnh, chỉ số khung nhỏ, không chữ khác. Giữ mặt hai nhân vật bằng ảnh tham chiếu 1 và 2.
- Mở đầu bằng cảnh làm sai trong 1 giây đầu (chú Tư lăn sơn đè lên tường phồng, chị Oanh nắm cán chặn lại). Kết "Lưu lại gửi thợ" + hành động Zalo. Cấu trúc 5 luật, mỗi luật ~8 s.
- Chữ luật vàng (#FFE14D viền đen, Arial Bold, y=150) đổi ở cú cắt thật gần mốc kế hoạch nhất (±0,6 s): C1 8,0 s; C2 8,67 s (kế hoạch 8,7); C3 6,9 → bám cú cắt gần. Logo tròn góc phải dưới. Chuẩn âm lượng -14 LUFS (tập 01 đo -13,9).
- Chữ in trên thùng/màn hình điện thoại phải không đọc được, nếu không Flow vẽ chữ sai. Hướng nhãn thùng giữ cố định trong clip.
- Đừng nêu tên vật không muốn thấy: Flow vẽ luôn vật bị nhắc.
- Trang phục cố định trong mọi cảnh: chị Oanh polo navy + quần tối + giày trắng; chú Tư mũ vàng + áo xám bạc + quần dính sơn trắng. Ghi trong cast.outfit.
- Tập 01 dựng ra 51,7 s từ 4 clip (C1 14,7 s sau cắt, C2 15,0, C3 15,0, C4 6,9).
