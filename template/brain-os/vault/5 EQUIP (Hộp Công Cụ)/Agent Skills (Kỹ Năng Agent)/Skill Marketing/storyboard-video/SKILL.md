---
name: storyboard-video
description: "Làm video ngắn nhiều cảnh bằng Google Flow cho chị Oanh (Sơn Toàn Cầu) và các brand SME: viết kịch bản theo cụm lời, vẽ storyboard cho anh Hoàng duyệt, tạo clip Flow, tự kiểm, dựng phim, đề xuất phụ đề."
---

# Storyboard Video: mỗi cảnh minh hoạ đúng cụm từ đang nói

Anh Hoàng giao việc ngay trong chat GenBot (không có màn hình riêng). Mỗi việc có mã `sb_…`: việc mới thì `storyboard_create {brief}`,
việc cũ thì `storyboard_list` để tìm mã. Cách làm rút ra từ tập 01 Sơn Toàn Cầu (04/12/2026) theo kênh mẫu Tiến Nga.
Chủ là anh Hoàng. Công cụ chỉ qua MCP `mcp__aios__storyboard_*`. Mọi bước duyệt diễn ra trong chat: gửi ảnh/video bằng `attach_file`
(đường dẫn có trong kết quả công cụ), chờ anh trả lời, rồi mới `storyboard_approve` kèm `ownerQuote` chép nguyên văn lời anh. Đọc `kinh-nghiem.md` (đường dẫn có trong `storyboard_job_get`) TRƯỚC mỗi việc.

## Các bước

0. **Nhận việc trong chat**: hỏi đủ chủ đề, brand, độ dài (2x15 | 3x15+7 | 4x15), nhân vật nếu anh chưa nói (mặc định chị Oanh + chú Tư cho Sơn Toàn Cầu).
   Rồi `storyboard_create {brief}` → `jobId`. Không hỏi lại những gì anh đã nói.
1. **`storyboard_job_get {jobId}`**: brief, doc hiện có, `timings` (trần âm tiết từng clip), nhân vật Thư viện (ảnh, look, giọng, flowAsset),
   việc mẫu, đường dẫn skill + kinh-nghiem.md. Việc mẫu (`is_template`) là tập 01: **học cấu trúc, không chép lời**. Đọc doc của nó,
   `Read` từng tờ storyboard (C1..C4.png) và xem phim cuối (khung hình) để thấy nhịp cắt, tỉ lệ cảnh minh hoạ, chữ luật.
2. **Viết doc** (StoryboardDoc: style, locations, cast, clips[shots, overlays]) theo LUẬT SÁNG TẠO bên dưới → **`storyboard_save {jobId, doc}`**.
   Đọc `timings` trả về: clip nào `over` (quá trần âm tiết) thì rút lời rồi lưu lại. Không dùng cast ngoài danh sách của việc.
3. **Anh Hoàng duyệt kịch bản trong chat.** Gửi bản gọn từng clip: mỗi cảnh một dòng `giây · ai nói · lời · hình` (+ hook, chữ luật, ước credit).
   Dừng, chờ. Anh góp ý thì sửa, `storyboard_save` lại, gửi lại. Anh nói rõ đồng ý → `storyboard_approve {jobId, what:"script", ownerQuote}`.
4. Sau khi duyệt, **AIOS tự vẽ các tờ storyboard** (Codex). `storyboard_wait` tới khi xong. **Xem từng tờ bằng `Read`**:
   - mặt hai nhân vật giống ảnh tham chiếu; số khung đúng số cảnh; đúng bối cảnh từng khung; không có chữ lạ ngoài số khung.
   - Tờ hỏng: `storyboard_draw {jobId, clipIds:[…], note:"…"}` với ghi chú nói rõ lỗi (vd "mặt chú Tư sai, khung 3 phải là cận cảnh không mặt"). Xem lại.
5. **Anh Hoàng duyệt storyboard trong chat.** `attach_file` từng tờ (sheetPath trong kết quả), kèm 1 dòng mỗi tờ. Chờ.
   Anh chê tờ nào thì `storyboard_draw` lại tờ đó kèm lời anh, gửi lại. Anh đồng ý ("ok storyboard", "duyệt C1 C3"…) →
   `storyboard_approve {jobId, what:"clips", clipIds?, ownerQuote}`. Chưa duyệt thì KHÔNG tạo clip (công cụ cũng từ chối).
   Ước credit trước khi tạo: 15 s = 60, 7 s = 21. Anh đã nói "tạo đi" ở bước này thì coi là cho phép tạo C1 thử.
6. **Tạo thử C1**: `storyboard_generate {jobId, clipId:"C1"}`, rồi `storyboard_wait` (lặp tới done/failed). C1 là clip thử, chưa tạo clip khác.
   Xong thì `attach_file` clip C1 cho anh xem kèm nhận xét ngắn, rồi mới làm các clip còn lại.
