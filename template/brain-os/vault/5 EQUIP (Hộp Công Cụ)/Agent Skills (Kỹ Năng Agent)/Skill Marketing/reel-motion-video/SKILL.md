---
name: reel-motion-video
description: "Làm video Reel 9:16 motion graphic (danh sách N mục, mẹo dùng công cụ, giải thích, sơ đồ cây / bản đồ hệ sinh thái vẽ tay, tin tức có số liệu — model AI mới ra, bảng điểm, so giá; review 1 repo GitHub / một công cụ có ảnh chụp trang thật) có giọng đọc LucyLab của Hoàng, dựng bằng HyperFrames — từ video mẫu → lời thoại tự viết → giọng + phụ đề → bộ sinh code → kiểm khung hình → mỗi video một thư mục Google Drive \"Hoang Video/<ngày>/<chủ đề>/\" (MP4 + Kịch bản.md ghi công thức hook + storyboard nếu có + source đủ để render lại, làm bản tiếng Anh) → (tuỳ) infographic cùng nội dung qua Codex → đăng fanpage (rocketconnector) / YouTube (Composio) khi Hoàng bảo. Dùng khi Hoàng gửi video mẫu và nói \"làm video giống vậy\", \"tạo video motion graphic\", \"làm Reel giải thích …\", \"làm video N lệnh / N mẹo\", \"tạo giọng đọc / voice LucyLab\", \"đọc lời thoại này bằng giọng của tôi\", hoặc muốn làm video mới theo cách đã làm video \"10 lệnh Claude Code\" hay \"Cây hệ sinh thái Claude\" (sơ…"
---

Làm video Reel 9:16 motion graphic (danh sách N mục, mẹo dùng công cụ, giải thích, sơ đồ cây / bản đồ hệ sinh thái vẽ tay, tin tức có số liệu — model AI mới ra, bảng điểm, so giá; review 1 repo GitHub / một công cụ có ảnh chụp trang thật) có giọng đọc LucyLab của Hoàng, dựng bằng HyperFrames — từ video mẫu → lời thoại tự viết → giọng + phụ đề → bộ sinh code → kiểm khung hình → mỗi video một thư mục Google Drive "Hoang Video/<ngày>/<chủ đề>/" (MP4 + Kịch bản.md ghi công thức hook + storyboard nếu có + source đủ để render lại, làm bản tiếng Anh) → (tuỳ) infographic cùng nội dung qua Codex → đăng fanpage (rocketconnector) / YouTube (Composio) khi Hoàng bảo. Dùng khi Hoàng gửi video mẫu và nói "làm video giống vậy", "tạo video motion graphic", "làm Reel giải thích …", "làm video N lệnh / N mẹo", "tạo giọng đọc / voice LucyLab", "đọc lời thoại này bằng giọng của tôi", hoặc muốn làm video mới theo cách đã làm video "10 lệnh Claude Code" hay "Cây hệ sinh thái Claude" (sơ đồ cây, "tất tần tật về …"), hoặc làm bản tiếng Anh của một video đã làm ("làm video này bằng tiếng Anh", "bản EN" — mở source/ trên Drive). Không dùng cho video drama BIM Speed (skill bimspeed-drama-video).

# Reel motion graphic có giọng LucyLab

Đã chạy thật nhiều lần, mỗi dạng để lại một khung chép được (mọi video kết bằng đoạn kết 3 giây — luật 10):

| Dạng video mẫu | Video đã làm | Khung | Hướng dẫn |
|---|---|---|---|
| Danh sách N mục (thẻ chương, terminal) | **"10 lệnh Claude Code nên biết"** — 117 giây, `~/Developer/hyperframes-projects/claude-10-lenh/`, https://www.facebook.com/reel/1796070528312778/ | `references/mau-build/` | [khung-build.md](references/khung-build.md) |
| Sơ đồ cây / bản đồ (vẽ tay, máy quay bay theo nhánh) | **"Cây hệ sinh thái Claude"** — 137,5 giây, `~/Developer/hyperframes-projects/claude-cay-he-sinh-thai/`, video ở Drive `Hoang Video/2026-10-28/Cây hệ sinh thái Claude/`, https://www.facebook.com/reel/1456910533041036/ | `references/mau-build-cay/` | [khung-build-cay.md](references/khung-build-cay.md) |
| Tin tức / so sánh có số liệu (ảnh nguồn, biểu đồ, bảng giá, N mục có thẻ chương) | **"Gemini 4 Carbon"** — 128,6 giây, `~/Developer/hyperframes-projects/gemini-4-carbon/`, video ở Drive `Hoang Video/2026-10-29/Gemini 4 Carbon/`, https://www.facebook.com/reel/1120039004212938/ | `references/mau-build-tin/` | [khung-build-tin.md](references/khung-build-tin.md) |
| Review 1 repo GitHub / một công cụ (ảnh chụp trang thật có khoanh dòng, số đếm trong kho, 3D Three.js xếp thành biểu đồ, logo công cụ) | **"283 agent — tuyển cả công ty AI"** — 85,6 giây, `~/Developer/hyperframes-projects/cong-ty-ai-283-agent/`, video ở Drive `Hoang Video/2026-10-29/Tuyển 283 nhân viên AI/`, https://www.facebook.com/reel/1815277102929185/ | `references/mau-build-repo/` | [khung-build-repo.md](references/khung-build-repo.md) |
| Danh sách có **nhân vật hoạt hình Tony Hoang dẫn** (nhép môi, cảm xúc vui / buồn) | **"9 repo GitHub thay phần mềm trả phí"** — 55,2 giây, Drive `Hoang Video/2026-10-29/9 repo GitHub thay phần mềm trả phí/` | — | **skill riêng `mkt-reel-nhan-vat`** (Hoàng tách 29/10/2026) |
| **Lồng tiếng một video có sẵn** — giữ hình mẫu, đổi logo kênh gốc thành Tony Hoang, giọng + phụ đề Việt | **"Elon Musk mở công ty vì không xin được việc"** — 25,6 giây, https://www.facebook.com/reel/2054444601928867/ | — | **skill riêng `mkt-long-tieng`** (tạo 31/10/2026) |
| **Mind map vẽ tay theo nhịp đọc** (bút vẽ từng nét + chữ theo lời, ảnh Codex vẽ dần, nhân vật nhỏ góc phải) | **"Toàn bộ Grok Bot — vẽ tay"** — 97,2 giây, Drive `Hoang Video/2026-11-03/Toàn bộ Grok Bot — vẽ tay/` | — | **skill riêng `mkt-mindmap-ve-tay`** (Hoàng tách 03/11/2026) |
 Số đo, lỗi đã gặp và kinh nghiệm dùng Opus 5.5: [references/kinh-nghiem.md](references/kinh-nghiem.md) — **đọc trước mỗi lần làm**.

