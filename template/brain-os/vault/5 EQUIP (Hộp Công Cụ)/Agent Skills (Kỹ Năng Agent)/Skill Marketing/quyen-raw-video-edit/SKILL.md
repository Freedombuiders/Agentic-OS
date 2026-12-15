---
name: quyen-raw-video-edit
description: >
  Dựng hoàn chỉnh video thô talking-head tiếng Việt theo mẫu Quyên bằng HyperFrames: chọn take, cắt lỗi và khoảng thừa theo transcript, chỉnh sáng, ảnh minh họa Pexels tách nền trên đầu và phụ đề. Dùng khi người dùng đưa footage để tạo video đã edit theo phong cách này.
---

# Dựng video thô theo mẫu Quyên

Nhận một video thô và trả MP4 hoàn chỉnh cùng project HyperFrames có thể sửa. Mặc định dùng phong cách đã chốt trong `references/style.md`; không cần yêu cầu lại brief nếu chỉ có đường dẫn video. Đây là quy trình biên tập footage thật, không tạo người dẫn hoặc thay giọng bằng TTS.

Đọc skill HyperFrames entry point có sẵn, rồi core/CLI và workflow phù hợp. Vì cần thay đổi source ranges, thường dùng general-video; không ép vào workflow chỉ được thêm overlay. Đọc [quy trình](references/workflow.md) khi bắt đầu dựng; [schema và helper](references/helpers.md) khi tạo EDL hoặc tải ảnh.

## Các quyết định quan trọng

- Phân tích video thật: metadata/orientation, hình theo thời gian, transcript có timestamp và âm thanh/waveform. Mỗi video có transcript, take và EDL riêng. Không tái sử dụng mốc cắt, lời thoại, nhãn dưỡng chất hoặc thời lượng 29,1 giây của ví dụ.
- Cắt đếm máy, test, nói hụt, take sai được nói lại, lặp ý không chủ đích, “ờ/ừ/ầm” ngập ngừng và im lặng thừa. Giữ hơi thở và nhịp nghỉ có ý nghĩa. Không cắt chỉ vì detector báo im lặng; không xóa từ phủ định hay đổi ý nghĩa. Xem/nghe lại ranh giới nghi ngờ, chọn câu đầy đủ nhất.
- Giữ thứ tự ý và giọng nói tự nhiên 1×, chỉ chọn take thay thế hoặc sửa thứ tự khi ngữ cảnh rõ ràng. Không ép video mới vào độ dài ví dụ. Caption theo lời giữ lại, sửa lỗi ASR dựa trên nguồn; không bịa lời khi không nghe rõ.
- B-roll lấy qua **Pexels API**, chọn theo danh từ/ý đang nói, lưu ID, URL, tác giả. Key lấy từ `PEXELS_API_KEY` hoặc `~/.config/pexels/api-key`; không nhúng key vào skill/project/ZIP/log. Nếu thiếu key thì hỏi cách cấu hình, vẫn làm phần dựng độc lập được. Không âm thầm đổi nguồn ảnh.
- B-roll là vật thể tách nền trong suốt trên đầu: không khung chữ nhật, viền trắng, bo góc, thanh nhãn đen. Xem ảnh Pexels trước, dùng built-in imagegen edit với transparent_background=true để tách nền; giữ ảnh gốc và ghi rõ ảnh phái sinh. Không dùng AI tạo ảnh mới thay Pexels. Nếu dịch vụ tách nền lỗi, báo phần thiếu; không gọi bản còn ảnh khung là hoàn chỉnh.
- Chỉnh ánh sáng theo cảnh quay mới và mẫu; preset là điểm bắt đầu, không phải LUT bắt buộc. Dùng HyperFrames media-treatment canonical. Giữ da tự nhiên, tránh cháy mặt/áo; không tự đổi mặt, cơ thể hoặc nội dung sản phẩm.
- Một EDL điều khiển hình và tiếng; timeline mới điều khiển captions/B-roll. Media playback thuộc runtime HyperFrames. Không tự seek media bằng JS. Không phát đồng thời audio camera và narration đã xử lý.

## Mẫu và kết quả

Đọc [phong cách](references/style.md). `assets/reference-style.jpg` là contact sheet bản đã duyệt; `assets/reference-grade.json` lưu preset; `assets/example-index.html` là ví dụ cấu trúc, không phải template chạy nguyên trạng. Font và license được đóng gói. Ví dụ HTML trỏ media không kèm theo: thay toàn bộ nguồn, timing, nội dung theo video mới trước khi chạy.

Lưu mỗi lần dựng vào project riêng, không ghi đè nguồn hoặc bản đã giao. Yêu cầu “edit hoàn chỉnh” bao gồm kiểm tra, preview và render local; không dừng ở kế hoạch hay hỏi lại có xuất MP4 không. Nếu người dùng chỉ yêu cầu phân tích, giới hạn đúng phần đó. Không tự publish/upload.

Bàn giao: MP4 dọc mặc định 1080×1920/30fps; transcript gốc có timestamp, transcript đã giữ, EDL kèm lý do bỏ, SRT, manifest/credits Pexels + prompt tách nền, payload grade, kiểm tra QA và project ZIP chứa đủ media/font để render lại không cần API key. Mở MP4 bằng công cụ preview của app, đưa link MP4 và ZIP; báo ngắn điểm chưa xác minh nếu có. Cập nhật phong cách theo sửa đổi mới của người dùng thay vì quay lại mẫu cũ.