7. **Duyệt clip C1** (xem mục "Soi clip"). Ghi `storyboard_report {jobId, clipId, verdict, note, issues?, fixes?}`
   (`verdict`: ok | fix | redo). Chỉ khi C1 ổn hoặc có cách sửa lúc dựng thì mới tạo các clip còn lại (từng cái, soi từng cái).
8. **`storyboard_render {jobId}`** khi mọi clip có video. Xem phim cuối (khung hình, chữ luật, logo, đoạn nối), `attach_file` finalPath cho anh.
9. **Phụ đề**: đề xuất chữ phụ đề, sửa các chỗ máy nghe sai (tên riêng, "phồng rộp", "Giêng", "Zalo", dấu), gửi anh Hoàng, CHỜ ĐỒNG Ý rồi `storyboard_captions {jobId, text, style}`, gửi file có phụ đề.
10. **Ghi bài học**: thêm gạch đầu dòng vào `data/storyboard/kinh-nghiem.md` (ngày, clip, con số, chuyện gì xảy ra, làm gì).

## Soi clip (sau mỗi clip tạo xong)

Đọc kết quả `check`: `cuts` so với `plannedCuts` (lệch ≤ 0,1–0,5 s là tốt), `heard` so với `expected`, `rate` (≈3,8 âm tiết/s),
`startsAt`, `gaps`, `issues`. Rồi `Read` ảnh `frames` (mỗi cảnh một ảnh) và `firstFrame`. Tìm lỗi Flow đã biết:

- **Tờ giấy storyboard xuất hiện ở những khung đầu** (Flow chép tờ tham chiếu): sửa `fixes.cover {from:0, to:<giây cú cắt đầu>, takeFrom:<giây của cảnh sau>, zoom:1.2}`.
  Tập 01 C1: 0–0,79 s, takeFrom 3,2. Tiếng giữ nguyên.
- **Ô chữ kiểu storyboard ở đáy khung**: `fixes.crops [{from,to,keep:0.76–0.9}]` (phóng phần trên cho ô ra ngoài; ô to thì keep thấp). Tập 01 C3: 1,79–3,29 s keep 0,76; 4,62–7,1 s keep 0,88.
- **Mất chữ cuối lời** (Flow hết giờ): `fixes.endAfter` = chữ cuối còn nghe đủ (check gợi ý sẵn). Tập 01 C1 dừng sau "hẳn".
- **Vật biến dạng** (xô sơn đổi hình, tay thừa ngón, logo lạ): nặng thì `verdict:"redo"`, nhẹ thì chấp nhận và ghi chú.
- Mặt đổi giữa các cảnh, sai bối cảnh, chữ đọc được trên thùng/màn hình: ghi `issues` kind `visual`.

Không tạo lại clip khi chưa xem lưới Flow (`assets`) và kết quả check: **tạo lại là tốn credit lần hai**. Clip `failed` thì đọc `gen_error`;
lỗi lúc gõ prompt (cửa sổ Chrome Flow bị đóng) thường chưa tốn credit, nhưng vẫn kiểm trước khi gửi lại.

## LUẬT SÁNG TẠO (học từ tập 01)

1. **Một cụm lời = một cảnh, dài 1–3 s.** Cắt đúng từ khoá, nhịp ~1,7–2 s/cảnh như Tiến Nga (30 cảnh/49 s). Mỗi clip 15 s có 6–8 cảnh.
2. **Khoảng một nửa số cảnh là cảnh minh hoạ (`insert:true`)**: cận cảnh không mặt cho thấy ĐÚNG danh từ/động từ đang nói, tiếng người nói tiếp.
   Ví dụ tập 01:

   | Lời trong cảnh | Cảnh minh hoạ |
   |---|---|
   | "là ra Giêng bong cả mảng" | cả mảng sơn trắng bong khỏi tường, rơi xuống sàn |
   | "Ố vàng là nước đang thấm từ trên xuống" | nước rỉ từ vết nứt trần, chảy qua vệt ố, một giọt rơi |
   | "thì chưa tới Tết đã ố lại" | cùng chỗ vừa sơn, vệt ố vàng loang ngược lên lớp sơn trắng (time-lapse) |
   | "là coi chừng hàng pha nước" | que khuấy nhấc khỏi xô, sơn chảy loãng như sữa |
   | "trời mưa tường còn ẩm" | mưa chảy trên cửa sổ, hơi ẩm đọng trên tường bên cạnh |
   | "là tuyệt đối chưa sơn" | hai cẳng tay bắt chéo hình chữ X (cảnh có mặt, nụ cười chắc chắn) |
   | "Lớp sơn cũ phồng rộp phải cạo sạch" | dao cạo luồn dưới vết phồng, một mảng bong ra nguyên tấm |
   | "rêu mốc chân tường chà rửa thật kỹ" | bàn chải cọ rêu đen chân tường, bọt bẩn chảy xuống |