Đầu ra:
1. Lời thoại tự viết → `voice.wav` + `voice.srt` (giọng LucyLab của Hoàng).
2. Project HyperFrames ở `~/Developer/hyperframes-projects/<tên>/` (ngoài vault) → **mặc định render một bản nhẹ** `<chủ đề>.mp4` (CRF 21, ≈ 27 MB / 2 phút) thẳng vào thư mục Drive của video `$T` (kèm `Kịch bản.md`, `storyboard/`, `source/` — luật 3) — bản này dùng xem, đăng Facebook và YouTube. Bản chất lượng cao `<chủ đề> (gốc).mp4` **chỉ làm khi Hoàng yêu cầu**.
3. (khi Hoàng muốn) infographic cùng nội dung — skill `rocket-infographic`.
4. (khi Hoàng bảo đăng) bài trên fanpage.

## Luật — không được phá

1. **Video mẫu chỉ để học khung** (nhịp, số mục, bố cục, kiểu chuyển cảnh). Lời thoại tự viết, hình tự dựng — không chép câu, không chép hình. Mọi điều video nói phải kiểm là đúng trước khi viết (vd lệnh có thật trong bản Claude Code đang cài). Không bịa số; số minh hoạ trên màn hình thì nói rõ với Hoàng là minh hoạ. Hình của mẫu không đẹp → chỉ lấy nội dung kịch bản, bố cục cảnh tự thiết kế theo brand (Hoàng dặn 29/10/2026: “xem kịch bản nó thôi, chứ khung hình của video mẫu xấu quá”). **Muốn dùng hình của mẫu** (Hoàng: “cắt vài đoạn có jarvis visual ở video mẫu vào cho hấp dẫn”, 30/10/2026): hỏi a / b / c trước — ưu tiên hình chính thức trong repo (vd clip demo trong `assets/`, theo giấy phép của repo); cắt hình mẫu chỉ khi Hoàng duyệt cho riêng video đó, bỏ tiêu đề / phụ đề của họ, ghi "Hình: <tác giả> · <nền tảng>" trên hình và ghi ngoại lệ vào `nguon/hook.md`.
2. **Trước khi dựng, báo Hoàng 3 dòng:** giữ gì của mẫu · đổi gì · phong cách — kèm a / b / c, **mọi lựa chọn đều nằm trong brand Tony Hoang** (luật 11; vd a. brand tối navy + tím · b. brand sáng trắng + navy · c. brand tối + 3D), không chép tông màu của video mẫu. Hoàng đã nói "làm luôn" thì chọn a và ghi rõ đã chọn gì. Lần đầu hỏi sau khi đã dựng xong → Hoàng hỏi lại "làm video giống hệt mẫu à?".
3. **MP4 không vào vault** (GitHub chặn file > 100 MB). Project ở `~/Developer/hyperframes-projects/`. **Mỗi video một thư mục trên Google Drive: `My Drive/Hoang Video/<YYYY-MM-DD>/<chủ đề>/`** — mỗi ngày một thư mục, trong đó mỗi video một thư mục đặt theo tên chủ đề (tiếng Việt có dấu, vd `Hoang Video/2026-10-29/Gemini 4 Carbon/`), không để ở Desktop. Hoàng dặn 29/10/2026: “luu vao folder Hoang Video chia theo ngay , va chu de la dc”; 30/10/2026: “mỗi video 1 folder, cần kèm thêm script là gì , và đã áp dụng công thucw hook nào, nữa hoặc storyboard nếu có … nếu có source này nxuwa càng tốt, nhưng ko puhs node modules lên , casc file nặng ý”. Trong thư mục video có:
   - **Mọi bản MP4**, phân biệt bằng hậu tố trong ngoặc: `<chủ đề>.mp4` = bản giao mới nhất · `<chủ đề> (gốc).mp4` = bản chất lượng cao · `<chủ đề> (25MB).mp4` = bản nén · `<chủ đề> (v1).mp4`, `(v2)`… = bản cũ — kể cả khi chỉ đăng hay làm lại (Hoàng nhắc 29/10/2026: “nhớ lưu video vào folder ở google drive , ghi luôn ở skill ấy”). Làm lại bản mới → bản cũ đổi tên `(v1)`, `(v2)`…, không ghi đè. Làm lại vào ngày khác → vẫn để trong thư mục video cũ, không tách hai nơi.
   - **`Kịch bản.md`** — mục 1 là **công thức hook đã dùng** (lấy từ `$P/nguon/hook.md`, bước 5), rồi kịch bản (chữ hiện trên phụ đề), caption, storyboard, source.
   - **`storyboard/`** khi project có `nguon/storyboard.html` (ảnh khung nén JPEG).
   - **`source/`** = project đủ để render lại và **làm bản tiếng Anh** (Hoàng 30/10/2026: “mục tiêu lưu source là để lần sau có thể sửa lại để làm video tiếng anh”): code, chữ, mọi tệp bản dựng gọi tới — ảnh, ảnh gốc trong `nguon/*.json`, clip, nhạc, tiếng hiệu ứng, giọng (`.wav` > 2 MB nén thành `<tên>.wav.m4a`, ảnh gốc PNG > 1 MB thành JPEG 92). Không chép: `node_modules`, `renders/`, ảnh nháp không ai gọi, thư mục trình duyệt (có cookie, mật khẩu), khoá, tệp lẻ > 5 MB. Mở lại ra máy: `dong-goi-drive.py mo`. Cách làm bản tiếng Anh: [references/lam-ban-tieng-anh.md](references/lam-ban-tieng-anh.md) — bản tiếng Anh lưu `<chủ đề> (EN).mp4` cùng thư mục.
   - Ba mục sau do `scripts/dong-goi-drive.py` làm (bước 7), chạy lại mỗi lần có bản mới.

   Bản render chuyển hẳn sang đó (`mv`), không giữ hai nơi. Báo Hoàng xong thì kèm danh sách tệp trong thư mục video. **Chỉ lưu ở Drive** — không để video nào trên máy (`renders/` của project, scratchpad, Desktop): bản thử render không phải một bản giao thì bỏ vào Thùng rác `~/.Trash` (khôi phục được); bản nặng (`(gốc)`, `(v1)`) cũng để nguyên trong thư mục video — Hoàng chốt 29/10/2026: “chỉ lưu ở drive thôi”. Video mẫu Hoàng tải về (`~/Downloads`) là của Hoàng, không đụng.
