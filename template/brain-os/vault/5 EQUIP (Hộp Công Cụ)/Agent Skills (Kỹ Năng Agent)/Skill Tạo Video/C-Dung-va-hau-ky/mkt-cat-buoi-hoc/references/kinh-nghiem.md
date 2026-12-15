# Kinh nghiệm — đọc trước mỗi lần làm

Gặp lỗi mới thì thêm một dòng vào bảng và một dòng vào *Nhật ký*.

## Số đo lần đầu: Freedom Builder Weekly Support 12/11/2026 ("Xây app mobile kiếm tiền")

Project `~/Developer/hyperframes-projects/freedom-builder-weekly-2026-11-12/` (toàn bộ thông số trong `nguon/cau-hinh.json`). Drive `Hoang Video/2026-11-12/`.

| Hạng mục | Số đo |
|---|---|
| Tệp gốc | Zoom 2:29:20, 1920×1080 30 fps, 594 MB (~530 kbps), khung khoá cách nhau 10 giây |
| Whisper cả buổi | large-v3-turbo q5 (whisper.cpp, `-mc 0`): ≈ 11 phút trên M5 Pro; 4 phút đầu im lặng → ảo giác "Hãy subscribe…" |
| Khoảng lặng | `silencedetect=-42dB:d=0.8`: 1.163 chỗ, tổng 46,6 phút; chỗ > 1,5 giây rút còn 0,5 giây thì bỏ được ~31 phút |
| Đọc lời để chọn đoạn | 146 dòng lời theo phút ≈ 104 KB; AI đọc hết để chọn |
| `tim-doan-hay.py --video` | 20 giây: 30 câu đắt · 14 feedback khách · 12 đoạn 3–6 phút (trùng 6/13 đoạn chọn tay) · 14 đoạn bỏ |
| Thân video | bỏ 8 đoạn lớn (30,3 phút) + 781 khoảng lặng (25,5 phút) → 93:31; 18 nhóm × 4 luồng ≈ 5 phút; hình = tiếng = tính toán từng nhóm |
| Đoạn mở 61 giây | 9 câu (13 mảnh) · 3 clip Grok (Codex vẽ khung đầu ~1 phút/ảnh, Grok ~1 phút/clip, 0 lỗi) · 16 cảnh · render HyperFrames 1 phút 03 giây · −16,0 LUFS |
| Bản giao dài | hook + thân + đoạn kết, mã hoá lại veryfast crf 20: 7 phút 21 giây (12,9×) → 1:34:35, 717 MB, −15,9 LUFS, đỉnh −1,2 dBFS |
| 13 video ngắn | ~26 giây mỗi video (3 luồng) · 3:10–6:08 · tổng 568 MB · 6/13 phải sửa ranh giới sau khi nghe kiểm |
| Đăng Facebook | 13 bài tải lên Rocket 1 phút 48 giây (~570 MB); kiểm 13/13 `issues: []`; hẹn 13/13, caption và title lưu đúng |
| Thời gian | Hoàng gửi 13:52 → bản dài trên Drive 15:25 → 13 video ngắn 22:0x → hẹn đăng 22:4x (có thời gian chờ Hoàng) |

## Lỗi đã gặp và cách tránh

