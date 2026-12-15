# Nhật ký cải tiến: luồng Kalodata → video Bluewind trên Google Flow (14/12/2026)

## Trước lượt 1 (áp dụng từ báo cáo đợt 79AI)
- Đổi sang Google Flow qua flow-mcp: 30 credit Flow/clip 10 s 720p (79AI: 3.600 credit).
- Mỗi clip một động tác, tối đa 1–2 con số, ghi "one continuous shot" (mục 8, 9 báo cáo cũ).
- `kiem.py`: đổi số đọc bằng chữ về chữ số trước khi so ("ba lăm" = 35). Câu V1·3 từ 76% lên 98% (mục 11).
- Công cụ mới `dung_nhac.py`: dựng dạng không lời (nhạc Mixkit + chữ to), -14 LUFS, 1080×1920.
- 3 dạng mới lấy từ video thắng: POV cầm giày cạnh chân (@antuephat), giơ đôi giày trước phông ấm
  (@kickz.store11), mở hộp tại shop có lời (@nnqa208, @manhgiaylive2).

## Trong lượt 1
- flow-mcp nghỉ 25–70 s giữa hai cảnh. Thêm file `~/.flow-mcp/pause-seconds` (vá `[AIOS]` trong
  `vendor/flow-mcp/src/queue.ts`), đặt 3–8 s, đổi được lúc đang chạy không cần khởi động lại.
- V3·2: yêu cầu "gõ chân rồi xoay hai chân ra ngoài" (2 động tác) → từ giây 5 chân bắt chéo, cuối có tay lạ.
  Chỉ dùng 0–5 s. Bài học: cảnh chân chỉ một động tác nhỏ, ghi rõ "feet stay side by side".
- V4 (giơ đôi hồng): đạt ngay lần đầu. Cảnh xoay giày từ hông sang đế không bị biến dạng vì chỉ một động tác chậm.
- V5·1 (mở hộp, có lời): khớp lời 94%. Lỗi: lấy 1 chiếc ra mà hộp vẫn còn đủ đôi. Phòng ra kiểu phòng ngủ,
  không phải quầy shop như prompt.
- V5·2, V5·3 hỏng trước khi bấm Start (hộp "Asset list" của Flow không đóng, nút Settings bị che). Không tốn credit.
- `dung_nhac.py` chuẩn âm một lượt: V4 ra -14.8 LUFS, đỉnh +0.1 dBFS (vỡ). Sửa: trộn ra WAV, đo rồi chỉnh tuyến tính
  như `dung.py`, thêm alimiter: V4 còn -14.4 LUFS, đỉnh -0.4 dBFS.
- `kiem.py thanh-pham` chỉ cắt dải phụ đề ở đáy, không thấy chữ của dạng không lời (chữ ở trên): xem bằng khung nguyên.
- V3 mở bằng "Jean, váy, short đều cân được" trong khi hình chỉ có jean: chữ phải khớp hình, sửa thành
  "Đức huấn be sữa / phối jean xinh xỉu".

## Trước lượt 2
- Gửi song song: vá `[AIOS]` thêm `parallel: true` cho `flow_generate` (`runParallel` trong `flow.ts`). Gửi liền
  tay tối đa 4 cảnh, mỗi ô xong được nhận về đúng cảnh qua prompt Flow lưu ("Reuse prompt"), đổi tên rồi tải.
- V5 làm lại: lấy khung giây 5 của V5·1 làm ảnh tham chiếu (giữ phòng, áo); mỗi cảnh một động tác; cảnh đế giày
  cầm sẵn mặt đế từ khung đầu, không lật (lật giày dễ biến dạng).
- Dạng mới V6 (2 đôi trên sàn gỗ, nhìn thẳng từ trên) và V7 (3 kiểu phối trước gương, Kim Ly nói).
- Clip 8 s thay 10 s khi lời ngắn (24 thay 30 credit).