4. **Khoá chỉ đọc từ `.env` của vault** (`LUCYLAB_API_KEY`, `LUCYLAB_VOICE_ID`) — không in ra, không chép sang file khác.
5. **Không đăng gì khi Hoàng chưa bảo đăng.** Caption đưa Hoàng xem trước khi đăng.
6. Báo số đo thật (thời lượng, độ to). Phần chưa nghe bằng tai → nói rõ "mới đo bằng máy".
7. Xuất video hay tạo ảnh xong → `open` cho Hoàng xem. Hỏi Hoàng luôn kèm a / b / c.
8. Mỗi bước lớn xong → nhắn Hoàng 1 dòng tiến độ (lần đầu mất ≈ 42 phút làm thật; Hoàng đã hỏi "chạy lâu vậy à?" ở phút thứ 32). Báo thời gian thì tính thời gian làm thật, tách riêng thời gian chờ Hoàng.
9. **Không dùng API key trả phí ngoài LucyLab và ElevenLabs** (ElevenLabs: Hoàng gửi khoá + giọng ngày 29/10/2026 “để tạo giọng” — `ELEVENLABS_*` trong `.env`; gói Free chưa dùng được giọng thư viện, xem `kinh-nghiem.md`) — không dùng khoá khác (vd Gemini) để kiểm, nghe lại hay chép lời — Hoàng cấm 28/10/2026 vì tốn tiền. Nghe lại bằng whisper trên máy; chỗ còn nghi thì nhờ Hoàng nghe bằng tai.
10. **Mọi video kết bằng đoạn kết 3 giây** — theo *Tony Hoang Brand Design System v1.0* (navy `#131628` · tím `#6F00FF` · trắng · Be Vietnam Pro): avatar fanpage + "Tony Hoang · Kiến Trúc Sư Hệ Thống Tăng Trưởng · 10X Growth System" (Hoàng chốt 29/10/2026) + nút tím "+ Theo dõi" được bấm → "✓ Đã theo dõi" + "Để nhận tin tức **AI mới nhất**" (ô tím) + "Intelligent Systems. Human Freedom." + giọng "Theo dõi Tony Hoàng để nhận tin AI mới nhất nhé!". Không dựng lại: ghép tệp có sẵn `Hoang Video/00 Dùng chung/TH_Reel_Outro-Theo-Doi_9x16_v04_20261029.mp4` bằng `scripts/ghep-outro.sh` (bước 7). Hoàng dặn 29/10/2026: “luôn nhớ có avatar Tony Hoang ở cuối video và hiệu ứng kêu gọi đăng ký follow để nhận tin tức AI mới nhất. 3s . lưu nó lại lần sau chỉ việc ghép”. Sửa đoạn kết: project `~/Developer/hyperframes-projects/outro-tony-hoang/` → render → hạ / nâng về −16 LUFS → thay tệp trong Drive.
11. **Mọi video mang dấu nhấn Tony Hoang** — đọc brandkit trước khi viết lời và dựng (bước 0). 7 dấu nhấn trong [references/brand-video.md](references/brand-video.md): nhãn `TONY HOANG / AI & GROWTH` suốt video · navy `#131628` + trắng + tím `#6F00FF` (không xanh chanh / cam / vàng) · chỉ Be Vietnam Pro · từ khoá trong ô tím · phụ đề hộp navy · chuyển động tiết chế, không phát sáng · đoạn kết 3 giây. Hoàng dặn 29/10/2026: “skill tạo video để nó đọc brandkit của tôi cho lần sau trước khi tạo video , để mỗi video tạo ra để có dấu nhấn của tôi khán giả nhận ra”.
12. **Quà tặng trong video → trang `tranvanhoang.com/tai-lieu`** (Hoàng dặn 04/11/2026: “tổng hợp toàn bộ các quà tặng , repos lại ở trang tranvanhoang.com/tai-lieu , lần sau có gì cũng bổ xung vào để đỡ phải gửi nhiều”). Video có chữ khoá bình luận hứa gửi gì (repo, skill, câu lệnh mẫu, sơ đồ, app) → viết xong mục *Tin nhắn riêng* trong `Kịch bản.md` thì thêm một mục lên **đầu** mảng `taiLieu` trong `~/Developer/GitHub/tranvanhoang.com/lib/data/tai-lieu.ts` (chép một mục có sẵn; `slug` thành neo `tranvanhoang.com/tai-lieu#<slug>`; repo GitHub kiểm bằng `gh api repos/<chủ>/<repo>`; quà chưa có nội dung thật thì chưa thêm, báo Hoàng) → `npm run lint && npm run build`. Trang lên mạng khi push nhánh `main` (Vercel tự deploy) — push chỉ khi Hoàng bảo (luật 5). Áp cho mọi skill làm video dùng luật chung này (`mkt-reel-nhan-vat`, `mkt-video-dai-ngang`, `mkt-mindmap-ve-tay`…).

