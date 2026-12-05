---
name: bluewind-video
description: Làm video quảng cáo ngắn 40-60 giây cho giày nữ Bluewind theo công thức 8 bước (brief, kịch bản 5 cảnh, prompt 7 khối, clip Flow ~10 giây nối bằng keyframe, xử lý lỗi, cắt 9,5 giây và nối, QC 3 lớp, giao bản final). Khoá sản phẩm bằng ảnh thật, anh Hoàng duyệt kịch bản trước khi tạo clip.
---

# Bluewind Video: công thức 8 bước

Công thức rút ra từ 10 video German Trainer (K1 đến K10) đã làm xong. Chủ là anh Hoàng. Công cụ chỉ qua MCP "aios" (`mcp__aios__bluewind_*`) và MCP "flow" (`mcp__flow__*`). Gọi `bluewind_guide` ĐẦU TIÊN mỗi việc: nó trả luật, concept, trụ, sản phẩm và đường dẫn file này. Mọi video có mã `bwv_…`, mọi sản phẩm có mã `bwp_…`.

Hai điều không thương lượng: **ảnh thật là chuẩn duy nhất cho giày** (AI rất dễ vẽ sai logo BN, sao đục lỗ, đế gum) và **khoá kịch bản bằng chữ trước khi tạo clip** (mỗi clip tốn credit Flow thật). Lỗi ở bước trước nhân lên ở bước sau: đừng bỏ bước, đừng đổi thứ tự.

## Brand tóm tắt
Lãnh địa "Tôn dáng". Hook: "Mang vào là thấy dáng khác." Promise: cao hơn, gọn chân hơn, êm cả ngày ("êm, nhẹ, đẹp" chỉ là bằng chứng hỗ trợ). FitLift là hệ thiết kế nội bộ, không phải công nghệ độc quyền. Fit Guarantee: tư vấn size theo model, hỗ trợ đổi size lần đầu. Khách: nữ 25 đến 35. Tông hình: nữ tính, hiện đại, trắng ngà, kem, be, hồng nhạt; ưu tiên góc toàn thân hoặc từ đầu gối xuống.

Luật cứng (vi phạm là làm lại): không "giày độn đế" (số đo đế luôn nói "khoảng"); không overclaim ("êm nhất", "không đau chân", "fit mọi bàn chân", "công nghệ độc quyền"); không mặc cảm hình thể; Before/After cùng outfit, cùng góc, cùng tư thế, chỉ đổi giày, không kéo chân; không bịa khuyến mãi, quà tặng, freeship, bảo hành bong đế. Giá, size, chính sách chỉ từ `bluewind_product_get`. Sản phẩm `draft` hoặc còn `conflicts` chưa resolved: nêu với anh Hoàng, xin xác nhận trước.

## 5 trụ nội dung
1. **Tôn dáng**: chứng minh hiệu ứng bằng hình (before/after, so sánh, toàn thân).
2. **Phối đồ**: một đôi nhiều outfit.
3. **Êm cả ngày**: wear-test, đi làm 8 giờ, đi bộ, du lịch.
4. **Fit & Size**: chọn size, form từng model, Fit Guarantee ở mức thực tế.
5. **Transformation**: cùng bộ đồ trước/sau khi đổi giày, reaction, makeover.

