---
name: mkt-clone-video-mau
description: Clone (làm lại) một video mẫu (Reel/Short/TikTok của kênh khác, thường giao từ AIOS › Dream 100 nút "Clone video này" hoặc anh Hoàng dán link) thành video kênh Tony Hoang 9:16 — giữ bố cục, nhịp, mốc cắt, cách edit cảnh trám và kiểu phụ đề của mẫu nhưng khác gốc khoảng 30% (nền, bộ màu, người dẫn Tony, một phần cảnh trám vẽ lại từ nguồn thật). Dùng khi được giao "clone video này", "làm lại video mẫu", "làm giống video này", "re-short", bản tiếng Anh hay tiếng Việt. Không dùng cho lồng tiếng nguyên video người khác (mkt-long-tieng) hay Reel nhân vật hoạt hình (mkt-reel-nhan-vat).
---

# Clone video mẫu thành video Tony Hoang

Rút ra từ việc clone Reel Colibri (TonyEN_Colibri, v1→v4, 2026-12-04). Anh Hoàng chốt 7 luật dưới đây. Mẫu dựng tham khảo: `video-editor/reel-en-Dgd1_8aOP1P/` (v4/build4.py: bộ ghép khung PIL + numpy, tách nền mediapipe, phụ đề, nền chấm; v4/cmp4.py: ảnh so sánh).

## 7 luật đã chốt

1. **Khác gốc khoảng 30% là đủ.** Giữ bố cục, nhịp, mốc cắt, cách edit cảnh trám (khung, zoom/pan, highlight, cách chèn chữ) và kiểu phụ đề của mẫu. Cảnh trám đẹp của mẫu ĐƯỢC tận dụng lại, không cần thay hết. Chỉ thay đủ để tổng thể khác gốc ~30%: nền, bộ màu, người dẫn, một phần cảnh trám. Trong báo cáo liệt kê cảnh nào giữ của mẫu, cảnh nào làm mới.

2. **Cảnh trám làm mới phải đẹp ngang hoặc hơn mẫu.** Lấy số liệu và giao diện thật từ nguồn (trang GitHub, website của tool, trang model Hugging Face/trang chủ), rồi vẽ lại thành thẻ đồ hoạ: chữ và số to, mỗi khung một ý, cùng một phong cách, có chuyển động nhẹ (đếm số, thanh chạy, con trỏ chọn). KHÔNG dán ảnh chụp nguyên trang README/GitHub chữ nhỏ. Ảnh chụp thật chỉ dùng khi cắt sát và phóng to (một dòng lệnh, số sao, một ô bảng). Không chắc làm mới đẹp hơn thì giữ cảnh của mẫu.

3. **Nền khác mẫu.** Mặc định: trắng ngà (250,248,243) có lưới chấm xám nhạt (bước ~48 px, cứ 4 chấm một chấm đậm hơn, vignette ~7%). Không dùng nhiều xanh/tím (anh chê "màu xanh nhiều nhìn chán"). Khung, viền, tay nắm góc màu đen/xám đậm (24,24,27); nhấn vàng (255,196,26) / cam (240,104,18). Phụ đề chữ đen, từ nhấn trong ô vàng viền đen; trên cảnh người toàn màn hình thêm viền trắng cho chữ.