## Quy trình

Đặt `K=~/Developer/GitHub/tony-brain/.claude/skills/reel-motion-video` · `P=~/Developer/hyperframes-projects/<tên>` · `NHAP=<scratchpad>/<tên>` · `V="$HOME/Library/CloudStorage/GoogleDrive-kientruc.ocean@gmail.com/My Drive/Hoang Video/<YYYY-MM-DD>"` (mỗi ngày một thư mục, ngày = ngày xuất bản đầu của video; ứng dụng Google Drive trên máy tự đồng bộ lên mạng) · `C="<chủ đề tiếng Việt>"` · `T="$V/$C"` (thư mục của video; tên tệp giao: `"$T/$C.mp4"`, luật 3).

0. **Đọc brandkit** (luật 11) — brand sống trong vault, thư mục `90 CONTENT/Thương Hiệu Cá Nhân/Brand Tony Hoang/` (cửa vào `00 Brand Tony Hoang.md`, Hoàng dặn 29/10/2026: “brandkit hay brand guideline giọng văn nên lưu ở obsian vault ấy”): `Brand Guideline — Tony Hoang v1.0.md` mục 1, 3, 4, 10, 15 + `Giọng Văn — Tony Hoang.md` (trước khi viết lời thoại, caption) + `Brand Trong Video.md` (= [references/brand-video.md](references/brand-video.md), liên kết) + 3 ảnh mẫu trong `_ASSETS/Attachments/Brand/Tony Hoang/00-guidelines/anh-mau/`. Brandkit có bản mới (số version trong tệp đổi) → cập nhật `brand-video.md` và các khung trước khi dựng.
1. **Xem video mẫu** — Hoàng chỉ gửi link (Facebook Reel, YouTube, TikTok…) → tự tải về `~/Downloads` (≈ 3 giây) và lấy caption gốc:
   ```bash
   yt-dlp -S "vcodec:h264,res,acodec:m4a" -f "bv*+ba/b" --merge-output-format mp4 -o ~/Downloads/<tên>.mp4 "<link>"
   yt-dlp --skip-download --print "%(description)s" "<link>" > $NHAP/caption-goc.txt
   ```
   `-S vcodec:h264` chọn bản H.264 (QuickTime mở được) rồi ghép tiếng m4a; Reel Facebook ra bản `hd` 720p. Không tải được (bài riêng tư, cần đăng nhập) → nhờ Hoàng tải về máy. Video tải về là của Hoàng (luật 3) — để ở `~/Downloads`, không xoá. Gọn hơn: skill `mkt-tai-video` — `bash ~/Developer/GitHub/tony-brain/.claude/skills/mkt-tai-video/scripts/tai-video.sh "<link>" --ten <tên> --caption $NHAP/caption-goc.txt` (có `--1080`, không ghi đè).
   ```bash
   ffprobe -v error -show_entries format=duration:stream=width,height,r_frame_rate -of compact mau.mp4
   ffmpeg -v error -y -i mau.mp4 -ar 16000 -ac 1 audio.wav
   whisper-cli -m ~/.cache/whisper-cpp/ggml-large-v3-turbo-q5_0.bin -l vi -f audio.wav -osrt -of loi
   ffmpeg -v error -y -i mau.mp4 -vf "fps=1/2,scale=270:-1" khung/f_%03d.jpg
   ```
   Xem **hết** khung hình. Ghi: thời lượng, số mục, giây mỗi mục, bố cục, màu, kiểu chuyển cảnh, chữ trên hình. Kiểm nội dung là đúng (luật 1). Báo Hoàng theo luật 2.
