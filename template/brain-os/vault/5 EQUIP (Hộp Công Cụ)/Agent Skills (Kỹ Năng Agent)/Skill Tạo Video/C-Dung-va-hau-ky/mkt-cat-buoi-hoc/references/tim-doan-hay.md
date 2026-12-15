# Logic tìm đoạn hay · đoạn nên bỏ

`scripts/tim-doan-hay.py` chỉ **đề xuất ứng viên**. AI đọc `nguon/doan-hay.md` cùng bảng lời theo phút (`nguon/tom-tat-phut.txt`), rồi tự chốt. Mọi mốc cắt phải nghe kiểm bằng `ngat-hoi.py`, vì mốc whisper trễ khoảng 1 giây.

## 1 · Bảy loại cảnh hay (Hoàng dặn 13/11/2026: *"cần có logic cho các cảnh hay hay, ví dụ đoạn nói hay hay, feedback học viên … tự đề xuất"*)

| Loại (`loai`) | Nhận ra bằng | Trọng số | Dùng vào |
|---|---|---|---|
| **Câu đắt** `cau_dat` | đảo chiều / khẳng định: "không phải … mà là", "cái khó", "quan trọng nhất", "đừng", "chẳng ai", "thay vì", "chỉ cần", "gần như", "nguyên tắc", "bài học", "… before …" | 3,0 | câu mở, hook, tiêu đề |
| **Con số** `so_lieu` | số + đơn vị: triệu / tỷ / đô / % / lượt / người dùng / tuổi / lần; "doanh thu", "kiếm được", "gọi vốn" | 2,5 | hook (đếm số), câu mở, ảnh bìa |
| **Câu chuyện / case** `cau_chuyen` | "câu chuyện", "case", "ví dụ như", "bạn này / anh này / chị này", "founder", "năm 2024", "18 tuổi", "hồi đó" | 2,0 | video ngắn trọn một case, nhạc lót |
| **Khung N bước** `khung_buoc` | "7 bước", "3 cách", "5 yếu tố", "6 rủi ro", "bước số 2", "thứ nhất", "quy trình", "công thức" | 1,5 | video ngắn "N điều", lời hứa ở cuối hook |
| **Demo / thực hành** `demo` | "câu lệnh", "prompt", ChatGPT / Claude / Codex, "bấm vào", "ra rồi", "kết quả", "thiết kế", "màn hình", "canvas" + màn hình đổi nhiều | 1,2 | video "làm cùng Tony", ảnh màn hình thật trong hook |
| **Feedback học viên** `feedback` | "hay quá", "đẹp quá / đẹp lắm / đẹp phết", "không nghĩ là", "nhanh như vậy", "cảm ơn thầy", "trời ơi", "em làm được", "hình hài" — **chỉ tính khi người nói không phải người dạy** | 3,0 (+2 nếu khách nói) | bằng chứng xã hội: hook, cuối video, video riêng nếu thành viên đồng ý |
| **Hỏi – đáp** `hoi_dap` | "cho em hỏi", "thầy ơi", "anh ơi", "tại sao", "làm sao để" | 1,5 | video ngắn "câu hỏi hay", FAQ |

Thêm điểm khi giọng to hơn trung vị của cả buổi (tối đa +1,5). Trừ điểm khi gặp từ thủ tục (−2 mỗi lần) hoặc whisper ảo giác (−8).

**Feedback do người dạy nói** (đọc bình luận, khen học viên: "tuyệt vời", "hay đấy") **không phải feedback**. Script tự trừ điểm loại này.

## 2 · Người nói (tuỳ chọn, cờ `--video`)

- Bản quay Zoom chia sẻ màn hình có một ô webcam ở góc. Script chỉ đọc **khung khoá** (Zoom đặt cách nhau 10 giây; cả buổi 2,5 giờ chạy 11 giây).
- **Dùng dải tên** ở đáy ô webcam (`o_ten` trong `cau-hinh.json`, ví dụ `[1650,188,150,24]`), **không dùng mặt**: mặt đổi theo ánh sáng, tư thế, nên buổi 12/11 bị tính nhầm "người khác" suốt 56 phút.
- **Chỉ là gợi ý.** Zoom tự nhảy ô sang thành viên mở mic, kể cả khi chỉ có tiếng ồn, và ô thành viên tắt cam thì tối đen. Vì vậy:
  - Dùng tín hiệu này để xếp hạng feedback.
  - **Không** dùng để đề xuất bỏ đoạn.
