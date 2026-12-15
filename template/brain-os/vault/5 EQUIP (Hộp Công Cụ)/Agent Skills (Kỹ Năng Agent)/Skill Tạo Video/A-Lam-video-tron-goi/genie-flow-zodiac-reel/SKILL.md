---
name: genie-flow-zodiac-reel
description: Tạo Reel/Short 9:16 cho KOL Genie bằng Google Flow từ ảnh thật, ghép nhiều clip nói tiếng Việt, chạy phụ đề và keyword bằng HyperFrames, đồng thời chèn ảnh con giáp hoặc vật thể thật đúng lần nhắc đầu tiên. Dùng khi người dùng yêu cầu “video Genie bằng Flow”, “Genie nói tử vi/con giáp”, “video dạng tuổi Dần”, “không dùng HeyGen”, hoặc muốn lặp lại phong cách video Genie tuổi Dần có hook vàng, sub động và hình Hổ thật.
---

# Genie Flow Zodiac Reel

Tạo video hoàn chỉnh để chủ duyệt. Không đăng, chia sẻ, mua nhạc, mua media hoặc phát sinh chi phí nếu người dùng chưa yêu cầu rõ. Chỉ đăng sau khi chủ nói đích danh kênh.

Đọc `references/flow-production.md` trước khi tạo clip Flow. Đọc skill `hyperframes` trước khi dựng chữ và skill `media-use` khi cần tạo/lấy ảnh, nhạc hoặc hiệu ứng.

## Đầu vào

Thu thập hoặc suy ra:

- Chủ đề/con giáp và kịch bản.
- Ảnh khung đầu Genie đã duyệt.
- Linh vật/vật thể thật cần chèn, nếu có.
- CTA.
- Có hay không có nhạc nền.
- Kênh đích; mặc định chỉ làm file nháp, chưa đăng.

Nếu người dùng chỉ đưa chủ đề, tự viết bản 45–60 giây theo cấu trúc: hook → 3–5 nét nhận diện → lời chúc/dự báo → CTA bình luận và theo dõi. Không bịa sự kiện hoặc số liệu có thể kiểm chứng.

Ảnh tĩnh, khung đầu, ảnh trám và thumbnail phải giao Jony · Design tạo theo quy trình đội. Nếu cần ảnh linh vật bằng AI, tạo bản xem trước và lấy chủ duyệt trước khi đưa vào video khi người dùng yêu cầu xem ảnh trước.

## 1. Lập kế hoạch và chi phí

1. Chia lời thoại thành các đoạn 16–23 từ; tối đa 25 từ cho một clip Flow 15 giây.
2. Ước tính số lượt tạo và tín dụng. Flow là dịch vụ tốn tín dụng: xin chủ duyệt chi phí trước khi bấm tạo nếu chưa có phê duyệt trong yêu cầu hiện tại.
3. Dự kiến thêm 20–40% lượt tạo lại do câu cụt, lặp, sai giọng hoặc sai mặt.
4. Tạo thư mục riêng dưới `output/<slug>/` gồm `flow/`, `clips/`, `sub/`, `comp/`, `qc/`.

## 2. Tạo clip bằng Google Flow

- Dùng Flow, không thay bằng HeyGen khi người dùng đã chọn Flow.
- Khung hình 9:16, 720p, 15 giây, một đầu ra mỗi lượt.
- Dùng cùng một khung đầu, bố cục, trang phục, ánh sáng và góc máy cho mọi đoạn.
- Bắt đầu nói ngay; giọng nữ Việt trẻ, ấm, nhẹ nhàng, kể chuyện; ghi rõ vùng miền theo brief.
- Yêu cầu nói đúng nguyên văn một lần, đúng thứ tự, không bỏ hoặc lặp.
- Không chữ, không phụ đề, không nhạc, không hiệu ứng, không chuyển máy trong clip Flow; hậu kỳ làm riêng.
- Tải bản gốc 720p. Không mua 1080p/4K nếu chưa được duyệt. Không bấm chia sẻ hoặc xuất bản từ Flow.
- Mỗi khi lưới Flow đổi, đọc lại trang trước khi bấm vì vị trí điều khiển có thể thay đổi.

Dùng prompt chuẩn trong `references/flow-production.md`.

## 3. QC từng clip

1. Tách âm thanh và chạy Whisper tiếng Việt với prompt đúng đoạn.
2. So khớp từng từ với kịch bản; loại clip sai chữ, lặp, cụt, vấp hoặc đổi giọng rõ rệt.
3. Dò im lặng sau 2 giây; cắt ở khoảng lặng đầu tiên dài hơn 0,9 giây, cộng tối đa 0,35 giây đuôi.
4. Không tin lời Whisper ở đuôi im lặng/ambient; đối chiếu waveform và `silencedetect`.
5. Ghi clip đạt, điểm cắt và lý do loại vào `qc/clip-log.md`.