2. **Viết lời thoại** `$NHAP/loi-thoai.txt` — **đọc trước 2 note framework Kallaway** `50 FRAMEWORKS/1 Candidate/Framework — Hook không thể lướt qua (hook 3 bước · vùng khoá 6 cách)/Framework — Hook không thể lướt qua (hook 3 bước · vùng khoá 6 cách).md` (phần mở: hook + vùng khoá) và `50 FRAMEWORKS/1 Candidate/Framework — Kể chuyện giữ người xem tới hết (6 kỹ thuật · 6 bậc dopamine · vòng 4 bước · 7 lỗi)/Framework — Kể chuyện giữ người xem tới hết (6 kỹ thuật · 6 bậc dopamine · vòng 4 bước · 7 lỗi).md` (thân bài, kết) (đường dẫn từ gốc vault `~/Developer/GitHub/tony-brain/`) (hook 3 bước, vùng khoá 6 cách, vòng nghiện 4 bước, 7 lỗi kể chuyện; viết xong chấm *Bảng kiểm* ở mục 5 của cả hai note) — rồi theo mục *Viết cho máy đọc* bên dưới. Mỗi mục mở bằng một đoạn riêng ("Số một: init." · dạng cây: "Nhánh một: Claude App.") để có mốc chuyển cảnh. Chi tiết nào cần hiện đúng lúc đọc thì cho thành câu riêng (vd mỗi model một câu).
   - **Một sợi chỉ lợi ích từ hook tới câu cuối** — câu nào cũng phục vụ lời hứa của hook; không rẽ sang cấu hình, tên dịch vụ, ảnh code, kể cả để sửa chỗ video mẫu nói quá (sự thật nói gọn trong một câu). Hoàng chê bản đứt mạch 30/10/2026: “nói về email, xong qua JavaScript thì chả có liên quan gì đến nhau”.
   - **Video về một công cụ / repo:** kể *N việc nó làm thay anh chị* với ví dụ hợp người Việt — ưu tiên việc Tony đang làm (second brain, nhật ký, chăm sóc khách Facebook…) — mỗi việc một **câu lệnh mẫu** hiện trên hình và gửi kèm khi khán giả bình luận chữ khoá. Câu lệnh lấy theo **code** của repo, không theo tài liệu (tài liệu OpenJarvis ghi sai cú pháp `scheduler create`). Tính năng repo không có (vd kênh Zalo) thì không nhắc. Không kể như chuyện riêng của Tony khi Tony chưa dùng thật. Mẫu: project `openjarvis-giu-bi-mat` (bản 3), bố cục ở `khung-build-repo.md`.
   - **Đưa Hoàng kịch bản kèm tự chấm ý nghĩa** (sợi chỉ có liền không, câu nào lạc đề) trước khi tạo giọng.
3. **Tạo giọng**
   ```bash
   python3 -I $K/scripts/lucylab-tts.py $NHAP/loi-thoai.txt --ra $NHAP/giong --speed 1.12 --kiem
   ```
   Ra `voice.wav`, `voice.srt` (một khối cho mỗi đoạn) và `kiem.txt` (whisper nghe lại). So `kiem.txt` với lời thoại; chữ nào máy đọc sai thì sửa cách viết và tạo lại. Đã có export id (lỡ ngắt giữa chừng) → `--export-id <id>` để tải về, không tạo lượt mới.
4. **Lấy mốc thời gian**
   ```bash
   python3 -I $K/scripts/moc.py $NHAP/giong/voice.srt --mau "^Số "      # dạng cây: --mau "^nhánh " --sau "^nhìn cả"
   ```
   In `T = [...]` (giây bắt đầu từng mục) và giây kết thúc lời. Mọi cảnh bám mốc này, không đoán.
5. **Dựng project**
   ```bash
   cd ~/Developer/hyperframes-projects && npx hyperframes init <tên> --example blank --resolution portrait --non-interactive
   ```
   - Giọng: chép `voice.wav` + `voice.srt` vào `$P/assets/audio/`.
   - Font + SFX + tiếng bút + hạt giấy: `$K/scripts/tai-san.sh $P` (chép từ project cũ hoặc tải google/fonts; không tốn API).
   - Nhạc: `npx hyperframes media-use resolve --type bgm --intent "<cảm giác, BPM, không lời>" --project .` (HeyGen, đã đăng nhập). Bài ngắn hơn video → `$K/scripts/tai-san.sh noi-nhac <vào.wav> $P/assets/audio/bgm.wav 5`.
   - **Bộ sinh code — chọn khung theo dạng video mẫu** (bảng đầu tệp): danh sách → chép `references/mau-build/` + sửa theo [khung-build.md](references/khung-build.md); sơ đồ cây → chép `references/mau-build-cay/` + viết lại nội dung theo [khung-build-cay.md](references/khung-build-cay.md); tin tức có số liệu → chép `references/mau-build-tin/` + viết lại cảnh theo [khung-build-tin.md](references/khung-build-tin.md) (mốc tự lấy từ SRT); review 1 repo / một công cụ → chép `references/mau-build-repo/` + chụp trang thật + viết lại cảnh theo [khung-build-repo.md](references/khung-build-repo.md). Không viết tay `index.html` hay `compositions/` — chúng do `node build/build.mjs` sinh ra.
   - Viết `$P/BRIEF.md`: nguồn, giọng, nhạc, cách sửa và build lại.
   - Chép `$NHAP/loi-thoai.txt` vào `$P/nguon/` và viết **`$P/nguon/hook.md`** (luật 3): công thức hook đã dùng · câu nào làm bước nào (bối cảnh + kéo lại gần · câu chặn lướt · bẻ lái ngược) · vùng khoá cách mấy hoặc lý do bỏ · link video mẫu. Mẫu: `~/Developer/hyperframes-projects/he-sinh-thai-openai/nguon/hook.md`.