## 10 concept (mỗi video đúng 1 concept)
| Mã | Concept | Đánh vào | Trụ | Voice | Màu gợi ý |
|---|---|---|---|---|---|
| K1 | Review wear-test "1m55 đi làm 8 giờ" | Chứng minh êm cả ngày bằng 1 ngày làm việc thật | Êm cả ngày | direct | Be |
| K2 | Kể chuyện "Suýt đi cao gót tới buổi thuyết trình" | Tự tin: bỏ cao gót vẫn thanh lịch | Tôn dáng | direct | Be |
| K3 | Phối đồ "1 đôi, 3 outfit" | Một đôi cân 3 phong cách, kéo bình luận | Phối đồ | narration | Be |
| K4 | Unboxing "5 câu hỏi trước khi mua" | 5 băn khoăn: chất liệu, keo, đế, size, vệ sinh | Fit & Size | narration | Hồng |
| K5 | Vlog du lịch "10.000 bước ở Đà Lạt" | Đi bộ cả ngày khi du lịch vẫn ổn | Êm cả ngày | narration | Hồng |
| K6 | Trend POV / GRWM "Bạn 1m53…" | Bắt trend biến hình, tệp khách thấp người | Transformation | direct | Hồng |
| K7 | Before/After "Đứng cạnh thước đo" | Chứng minh tôn dáng bằng thước đo | Transformation | direct | Be |
| K8 | Chăm sóc da lộn "Đi mưa thì sao?" | Nỗi lo da lộn khó giữ, hướng dẫn thật | Fit & Size | narration | Hồng |
| K9 | Quà tặng "Đôi giày đầu tiên đi làm" | Mua để tặng: cảm xúc + đổi size | Fit & Size | direct | Be |
| K10 | Challenge "7 ngày, 7 outfit" | Độ bền + dễ phối qua 7 ngày | Phối đồ | narration | Hồng |

Concept chung chung kiểu "giới thiệu sản phẩm" làm 10 video giống hệt nhau: mỗi video phải trả lời một câu hỏi khác nhau của khách trong 3 giây đầu.

## Bước 1. Brief & concept
`bluewind_product_get` kiểm khoá sản phẩm rồi `bluewind_video_create {title, productId, colorId, conceptId, voiceMode, brief?}`. Brief tối thiểu: sản phẩm + màu, đối tượng xem, mục tiêu (chứng minh tôn dáng / chốt đơn / kéo bình luận), nền tảng, thời lượng đích 40 đến 60 s, thông điệp chốt và CTA. Chốt kiểu voice ngay từ đầu, không đổi giữa chừng:
- `direct`: nhân vật nói trực tiếp trước ống kính (giọng sinh cùng video, lip-sync).
- `narration`: thuyết minh daily, giọng nữ Bắc ấm, gần gũi, phủ lên hình; nhân vật không nói trên hình.

## Bước 2. Kịch bản 5 cảnh
Chia: Hook (0 đến 3 s gây tò mò) → Vấn đề/bối cảnh → Giới thiệu và chứng minh sản phẩm → Trải nghiệm/bằng chứng tiếp → Chốt + CTA + packshot ảnh thật. Mỗi cảnh một ý, thoại 20 đến 30 từ (vừa 9 đến 10 s), ghi đủ: mốc giây, thoại nguyên văn, góc máy và hình ảnh, ghi chú sản phẩm. Thoại chỉ dùng sự thật sản phẩm (giá, size, "đế khoảng 4 cm, tôn dáng khoảng 3 cm" nếu khoá sản phẩm đã có). Thoại là LỜI NÓI TRỰC TIẾP, không phần dẫn truyện ("Chị gái nói nhỏ với máy: …"): nhân vật sẽ đọc cả phần dẫn.

`bluewind_lint {text, productId?}` rồi `bluewind_script_save {videoId, scenes[]}` (tự kiểm luật, trả danh sách lỗi; sửa tới khi sạch). Mỗi cảnh: `n`, `durationSec`, `line`, `action`, `photoRole`, `note`. **Gửi anh Hoàng duyệt bằng chữ và DỪNG.** Chưa duyệt thì không tạo clip.