4. **Người dẫn Tony nằm TRƯỚC khung đồ hoạ**, đầu đè lên mép khung, không bị khung che ở bất kỳ cảnh nào. Nhân vật Flow "Tony Hoang"; dùng ít đoạn Flow, chọn đoạn đẹp, tái dùng clip đã có trước khi tạo mới. Tách nền kỹ: lấp lỗ mặt nạ (micro trắng, bàn tay mờ, phần thân dưới vai phải đặc hoàn toàn), soát viền tóc ở độ phân giải đầy đủ. Nền sau lưng Tony: xám nhạt hoặc nền chấm, bóng xám ấm nhẹ, không quầng màu.

   - **Cỡ cảnh và đạo cụ theo mẫu.** Đóng khung người dẫn đúng cỡ cảnh của mẫu: mẫu trung cảnh thấy xuống dưới vai thì làm y vậy (đầu + vai + ngực trên trong ô, đầu có thể nhô qua mép trên), không cắt sát mặt. Giữ đạo cụ đặc trưng của mẫu, ví dụ micro podcast đen Shure MV7 trên tay đỡ, đặt ngay dưới cằm như mẫu, cử chỉ tay tự nhiên. Cách làm: tạo clip bằng chế độ tạo từ thành phần, gán nhân vật, ghi cỡ cảnh + đạo cụ + nền + hành động trong prompt (xem mục "Project và nhân vật Flow"); chỉ khi bắt buộc mới tạo ảnh khung đầu (Flow image, 0 credit), so cạnh khung mẫu rồi tạo video từ ảnh đó. Khi ghép, chỉnh tỉ lệ để micro nằm trong ô, không phóng to cắt mất micro. (Bài học Harness², 2026-12-04.)

   - **Đoạn Flow không được có chữ.** Video tạo trong Google Flow KHÔNG được có chữ in sẵn: không phụ đề, transcript, caption hay chữ trên màn hình. Prompt Flow (cả ảnh khung đầu lẫn video) luôn ghi rõ "no text, no subtitles, no captions, no on-screen words". Mọi chữ và phụ đề do mình tự thêm ở khâu dựng. Tự soát khung đầu/giữa/cuối mỗi đoạn Flow; đoạn nào lộ chữ thì cắt bỏ phần đó hoặc tạo lại (tính vào trần credit). Luật này áp dụng cho mọi việc dùng Flow, không riêng clone. (Anh Hoàng chốt 2026-12-04.)

   - **Lời đọc không chép y nguyên mẫu.** Giữ khung ý, nhịp, công thức hook và giọng văn cuốn của mẫu, nhưng diễn đạt lại bằng câu chữ khác: có thể đổi góc kể, ví dụ hoặc cách so sánh, để lệch rõ so với mẫu mà vẫn hay như mẫu. Mỗi câu mới vẫn vừa ô thời gian câu gốc. Khi trình lời cho chủ duyệt, đặt bảng 2 cột **lời mẫu | lời mới** để thấy độ khác. (Anh Hoàng chốt 2026-12-04.)

5. **Giọng.** Tiếng Anh: ElevenLabs voice `PzuBz8h2SxBvQ7lnUC44` (khoá đọc từ .env riêng, không in). Tiếng Việt: theo `video_context` (hiện VieNeu). Tên riêng khó đọc (vd "Colibri" bị đọc thành "Calibri") thì đọc lại riêng từ đó (phiên âm kiểu "Koh-LEE-bree") rồi ghép vào, và báo chủ nghe thử đúng giây có chỗ ghép.

6. **Không ghi nguồn**, không nhắc tên, handle hay link người làm mẫu ở bất kỳ đâu: video, phụ đề, caption, mô tả, tên file đăng, ghi chú gửi đi. Logo/linh vật/handle của kênh gốc trong cảnh giữ lại phải che hoặc thay bằng nhận diện Tony.

7. **Quy trình:**
   1. Tải mẫu (mkt-tai-video), whisper lời có mốc giây, tách 1 khung/giây và xem hết; ghi bảng cảnh: giây, bố cục, cảnh trám, chữ trên màn hình.
   2. AIOS: `marketing_workspace` → `video_context` (brand tony-hoang), `content_learnings`.
   3. Viết lời theo giọng Tony, mỗi câu vừa ô thời gian câu gốc (tua tối đa 1,15×), diễn đạt lại chứ không chép câu mẫu (luật 4, mục lời đọc); trình kèm bảng 2 cột lời mẫu | lời mới. **Gửi lời và danh sách cảnh giữ/làm mới cho chủ duyệt trước khi tốn credit Flow.**
   4. Dựng: nền + bộ màu mới, cảnh trám (giữ / vẽ lại từ nguồn thật), Tony trước khung, giọng, phụ đề, CTA theo yêu cầu (sticker "comment / OPEN" theo bộ màu mới).
   5. Ảnh so sánh mẫu với bản mới theo từng mốc (≥7 cặp, có cặp giây đầu) + một ảnh tổng.
   6. Tự soát: kích thước 1080×1920, độ dài ≈ mẫu, không lộ nền (micro, tay, tóc), không mặt nào bị khung che, chữ đọc được trên điện thoại, tiếng khớp hình. Tự sửa tối đa 2 vòng rồi mới gửi. Nói rõ phần chỉ kiểm bằng máy.
   7. Lưu `~/Movies/<dự án>/` và Drive "Hoang Video/<ngày>/<chủ đề>/" (MP4, ảnh so sánh, `source/` không chứa khoá).
   8. AIOS: `content_create` (scriptType `re-short`; việc từ Dream 100 thì source `{kind:"dream-video", ref, url}`), sửa bản thì `content_update` cùng bản ghi.
   9. Đăng chỉ khi chủ bảo; đăng xong `content_update` {status, externalPostId, permalink}. Lệnh đăng báo quá thời gian chờ thì KHÔNG đăng lại: kiểm trạng thái bài trước (từ 2026-12-04 Instagram chỉ còn @tonyhoangai kết nối).
   - **Làm theo bước nối lại được.** Ứng dụng có thể khởi động lại giữa chừng (Obsidian bị ngắt 2 lần). Sau mỗi bước ghi `work/TIEN-DO.md`: bước đã xong, file đã có, từng đoạn Flow (tên cảnh, chế độ tạo, credit, đã tải chưa, đường dẫn mp4). Tải clip Flow về ngay khi tạo xong, đặt tên theo cảnh. Khi làm tiếp: đọc `TIEN-DO.md`, xem thư mục `work/` và project Flow trước, tuyệt đối không tạo lại đoạn đã tốn credit.
   - Xuất 1080p bitrate vừa (h264 + aac), không 2K/4K. Bản nháp có thể 720p.

