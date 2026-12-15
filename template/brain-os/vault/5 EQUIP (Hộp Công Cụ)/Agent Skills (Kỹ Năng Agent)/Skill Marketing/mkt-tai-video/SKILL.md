---
name: mkt-tai-video
description: Tải video từ link (Facebook Reel, YouTube, TikTok, Instagram…) về ~/Downloads thành MP4 H.264 mở được bằng QuickTime, kèm caption gốc, bằng yt-dlp chạy trên máy (không API trả phí) — rồi (tuỳ) giao trọn cho một phiên Claude Code CLI mới trong Orca làm lại video đó bằng skill reel-motion-video. Dùng khi Hoàng gửi link video và nói "tải video này", "tải về", "lấy mp4", "tải reel", "tải bản 1080", "tải về rồi giao 1 claude code cli mới tạo lại video đó", "giao CLI mới làm lại video này", kể cả khi chỉ dán link Facebook kèm "tải đi". Cũng dùng khi Hoàng dán link project Google Flow (flow.google.com/…/project/…) và bảo "tải các video về" — chế độ C, chạy qua Claude in Chrome bằng chuột phải → Tải xuống → 720p. Skill marketing (tiền tố mkt-). Không tự dựng video (việc của reel-motion-video), không đăng gì.
---

# Tải video từ link (+ giao làm lại)

Hai việc, gọi riêng hay nối nhau:

- **A. Tải** — `scripts/tai-video.sh <link>` → `~/Downloads/<mã video>.mp4` (H.264, ≈ 3 giây) + caption gốc.
- **B. Giao làm lại** — tải xong, viết bản giao việc từ [references/mau-giao-viec.md](references/mau-giao-viec.md) → mở một phiên Claude Code CLI mới trong Orca → phiên đó làm video bằng skill `reel-motion-video`.
- **C. Tải hết video của một project Google Flow** — xem mục C bên dưới.

Đã chạy thật 29/10/2026: Reel *Cả một công ty AI trong 1 repo GitHub* (Nghiền AI) → tải 3 giây → giao phiên mới làm lại với CTA “agents”.

## Luật — không được phá

1. **Không đăng gì, không gọi API trả phí.** yt-dlp và ffmpeg chạy trên máy. fsave.net chỉ là dự phòng: cần mã `dt` lấy từ trình duyệt của Hoàng, mã hết hạn sau vài phút.
2. **Video tải về là video mẫu của Hoàng.** Để ở `~/Downloads`: không xoá, không ghi đè (script tự đặt `-2`, `-3`), không đưa vào vault. Bản tải thử → Thùng rác.
3. **Video của người khác chỉ để học khung.** Không chép câu, không chép hình, không đăng lại (luật 1 của `reel-motion-video`).
4. **Mặc định 720p H.264** (Reel Facebook chỉ có H.264 tới 720p). `--1080` chỉ khi cần nét, vd chụp khung có chữ nhỏ. Bản 1080p của Facebook là AV1/VP9 nên script đổi sang H.264, mất thêm vài giây.
5. **Giao làm lại là giao trọn.** Bản giao việc chép **nguyên văn** lệnh của Hoàng và giữ mọi ràng buộc: không đăng, bản nhẹ vào Drive, kiểm số tại nguồn, hỏi kèm a/b/c. Mở phiên mới xong thì báo Hoàng mã terminal, không theo dõi thay Hoàng.
6. Viết tiếng Việt; hỏi Hoàng luôn kèm a / b / c.

## A. Tải

```bash
K=~/Developer/GitHub/tony-brain/.claude/skills/mkt-tai-video
bash $K/scripts/tai-video.sh "<link>"                      # → ~/Downloads/<mã>.mp4, in caption gốc
bash $K/scripts/tai-video.sh "<link>" --ten cong-ty-ai     # → ~/Downloads/<mã>-cong-ty-ai.mp4
bash $K/scripts/tai-video.sh "<link>" --1080               # bản nét nhất tới 1080p, tự đổi sang H.264
bash $K/scripts/tai-video.sh "<link>" --caption $NHAP/caption-goc.txt
```

Script in ra: đường dẫn · dung lượng · mã hoá · khung · thời lượng · số giây tải, rồi caption gốc (dòng đầu: tên trang + link). Báo Hoàng 1–2 dòng: tên tệp, độ phân giải, thời lượng.