### Ví dụ kịch bản K1 "1m55 đi làm 8 giờ" (50 giây, voice direct, màu Be)
| Giây | Lời thoại | Góc máy và hình ảnh |
|---|---|---|
| 0 đến 6 | "1m55 mang đôi này đi làm cả ngày, xem tối về chân mình nói gì." | Toàn thân cố định cạnh mép cửa có thước đo: chân trần, rồi xỏ giày Be, đứng thẳng lại |
| 6 đến 16 | "German Trainer nhà Bluewind, đế khoảng 4 phân mà nhìn ngoài mỏng, gọn, không hề thô." | Cận cảnh tay cầm giày thật, lia chậm từ mũi tới gót: da lộn, sao đục lỗ, logo BN, đế gum |
| 16 đến 28 | "Sáng đi bộ từ bãi xe vào, trưa leo hai tầng cầu thang. Đế cao su bám sàn, bước chắc chân." | Máy bám theo bước chân, góc thấp ngang cổ chân, xen toàn thân ở hành lang và cầu thang |
| 28 đến 40 | "5 giờ chiều rồi. Mũi giày gập cong mềm như này, lót EVA nên đứng lâu chân vẫn ổn." | Đồng hồ 12:00 chuyển 17:30; cận cảnh tay gập cong mũi giày, rồi chân vẫn đi lại nhẹ nhàng |
| 40 đến 50 | "Tám giờ, chân mình vẫn ổn. 699 nghìn, size 35 đến 40. Chưa chắc size cứ nhắn shop tư vấn, hỗ trợ đổi size lần đầu." | Toàn thân dưới đèn vàng buổi tối về nhà, tháo giày; chốt packshot ảnh thật cạnh cửa |

(Giá 699.000đ và size 35 đến 40 là sự thật của German Trainer lúc viết; luôn đối chiếu lại bằng `bluewind_product_get`, không chép từ ví dụ này.)

### Ví dụ thoại chuẩn K11 (thuyết minh daily, màu Be, 5 cảnh)
```
Sáng đi làm, tối còn hẹn bạn. Hôm nay mình thử chỉ mang đúng một đôi German Trainer màu Be. <#0.6#>
Đế khoảng bốn phân, tôn dáng khoảng ba phân. Nhìn cao hơn, gọn chân hơn, mà không phải đi cao gót. <#0.6#>
Sáu giờ chiều, khoác thêm áo len, xoã tóc. Giày giữ nguyên, vẫn hợp bộ đồ đi chơi. <#0.6#>
Lót EVA, đế cao su núm tròn bám đường. Từ sáng tới tối, chân mình vẫn ổn. <#0.6#>
German Trainer Bluewind, sáu trăm chín mươi chín nghìn, size ba lăm đến bốn mươi. Chưa chắc size, cứ nhắn shop tư vấn, hỗ trợ đổi size lần đầu.
```
Điểm rút ra: mỗi câu một ý, số viết thành chữ để giọng đọc đúng, luôn "khoảng", không khuyến mãi, kết bằng giá + size + Fit Guarantee. Dấu `<#0.6#>` là nhịp nghỉ 0,6 s của công cụ giọng, chỉ dùng khi lồng giọng riêng; thoại gửi vào prompt Flow bỏ dấu này.

## Bước 3. Prompt từng cảnh (7 khối)
`bluewind_prompt_build {videoId, sceneN}` dựng prompt tiếng Anh đủ 7 khối, dùng NGUYÊN VĂN, không rút gọn:
1. Hành động và góc máy (khối duy nhất đổi nhiều giữa các cảnh).
2. Khối PRODUCT LOCK (mô tả giày nguyên văn, đổi màu theo colorway).
3. First frame: "Use the provided real product photo as the exact first frame…".
4. Định dạng và tông hình: Vertical 9:16, photorealistic, sáng mềm, trắng ngà/kem/hồng nhạt.
5. Cấm chữ: "No text, no captions, no subtitles, no extra logos, no watermark" (thiếu là dễ dính phụ đề cháy).
6. Khoá tỷ lệ cơ thể: không kéo chân, giữ outfit, góc, tư thế cho before/after.
7. Voice + thoại: `direct` ("The woman speaks directly to the camera… saying exactly: …") hoặc `narration` ("The woman does not speak on camera. A warm Northern Vietnamese female daily-style narration voiceover… says exactly: …").

Rút gọn prompt "cho nhanh" bằng cách bỏ khối sản phẩm hay câu cấm chữ là nguyên nhân giày sai chi tiết và chữ cháy: không bao giờ làm. `notes` trong kết quả nói còn thiếu gì (action tiếng Việt cần dịch, thoại quá dài, thiếu ảnh/keyframe).

