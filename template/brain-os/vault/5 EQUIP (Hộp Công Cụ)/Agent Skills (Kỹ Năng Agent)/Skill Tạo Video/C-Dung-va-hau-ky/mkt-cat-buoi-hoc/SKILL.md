---
name: mkt-cat-buoi-hoc
description: Cắt buổi học, Zoom, livestream hoặc webinar dài 1–3 giờ thành video dài đã dựng, clip ngắn và tài liệu bàn giao. Dùng HyperFrames cho đồ hoạ và phần mở đầu.
---

Cắt một buổi học, Zoom, livestream, webinar hay buổi coaching dài (1–3 giờ) của Hoàng thành ba thứ. (1) Bản dài đã bỏ đoạn thừa, thêm đoạn mở 60 giây dựng dày (câu đắt nhất buổi, đồ hoạ chuyển động HyperFrames, nhạc dồn, clip Grok trám khi cần) và thẻ chương. (2) Nhiều video ngắn 3–6 phút cho YouTube/Facebook; mỗi video mở bằng câu đắt nhất của chính đoạn đó, nhạc nền tự thêm khi cần. (3) Lịch đăng Facebook giờ vàng qua Rocket kèm trả lời tự động khi có bình luận chữ khoá. Có logic tự tìm cảnh hay: câu đắt, con số, câu chuyện/case, khung N bước, demo, feedback học viên, hỏi–đáp; và tự đề xuất đoạn bỏ: màn chờ, điểm danh, nghỉ giữa giờ, thủ tục "nghe rõ không / bật cam / comment", thành viên chia sẻ màn hình, chụp ảnh cuối buổi. Dùng khi Hoàng gửi tệp quay buổi học/Zoom và nói "tự cắt đoạn không cần thiết", "edit video buổi này", "làm 60s đầu hấp dẫn như video này", "cắt thành video ngắn 3–6 phút đăng YouTube", "tìm các đoạn hay", "lấy đoạn feedback học viên", "lên lịch đăng fb mỗi ngày 2 video", "làm trả lời tự động khi comment chữ khoá" — kể cả khi chỉ gửi đường dẫn tệp MP4 dài kèm một video mẫu. Skill marketing (tiền tố mkt-). Không dùng cho video quay tại bàn theo kịch bản (tony-autoedit-video-9-16), Reel motion graphic (reel-motion-video), video dài giải thích bằng ảnh hoạt hình (mkt-video-dai-ngang), lồng tiếng video kênh khác (mkt-long-tieng).

# Cắt buổi học dài → bản dài có hook 60 giây + video ngắn 3–6 phút + lịch đăng Facebook

Lần chạy thật đầu tiên: 12/11/2026, buổi **Freedom Builder Weekly Support "Xây app mobile kiếm tiền"** (Zoom 2:29:20).
- **Bản dài:** 1:34:35, gồm hook 61 giây, thân 93:31 và 22 chương.
- **13 video ngắn:** dài 3:10–6:08.
- **Lịch đăng:** 13 bài hẹn trên fanpage, kèm luật trả lời tự động chữ khoá "app".

Project `~/Developer/hyperframes-projects/freedom-builder-weekly-2026-11-12/`. Mọi thông số nằm trong `nguon/cau-hinh.json`, đây là **cấu hình mẫu** để chép.