## Trong lượt 2
- Song song chạy được: Flow tạo cùng lúc 4 cảnh (rồi 2 cảnh), mỗi clip về đúng cảnh (kiểm bằng lời nói và hình).
  Đo được: 4 cảnh song song 14 phút, chạy lần lượt ước 19 phút: nhanh hơn ~25%, chưa nhiều vì phần gửi chậm
  (mỗi cảnh tải lại cùng ảnh tham chiếu, chờ Flow xử lý ảnh, rồi mới bấm Start).
- Lỗi vá ngay: nhóm đầu chỉ có 1 cảnh (hàng đợi chạy trước khi kịp thêm cảnh 2–7) → chờ 0,3 s cho đủ nhóm.
- Lỗi vá ngay: V7·2 xong trên Flow nhưng công cụ chờ đến hết giờ, vì lần đọc prompt của ô lỗi (chữ rỗng) bị coi là
  "ô của người khác". Giờ đọc hỏng thì thử lại vòng sau. Clip vẫn lấy về được bằng flow_download, không tạo lại.
- Lấy khung clip trước làm tham chiếu (V5): áo, tóc, phòng, hộp giày giữ y nguyên qua 3 clip. Nên làm mặc định.
- V6·1: tay đặt đôi hồng cạnh đôi be làm mất một chiếc be. Vật đặt sát vật có sẵn hay bị nuốt; cách an toàn là bày
  sẵn và chỉ cho máy quay di chuyển (V6·2 đạt ngay).
- V5·3: dặn "cầm sẵn mặt đế từ khung đầu" vẫn bị bỏ qua, cô ấy cầm ngang. Muốn thấy đế thì làm clip cận đế riêng
  (như V4·2), không trông vào người mẫu.
- Máy nghe chép giọng Hà Nội sai một số chữ ("da" → "ra", "jean" → "ghi", "quần short" → "cuốn xót"), điểm khớp
  rơi xuống 73–85% dù lời đúng. Phụ đề dùng chữ kịch bản nên không sai theo; điểm khớp dưới 90% cần đọc bản chép.

# TỔNG KẾT 2 LƯỢT

## Thành phẩm (thư viện Bluewind, đợt bluewind-kalodata-flow-2026-12-14, trạng thái chờ duyệt)
| # | Video | Dạng | Dài | Credit Flow |
|---|---|---|---|---|
| 01 | bluewind-flow-03-pov-phoi-do-be | POV cầm giày cạnh chân → mang lên, nhạc + chữ | 12,7 s | 48 |
| 02 | bluewind-flow-04-cam-doi-hong | Giơ đôi hồng phông ấm, xoay khoe đế, nhạc + chữ | 15,7 s | 48 |
| 03 | bluewind-flow-05-mo-hop-be | Kim Ly mở hộp, có lời, phụ đề từng chữ | 19,4 s | 90 |
| 04 | bluewind-flow-06-be-hay-hong | Hai đôi trên sàn gỗ nhìn từ trên, hỏi chọn màu | 10,4 s | 48 |
| 05 | bluewind-flow-07-ba-kieu-phoi | Kim Ly phối jean / váy / short trước gương, có lời | 13,9 s | 72 |

Tổng 306 credit Flow cho 5 video (khoảng 13 clip). Đợt 79AI trước: 14.800 credit cho 1 video.
Bỏ đi: phần sau giây 5 của V3·2, phần sau giây 2,4 của V6·1. Không có clip nào phải tạo lại.

## Đã cải tiến
1. Nguồn tạo: 79AI → Google Flow qua flow-mcp, rẻ hơn khoảng 50 lần mỗi video.
2. flow-mcp `[AIOS]`: nghỉ giữa hai lần tạo 25–70 s → 3–8 s (file `~/.flow-mcp/pause-seconds`, đổi lúc đang chạy).
3. flow-mcp `[AIOS]`: `parallel: true` gửi tối đa 4 cảnh cùng lúc, nhận clip về đúng cảnh qua prompt Flow lưu.
   Kèm 2 lỗi đã vá trong lúc chạy (nhóm đầu thiếu cảnh, bỏ sót ô khi đọc prompt hỏng).