6. **Kiểm**
   ```bash
   node build/build.mjs && npx hyperframes check --json
   npx hyperframes snapshot --at <các giây> --no-end -o $NHAP/snap
   ```
   `check` phải 0 lỗi; cân nhắc từng cảnh báo. Chụp ở **mọi mốc chuyển cảnh** (T−0.3, T+0.5) và giữa mỗi cảnh, **mở xem từng ảnh**, đối chiếu bảng *Lỗi hình đã gặp* trong `kinh-nghiem.md`. Sửa trong `build/` → build lại → chụp lại đúng chỗ vừa sửa.
7. **Xem trước, xuất** — **mặc định bản nhẹ** (Hoàng dặn 29/10/2026: “mặc định render bản nhẹ thôi, khi nào đc yêu cầu bản chất luwojng cao thì mới cần”)
   ```bash
   npx hyperframes preview                                   # Hoàng sửa tiếp được trong HyperFrames desktop app
   mkdir -p "$T"
   npx hyperframes render --crf 21 -o "$NHAP/<tên>-chinh.mp4" > $NHAP/render.log 2>&1   # 128,6 s → 26,5 MB, render 58,5 giây
   grep -c PAGEERROR $NHAP/render.log                          # phải 0
   $K/scripts/ghep-outro.sh "$NHAP/<tên>-chinh.mp4" "$T/$C.mp4"   # luật 10: + đoạn kết 3 giây, hoà 0,3 s, ≈ 10 giây
   mv "$NHAP/<tên>-chinh.mp4" ~/.Trash/                        # không để video trên máy (luật 3)
   ffmpeg -nostats -i "$T/$C.mp4" -af ebur128=peak=true -f null - 2>&1 | grep -E "I:|Peak:"
   ffmpeg -v error -y -i "$T/$C.mp4" -vf "select='not(mod(n\,150))',scale=180:-1,tile=8x3" -frames:v 1 -vsync 0 $NHAP/to-kiem.jpg
   python3 -I $K/scripts/dong-goi-drive.py $P "$T" --skill reel-motion-video   # luật 3: Kịch bản.md + storyboard/ + source/ (render lại được); mã 2 = thiếu nguon/hook.md
   ```
   Mục tiêu độ to ≈ −16 LUFS, đỉnh ≤ −1 dB. Lệch quá 0,5 LU → chỉ làm lại tiếng, giữ hình: `ffmpeg -i "$T/$C.mp4" -c:v copy -af "loudnorm=I=-16:TP=-1.5:LRA=11" -ar 48000 -c:a aac -b:a 192k -movflags +faststart <tạm>.mp4` rồi thay tệp. Xem tờ kiểm, mở `"$T/Kịch bản.md"` xem mục hook có đúng không, rồi `open "$T/$C.mp4"`. Làm lại bản mới → bản cũ đổi tên `"$T/$C (v1).mp4"` trước khi render, xong chạy lại `dong-goi-drive.py` (luật 3).

   **Chỉ khi Hoàng xin bản chất lượng cao:** `npx hyperframes render -q delivery -o "$T/$C (gốc).mp4"` (danh sách 117 s ≈ 2 phút 12 giây, 180 MB · cây 137,5 s ≈ 5 phút, 1 GB).