| Cần | Ở đâu |
|---|---|
| Logic tìm cảnh hay (7 loại) · đoạn bỏ · chọn video ngắn · chọn câu cho hook | [references/tim-doan-hay.md](references/tim-doan-hay.md) |
| Đoạn mở 60 giây: khung học từ video mẫu, bước làm, lỗi bố cục | [references/hook-60-giay.md](references/hook-60-giay.md) |
| Nhạc nền: khi nào thêm, mức âm đã đo, 4 bài nhạc kho chung | [references/nhac-nen.md](references/nhac-nen.md) |
| Đăng Facebook qua Rocket: kiểm khoá và mã fanpage, lịch giờ vàng, hẹn, luật bình luận | [references/dang-facebook.md](references/dang-facebook.md) |
| Số đo, lỗi đã gặp — **đọc trước mỗi lần làm** | [references/kinh-nghiem.md](references/kinh-nghiem.md) |
| Script | `scripts/`: `chuan-bi.sh` · `tim-doan-hay.py` · `ngat-hoi.py` · `nang-luong.py` · `cat-than.py` · `the-chuong.py` · `dung-than.py` · `ghep-cuoi.py` · `dung-clip.py` · `kiem-clip.py` · `ghi-clip-md.py` · `lap-lich-fb.py` · `hen-dang-fb.py` |
| Khuôn hook (chép vào `<project>/build/`) | `mau-build/hook.py` (khối `CAU`, `ANH`) · `mau-build/dung-hook.py` (khối `LOI`, `S`, `K`, `SFX` + HTML cảnh) |
| Dùng chung từ skill khác | `reel-motion-video/scripts/`: `tai-san.sh` (font, SFX), `codex-anh.py` (khung đầu cho Grok), `rocket-mcp.py` (Rocket), `dong-goi-drive.py` (đóng gói Drive) · `mkt-video-dai-ngang/scripts/`: `grok-clip.sh`, `tao-sfx.sh` |

## Luật — không được phá

1. **Luật chung của `reel-motion-video`** áp nguyên:
   - Đọc brand trước (`90 CONTENT/Thương Hiệu Cá Nhân/Brand Tony Hoang/`).
   - Mỗi video một thư mục Drive `Hoang Video/<ngày>/<chủ đề>/`. Bản dài đóng gói bằng `dong-goi-drive.py`. Bộ video ngắn để chung một thư mục, kèm một `Kịch bản.md` (`ghi-clip-md.py`).
   - **Không để MP4 lại trên máy:** tệp tạm bỏ vào `~/.Trash`.
   - **Không đăng khi Hoàng chưa bảo.**
   - Báo số đo thật, nói rõ chỗ chưa nghe bằng tai.
   - Hỏi Hoàng luôn kèm a / b / c.
2. **Lời trong video là lời thật** của Hoàng và người trong buổi. Không viết thêm lời, không làm giọng AI. Video mẫu chỉ để học nhịp. **Không nhắc tên kênh mẫu** trong video, mô tả hay caption; nguồn học chỉ ghi trong `nguon/hook.md`.
3. **Mọi mốc cắt câu phải nghe kiểm** (`ngat-hoi.py`, `kiem-clip.py`). Mốc chữ whisper trễ khoảng 1 giây. Không giao video khi chưa kiểm câu mở, câu đầu nội dung và câu cuối.
4. **Thành viên trong buổi** (mặt, màn hình, tên) là chuyện riêng tư:
   - Ghi `thanh_vien` cho từng video.
   - Nhắc Hoàng hỏi họ trước khi đăng công khai.
   - Mặc định cắt phần thành viên chia sẻ màn hình hay gỡ lỗi khỏi bản công khai.
5. **Con số Hoàng nói trong buổi** dùng được làm câu mở. Nhưng ghi "chưa kiểm nguồn" trong `Kịch bản.md` nếu chưa kiểm.
6. **Công cụ trả tiền:**
   - Grok CLI chỉ vài clip trám cho hook (≤ 3–4 clip). Hoàng cho phép 12/11: *"có thể dùng grok tạo video trám nếu cần"*.
   - Codex vẽ khung đầu qua gói ChatGPT.
   - Nhạc lấy từ kho chung HyperFrames, không tốn phí.
   - Không gọi API trả theo lượt nào khác.
7. **Đăng:**
   - Caption theo giọng văn: xưng Tony, gọi anh chị, tối đa 2 emoji. Hoàng duyệt trước khi chạy lượt `hen`.
   - Kiểm khoá Rocket, mã fanpage và link CTA (`curl`) trước khi hẹn.
   - Luật bình luận mới phải chạy thử trên bài mới **và các bài cũ có cùng chữ khoá**.

## Quy trình

```bash
K=~/Developer/GitHub/tony-brain/.claude/skills/mkt-cat-buoi-hoc
R=~/Developer/GitHub/tony-brain/.claude/skills/reel-motion-video
P=~/Developer/hyperframes-projects/<tên-buổi-yyyy-mm-dd>
S=<scratchpad>                       # tệp tạm
V="$HOME/Library/CloudStorage/GoogleDrive-EMAIL-CUA-BAN/My Drive/Hoang Video/<YYYY-MM-DD>"
```