## Project và nhân vật Flow

- **Project chính (từ 2026-12-04):** "Tony Hoang" — https://flow.google.com/project/76a11b69-5c20-4e24-a230-43ed9bb2f2f1
  - Nhân vật **Tony Hoang**, gọi bằng `asset:Tony Hoang` trong `reference_images`. Trang nhân vật: https://flow.google.com/project/76a11b69-5c20-4e24-a230-43ed9bb2f2f1/character/2416f4b3-e8d7-4ae0-b6df-07040bd018e7
  - Ảnh gốc: bộ ảnh studio trong brand Tony, `/Users/tonyhoang/Developer/GitHub/tony-brain/_ASSETS/Attachments/Brand/Tony Hoang/08-photography/video-scenes/studio-2026-12-04/` (01 gamer tím-cyan, 02 YouTuber công nghệ, 03 studio ấm; `prompts.txt` mô tả từng bối cảnh). Nhân vật dựng từ ảnh `02-tony-tech-youtuber.png` (công cụ nhận 1 ảnh); 01 và 03 dùng làm `first_frame` khi cần bối cảnh đó. Diện mạo: hoodie đen, tóc quiff đen, micro Shure MV7.
- **Project cũ (2026-12-03 → 04):** "Tony EN - 5 Claude design plugins" — https://flow.google.com/project/2affda58-0f04-46c2-b7ba-f0db4e77c9ea. Có nhân vật "Tony Hoang" (tạo 2026-12-03 21:29 từ `video-editor/reel-en-Dgc2pEQAIr2/anh-mat-tony.jpg`, vest navy + sơ mi xanh) và "Tony Hoang v2" (từ `reel-en-Dgc2pEQAIr2/nhan-vat-v2/v2-02-chinh-dien-vest.png`). Colibri dùng `asset:Tony Hoang` bản cũ; Harness² v1/v2 không gọi asset mà dùng ảnh khung đầu (`reel-en-DgXun4MvJmQ/work/tony0.jpg`, khung trích từ clip Tony cũ) làm `first_frame`/ảnh tham chiếu.
- **Luật: mở đúng project Tony trước khi tạo.** Các bot khác (vd chị Oanh, project `94b91d48…`) hay đổi project đang mở trong cửa sổ Flow. Trước mỗi lần tạo, gọi `flow_status` xem `flow.url`; nếu không phải project Tony thì mở lại project Tony rồi mới tạo. Nhân vật thuộc từng project, `asset:Tony Hoang` chỉ chạy trong đúng project. Không tạo trong project của người khác.
- Prompt Flow luôn có "no text, no subtitles, no captions, no on-screen words" (luật 4).
- **Luật: ưu tiên tạo từ thành phần (Ingredients to Video), gán nhân vật.** (Anh Hoàng chốt 2026-12-04.)
  - Mặc định tạo clip Flow bằng chế độ tạo từ thành phần và gán nhân vật có sẵn: `reference_images: ["asset:Tony Hoang"]` (hoặc nhân vật của video đó), không đặt `first_frame`. Cỡ cảnh (trung cận), đạo cụ (mic MV7), nền và hành động ghi trong prompt.
  - Chỉ tạo ảnh mới (ảnh khung đầu, frame-to-video) khi bắt buộc: cần khớp đúng một khung hình mà prompt không đạt sau 1 lần thử, cần cảnh nối tiếp chính xác, hoặc chế độ thành phần không hỗ trợ / lỗi. Khi dùng ảnh thì ghi lý do trong báo cáo.
  - Prompt vẫn luôn có "no text, no subtitles, no captions, no on-screen words".
  - Thử 1 đoạn trước rồi mới xếp các đoạn còn lại; mặt không giống nhân vật hoặc chế độ lỗi thì dừng trước khi tốn thêm credit và báo về. Báo cáo ghi từng đoạn tạo bằng chế độ nào và mặt có giống không.

## Mẹo kỹ thuật