4. `kiem.py`: đọc số bằng chữ ("bốn phân" = 4) trước khi so lời.
5. `dung_nhac.py` (mới): dựng dạng không lời; chuẩn âm hai lượt + giới hạn đỉnh (hết vỡ tiếng).
6. Prompt: một động tác mỗi clip, một cảnh liền, ít số; clip 8 s khi lời ngắn (24 thay 30 credit).
7. Giữ nhân vật: lấy một khung của clip trước làm ảnh tham chiếu cho clip sau.
8. Kiểm: chữ trên hình phải khớp hình (bỏ "jean, váy, short" khi chỉ có jean); dạng không lời phải xem khung
   nguyên vì `kiem.py` chỉ cắt dải phụ đề ở đáy.

## Làm tiếp lần sau
- Ghi chú: Flow vẫn giữ trên lưới các ảnh tham chiếu đã tải (fm-*), có thể dọn sau.

## Sau tổng kết: tải ảnh tham chiếu một lần (đã làm, 14/12/2026 22:40)
- flow-mcp `[AIOS]` nhớ ảnh đã tải lên mỗi dự án Flow (theo đường dẫn, cỡ, giờ sửa tệp); cảnh sau dùng lại, không
  tải lại. Thử 4 ảnh song song cùng ảnh giày tham chiếu (0 credit): gửi cảnh 1 mất 64 s (có tải ảnh), cảnh 2–4 mỗi
  cảnh ~21 s (trước đây mỗi cảnh hơn 1 phút). Cả 4 ảnh về đúng cảnh dù xong theo thứ tự ngược.
- Chỗ chậm còn lại: nhận từng ô sau khi xong (đọc prompt, đổi tên, tải) ~20–25 s mỗi ô, làm lần lượt.
- Giới hạn: bộ nhớ chỉ sống theo tiến trình flow-mcp; khởi động lại thì lần đầu tải lại. Nếu xoá ảnh fm-* trên Flow
  giữa chừng thì cảnh sau sẽ báo không tìm thấy ảnh.

## Vòng tiếp theo (14/12/2026, 22:45–23:00)
- `kiem.py thanh-pham --khung-nguyen`: xem nguyên khung mỗi giây cho dạng không lời. Lần đầu dùng đã bắt được lỗi
  ở V4: chữ "Đế gum caramel" hiện khi hình đang là mặt hông, mặt đế lại hiện dưới dòng kêu gọi bình luận. Đã đổi chữ
  theo hình ("Form retro / dễ phối đồ", rồi "Đế gum caramel / bình luận HỒNG" đúng lúc thấy đế) và thay bản trong thư viện.
- Clip cận đế riêng cho 2 màu (be, hồng; 8 s, 24 credit mỗi clip, gửi song song, 4 phút 14 giây cả hai): đế luôn quay
  vào máy, núm tròn không biến dạng. Cách nói "from the first frame to the last the sole faces the camera, never flips"
  với tay KHÔNG gắn người mẫu thì nghe lời; gắn vào Kim Ly (V5·3) thì không.
- V5: chèn cận đế be vào đúng lúc nói "Đế gum caramel núm tròn" (hình thay, tiếng giữ). Hết lỗi "nói về đế mà không
  thấy đế". Thư viện cập nhật, V5 giờ 114 credit. Clip đế hồng để dành (data/flow/out/bluewind-can-de/scene-02.mp4).
- Song song thành MẶC ĐỊNH (`parallel` mặc định true) sau 3 lần chạy liền không lỗi (lượt 2 sau khi vá, 4 ảnh thử,
  2 clip cận đế). Muốn chạy lần lượt thì truyền `parallel: false`.
- Bài học đã ghi vào skill `video-review-san-pham-co-loi` (mục "Chạy trên Google Flow qua flow-mcp"): cách gọi, giá,
  chạy song song, xem lưới trước khi tạo lại, và 5 quy tắc viết prompt ở trên. Lần sau skill tự dùng, không cần đọc lại file này.
- Không làm: bỏ bước đọc prompt khi chỉ còn một cảnh chờ. Bước đó chỉ tốn ~3 s mỗi clip; khoảng 20–25 s giữa các
  clip là do Flow xong mỗi clip một lúc, không phải do công cụ.