- Lúc ở chế độ gallery (đầu buổi), ô góc không phải webcam người dạy, nên nhãn ở đoạn đó vô nghĩa.

## 3 · Đoạn nên bỏ (ứng viên cho `giu_lon`)

| Dấu hiệu | Ví dụ buổi 12/11 |
|---|---|
| Im lặng ≥ 20 giây | màn chờ đầu buổi, nghỉ 3 phút, chờ ChatGPT tạo ảnh |
| Whisper ảo giác ("Hãy subscribe cho kênh…", "Cảm ơn các bạn đã theo dõi") | luôn là im lặng hoặc nhạc chờ |
| ≥ 3 câu thủ tục trong 90 giây mà không có câu đắt hay con số mạnh | "nghe rõ không", "bật cam", "comment xuống giúp em", "chờ một chút", "chụp ảnh", "bye bye" |
| Đọc lần lượt tên hoặc ý tưởng của từng thành viên | 23:06–29:21 |
| Thành viên chia sẻ màn hình, gỡ lỗi riêng | 119:14–129:19 — bỏ khỏi bản công khai, giữ cho bản cộng đồng |
| Cuối buổi: giao bài tập, chụp ảnh, chào | 144:03–149:20 |

Khoảng lặng > 1 giây trong phần giữ được rút còn ~0,42 giây (`cat-than.py`). Riêng đoạn demo im lặng mà màn hình đang chạy thì khai trong `giu_lang`: không rút, và lót nhạc vào.

## 4 · Video ngắn 3–6 phút

- **Ranh giới chủ đề** = chỗ có câu chuyển ("bây giờ chúng ta", "tiếp theo", "bước số", "đi vào phần") cộng khoảng lặng thật ≥ 0,8 giây, hoặc khoảng lặng ≥ 2,5 giây.
  - Khoảng lặng lấy từ `silencedetect`, không lấy từ whisper: whisper không để hở giữa các đoạn.
- Gộp các khối liền nhau sao cho thời lượng ước (đã rút lặng, trừ đoạn bỏ) nằm trong 3–6 phút và thời lượng gốc ≤ 11 phút.
  - Loại khối có > 25 % là đoạn bỏ.
- **Điểm** = trung bình 4 câu điểm cao nhất + mật độ điểm − tỉ lệ thủ tục − tỉ lệ đoạn bỏ.
- **Câu mở gợi ý** = câu điểm cao nhất trong khối.
- **AI chốt theo 6 tiêu chí** (script không tự đánh giá được):
  1. Một ý trọn vẹn, người chưa xem buổi học vẫn hiểu.
  2. Mở bằng câu dẫn vào chủ đề, không vào giữa lúc đọc tên hay thủ tục.
  3. Kết đúng cuối câu, không lửng ("rồi bây giờ đặt ra một câu hỏi…", "tí em sẽ…").
  4. **Câu mở không được nằm ngay đầu nội dung.** Nếu trùng thì cho nội dung bắt đầu sau câu đó, như video 05 của buổi 12/11.
  5. Ít mặt và màn hình thành viên. Có thì ghi `thanh_vien` để hỏi trước khi đăng.
  6. Con số chưa kiểm nguồn thì ghi chú, không đưa vào tiêu đề nếu Hoàng chưa duyệt.
- **So với chọn tay buổi 12/11:** script ra 12 ứng viên, trùng 6/13 video chọn tay. Cal AI xếp đầu, rồi 7 nguyên tắc, 5 yếu tố + 3 cách, 3–5 phong cách, thầy Thắng, chi phí App Store. Phần còn lại AI tìm thêm bằng cách đọc bảng lời theo phút.

## 5 · Chọn câu cho đoạn mở 60 giây

- Lấy 8–10 câu từ mục 1 của `doan-hay.md`, theo vòng 4 bước:
  1. **Đặt cược:** con số hoặc người thật.
  2. **Câu hỏi lớn:** "cái khó là…".
  3. **Cú lừa:** "chẳng ai mua" — tắt nhạc ở câu này.
  4. **Lời giải + bằng chứng** (ảnh màn hình thật, feedback học viên) → **lời hứa** ("gồm 7 bước như sau") → thẻ tựa.
- Mỗi câu 3–9 giây, ghép tối đa 2 mảnh cùng ý.
- Nghe kiểm từng mảnh bằng `ngat-hoi.py nghe` trước khi đưa vào khối `CAU` của `mau-build/hook.py`.