## 4. Ghép nền sạch

- Ghép clip bằng `xfade` và `acrossfade` 0,25 giây.
- Scale Lanczos lên 1080×1920, 30 fps, H.264 yuv420p.
- Giữ đủ đầu, mặt, cằm và vai; không crop làm mất chủ thể.
- Chuẩn hoá giọng khoảng -16 LUFS, true peak tối đa -1,5 dBTP, audio 48 kHz.
- Cắt hết đuôi im lặng/ambient và fade-out ngắn 0,4–0,5 giây.
- Không đặt footer “Genie · Your AI Bestie”.

## 5. Phụ đề và keyword bằng HyperFrames

1. Chạy Whisper word timestamps, rồi gán về kịch bản chuẩn; không dùng nguyên transcript sai làm sub.
2. Chia cụm 2–4 từ, ưu tiên ngắt theo dấu câu.
3. Dùng Be Vietnam Pro Bold, chữ trắng, viền/bóng tối, đặt vùng ngang ngực nhưng không che mặt/tay.
4. Hook vàng xuất hiện khoảng 0–2 giây, chữ hoa, animation pop-in rồi trượt/fade ra.
5. Từ khóa nổi bật đổi sang vàng `#FFD400`, nảy khoảng 1,3× đúng thời điểm nói rồi trở về 1×.
6. CTA như “BÌNH LUẬN”, “NHẬN LỘC” dùng pill vàng chữ đen.
7. Render HyperFrames 1080×1920, 30 fps; mux lại audio sạch từ nền.
8. Chạy `hyperframes check` và sửa hết lỗi trước khi render cuối.

## 6. Chèn linh vật/vật thể thật

Khi brief yêu cầu như bản tuổi Dần:

- Dùng ảnh thật hoặc ảnh photorealistic đã duyệt, không dùng badge hoạt hình.
- Bắt đầu đúng mốc lần đầu từ khóa được nói.
- Chỉ xuất hiện một lần trong đúng 3,00 giây; các lần nhắc sau không hiện lại.
- Đặt góc trái phía trên hoặc vùng trống tương đương, trong safe area; không che mặt, hook hoặc phụ đề.
- Dùng viền vàng, bo góc và bóng nhẹ; pop-in khoảng 0,34 giây, nhấn nhẹ một lần, fade/slide-out khoảng 0,30 giây.
- Kiểm tra khung trước lúc xuất hiện, giữa khoảng và sau lúc biến mất để chứng minh thời gian chính xác.

## 7. Nhạc nền

Chỉ thêm khi người dùng yêu cầu và nguồn nhạc có quyền sử dụng.

- Chọn nhạc nhẹ nhàng, giàu cảm xúc, không có vocal.
- Không mua hoặc dùng kho trả phí khi chưa được duyệt.
- Mix nhạc dưới giọng; ưu tiên ducking khi Genie nói. Mục tiêu là nghe rõ lời trên loa điện thoại, nhạc chỉ tạo cảm xúc.
- Nghe kiểm tra đầu, giữa, CTA và fade-out. Không ghi “đã có nhạc” nếu chưa nghe và xác minh track tồn tại trong file cuối.

## 8. QC cuối

Bắt buộc xác minh:

- 1080×1920, 30 fps, H.264/AAC, phát hết file không lỗi.
- Lời thoại khớp kịch bản; không có câu bịa ở đuôi.
- Hook, sub, keyword và CTA đúng thời điểm, đúng chính tả.
- Linh vật đúng lần nhắc đầu, đúng 3,00 giây, không tái xuất.
- Không footer cũ, không chữ AI ngoài disclosure của nền tảng.
- Mặt/đầu/cằm/vai nguyên vẹn, chữ trong safe area.
- Âm lượng giọng đạt mục tiêu; nhạc không lấn lời nếu có.
- Trích ít nhất ba khung QC và ghi SHA-256, chi phí Flow thực tế, số lượt tạo.
- Xem/nghe thủ công nếu có thể; nếu chưa, ghi rõ “chưa xác minh bằng tai/điện thoại”.

## 9. Bàn giao và đăng

Bàn giao:

- `<slug>-final.mp4`
- `<slug>-preview.png`
- `qc.md`
- source HyperFrames và word timestamps
- số tín dụng/chi phí thực tế

Nhập bản cuối vào thư viện KOL Genie ở trạng thái đã duyệt chỉ khi quy trình hiện tại cho phép. Tạo bài nháp/chờ duyệt theo yêu cầu. Chỉ bấm đăng khi chủ nói rõ nền tảng; kiểm tra đúng Page/kênh, chỉ chọn kênh được yêu cầu, rồi xác minh trạng thái `published` và permalink trước khi báo xong.