| Lỗi | Cách đúng |
|---|---|
| ffmpeg `select` với 781 `between()` → "Cannot allocate memory" (bộ đọc biểu thức chịu ~50–100 vế) | Chia nhóm ≤ 45 đoạn, mỗi nhóm một lệnh `-ss`, rồi concat (`dung-than.py`, `dung-clip.py`) |
| Chọn theo `t` lệch 21 khung/nhóm: sai số số thực ở mốc đầu đoạn | Chọn theo **số thứ tự khung `n`**; tiếng `asetnsamples=1600` (= 1 khung ở 48 kHz/30 fps) dùng cùng dãy số → khớp tuyệt đối |
| `aselect` theo khung tiếng 1024 mẫu lệch ~21 ms mỗi mốc → trôi tiếng sau ~800 mốc | Gom khối 1600 mẫu như trên |
| `-filter_complex_script` đã bỏ ở ffmpeg 9 | Dùng `-/filter_complex <tệp>` |
| xfade báo lệch timebase (1/1000000 và 1/30) sau `concat` | `fps=30,settb=1/30` cho cả hai nhánh trước `xfade` |
| Mốc chữ whisper (`-ml 1 -sow`) trễ 1–1,5 giây; câu mở cắt hụt chữ đầu | Tìm chỗ ngắt hơi bằng `ngat-hoi.py ds`, nghe lại bằng `ngat-hoi.py nghe`; không cắt theo mốc chữ. `-dtw large.v3.turbo` trả `t_dtw = -1` |
| Whisper cửa sổ ngắn (< 12 giây) ảo giác "Hãy subscribe cho kênh…" trên tiếng rõ | Nghe lại cửa sổ dài hơn và đo `volumedetect` trước khi kết luận im lặng |
| Câu mở trùng ngay câu đầu nội dung (video 05) | Nội dung bắt đầu **sau** câu mở (`"=giây"`), `kiem-clip.py` bắt được |
| Kết lửng: "rồi bây giờ đặt ra một câu hỏi rằng", "thì tí em sẽ" | Đặt mốc `"=giây"` ở chỗ ngắt hơi trước câu dẫn sang phần mới |
| Mốc bám khoảng lặng ≥ 0,8 giây nhảy qua mất chỗ ngắt mong muốn (0,69 giây) | Mốc đã nghe kiểm ghi dạng chuỗi `"=3906.82"` để giữ nguyên |
| Nhận người nói bằng mặt ô webcam: ánh sáng tối dần → tính nhầm "người khác" suốt 56 phút | Dùng dải tên (`o_ten`); và vì Zoom nhảy ô theo mic thành viên, chỉ dùng làm gợi ý feedback, không dùng để bỏ đoạn |
| Ranh giới chủ đề tính từ khoảng hở giữa các đoạn whisper → luôn bằng 0 (whisper nối liền), ra 1 đoạn 3–6 phút | Lấy khoảng lặng thật từ `silence.txt` (±2 giây quanh đầu đoạn) |
| Nhạc lót quá nhỏ (thấp hơn giọng 25 dB) do nén `ratio 6, threshold 0.02` | `ratio 3, threshold 0.05`, hệ số 0,17 (lót), 0,8 (nhấn câu mở) — `nhac-nen.md` |
| Grok báo 402 hết số dư (31/10); 12/11 chạy lại được | Thử 1 clip trước; lỗi 402 thì dùng đồ hoạ code thay, báo Hoàng |
| Clip Grok lồng trong `div` có `data-start` → lint lỗi | `<video>` ngang hàng, cảnh có Grok nền trong suốt |
| Khoá Rocket bị thu hồi (401), Composio cũng 401; workspace mới đổi mã fanpage | Kiểm `rocket-mcp.py list` + `list_social_accounts` trước khi hẹn; thay khoá ở **cả hai** tệp cấu hình |
| Link CTA (`tranvanhoang.com/app-vibe`) trả 404 | `curl -sL` kiểm trước; chưa chạy thì luật bình luận chỉ dẫn vào nhóm Zalo |
| Luật bình luận chữ khoá mới (`published`) trùng luật cũ (`postIds`) trên một bài → 2 câu trả lời | `test_comment_automation` trên các bài cũ có cùng chữ khoá; báo Hoàng a / b / c |
| Phiên khác đã hẹn sẵn mỗi ngày 1 bài; một khung giờ chỉ cách 25 phút | `lap-lich-fb.py` hỏi bài đã hẹn và né ±75 phút |
| Thành viên xuất hiện (mặt, màn hình, tên) | Ghi `thanh_vien` cho từng video; nhắc Hoàng hỏi họ trước khi đăng công khai |

## Nhật ký

- **v1.0 · 13/11/2026**: tạo skill theo lệnh Hoàng: *"đóng thành skill đi, và cần có logic cho các cảnh hay hay, ví du đoạn nói hay hay, feedback học viên … tự đề xuất. tự thêm nhạc nền khi cần"*, sau lần chạy thật 12/11.
  - Lệnh dọc đường 12/11:
    - *"học theo video này 60s giây đầu rất hấp dẫn, chèn nhạc nền hấp dẫn như vậy, có thể dùng grok tạo video trám nếu cần, dùng opus 5.5 motion … tự cắt cảnh hoặc đoạn hấp dẫn đưa lên 60s đầu … tự cắt đoạn ko cần thiết đi"*
    - *"cắt thành các video ngắn 2 phút đc ko? đề xuất cho tôi"* → *"tìm và cắt các đoạn từ 3–6 phút vậy các đoạn hay thôi, để đăng video lên youtube"*
    - *"lên lịch đăng mỗi ngày 2 video đó lên fb tony hoang đi, random giờ 1 sáng 1 chiều nhưng giờ vàng"*
    - CTA *"comments 'app' mình gửi bạn playbook lập trình mobile nhé tranvanhoang.com/app-vibe, vào zalo để nhận"*
    - *"làm trả lời tự động đi"*
  - Script dùng chung kiểm lại trên chính buổi 12/11: `cat-than.py` ra `giu.json` giống hệt (781 đoạn), `the-chuong.py` giống hệt 22 chương; `dung-clip.py` mới dựng lại video 02 (nhạc `mo`) và 12 (nhạc `nen`), đo mức nhạc bằng phép trừ tiếng.
- **v1.0-freedom · 17/11/2026**: cài lên Mac mini Freedom (`~/.claude/skills/mkt-cat-buoi-hoc`). Sửa 2 chỗ trong `chuan-bi.sh`: (1) máy này không có `reel-motion-video` nên `tai-san.sh` lấy từ `mkt-reel-nhan-vat`; (2) video không có khoảng lặng nào thì `grep` trả 1 làm dừng script → thêm `|| true`. Chạy thử chuẩn bị + `tim-doan-hay.py` trên video 2,2 phút: 27 giây, ra 3 câu đắt. Máy này chưa có: Rocket (đăng FB đi qua FB Content Studio của Freedom OS), Grok CLI, `mkt-video-dai-ngang`, outro của Tony Triệu.