## Bước 4. Tạo clip ~10 giây (chỉ sau khi anh Hoàng duyệt kịch bản và đồng ý tạo)
- Báo ước credit (khoảng 3 credit mỗi giây video) và xin anh đồng ý rõ cho việc này.
- `mcp__flow__flow_status` (đăng nhập, dự án mở, còn credit) → `flow_generate` type video, 9:16, `first_frame` = `firstFramePath` → `flow_wait` tới `finished` → `bluewind_clip_report {videoId, n, file, status}` (AIOS tự trích keyframe cuối clip).
- Cảnh 1: ảnh thật đúng màu làm first frame (neo sản phẩm quan trọng nhất). Cảnh 2 trở đi: keyframe cuối clip trước làm khung đầu; giày giữ đúng nhờ khối khoá trong prompt. Flow không nhận cùng lúc khung đầu và ảnh tham chiếu: cần cả hai thì dùng `flow_continue`; tối đa 3 ảnh tham chiếu.
- Tối đa 6 clip mỗi lượt Flow. Một video 5 clip làm trọn trong 1 lượt; nhiều video thì từng lượt, đừng hứa cả loạt.
- Kiểm ngay mỗi clip: dọc 9:16, có tiếng, giày đúng ảnh thật; **soi khung giây 7 đến 9** (nhân vật trôi thường lộ ở đây, ví dụ tóc xõa tự búi lên).
- Clip đã tạo mà chưa tải về: `flow_download` (miễn phí), không tạo lại.

## Bước 5. Xử lý lỗi (sửa đúng đoạn lỗi, không làm lại cả video)
| Lỗi | Dấu hiệu | Cách xử lý đúng |
|---|---|---|
| Clip ra ngang | 1152x768 thay vì 720x1280 | Chuyển dọc 9:16 bằng nền mờ (blurred-background padding): hình gốc ở giữa, hai bên lấp bằng chính hình làm mờ. Không kéo giãn, không cắt mất giày |
| Thoại còn phần dẫn truyện | Còn "Chị gái nói: …", "Bạn cùng phòng nói: …" | Đổi thành lời nói trực tiếp của đúng người nói trước khi tạo. Ví dụ: câu dẫn "Chị gái nói nhỏ với máy…" thành "Ngày mai em mình đi làm buổi đầu tiên. Mình giấu món này từ hôm qua." Cảnh 2 người nói thì tách 2 câu thoại |
| Giày sai chi tiết | Logo BN méo, mất sao đục lỗ, đế đổi màu | Đối chiếu ảnh thật; tạo lại đúng đoạn đó với ảnh thật làm first frame; không chấp nhận "gần giống" |
| Nhân vật trôi | Khung giây 7 đến 9 khác khung đầu | Tạo lại đoạn với keyframe đúng của đoạn trước, nhắc khoá liên tục tóc/trang phục trong prompt |
| Đứng hình | Một khung lặp nhiều giây | Cắt phần đứng hoặc tạo lại; không dùng boomerang để né |
| Công cụ từ chối 1 lần | Prompt bị chặn dù nội dung bình thường | Thử lại ĐÚNG 1 lần với prompt y hệt trước khi đổi cách dàn cảnh |

Không cắt, che, làm mờ vùng lỗi để giấu: mất chi tiết sản phẩm và vẫn lộ ở QC. Clip lỗi tạo lại là tốn credit lần nữa: nói số credit và chờ anh đồng ý.

## Bước 6. Cắt đuôi và nối final
`bluewind_assemble {videoId, speed?}`: mỗi đoạn cắt còn 9,5 s (bỏ "đuôi chết": cuối clip AI hay chậm dần, máy tự đẩy hoặc nhân vật đứng yên; đoạn cuối theo đúng độ dài cảnh), nối bằng ffmpeg concat filter và MÃ HOÁ LẠI (không dùng concat demuxer -c copy: lặp khung, nổ tiếng). Đích 5 x 9,5 = 47,5 s (42 đến 47 s tuỳ kịch bản), luôn trong 40 đến 60 s. Quá 60 s hoặc nhịp lê thê: `speed` 1,05 đến 1,11, giữ cao độ giọng (atempo), không đổi tông. Không giao 5 đoạn x 10 s không cắt.