0. **Đọc:** `Me.md`, brand, `references/kinh-nghiem.md`.
1. **Chuẩn bị** (chạy nền; whisper ≈ 11 phút cho 2,5 giờ):
   ```bash
   bash $K/scripts/chuan-bi.sh $P "<tệp quay>"
   ```
   Kết quả: tiếng 16 kHz, `transcript.srt`, `silence.txt`, `segs.json`, bảng lời theo phút `nguon/tom-tat-phut.txt`, tờ khung mỗi 10 phút `khung/to-tong.jpg`, `cau-hinh.json` khởi đầu, 4 bài nhạc, font, SFX.
   - Có video mẫu thì học song song theo bước 1 của `mkt-video-dai-ngang`: tải về bằng `mkt-tai-video`, tờ khung mỗi 2 giây, đo nhịp đổi cảnh, whisper 75 giây đầu, đo BPM (tham khảo `references/hook-60-giay.md`).
2. **Tìm đoạn hay / đoạn bỏ:**
   - Xem `khung/to-tong.jpg` để ghi `o_webcam`, `o_ten` (ô webcam và dải tên người dạy) vào cấu hình.
   - Chạy `uv run -q --with numpy python3 -I $K/scripts/tim-doan-hay.py $P --video` → `nguon/doan-hay.md`.
   - **AI đọc hết** `tom-tat-phut.txt` (hoặc giao một agent đọc, nhận lại danh sách) kết hợp `doan-hay.md`. Viết vào cấu hình:
     - `giu_lon` (phần giữ + lý do bỏ đoạn đứng trước), `cuoi_ly_do`.
     - `chuong` (20 chương cho 1,5 giờ).
     - `giu_lang` nếu có đoạn demo im lặng.
   - Mốc đầu/cuối của từng phần giữ nghe kiểm bằng `ngat-hoi.py`.
3. **Đoạn mở 60 giây** (khi Hoàng muốn hook hoặc teaser): theo `references/hook-60-giay.md`.
   - Chép `mau-build/*` vào `$P/build/`, sửa các khối.
   - `hook.py` → `dung-hook.py` → `npx hyperframes check` → `snapshot` → `render`.
4. **Thân + bản giao dài:**
   ```bash
   python3 -I $K/scripts/cat-than.py $P
   python3 -I $K/scripts/the-chuong.py $P <giây hook>      # ra cả mốc chương YouTube
   python3 -I $K/scripts/dung-than.py $P $S/than $S/than.mp4   # chạy nền, ≈ 5 phút / 1,5 giờ
   python3 -I $K/scripts/ghep-cuoi.py $S/hook.mp4 $S/than.mp4 $S/ban-giao.mp4   # ≈ 7 phút
   ```
   - Đo `ebur128`, xem tờ khung 64 giây đầu và cuối.
   - Copy lên `$V/<chủ đề>/` kèm riêng `… (60 giây đầu).mp4`.
   - `python3 -I $R/scripts/dong-goi-drive.py $P "$V/<chủ đề>" --skill mkt-cat-buoi-hoc`. Cần `nguon/hook.md`.
5. **Video ngắn 3–6 phút:**
   - Chọn từ `doan-hay.md` mục 3, cộng thêm phán đoán của AI theo 6 tiêu chí ở `tim-doan-hay.md` mục 4.
   - Viết `clip[]`: `so`, `ten`, `tieu_de`, `loai`, `nhac`, `cau_mo` (đã nghe kiểm), `noi_dung` (mốc chuỗi `"=giây"` khi đã kiểm), `thanh_vien`, `caption`.
   ```bash
   python3 -I $K/scripts/dung-clip.py $P $S/clip-tam $S/clip-ra          # ~26 giây/video, 3 luồng
   python3 -I $K/scripts/kiem-clip.py $P $S/clip-ra                      # sửa: lặp câu mở, kết lửng, vào giữa thủ tục
   python3 -I $K/scripts/ghi-clip-md.py $P "$V/<N> video ngắn YouTube — <chủ đề>"
   ```
   - Video < 3 phút thì nối thêm câu dẫn trước đoạn (video 04 của buổi 12/11).
   - Xem tờ khung mở đầu của cả bộ (thanh tiêu đề, chớp sáng).