3. **Trần âm tiết: 57 cho clip 15 s (3,8 âm tiết/s), 26 cho clip 7 s.** Flow không chừa chỗ trống; quá trần là mất chữ cuối.
   C1 lần đầu có 62 âm tiết và mất "được lăn lớp đầu tiên". Dùng `timings` của `storyboard_save`, cắt lời cho tới khi `over:false`.
4. **Mở đầu = chặn một sai lầm đang diễn ra** (chú Tư đang lăn sơn đè lên tường phồng, chị Oanh nắm cán cây lăn: "Khoan chú Tư!"). Khung đầu phải là việc đang sai.
5. **Cấu trúc theo video mẫu**: hook (1 clip đầu) → các luật đánh số (mỗi luật: câu luật, hậu quả, cảnh minh hoạ, ~8 s) → kêu gọi "Lưu lại gửi thợ" + hành động (Zalo, tên brand).
   Người chuyên gia (áo polo navy) nói luật; thợ (mũ vàng) làm sai hoặc cãi.
6. **Mỗi hành động có một đầu một cuối rõ** (cây lăn lăn một đường dài lên tường; một mảng bong rơi xuống). Đừng viết hành động lặp, mơ hồ, nhiều bước.
7. **Đừng nêu tên vật bạn không muốn xuất hiện**: Flow vẽ luôn thứ bị nhắc ("no logo" có khi ra logo). Chỉ tả cái cần thấy.
8. **Chữ in trên vật (nhãn thùng, màn hình điện thoại) phải không đọc được** ("text unreadable", "phone screen not readable"). Tem hologram bạc được, chữ thương hiệu thật thì không.
9. **Hướng sản phẩm cố định** trong cả clip (nhãn thùng quay về một phía); không xoay nhãn qua các cảnh.
10. **Tối đa 2 nhân vật mỗi clip** (Flow nhận 3 ảnh tham chiếu: 2 nhân vật + tờ storyboard).
11. **Bối cảnh dùng lại theo id** (`room_old`, `room_new`, `shop`), tên viết hoa ngắn (OLD ROOM). Tả bối cảnh một lần bằng tiếng Anh ở `locations`, mọi cảnh chỉ tham chiếu id. Chuyển phòng cũ → mới dùng `cut:'whip'` ở cảnh TRƯỚC cú whip pan.
12. **`frame`, `action`, `look`, `outfit`, `voice` viết tiếng Anh; `say` (lời thoại) tiếng Việt**, giọng Nam tự nhiên, đời thường ("là che hết mà cô", "coi chừng", "nha chú"). Không văn viết.
13. **Chữ luật vàng (`overlays`)** xuất hiện ở đầu mỗi luật ("1. CẠO SẠCH, CHÀ MỐC\nĐỢI TƯỜNG KHÔ"), ≤ 2 dòng, in hoa. `at` = giây bắt đầu luật; lúc dựng tự bám cú cắt thật gần nhất (±0,6 s).
14. **Prompt Flow luôn nói rõ**: đây là bản kế hoạch, tờ storyboard không bao giờ hiện trên màn, không lưới, không số khung, khung 0,0 s đã là cảnh 1 (AIOS tự ghép đoạn này; bạn không sửa prompt tay).
15. **Không bịa sự thật, giá, khuyến mãi, hạn dùng**. Chỉ dùng thông tin có trong brief. Chỗ chưa chắc (cách soi tem từng hãng, thời gian khô giữa 2 lớp, dịch vụ miễn phí) ghi vào lời nhắn để anh Hoàng duyệt với khách.

## Việc mẫu (is_template)

`storyboard_job_get` trả kèm việc mẫu `sb_000000000001` (tập 01 · Sơn đón Tết): doc, 4 tờ storyboard, phim đã dựng, cách sửa đã dùng (cover, crops, endAfter).
Trước khi viết kịch bản mới: đọc doc mẫu, `Read` các tờ, xem tỉ lệ cảnh minh hoạ và nhịp chữ luật. Chép KHUNG (hook, luật, cảnh minh hoạ, kêu gọi), không chép lời, không chép cảnh.

## Luật cứng

- Không tạo clip khi anh Hoàng chưa duyệt (kịch bản rồi storyboard). Công cụ từ chối là đúng, đừng tìm đường vòng.
- Không gửi lại clip lỗi khi chưa kiểm (tránh trả tiền hai lần). Mỗi lần tạo/ tạo lại ghi rõ lý do.
- Không đăng ở bất kỳ kênh nào. Phim và phụ đề chỉ để anh Hoàng xem.
- Không tự chạy `codex exec`, không tự chạy ffmpeg/whisper: AIOS lo vẽ tờ, kiểm, dựng.
- Gọi chủ là anh Hoàng. Báo cáo tiếng Việt, ngắn.