## Lượt 3 (14/12/2026, 23:05–00:00): 3 dạng mới, 3 video
| Video | Dạng (từ video thắng nào) | Credit | Kết quả |
|---|---|---|---|
| V8 hai-dua-hai-mau | Hai bạn mỗi người một màu, cận bàn chân (@hai1m74review, 84,7 tr) | 24 | Đạt, nhưng thiếu cảnh hai bạn ngồi sofa (Flow treo) |
| V9 soi-chi-tiet | Chỉ sản phẩm, máy lướt cận chi tiết (@manhgiaylive2, mở hộp soi từng chi tiết) | 48 + 24 đế hồng | Đạt lần đầu cả 2 clip |
| V10 tra-loi-size | Trả lời câu hỏi: khung câu hỏi + Kim Ly nói + chèn cận | 48 | Đạt lần đầu, khớp lời 79% / 95% |

Chi tiêu: 7 lần gửi, 168 credit tính theo báo giá; 120 credit ra clip dùng được. 48 credit nằm ở cảnh "hai bạn ngồi sofa":
gửi 2 lần, cả 2 lần Flow treo (lần 1 ở 20% rồi mất khỏi lưới, lần 2 quá 18 phút chưa xong). Chưa rõ Flow có hoàn tiền không.

Cải tiến đã làm trong lượt này:
- **Sửa lỗi lấy nhầm clip (flow-mcp `[AIOS]`)**: lần gửi lại cảnh 1 báo "xong" sau 2 phút nhưng tệp tải về giống hệt
  từng byte clip scene-03 của lượt 1. Hai lỗi chồng nhau: (1) bước nhận nhận BẤT KỲ ô nào chưa thấy lúc đầu, kể cả ô
  cũ nằm dưới lưới; (2) ngưỡng khớp prompt 0,3, mà khi chỉ có một cảnh thì mọi từ đều tính, prompt cũ cùng tả "giày hồng,
  đế gum" vượt ngưỡng. Giờ: chỉ nhận ô nằm TRÊN ô cũ đầu tiên (ô mới luôn hiện trên cùng), khớp nguyên văn hoặc ≥ 80%
  từ, đếm ô lỗi theo mốc đầu loạt. Lỗi này còn đổi tên ô cũ thành tên cảnh mới.
- Thêm lệnh `flow_rename` (đổi tên ô theo tên hiện tại, chặn khi trùng tên); đã dùng để trả ô lượt 1 về tên cũ.
- Dạng "chỉ có sản phẩm, chỉ máy di chuyển" là dạng chắc ăn nhất: 4/4 clip đạt (2 cận chi tiết + 2 cận đế).
- Chèn cận đúng lúc nói (đế khi nói "đế gum", bản hồng khi nói "hồng phấn") dùng được cho cả dạng nói chuyện.
- Khung câu hỏi ghi "Bạn hỏi · Ly trả lời", không bịa tên người bình luận.
- `kiem.py --khung-nguyen` bắt thêm 2 lỗi chữ không khớp hình ở V8 trước khi giao.

Bài học:
- Cảnh có HAI người mẫu dùng chung một ảnh tham chiếu bị Flow treo 2/2 lần. Lần sau: tách mỗi người một clip, hoặc chỉ quay bàn chân.
- Máy đi ngang qua hai đôi giày đứng sát nhau làm chân này chen trước chân kia (0,5 s): giữ hai đôi cách xa, hoặc quay từng đôi.
- Kho nhạc trên máy chỉ có 2 bài miễn phí bản quyền; muốn đa dạng phải tải thêm (Mixkit, ~60 MB qua `library_restore.py`).

Làm tiếp lần sau:
- Thử lại cảnh hai bạn trên sofa theo cách tách mỗi người một clip (2 × 24 credit) nếu muốn đủ bản V8.
- Ô treo của cảnh 1 vẫn nằm đầu lưới Flow (tên là prompt dài): nếu nó xong thì tải về bằng `flow_download`, nếu báo lỗi thì xoá.