6. **Đăng Facebook** (khi Hoàng bảo): theo `references/dang-facebook.md`.
   ```bash
   python3 -I $K/scripts/lap-lich-fb.py $P                 # giờ vàng ngẫu nhiên, né bài đã hẹn
   python3 -I $K/scripts/hen-dang-fb.py $P kiem            # issues: []
   python3 -I $K/scripts/hen-dang-fb.py $P hen             # sau khi Hoàng duyệt caption + lịch
   ```
   Sau đó làm luật trả lời tự động chữ khoá: tạo ở trạng thái tắt → bật → chạy thử trên bài mới và bài cũ cùng chữ khoá.
7. **Báo Hoàng:**
   - Thư mục Drive và danh sách tệp, thời lượng, LUFS, đỉnh.
   - Bảng đoạn đã cắt kèm giờ gốc (`nguon/danh-sach-cat.md`).
   - Bảng video ngắn.
   - Chỗ chưa nghe bằng tai (nhạc, cắt).
   - Rủi ro: thành viên, số chưa kiểm, link 404.
   - Hỏi a / b / c bước tiếp.

## Mẫu `nguon/cau-hinh.json` (rút gọn)

```json
{
 "src": "/Users/TEN-MAY-CUA-BAN/Downloads/<buổi>.mp4", "fps": 30, "chu_tri": "Tony Hoang",
 "o_webcam": [1650, 72, 256, 146], "o_ten": [1650, 188, 150, 24],
 "giu_lon": [[285.9, 294.6, "0:00–4:46 màn chờ + chào"], [301.8, 332.3, "hỏi 'nghe em nói rõ không'"]],
 "cuoi_ly_do": "giao bài tập, chụp ảnh nhóm, chào", "lang_toi_thieu": 1.0, "giu_lang": [],
 "chuong": [[286.0, "Mở đầu: từ web app sang mobile app"], [1966.0, "Case Cal AI: 18 tuổi, ~1,4 triệu USD/tháng"]],
 "nhan_tieu_de": "TONY HOANG<i>/</i>AI &amp; GROWTH<i>·</i>XÂY APP MOBILE KIẾM TIỀN",
 "nhac": {"mo": ".media/audio/bgm/bgm_001.wav", "nen": ".media/audio/bgm/bgm_004.wav"},
 "clip": [{"so": 1, "ten": "Cal AI — 18 tuổi, app chụp món ăn kiếm 1,4 triệu USD mỗi tháng",
           "tieu_de": "Cal AI: 18 tuổi, app chụp món ăn kiếm ~1,4 triệu USD/tháng", "loai": "cau_chuyen", "nhac": "auto",
           "cau_mo": [[2035.25, 2038.95], [2041.6, 2044.6]], "noi_dung": [[1966, 2262]], "thanh_vien": "—",
           "caption": {"mo": "Một bạn 18 tuổi…", "than": "App chỉ làm đúng một việc…"}}],
 "dang": {"socialAccountId": "SOCIAL_ACCOUNT_ID", "bat_dau": "2026-11-13", "khung": [["07:00", "08:40"], ["19:30", "21:20"]],
          "thu_tu": [1, 2, 3], "cta": "👉 Bình luận \"app\" — Tony gửi anh chị …", "hashtag": "#vibecoding #TonyHoang",
          "thu_muc_video": "<thư mục video ngắn trên Drive>", "khoa_yeu_cau": "fbw1211"}
}
```

## Cải tiến skill

Gặp lỗi mới hoặc Hoàng đổi cách làm thì:
- Ghi một dòng vào `references/kinh-nghiem.md`.
- Sửa **đúng một chỗ** (script, khuôn hoặc tệp này).
- Đổi skill là đổi hệ thống, nên ghi System Update Log trong `README-10XOS.md` (luật 8.7).

Chưa làm:
- Bản dọc 9:16 cho Reels từ khung Zoom: mặt Tony chỉ 256×146 px, cần bố cục riêng.
- Script nền thêm bài mới vào luật bình luận `postIds`: chờ Hoàng duyệt, vì luật vault yêu cầu hỏi trước khi tạo script chạy nền.