## Bước 7. QC trên chính file final (3 lớp)
`bluewind_qc {videoId}` đo kỹ thuật và trích khung; sau đó `Read` TỪNG khung.
1. **Kỹ thuật**: 40 đến 60 s, 720x1280 dọc, có tiếng, H.264/AAC.
2. **Hình ảnh**: khung đầu, giữa, cuối mỗi đoạn và các mốc nối. Cùng khuôn mặt, tóc, trang phục, ánh sáng; giày đúng ảnh thật (da lộn, sao đục lỗ, logo BN, đế gum núm tròn); không phụ đề hay chữ cháy sẵn.
3. **Âm thanh và chuyển động**: thoại đúng nguyên văn, đúng người, đúng kiểu voice, không lặp từ, không thiếu câu; âm lượng trung bình khoảng -17 dB, đỉnh không quá 0 dB; không đoạn đứng hình từ 0,8 s trở lên (trừ giữ máy có chủ đích).

Bài học thật (video B1): phụ đề cháy sẵn trong hình ở đoạn 2 với chữ sai hẳn thoại, chỉ lộ khi trích khung trên file final đã nối. Cách sửa đúng: làm lại riêng đoạn 2 cho sạch chữ, giữ nguyên đoạn khác, nối lại final; bản cũ giữ lại ghi rõ OLD-SUBS trong tên, không giao nhầm. Cách sửa CẤM: crop dải dưới, chèn phụ đề đè lên, giao bản lỗi rồi "để ý sau".

## Bước 8. Giao bản hoàn thiện
- Chỉ giao file final đã ghép hoàn chỉnh. Không clip lẻ, không bản nháp ghép thử (20/30/38 s). Làm xong cả video, QC đạt, mới gửi, một lần, đủ bộ.
- Tên file: `bluewind-<mã>-<màu>-<concept>-final.mp4`, ví dụ `bluewind-k7-be-before-after-final.mp4`, `bluewind-k10-pink-7day-challenge-final.mp4`. Bản cũ có lỗi ghi rõ trạng thái trong tên và không nằm trong danh sách giao. `bluewind_video_update {videoId, status:"done", finalFile}`.
- Video gốc giao KHÔNG cháy phụ đề. Phụ đề, giá, chữ trên hình chỉ thêm ở khâu dựng (`flow_captions` hoặc skill ghost-editor khi anh Hoàng muốn), theo kiểu phụ đề riêng của kịch bản (K1: minimal trắng mảnh ở thấp dưới khung; K3: chữ đen đậm kiểu TikTok), tách cụm ngắn theo nhịp nói, không che mặt hay giày. Ghi `captionedFile`.
- Ghi chú giao: thời lượng từng video, kiểu voice, các đánh đổi còn tồn tại (chữ nhỏ trên giày ở cảnh chuyển động không chuẩn từng pixel như ảnh tĩnh).

## Trước khi đăng (chốt riêng cho German Trainer)
Sản phẩm thật 100% đúng màu; voice đúng kiểu đã chốt; thoại đúng nguyên văn, luôn "đế khoảng 4 cm / tôn dáng khoảng 3 cm"; số đo đế chưa chốt tuyệt đối nên chỉ đăng tự nhiên (organic) cho tới khi có con số chính thức đã đo và công bố, trước khi dùng cho quảng cáo trả phí; không khuyến mãi/quà tặng/bảo hành chưa xác nhận; góc máy toàn thân hoặc từ đầu gối xuống; file final không chữ cháy; đã QC trên chính file final. Đăng bài và quảng cáo chỉ khi anh Hoàng đồng ý rõ; video đăng ra ngoài ghi có dùng AI khi anh yêu cầu.