8. **Infographic cùng nội dung** (khi Hoàng muốn) — skill `rocket-infographic`, khổ dọc 4:5 để đăng mạng. Gọi Codex bằng `scripts/codex-anh.py` từ **thư mục trống**, không chạy trong vault (lý do ở `kinh-nghiem.md`).
9. **Đăng** (chỉ khi Hoàng bảo; caption đưa Hoàng duyệt trước) — MCP `rocketconnector` (cách chính từ 28/10/2026):
   ```bash
   # a. Rocket nhận video ≤ 200 MB (đổi từ 25 MB; 29/10/2026 đăng bản 36 MB được) → tải thẳng bản nhẹ, không nén riêng
   # b. tải lên kho Rocket → fileId (gọi thẳng server; hoặc tool prepare_media_upload → curl PUT → finalize_media_upload)
   python3 -I $K/scripts/rocket-mcp.py upload "$T/$C.mp4" video/mp4
   ```
   c. `schedule_post` với `confirm=false` (chỉ kiểm) → caption ở trường **`baseText`** (không phải `text`: server bỏ trường lạ không báo lỗi, chạy thử vẫn 0 lỗi, bài lên **không chú thích** — fanpage 01/11/2026; sau lượt `confirm=true` đọc lại `baseText` trong kết quả, trống thì `update_post` trước giờ đăng — bài đã lên thì Rocket không sửa được chữ) · `targets: [{socialAccountId, postType: "video"}]` (**không dùng `"reel"` cho Facebook** — Reels API từ chối cả video 25,6 giây (31/10/2026), lỗi `invalid` chỉ kèm link `rupload.facebook.com`; dạng `video` Facebook vẫn tự đưa vào Reels), `mediaFileIds: [fileId]`, `timezone: Asia/Ho_Chi_Minh`, `scheduledAt` = giờ hẹn → báo Hoàng → Hoàng chốt → gọi lại **cùng `requestKey`** với `confirm=true`. **Đăng ngay** (không chừa phút nào): xem `python3 -I $K/scripts/rocket-mcp.py schema schedule_post` — có trường `publishNow` → gửi `publishNow: true` và **bỏ `scheduledAt`** ở cả hai lượt (server lấy giờ của nó, bài đi liền); chưa có → `scheduledAt` = `date -Iseconds` lấy **ngay trước mỗi lượt gọi** (server nhận giờ trễ tới 60 giây, không cộng thêm phút; Rocket quét bài đến giờ mỗi phút). **Không** gửi `publishNow` khi schema chưa có: server bỏ trường lạ và bài thành nháp. Facebook xử lý video thêm ≈ 1 phút. d. `get_post` lấy `permalink` sau giờ đăng; chưa có thì nói "chưa xác nhận được".

   | Fanpage | socialAccountId (Rocket) | page_id (Facebook) |
   |---|---|---|
   | Tony Hoàng Learn AI Automation | `11754105478250496` | `704841222706761` |
   | BIM Speed | `11754105478299648` | `2399989596954716` |

   Phiên chưa thấy tool `prepare_media_upload` → dùng `rocket-mcp.py` (đọc khoá trong cấu hình Claude Code, không in ra). Dự phòng khi Rocket lỗi — Composio: `composio execute FACEBOOK_CREATE_VIDEO_POST -d @fb.json` (`page_id` · `video` đường dẫn tuyệt đối · `title` · `description` · `published: true`; `--dry-run` để xem trước; link `https://www.facebook.com/reel/<id video>/`).

   **Hẹn giờ + tự gửi link khi bình luận chữ khoá** (OpenJarvis 30/10/2026): caption đưa Hoàng duyệt bằng câu hỏi a / b / c **trước khi** hẹn; một lượt `schedule_post` cho fanpage (`video`) + YouTube (`reel` = Shorts; `textOverride` thay dòng "Bình luận …" bằng đường dẫn trực tiếp; `settings`: `title`, `privacyStatus`, `selfDeclaredMadeForKids`, `categoryId: "28"`). Rồi `create_comment_automation` với `post: {type: "next", pageIds: [<page_id>]}` — gắn vào bài kế tiếp fanpage đăng, tạo ngay lúc hẹn; trước đó `list_posts status=scheduled` (không bài nào lên trước) và `list_comment_automations` (luật `type: all` như luật nhóm Zalo trả lời **mọi** bình luận → báo Hoàng người bình luận sẽ nhận 2 tin). Sau giờ đăng: `get_post` lấy link + `test_comment_automation` trên mã bài thật.

   **YouTube** — kênh *Tony Hoang AI Automation Sharing* (`@tony-hoang-ai-automation`, đã nối Composio). Rocket chưa có YouTube → `composio execute YOUTUBE_MULTIPART_UPLOAD_VIDEO -d @yt.json` (`--dry-run` trước): `title` (dòng đầu caption đã duyệt, ≤ 100 ký tự) · `description` (caption đã duyệt) · `categoryId: "28"` (Khoa học & Công nghệ) · `privacyStatus: "public"` · `tags` · `videoFile` = đường dẫn tuyệt đối bản nét `$V/<tên>.mp4` (YouTube không giới hạn 25 MB). Video dọc ≤ 3 phút → YouTube tự xếp vào Shorts.
   - Lỗi **429 `Video Uploads per day`** = hết suất chung của dự án Google mà Composio dùng cho mọi khách (966 video/ngày), không phải lỗi tài khoản; suất làm mới 0:00 giờ Thái Bình Dương = 14:00 giờ VN (mùa đông 15:00). Gặp lỗi này thì báo Hoàng a / b / c: a. đăng qua YouTube Studio trên Chrome · b. Hoàng tự đăng (AI chép sẵn tiêu đề, mô tả) · c. chờ suất làm mới rồi thử lại.
   - **Đừng đề xuất API key YouTube hay dự án Google riêng:** API key không tải video được (phải đăng nhập OAuth), còn dự án tự tạo chưa qua kiểm duyệt của Google thì video tải lên bị khoá ở chế độ riêng tư.

## Viết cho máy đọc (LucyLab)

