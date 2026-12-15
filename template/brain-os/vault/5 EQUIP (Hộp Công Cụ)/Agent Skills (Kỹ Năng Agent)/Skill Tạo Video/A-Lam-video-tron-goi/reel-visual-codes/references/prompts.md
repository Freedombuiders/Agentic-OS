# Bộ lệnh visual codes đã chạy thử

Thử ngày 30/11/2026 trên ChatGPT Images (qua Codex, trong hạn mức gói ChatGPT, 0đ thêm), đính kèm 1 ảnh gốc Genie (KOL Studio, ảnh phố hoodie đen + quần dài), tỉ lệ 9:16, mỗi ảnh 33–56 giây. Cả 4 lệnh ra đúng góc máy, giữ đúng mặt. Bộ này đã nằm sẵn trong `mau-du-an/lenh.json` (trường `prompt`, `keep`); ảnh đã duyệt: `~/Github/freedom_os/docs/crew/research/cindie-reel-1410681634463306/test-genie/out/`.

Câu lệnh gửi đi = câu của lệnh + đoạn GIỮ NGUYÊN NGƯỜI. Với Tony hoặc KOL nam, đổi her/she thành him/he.

## Đoạn GIỮ NGUYÊN NGƯỜI (luôn ghép sau)
Keep the exact same person as the attached photo: same face, hair color and style, makeup, outfit and accessories. Keep her whole head, face, chin and shoulders clearly visible and recognizable. Photorealistic, looks like a real phone or camera photo, no text, no watermark. Tasteful, fully clothed, brand-safe framing.

## /droneview
Re-shoot this photo from a drone hovering about 10 meters above her, camera tilted steeply down. She tilts her head up and smiles at the drone. Show the floor, the surrounding space and other people small around her, natural daylight, crisp aerial photography.

## /fisheye
Re-shoot this photo with an ultra-wide 8mm fisheye lens held close to her at chest height. Strong curved barrel distortion, round black vignette edge, her face large and close in the center, the street and buildings bending around her. Playful candid street-photo feel. Do not add any new objects.

## /wormview
Re-shoot this photo from a worm's-eye view: camera on the pavement just in front of her, pointing up at her face. She leans forward and looks down into the lens with a smile, her face and upper body filling the frame, tall buildings converging dramatically behind her against a blue sky.

## /nightflash
Re-shoot this exact moment late at night on the same street: everything is dark except a harsh direct on-camera flash lighting her face and outfit, black sky, glowing streetlights and car tail lights blurred behind her, red-eye-free, candid 2000s point-and-shoot party snapshot look.

## Bản gửi khách trong tin nhắn riêng (ngôi thứ nhất, đang chạy từ 30/11)
Đây là trường `dm` và `dmKeep` trong `mau-du-an/lenh.json`. Tin nhắn riêng tối đa 1.000 ký tự, bản đang chạy dài 997. Bản 1.289 ký tự cũ bị hệ thống từ chối nên đã rút gọn lời dẫn, phần Drone view và phần Night flash. Bản rút gọn chưa chạy thử lại (`tao-anh.mts --dm`). Lần dùng lại tới nên chạy thử trước.
- Trong tin nhắn không ghi tên lệnh `/droneview`, chỉ ghi tên kiểu ảnh ("1. Drone view"), vì người xem dán `/droneview` vào ChatGPT sẽ không ra gì.
- KEEP: Keep the exact same person, face, hair and outfit, whole head and shoulders visible. Photorealistic, no text.

## Hướng mở rộng (chưa chạy thử)
- Ánh sáng: golden hour, neon rain, studio softbox.
- Phong cách: film 35mm, bìa tạp chí, claymation, pixel game (hợp tuyến Agentic OS).
- Công việc: ảnh đại diện LinkedIn, ảnh sản phẩm, thumbnail YouTube, poster sự kiện.
Mỗi bộ 4 lệnh làm thành 1 reel. Giữ cùng khung chat và cùng nhịp để cả loạt dễ nhận ra là một series.

## Bài học
- Ảnh gốc váy ngắn + /wormview (máy đặt dưới đất chĩa lên) ra góc nhìn từ dưới váy: loại. Ảnh gốc phải là quần dài hoặc váy dài, và wormview phải chĩa máy vào mặt, khuôn hình mặt + nửa thân trên.
- Ghi "street-skate feel" làm AI tự thêm ván trượt: thêm "Do not add any new objects".
- Đêm + flash phải ghi rõ "everything is dark except the flash", nếu không ảnh gần giống ảnh gốc và không đủ "wow".
- Ảnh gốc ngoài trời, có phố/nhà cao tầng cho 4 lệnh này kết quả ấn tượng hơn ảnh trong phòng.