**Kiểm caption khớp video trước khi giao làm lại** — whisper vài giây đầu, so với caption. 29/10/2026 cả 3 Reel Thomas Smith (`1437354901920716` · `1779089293352565` · `1703910084744970`) có caption lệch video: chính Facebook phát video khác caption của link đó (trang nhúng `facebook.com/plugins/video.php?href=<link>` cùng `video_id` cũng vậy; ảnh bìa khớp video) — không phải lỗi tải. Lệch thì ghi bảng "video thật · caption gắn trên link" vào bản giao việc. `--ten` chỉ ghi tên ngắn (script tự thêm mã video đằng trước — ghi cả mã thì tên bị lặp).

**Không tải được:**
- `brew upgrade yt-dlp`, vì Facebook hay đổi cách trả video.
- Bài riêng tư hoặc cần đăng nhập: chạy lại lệnh yt-dlp có thêm `--cookies-from-browser chrome`. Cách này đọc cookie Chrome của Hoàng nên hỏi Hoàng trước.
- Vẫn không được thì nhờ Hoàng tải về máy.

## B. Giao một phiên Claude Code CLI mới làm lại video

1. Tải bằng bước A, có `--ten <tên ngắn>` và `--caption $NHAP/caption-goc.txt`.
2. Chép [references/mau-giao-viec.md](references/mau-giao-viec.md) vào `$NHAP/giao-viec-<tên>.md` và điền đủ:
   - lệnh nguyên văn của Hoàng
   - link gốc, tên trang
   - tệp mẫu
   - caption gốc
   - từ khoá CTA và thứ sẽ gửi
   - dặn riêng, vd chụp trang web, tải logo
   
   Đọc lại một lượt trước khi giao.
3. Mở phiên mới ngay trong vault, đưa bản giao việc làm lời nhắn đầu:
   ```bash
   cd ~/Developer/GitHub/tony-brain && orca agent launch --agent claude --surface terminal \
     --prompt "$(cat $NHAP/giao-viec-<tên>.md)" --json
   ```
   Không có `--worktree` thì Orca chọn chỗ chứa thư mục hiện tại. Lần chạy 29/10 dùng `--worktree id:965d7061-a845-4f2a-b95a-ead97bd015f4::/Users/tonyhoang/Developer/GitHub/tony-brain`, lấy bằng `orca worktree current --json`. Kết quả cần có `handed-to-terminal`. Mất kết quả thì chạy lại đúng lệnh cũ, thêm `--retry-launch <operationId>`. Không mở phiên thứ hai.
4. Báo Hoàng:
   - mã terminal (`term_…`), xem ở tab mới trong Orca
   - tóm tắt bản giao việc trong 4–6 gạch
   - đường dẫn đầy đủ của bản giao việc
   
   Phiên mới tự đưa caption và lời tự trả lời để Hoàng duyệt. Phiên này không đăng thay.

## C. Tải hết video của một project Google Flow

Link dạng `https://flow.google.com/u/<n>/project/<id>`. Video trong Flow cần đăng nhập Google của Hoàng nên dùng **Claude in Chrome** (Chrome thật), không dùng yt-dlp.

1. Nạp một lần các công cụ `claude-in-chrome`: `tabs_context_mcp`, `navigate`, `javascript_tool`, `tabs_close_mcp`. `navigate` tới link project, chờ khoảng 3 giây.
2. `javascript_tool`: dán nguyên [scripts/flow-tai-goc.js](scripts/flow-tai-goc.js). Script làm giống tay Hoàng: chuột phải từng thẻ → **Tải xuống → 720p (Kích thước gốc)**. Nó chạy nền và trả lời ngay, nên không bị lỗi chờ quá 45 giây.
3. Chờ bằng Bash: `until [ $(find ~/Downloads -maxdepth 1 -name '*.mp4' -newermt '<giờ bắt đầu>' | wc -l) -ge <N> ]; do sleep 2; done`. Đọc `window.FLOW_KQ` để xem thẻ nào `LOI`. Thẻ thiếu thì sửa `CHI = [..]` rồi chạy lại.
4. Dồn file vào `~/Downloads/Flow <8 ký tự đầu id> <ngày>/`, bỏ đuôi ` (1)`, kiểm thời lượng bằng `ffprobe`, rồi đóng tab đã mở.

Không bấm bằng tọa độ: màn Hoàng rộng 3440px, ảnh chụp rất nhỏ, bấm dễ trượt. **Đừng** lấy link `video.src` (`/asb/…=mm,22,15`) rồi tự tải: đó là bản nén để xem (≈ 0,8 MB cho 6 giây, so với 2,5 MB bản gốc). Chrome cũng chặn file thứ hai trong cùng một tab. Đã thử ngày 09/11, xem nhật ký.

