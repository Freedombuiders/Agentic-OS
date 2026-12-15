# Mẫu bản giao việc — giao một phiên Claude Code CLI mới làm lại video

Chép mẫu này vào `$NHAP/giao-viec-<tên>.md`, thay mọi chỗ `<…>`, bỏ dòng không dùng. Bản đã chạy thật: video *Cả một công ty AI trong 1 repo GitHub* (29/10/2026, CTA “agents”).

---

Việc giao trọn cho phiên này: làm lại một Reel bằng skill /reel-motion-video. Đầu phiên đọc Me.md và LUAT-10XOS.md như mọi phiên.

## Lệnh nguyên văn của Hoàng (<ngày>, <giờ>)
“<chép đúng từng chữ, kể cả lỗi gõ>”

## Đầu vào (phiên giao việc đã làm)
- Video mẫu đã tải: <~/Downloads/<mã>-<tên>.mp4> (<độ phân giải> <mã hoá>, <thời lượng> s; tải bằng skill mkt-tai-video). Gốc: <link> — trang "<tên trang>". Video của người khác: chỉ học khung (luật 1 của skill reel-motion-video), không chép câu, không chép hình.
- Caption gốc: "<caption>". Mọi con số, tên repo, lệnh cài, giấy phép → kiểm tại nguồn (gh api, trang chính chủ), không tin số trong video.
- Video gần nhất cùng kiểu (chép làm nền nếu hợp): <~/Developer/hyperframes-projects/<tên>/ — đọc BRIEF.md>, hoặc dùng khung trong references/ của skill reel-motion-video.

## Yêu cầu
1. Theo đủ quy trình skill reel-motion-video, đọc brandkit trước (bước 0) và references/kinh-nghiem.md: kịch bản không sát lời gốc (đặt từng câu cạnh lời gốc, đổi góc kể); trước khi giao ghép cặp khung gốc · mới và tự chấm; con số chính có mặt từ giây 0; chữ ≥ 24 px; trong script không viết chữ `url(` nguyên vẹn; sau render `grep PAGEERROR`.
2. <Nếu Hoàng dặn chụp trang web:> Vào các trang video nhắc tới, chụp ảnh thật đưa vào video; ghi nguồn + ngày chụp vào BRIEF.md.
3. <Nếu cần logo:> Dùng thư viện logo của skill reel-motion-video (`assets/logos/`); thiếu thì tải bản chính chủ, ghi vào README.md của thư viện.
4. CTA: khán giả bình luận chữ "<từ khoá>" → Hoàng gửi <thứ gửi>. Từ tiếng Anh trong lời đọc viết theo âm tiếng Việt; thử 2–3 cách viết trong MỘT lượt ngắn, whisper nghe lại, chọn cách rõ nhất; trên hình hiện "<từ khoá>" thật to.
5. Hoàng đã nói làm luôn → theo luật 2 của skill chọn phương án a, ghi rõ đã chọn gì; báo tiến độ 1 dòng mỗi bước lớn; hỏi gì cũng kèm a / b / c.
6. Render bản nhẹ (`--crf 21`) thẳng vào Google Drive `Hoang Video/<YYYY-MM-DD>/<chủ đề tiếng Việt>/<chủ đề tiếng Việt>.mp4` (mỗi ngày một thư mục, mỗi video một thư mục con; bản cũ đổi thành `<chủ đề> (v1).mp4`), ghép đoạn kết 3 giây. Ghi `nguon/hook.md` (công thức hook đã dùng) rồi chạy `scripts/dong-goi-drive.py` của reel-motion-video để thư mục video có `Kịch bản.md`, `storyboard/` (nếu có), `source/` (đủ để render lại, làm bản tiếng Anh). Không video nào nằm lại trên máy; bản thử vào Thùng rác. Độ to ≈ −16 LUFS. Xong thì `open` cho Hoàng xem.
7. KHÔNG đăng gì. Khi xong đưa Hoàng: caption nháp + nội dung tự trả lời bình luận "<từ khoá>" (lời công khai + tin nhắn riêng) để duyệt.
8. Không gọi API trả phí (Gemini…). LucyLab được dùng. Khoá chỉ đọc từ .env.
9. Cuối việc: ghi lỗi / cách làm mới vào references/kinh-nghiem.md (mục Nhật ký) và một mục U mới trong README-10XOS.md.