## Làm lại cảnh sofa (15/12/2026, 00:00–00:10)
- Tách ảnh hai bạn thành hai ảnh nửa người (`ref/ban-trai.jpg`, `ref/ban-phai.jpg`, chỉ mặt và áo), mỗi bạn một clip
  8 s, gửi song song: cả hai xong sau 7 phút, đạt lần đầu (48 credit). Xác nhận cách "tách mỗi người một clip".
- Đây cũng là lần chạy thật đầu tiên của bản vá bước nhận clip: 2 tệp mới, không trùng byte với clip cũ nào.
- `dung_nhac.py` thêm khoá `y` cho từng đoạn chữ (tâm chữ theo tỉ lệ khung). Chữ mặc định nằm đúng chỗ mặt người khi quay
  toàn thân; cảnh sofa đặt `y: 0.34` (ngang ngực).
- V8 dựng lại 16 s: bạn be trên sofa → bạn hồng → cận bàn chân → mặt đế. Thư viện đã thay bản mới, 72 credit.
- Ô treo cũ của cảnh sofa vẫn ở đầu lưới Flow, tải thử báo "tile menu did not open" (Flow vẫn coi là đang chạy).

## Lượt 4–5 (15/12/2026, 79AI): chọn video thắng theo ROAS, giải mã công thức, 2 video
Chi tiết giải mã: `luot4/GIAI-MA.md`. Báo cáo: `luot4/TONG-KET-LUOT4-5.md`.

| Video | Công thức (video thắng) | Credit 79AI | Kết quả |
|---|---|---|---|
| V11 cam-sat-mat | W1 @hametsaumuoi, ROAS 2,57: cầm giày sát mặt, cắt sang chân từ sàn ở 0,9 s, lời liền qua cảnh cắt | 16.200 | Đạt; chân ở 0,92 s, 9 cảnh, 3,8 chữ/giây |
| V12 flan-de-gum | W2 @linh_og, ROAS 3,61: khung đầu lạ + lời dẫn có vần + cắt ~2,2 s | 12.415 | Đạt; 13 cảnh, 3,9 chữ/giây, câu chốt quay lại câu mở |

Bài học:
- Chọn video mẫu theo **ROAS**, không theo doanh thu: doanh thu lớn thường chỉ do chi nhiều tiền ads.
- Omni nói lặp câu khi clip dài hơn lời (V11: "ngôi sao đục lỗ" và "mẹo nhỏ nè" nói 2 lần). Đặt độ dài clip ≈ số chữ ÷ 3,9 + 0,8 s.
- Omni nói khoảng 3,4–3,9 chữ/giây dù prompt dặn "nhanh". Video thắng nói 4–5,5. Tăng tốc 1,1–1,2 lần khi dựng (atempo giữ cao độ).
- Bối cảnh tả bằng chữ thì đổi giữa các clip (giá treo, kệ, ghế). Muốn cùng phòng thì đưa ảnh khoá làm khung đầu (`images`), không chỉ làm tham chiếu.
- Clip nói làm giày trắng hơn mẫu, da lộn mờ đi. Đặt ảnh giày lên đầu danh sách tham chiếu, và chèn cảnh cận giày.
- Dạng W2 (lời dẫn, không nhép môi) chắc ăn hơn dạng nói: 7/7 clip không lời dùng được, chỉ phải bỏ vài đoạn ngắn.
- Lời dẫn: `gommo_tts_create` không có tham số giọng mẫu, nên Seed Audio không nhân bản được giọng Kim Ly qua công cụ này.
  Dùng ElevenLabs v3 giọng "Vy" (miền Bắc, 175 credit cho 27 s).
- `dung.py` khoá `chen` từng treo ffmpeg (overlay nhiều lớp, framesync giữ 1 GB khung hình suốt 22 phút). Đã đổi sang cắt
  hình thành đoạn theo số khung rồi nối, tiếng clip chính giữ nguyên.
- Tự kiểm sau khi dựng bắt được 3 lỗi chỉ cần dựng lại, không tốn credit: V12 cho thấy giày lên chân ở 8,1 s (công thức
  cần dưới 5 s); V11 nói "hồng phấn" mà chỉ có hình màu be; V12 chiếc hồng biến mất giữa hai cảnh liền nhau.