- **Flow báo "unusual activity" / lỗi 720p:** tạo tuần tự từng đoạn, không gửi dồn nhiều đoạn cùng lúc. Lỗi kiểu này Flow không trừ credit, nhưng mỗi cảnh thử tối đa 2 lần; vẫn lỗi thì dùng lại clip Tony đã có cho cảnh đó (cắt đoạn khác, lật, đổi cỡ khung) thay vì cố tạo mới.
- **Cảnh Tony không nói** (mở đầu, nền sau thẻ): dùng ảnh tĩnh Flow (0 credit) + chuyển động nhẹ khi dựng, không tạo video.
- Python có numpy/mediapipe: `~/.venvs/media/bin/python` (python3 hệ thống không có numpy).
- Ghép khung bằng PIL rồi pipe sang ffmpeg libx264; tiếng ghép riêng rồi remux (`-c:v copy`), để sửa màu không phải làm lại tiếng.
- Mặt nạ người: mediapipe person mask → floodfill từ mép để lấp lỗ kín bên trong → dốc độ đặc 100% dưới vai (y ≈ 1180–1300 ở khung 1920).
- Tony trước khung: vẽ khung/thẻ trước, dán lớp người (đã tách nền) sau cùng.
- Micro đen (MV7) hay bị mediapipe coi là nền. Nền Flow là xám trung tính, nên gộp thêm khoá màu cho phần dưới khung (từ ~38% chiều cao trở xuống): pixel tối (độ sáng < 115) hoặc có màu (chroma > 26) thì giữ, lọc trung vị 5 rồi lấy max với mặt nạ mediapipe (xem `reel-en-DgXun4MvJmQ/work2/build.py`, hàm `pmask`).

## Bài học từ Colibri (2026-12-04)

- **v2:** copy quá giống mẫu (nền giấy kẻ ô y hệt, cảnh trám cắt thẳng từ mẫu) và mặt Tony bị ô đồ hoạ che ở đoạn đầu. → Luật 1, 4.
- **v3:** đổi nền sang navy/tím, nhiều xanh tím nên nhìn chán; micro và bàn tay bị tách nhầm thành nền, lộ mảng tím mà lúc soát không thấy. → Luật 3, 4.
- **v4:** nền trắng chấm ổn, nhưng cảnh trám tự chụp là ảnh chụp thô nguyên trang GitHub/README chữ nhỏ nên xấu hơn mẫu. Anh chốt: được tận dụng cảnh trám đẹp của mẫu, chỉ cần khác gốc ~30%. → Luật 1, 2.
- **Harness² v1:** Tony bị phóng to cắt sát mặt, mất micro; mẫu là trung cảnh xuống dưới vai có Shure MV7. Anh yêu cầu làm y cỡ cảnh và đạo cụ của mẫu. → Luật 4 (cỡ cảnh, đạo cụ).
- **Harness² (bản đã đăng IG):** lời đọc gần như chép nguyên lời mẫu. Anh chê "voice script giống hệt mẫu 100%", muốn lệch một chút mà giọng văn vẫn hay như mẫu. → Luật 4 (lời đọc không chép y nguyên), trình bảng lời mẫu | lời mới.
- Credit Flow: v2 tốn 96/100; v3, v4 tái dùng clip v2, 0 credit. Duyệt lời trước rồi mới tạo cảnh Flow.

## Bài học từ Obsidian (IG DgYpNU3RnUY, 2026-12-04, đã đăng @tonyhoangai)

- **Credit: 40/72 dự kiến.** 6 đoạn tạo từ thành phần + `asset:Tony Hoang` chạy được ngay lần đầu, mặt giống; 2 đoạn đầu dùng ảnh khung đầu (làm trước khi có luật thành phần). Tạo từ thành phần là đường mặc định, rẻ và ít làm lại.
- **Cảnh chữ to nền đen của mẫu** được thay bằng Tony trước nền lưới chấm để Tony hiện suốt video; anh Hoàng chấp nhận và cho đăng. Giữ cách này khi mẫu có cảnh chữ trên nền trơn.
- **Ảnh chụp app (AIOS, Obsidian…)** chọn màn hình có nội dung đầy (vd Graph của Kho kiến thức), không chụp trang trống. Nhãn trên ảnh đặt phía trên, không đè vùng phụ đề.
- **QC lời bằng máy dễ nghe nhầm** ("Comment" → "Come in" ở CTA). So bản whisper với lời đã duyệt; từ khoá CTA hoặc tên riêng lệch thì cắt đúng đoạn đó nghe lại/tạo lại giọng, và trong báo cáo ghi đúng giây cần chủ nghe.
- **Báo cáo cuối giữ mẫu của lần này:** đường dẫn MP4 + Drive, bảng credit theo đoạn (cảnh, chế độ tạo, credit), caption đề xuất không ghi nguồn, mã content AIOS, danh sách phần chỉ kiểm bằng máy.