## Số đo (29/10/2026, Apple M5 Pro, yt-dlp 2026.10.26)

| Việc | Kết quả |
|---|---|
| Reel FB `1093079783613314`, mặc định | 720p H.264 + AAC, 74 s, 5,3 MB, **3 giây** |
| Reel FB `1805264313931886`, `--1080` | tải AV1 → đổi H.264 bằng `h264_videotoolbox` 8 Mb/s: 1080p, 19 MB, **12 giây** |
| Tải lại cùng link | không ghi đè → `<tên>-2.mp4` |
| fsave.net (dự phòng) | chạy được nhưng phải có `dt`; thiếu thì báo `STALE_PAGE` |

## Nhật ký

- **v1.4 · 09/11/2026**: thêm chế độ C, tải video của project Google Flow (`f374b8b9`: 14 bản gốc 720p, 5–9 MB mỗi video). Lần đầu mình lấy link `asb` của thẻ video rồi tự tải. Cách đó ra bản nén, và Chrome chặn file thứ hai trong cùng một tab, phải mở mỗi video một tab. Hoàng chỉ: “BÁM NHƯ NFAy là tải đc mà” (chuột phải → Tải xuống → 720p, như extension RocketFlow) → dùng `contextmenu` + bấm chữ bằng JS. Lưới thẻ của Flow có lúc không hiện đủ thẻ (lần này thiếu 1 video 10 giây), nên phải đếm lại. Lệnh Hoàng: “nhớ lại để lần sau dùng đi , lưu vào skill chăng hạn”.

- **v1.3 · 06/11/2026**: link **trang Reels của một trang Facebook** (`facebook.com/profile.php?id=<id>&sk=reels_tab`): `yt-dlp` báo `Unsupported URL` → Chrome headless không đăng nhập (`--headless=new --virtual-time-budget=15000 --window-size=1280,4000 --dump-dom`) ra 10 Reel mới nhất theo thứ tự trang, lượt xem là chữ ngay sau mỗi link `/reel/<id>`; tiêu đề + thời lượng từng Reel lấy bằng `yt-dlp --skip-download --print` chạy song song (≈ 10 giây cả 10) → hỏi Hoàng chọn rồi tải bằng `tai-video.sh`. Lệnh Hoàng: “/mkt-long-tieng https://www.facebook.com/profile.php?id=61593484385911&sk=reels_tab”.
- **v1.2 · 31/10/2026**: link **trang Reels của cả kênh Instagram** (`instagram.com/<kênh>/reels/`): `yt-dlp` báo `Unsupported URL` / `instagram:user` hỏng, API web đòi đăng nhập → Chrome headless `--dump-dom` trang đó ra 12 Reel mới kèm lượt xem (không cần đăng nhập), rồi tải từng `instagram.com/reel/<mã>/` bằng `tai-video.sh` (≈ 5–7 giây/Reel). Hỏi lại Hoàng Reel nào, hoặc tải 2–3 Reel nhiều xem nhất + Reel cùng chủ đề. Lệnh Hoàng: “tai video nay ve https://www.instagram.com/thevibefounder/reels/ …”.
- **v1.1 · 29/10/2026**: thêm bước kiểm caption khớp video (3 Reel Thomas Smith lệch caption) + lưu ý `--ten`. Giao 3 phiên CLI song song bằng `orca agent launch --surface terminal --worktree …` (cả 3 `handed-to-terminal`). Lệnh Hoàng: “… giao vài claude code cli làm các cái này nxuwa đi” · “có tool tải về mà nhỉ tải video ấy”.
- **v1.0 · 29/10/2026**: tạo skill. Lệnh của Hoàng: “lưu vào skill đi để mkt- trước để lần sau dễ gọi”. Gộp hai việc đã chạy cùng ngày: tải Reel bằng yt-dlp và giao một phiên CLI mới làm lại video *agents*. Lỗi gặp khi thử: `ffprobe -of csv` in thừa dấu phẩy (`h264,`), làm script tưởng là mã khác rồi đổi mã thừa (8 giây, 26 MB thay vì 3 giây, 5,3 MB). Sửa bằng `-of default=nw=1:nk=1`.

## Liên quan

- `reel-motion-video`: dựng video từ video mẫu. Bước 1 của skill đó trỏ về đây.
- `boc-framework-video`: bóc framework từ video đã tải.
- Skill marketing đặt tên bắt đầu bằng `mkt-` để gõ `/mkt-` là thấy hết. Hoàng chốt 29/10/2026.