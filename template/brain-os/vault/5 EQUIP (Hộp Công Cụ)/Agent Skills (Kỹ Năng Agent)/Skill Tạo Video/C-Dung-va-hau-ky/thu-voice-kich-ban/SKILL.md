---
name: thu-voice-kich-ban
description: Use when writing or producing a voice-over from a script (thu voice kịch bản, giọng clone KOL như anh Thắng, VieNeu/MiniMax) for a video.
source: person-rule
---

# Thu voice từ kịch bản

Nguồn: anh Tony chốt trong chat "bé nod edit", 10/12/2026, sau bản giọng Thắng VieNeu cho clip Nod ("cũng được á, nhưng có vài chỗ vẫn bị lơ lớ").

## Rules
- Thắng AI, từ 15/12/2026: "clone giọng adam từ file tôi gửi đi, học cách nhấn nhá, biểu cảm". Bản clone VieNeu dùng mẫu `ref_audio` = /Users/TEN-MAY-CUA-BAN/Github/freedom_os/videos/reel/thangaimaker/2026-12-14/THUMUCAI-thu-muc-agent/v4-giong-adam/clone-adam/adam-mau-clone.wav (`denoise=False`), thu 4 lần mỗi câu rồi chọn bản đọc đúng và nhấn nhá nhất. Đang chờ anh nghe duyệt.
1. Khi thu voice từ kịch bản, thu từng câu một.
2. Nghe lại từng câu, câu nào không bị lỗi (phát âm sai, lơ lớ, nuốt chữ) mới giữ; câu lỗi thì thu lại.
3. Chỉ khi mọi câu đã sạch mới ghép lại thành 1 voice hoàn chỉnh.
4. Sau khi ghép xong mới gửi lại cho anh Tony.
5. Trước khi gửi file hoàn chỉnh phải bảo đảm chất lượng âm thanh ổn định và không bị phát âm sai.
6. Cần thêm file âm thanh mẫu của KOL (ví dụ anh Thắng) thì cứ nói với anh Tony.
7. Clip dạng như clip Nod (Thắng AI, khuôn Sellbird: panel hình trên, mascot Nhịp + phụ đề dưới) từ nay dùng voice anh Thắng clone (VieNeu, mẫu mau-thang-25s.wav), không dùng giọng khác (anh Tony chốt 10/12/2026). Thứ tự sửa clip: thay voice trước, rồi chèn nhạc nền + sound effect, giữ logo.
8. Cách đọc anh Tony đã chốt (14/12/2026), chỉ viết lại ở chữ đưa vào máy đọc, chữ trên hình và phụ đề giữ đúng chính tả:
   - "prompt" đọc là "phom".
   - "Claude" đọc là "cờ lót".
   - "AI Agent" đọc là "ây ai ây truần".
   - "web" đọc là "quép".
   - "Anthropic" đọc là "an rô pic".
   - "Muse" đọc là "miu".

9. Anh Tony muốn đổi voice sang giọng tên "Adam" (15/12/2026): lục trong kho voice của VieNeu xem có giọng này không, hoặc giọng tương tự, rồi gửi anh xem. Kho VieNeu có preset "Adam bựa" và "Adam". Anh chọn mẫu nào thì giọng đó thay cho luật 7; chưa chọn thì chưa đổi.

10. Anh Tony chọn giọng 1 "Adam bựa" (15/12/2026) và muốn đọc nhấn nhá hơn, có cảm xúc hơn, không được ngang.

## Cách làm đã dùng (tham khảo)
- Thư mục mẫu: videos/reel/thangaimaker/2026-12-10/giong-thang-vieneu/ (scripts/gen.py, stt.py, score.py, ghep.py, final/qc.md).
- Mỗi câu đọc 6–10 lần; cho Whisper large-v3-turbo và large-v3 nghe lại, cả nghe riêng câu và nghe nối với câu trước; chọn bản đúng từng từ, cao độ gần giọng mẫu.
- Từ hay sai: tên tiếng Anh đứng đầu câu trước phụ âm (Nod → viết "Nót", tránh đặt trước "tự"/"dừng"), "két" → "két sắt", "Thắng AI" → "Thắng, AI".
- Ghép: nghỉ 0,25 giây giữa câu, 0,5 giây giữa đoạn; loudnorm −16 LUFS, đỉnh −1,5 dBFS.
- Máy nghe đúng chưa đủ: chỗ lơ lớ vẫn có thể còn, ghi rõ trong qc.md những câu còn nghi ngờ.
