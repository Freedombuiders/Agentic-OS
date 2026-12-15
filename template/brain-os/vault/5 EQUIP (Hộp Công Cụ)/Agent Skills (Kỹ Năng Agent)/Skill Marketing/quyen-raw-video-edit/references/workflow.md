# Quy trình từ footage đến MP4

## Phân tích và dựng lời

1. Tạo project mới dưới `videos/<tên-video>-edited`, giữ video nguồn nguyên vẹn. Kiểm tra ffmpeg/ffprobe, HyperFrames, ASR, imagegen; dùng runtime có sẵn. Probe thời lượng/fps/rotation/audio, lấy frames đại diện và những điểm chuyển take. Có thể đọc skill watch để xem video nếu có.
2. ASR tiếng Việt có word timestamps. Trên máy mẫu đã dùng Whisper large-v3-turbo CPU, fp16=False, language=vi, word_timestamps=True, condition_on_previous_text=False. Đây là phương án local đã hoạt động, không yêu cầu đúng model khi có ASR phù hợp khác. Kiểm tra package/runtime trước; không giả transcript khi ASR không chạy. Với từ/mốc đáng ngờ, nghe đoạn hoặc đối chiếu một pass khác; không chạy hai pass toàn bộ nếu không cần.
3. Waveform/silencedetect hỗ trợ tìm khoảng nghỉ, không quyết định cắt câu. Nhận diện restart và take lặp bằng transcript + hình/âm. Lập kept ranges và rejected ranges kèm lý do, confidence/điểm cần xem lại. Chừa biên vài chục ms theo âm thực tế; tránh mất phụ âm đầu/cuối. Nối nhịp tự nhiên, dùng microfade audio ở nơi cần chống click.
4. Tạo proxy đứng đúng chiều, cùng timebase nội dung, không speed change. Lập EDL chuẩn (helpers.md); source_out và duration phải khớp frame timeline30fps. `edl_audio.py` validate và dựng audio cùng các ranges. Chuẩn hóa audio hai pass; xuất narration rồi tắt audio trên các video clip.
5. ASR hoặc nghe lại bản recut; so sánh câu giữ với transcript. Caption chia cụm theo nghĩa và timestamp mới; map source time qua EDL, không dùng timestamp bản thô trực tiếp. B-roll bắt đầu đúng đoạn nói tới vật thể/ý, kết thúc theo câu; không kéo dài từ take đã bỏ.

## Tài sản và HyperFrames

- Tìm Pexels API theo từ khóa Anh cụ thể. Helper pexels_search.py trả candidate URLs/credits; xem ảnh trước khi chọn. Tải full/large phù hợp, giữ originals. Đừng mặc định đồ ăn cho chủ đề không liên quan. Ghi lựa chọn vào manifest; tách nền built-in imagegen theo style.md, bảo toàn alpha.
- Đọc core/CLI hiện có trước authoring. Dùng example-index.html để tham khảo data-start, data-duration, data-media-start, track và GSAP seekable; thay toàn bộ nội dung từ video mới. Copy font/OFL; lấy GSAP qua cách HyperFrames hiện hành. Giữ index + assets tương đối để portable.
- Apply grade bằng CLI media-treatment với selector từng take và payload canonical; nếu CLI thay đổi, đọc help/schema. Lưu preset được dùng trong project, không chỉ chỉnh preview. Dùng history begin/end khi sửa project hiện hữu.
- Chạy check và snapshots đủ mọi cue và điểm cắt nghi ngờ; xem ảnh thật để bắt mất asset/che mặt/khung chưa xóa/chữ sai. Sửa lỗi runtime/layout/contrast; cảnh báo cấu trúc cần đánh giá thay vì đổi thiết kế vô ích.
- Preview, rồi render MP4 bằng HyperFrames CLI; không chỉ render nguồn qua FFmpeg rồi gọi đó là HyperFrames. Ví dụ đã chạy: `npx hyperframes render --quality delivery --fps 30 --output <tên>-edited.mp4`. Xác minh flag với phiên bản đang dùng.

## QA và đóng gói

Probe MP4 duration/frame count/resolution/audio; đối chiếu EDL. Xem frame của mọi B-roll và đầu/cuối. Blackdetect hỗ trợ bắt frame đen. So sánh waveform narration với MP4 có tính AAC padding; đo loudness/true peak cuối, kiểm tra không mất tiếng/phát đôi/lệch tiếng. ASR không thay thế hoàn toàn việc nghe các điểm nối.

Project ZIP gồm index, config/package và các dependency local cần thiết, assets/proxy/narration/font/license, EDL/transcripts/captions/SRT, credits/provenance, grade và script/config đã dùng. Không đóng node_modules/cache/render temp hoặc secret. Kiểm tra các media path đều nằm trong ZIP và các URL runtime đã đóng gói. MP4 giao riêng; giữ phiên bản cũ khi sửa.

Nguồn ví dụ đầy đủ nếu còn trên máy: `/Users/tonyhoang/Developer/MKT Chi Quyen/videos/c0120-pexels/`. Không phụ thuộc đường dẫn này: skill đã chứa các phần mẫu cần thiết. Không đưa footage của ví dụ vào project của video mới.