- **Mỗi câu một đoạn, cách nhau một dòng trống** → mỗi đoạn thành một khối SRT có giờ riêng. Cần mốc ở đâu thì ngắt đoạn ở đó.
- **Số viết bằng chữ:** "mười", "Opus năm chấm năm" (viết `5.5` → máy đọc "năm phẩy năm").
- **Tên file đọc theo âm:** "Claude chấm em đê" thay cho `CLAUDE.md`. Phụ đề hiện lại chữ gốc — `captions.mjs` tách *chữ đọc* và *chữ hiện*.
- **Mọi từ tiếng Anh viết theo âm tiếng Việt** (Hoàng dặn 29/10/2026: “1 số từ tiếng anh phát âm sai rồi , để sang dạng tiếng việt ấy , ei ai , các bon”): AI → `ây ai` · Google → `Gu gồ` · Gemini → `Giê mi ni` · Carbon → `Các bon` · Argon → `A gon` · GPT → `Chi Pi Ti` · Astra → `Át tra` · Claude → `Cờ lốt` · Opus → `Ô pớt` · Fable → `Phây bồ` · code → `cốt` · token → `tô cần` · prompt injection → `prom in giéc sần` · API → `Ây pi ai`. Chữ hiện trên phụ đề vẫn giữ tên gốc.
- **speed 1.12** hợp Reel: cùng 1.755 ký tự, speed 1 dài 125,7 giây, speed 1.12 dài 114,7 giây.
- **Ước độ dài trước khi tạo giọng (giọng `24oEt…`):** số ký tự ÷ 22,8 + 0,3 giây mỗi đoạn (OpenJarvis bản 3: ước 50,9 s, thật 51,6 s; công thức cũ ÷ 17 ước dư ≈ 25%).
- **Cách viết đã nghe đúng (30/10/2026):** OpenJarvis → `Ô pần Gia vít` · Stanford → `Xten-phợt` · Kokoro → `Cô cô rồ` (`Cô cô ro`, `Kô-kô-rô` ra "do", "so") · Good morning → `Gút mo ninh` · Messenger → `Mét xen giơ` · Facebook → `phây búc` · fanpage → `phan pây` · email → `i-meo` · GitHub → `Gít háp`. JARVIS giữ `Gia vít` (whisper nghe "ra vít" — nhờ Hoàng nghe bằng tai). · Plugin → `Pờ lắc in` (`Plắc in` ra "PLM Staff Sin", `Plấc gin` cũng sai — 02/11/2026). · Grok → để nguyên **`Grok`** (`Grốc` bị đánh vần từng chữ; `Gơ rốc`, `Gờ róc`, `Gờ-rốc` ra "dốc", "Zock" vì giọng Bắc đọc r thành z — 02/11/2026).
- Mỗi tài khoản chỉ chạy **một** export một lúc; script tự chờ export trước xong.
- Giọng `24oEtXGic7NhDjXzmDbDvt` — Hoàng đổi ngày 29/10/2026 (“24oEtXGic7NhDjXzmDbDvt dùng voice này với lucylab đi” · “dùng sai giọng sửa nó và chỉnh lại lần sau dùng”), lưu trong `.env` là `LUCYLAB_VOICE_ID`; nhanh hơn giọng cũ ≈ 20 % ở cùng speed 1.12. Giọng cũ `mhsL3CPLxmLYdSTKp3GANj` (chọn 27/10) giữ ở `LUCYLAB_VOICE_ID_CU`.

## Cải tiến skill

Gặp lỗi mới hoặc Hoàng đổi cách làm → ghi một dòng vào `references/kinh-nghiem.md` (mục *Nhật ký*) và sửa **đúng một chỗ** (script · khung build · tệp này). Đổi skill là đổi hệ thống → ghi System Update Log trong `README-10XOS.md` (luật 8.7).

## Liên quan

- Khung: [khung-build.md](references/khung-build.md) (danh sách) · [khung-build-cay.md](references/khung-build-cay.md) (sơ đồ cây) · script `tai-san.sh` (font, SFX, tiếng bút, nối nhạc) · `rocket-mcp.py` (gọi thẳng rocketconnector, tải video lên) · `dong-goi-drive.py` (đóng gói thư mục video trên Drive — dùng chung cho `mkt-reel-nhan-vat`, `mkt-video-dai-ngang`; `mo` mở source ra máy) · [lam-ban-tieng-anh.md](references/lam-ban-tieng-anh.md) (làm bản tiếng Anh từ source).
- **Brand Tony Hoang:** note brand (Brand Guideline · Giọng Văn · Brand Trong Video · Thư Viện Logo) ở `90 CONTENT/Thương Hiệu Cá Nhân/Brand Tony Hoang/`; tệp ảnh (token, ảnh mẫu, chân dung, nhân vật) ở `_ASSETS/Attachments/Brand/Tony Hoang/`; tệp logo ở `_ASSETS/Attachments/Brand/Logo công cụ/` (`assets/logos/` của skill là liên kết tới đó). Đây là bộ brand duy nhất (kit cũ xanh rừng đã bỏ vào `.trash/` ngày 29/10/2026).
- **Đoạn kết 3 giây:** `scripts/ghep-outro.sh <video-chính> <ra>` ghép `Hoang Video/00 Dùng chung/TH_Reel_Outro-Theo-Doi_9x16_v04_20261029.mp4` (tên tệp theo quy tắc brandkit `TH_[kênh]_[chủ đề]_[tỉ lệ]_v0x_YYYYMMDD`; bản v01–v03 giữ cùng thư mục; v04 = giọng `24oEt…`) (nguồn: project `outro-tony-hoang`, avatar = ảnh đại diện fanpage lưu ở `assets/outro/tony-hoang-avatar.jpg`).
- **Thư viện logo dùng lại:** [assets/logos/](assets/logos/README.md) — 34 SVG (Claude, Claude Code, OpenAI/ChatGPT, Codex, Cursor, GitHub, Copilot, Gemini, Windsurf, Qwen, Kimi, DeepSeek, Mistral…), nguồn từng tệp ghi trong README. Chép sang `$P/assets/img/logos/`, dùng `<img>` để nhận diện công cụ, không làm như video của hãng. Ảnh chụp trang web thật: cách chụp ở `kinh-nghiem.md` mục *Ảnh chụp trang thật*.
- Skill: `hyperframes` (luật composition — đọc khi viết cảnh) · `media-use` (nhạc, SFX) · `hyperframes-cli` · `rocket-infographic` · `bimspeed-drama-video` (video drama BIM Speed) · `boc-framework-video` (khi chỉ cần bóc nội dung video, không làm video mới).
- Công cụ máy: `ffmpeg` · `whisper-cli` + `~/.cache/whisper-cpp/ggml-large-v3-turbo-q5_0.bin` · `node`/`npx hyperframes` · `codex` · `composio`.
- Ghi nhớ của AI về khoá và giọng: memory `reference-voice-tts-setup`.