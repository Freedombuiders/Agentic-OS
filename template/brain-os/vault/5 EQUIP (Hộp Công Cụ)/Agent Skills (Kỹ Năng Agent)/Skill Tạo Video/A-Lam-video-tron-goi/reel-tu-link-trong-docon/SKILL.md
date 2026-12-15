---
name: reel-tu-link-trong-docon
description: "(KHUÔN CŨ Genbot vũ trụ, 30/11) Từ 05/12/2026 video Trọng Docon mặc định dùng skill video-trong-docon (anh Trọng Flow + tone đen cam v6); chỉ dùng skill này khi anh yêu cầu đúng kiểu Genbot nền vũ trụ cam. Reel cho kênh TRỌNG DOCON (không dùng cho Tony Trieu hay Genie: hai kênh đó có reel-tony, reel-genie). Anh Trọng/anh Tony gửi 1 link reel/video ngắn (instagram.com/reel(s)/…, facebook.com/reel/…, tiktok, YouTube Shorts) kèm \"làm video này cho anh\" → đội tự làm bản tiếng Việt giữ nguyên toàn bộ nội dung, thay logo/linh vật gốc bằng Genbot, lồng giọng Trọng Docon, nền vũ trụ cam bằng ChatGPT Images, render dọc 9:16, QC, viết caption rồi tự đăng Facebook + Instagram + YouTube Shorts của Trọng Docon qua KOL Studio và báo link. Dùng cho \"làm reel này cho Trọng Docon\", \"làm reel này cho anh\" (khi anh Trọng nói), \"dịch video này giọng anh\", \"reel từ link\", \"làm lại video này rồi đăng\". Bài nhiều ảnh dùng carousel-tu-link."
---

# Reel từ link · Trọng Docon → video tiếng Việt → đăng FB + IG + YouTube · trọn gói

Bản chuẩn: reel "Kim tự tháp Prompt" cho Trọng Docon ngày 30/11/2026, làm lại từ @buildwithomkar (https://www.instagram.com/reels/DfzNjXmTRAW/). Anh Tony duyệt bản v4 ("ok rồi đó") rồi đóng gói thành skill này ("để sau này anh đưa link vào em hãy tự làm luôn").
- Dự án mẫu: `docs/crew/research/reel-buildwithomkar-prompt-pyramid/` (khung, lời, QC v1→v4 đầy đủ).
- Đã đăng: YouTube https://www.youtube.com/shorts/oSwQEstU880 (post `50ac5c04-…`). FB + IG hẹn 08:00 1/12 (post `d8b6911a-…`) vì hôm đó hai kênh đã đủ 2 bài.

**Quyền đăng (anh Tony chốt 30/11/2026):** gửi link tức là đồng ý làm và đăng lên mọi kênh của KOL. Không cần hỏi duyệt lại, nhưng **phải QC đạt** mới đăng ("đăng ngay" vẫn qua QC). QC trượt sau 2 vòng sửa thì dừng và gửi anh contact sheet kèm lỗi. Ghi nguồn ý tưởng trong caption ("Ý tưởng: @chủ-kênh-gốc").

## Bộ file
Skill ở `~/.claude/skills/reel-tu-link-trong-docon/`, sao lưu ở `~/Github/freedom_os/skills-local/claude/reel-tu-link-trong-docon/`. Chạy mọi lệnh từ `~/Github/freedom_os`. Dự án đặt ở `docs/crew/research/reel-<chủ-kênh>-<chủ-đề>/` (đúng độ sâu này để `lam-giong.sh` tìm ra repo).

| File | Làm gì |
|---|---|
| `scripts/tai-goc.sh <link> <dự án>` | Tạo dự án từ `mau-du-an/`, tải video gốc (yt-dlp), caption gốc, `goc/sheet.jpg` (16 khung xem cảnh), `goc/moc-16.txt` (16 mốc giây cho QC), tách lời gốc từng chữ bằng whisper (`work/goc-words.json`, `work/goc.srt`). |
| `mau-du-an/mau/khung-vi-du-prompt-pyramid.html` | Khung HyperFrames mẫu (thẻ, Genbot, phụ đề ô đen, nền warp chuyển động, sao lấp lánh, loé chuyển cảnh). Chép thành `mau/khung.html` rồi dựng lại cảnh theo video mới. |
| `mau-du-an/mau/doan-vi-du.json` | Mẫu `vi/doan.json`: mỗi đoạn = 1 câu gốc, gồm `goc`, `bat_dau`, `het_cho`, `doc` (chữ cho máy đọc, từ tiếng Anh viết theo âm), `hien` (cụm phụ đề, `từ` = tô cam). |
| `mau-du-an/nen/` | `lenh.json` (prompt 3 nền vũ trụ cam, không chữ, chừa dải giữa yên) và `warp-sao-mac-dinh.png` (mẫu 3 anh chốt). |
| `scripts/tao-nen.mts` (trong dự án) | Tạo nền 9:16 bằng ChatGPT Images, gói ChatGPT, 0đ thêm. Đếm lượt ở `luot.json`. |
| `scripts/lam-nen.py` | Phóng nền lên 1296×2304, nâng sáng (gamma 0,93), tách lớp vệt rìa để loé. |
| `scripts/lam-giong.sh` | Một lệnh: đọc lời VieNeu → đặt giọng đúng giây câu gốc + mốc phụ đề → ghép phụ đề vào khung → render → trộn nhạc −16 LUFS. `--preset "Hải Đăng"` (mặc định), `--trong` (giọng thật anh Trọng khi có mẫu), `--giu-giong` (chỉ dựng lại hình), `--ra <tên>`, `--tieng <mp4>`. |
| `scripts/contact_sheet.py <khung> <tiền tố> <ra.png> <16 mốc>` | Ghép 16 khung QC. |
| `mau-du-an/vi/dang.json` | Cấu hình đăng: kol, file video, tiêu đề, pillar, hashtag, kênh. |
| `scripts/dang-reel.mjs <dự án> [--chi kênh]` | Đăng qua KOL Studio. Chặn nếu `qc.md` thiếu `KẾT LUẬN QC: ĐẠT` hoặc đã đăng. Mỗi kênh 1 bài, **đăng ngay cả 3 kênh cùng lúc** (luật anh Tony 30/11): script tạm bỏ giãn cách và trần bài/ngày của các kênh, đợi bộ đăng nhận bài rồi khôi phục. |
| `scripts/kiem-tra.mjs <dự án \| postId…>` | Trạng thái, giờ, link từng kênh. |

## Quy trình (ai làm)
1. **Chốt KOL** (Elon). Skill này chỉ cho `trongdocon`. Nếu anh Tony muốn reel cho kênh Tony Trieu hay Genie thì dùng `reel-tony` / `reel-genie`, không dùng skill này. Kênh mặc định: mọi kênh KOL đang nối (FB + IG + YouTube).
2. **Tải gốc** (Elon): `tai-goc.sh`. Tải lỗi thì thử `--cookies-from-browser chrome`, vẫn lỗi thì báo đúng lỗi và dừng. Video dài hơn 3 phút sẽ không thành Short; báo anh trước khi làm.
3. **Dựng bản Việt** (giao **Casey · Editor** bằng coordinate_bots, kèm link, KOL, đường dẫn dự án và skill này). Casey:
   - Dịch sát ý, đủ mọi câu, tự nhiên, đúng giọng KOL → `vi/doan.json`. Câu Việt phải đọc vừa ô thời gian câu gốc (tua tối đa 1,15×; dài hơn thì rút lời).
   - Dựng lại **mọi cảnh** của gốc trong `mau/khung.html` (cùng thứ tự, cùng ý, cùng nhịp), chữ trên hình dịch sang tiếng Việt. Logo, linh vật, avatar và handle của kênh gốc thay bằng **Genbot** (`comp/assets/genbot.png`). Không dùng logo Claude làm linh vật; chữ "Claude" vẫn viết được. **Biểu tượng của từng sản phẩm/plugin/app trong gốc thì giữ nguyên hình thật** (cắt từ khung gốc rõ nhất bằng ffmpeg → `comp/assets/icon/`), không thay bằng chữ viết tắt; ô nào gốc là chữ thì giữ chữ.
   - Nền: mặc định `nen/warp-sao-mac-dinh.png` qua `lam-nen.py`. Cần nền mới thì dùng ChatGPT Images (`tao-nen.mts`, ≤3 lượt).
   - Chạy `scripts/lam-giong.sh --ra final` → `vi/reel-final.mp4`; làm thêm `vi/contact-sheet.png` và ghi `qc.md`.
4. **Caption** (Elon viết, hoặc Jimmy nếu cần giọng sâu): `vi/caption.md`, dòng đầu `# Tiêu đề`. Dịch ý caption gốc sang giọng KOL, kèm CTA lưu/chia sẻ, dòng `Ý tưởng: @chủ-kênh-gốc`. Câu nhắc tới nguồn (Anthropic, OpenAI…) phải kiểm trên trang gốc và viết vừa đúng mức bằng chứng. Không CTA "comment từ khoá" khi chưa cài tự trả lời. Không tự viết dòng công bố AI (KOL Studio tự thêm). Điền `vi/dang.json`.
5. **QC** (Elon tự soi, không tin báo cáo suông): xem contact sheet, mở vài khung cỡ thật, đối chiếu checklist dưới. Đạt thì ghi `KẾT LUẬN QC: ĐẠT` cuối `qc.md`. Lỗi thì giao Casey sửa (rework), tối đa 2 vòng.
6. **Đăng** (Elon): `dang-reel.mjs`. Không tự bỏ luật kênh.
7. **Báo anh** sau 1–2 phút: `kiem-tra.mjs` → link từng kênh hoặc giờ hẹn. Kênh còn hẹn giờ thì đặt một lần kiểm tra lại sau giờ hẹn 10 phút để gửi link.

## Luật hình và tiếng (rút từ bản chuẩn)
- Dọc 1080×1920, 30 fps, dài bằng gốc. Giữ đủ chủ thể, chữ trong vùng an toàn.
- Hệ màu Trọng Docon: nền tối ấm, chữ kem `#f7f1e7`, nhấn Freedom Orange `#FA4616`, font Be Vietnam Pro. Thẻ `#141210` để tách khỏi nền warp (tách ≥ 1,17).
- Nền đủ sáng (độ sáng TB ~45–48); anh từng chê "hơi tối". Nền chuyển động nhẹ: zoom 100→110 %, vệt loé ở chuyển cảnh, sao lấp lánh. Không chớp gắt.
- Ảnh (nền, minh hoạ) chỉ dùng **ChatGPT Images (GPT Image 2) qua gói ChatGPT**, không API trả phí. Phần dựng chuyển động bằng HyperFrames như bản chuẩn.
- Giọng: VieNeu chạy máy, preset **"Hải Đăng"** cho tới khi anh Trọng gửi mẫu giọng thật (`kol-reel/kol/trong-docon/giong-mau/*.wav` → `--trong`). Nhạc nền CC0 `work/nhac/chill-lofi.mp3`, tự nhỏ khi có giọng, −16 LUFS.

## Checklist QC (ghi vào `qc.md`)
- [ ] 1080×1920, có tiếng, dài bằng gốc (±0,1 s).
- [ ] Đủ mọi câu và mọi cảnh của gốc, đúng thứ tự; dịch đúng ý.
- [ ] **Tiếng Việt đúng 100%** trên hình và phụ đề: đọc từng ô phụ đề, đủ dấu, không dính, không méo. Không sót chữ tiếng Anh thừa (trừ tên riêng, thuật ngữ).
- [ ] Giọng khớp phụ đề, không câu nào tua quá 1,15× hay đè sang câu sau, không đọc sai từ tiếng Anh.
- [ ] Mọi biểu tượng sản phẩm/plugin trong gốc có mặt đúng ô, đúng thứ tự (so lưới gốc với bản Việt cạnh nhau).
- [ ] Không còn logo, handle, watermark của kênh gốc; Genbot đúng hình (thân cam đậm, mặt đen, mắt kem, anten vàng).
- [ ] Tương phản: chữ kem ≥ 7, chữ cam lớn ≥ 3; xem 8 khung ở cỡ điện thoại 390 px.
- [ ] Không khung chớp gắt; âm −16 LUFS ±1.
- [ ] Caption đúng giọng, có ghi nguồn ý tưởng, câu về nguồn ngoài đã kiểm, hashtag hợp lý.
- [ ] Số lượt GPT Image.
- [ ] Dòng cuối: `KẾT LUẬN QC: ĐẠT` hoặc `KẾT LUẬN QC: CHƯA ĐẠT – <lỗi>`.

## Kênh và luật (30/11/2026)
| KOL | Facebook | Instagram | YouTube |
|---|---|---|---|
| `trongdocon` | Trong 2Brain (≤2 bài/ngày) | @trongdocon (≤2 bài/ngày, cách ≥180 phút) | @trongdocon |

YouTube: video dọc ≤3 phút tự lên Short, tiêu đề tự thêm " #Shorts".

## Lỗi đã gặp
- Đăng gộp 3 kênh một bài: một kênh hết suất là cả bài bị từ chối (409 "ngày 30/11 đã đủ 2 bài"). Vì vậy `dang-reel.mjs` tách mỗi kênh một bài.
- `importAssetFromUpload` chuyển (move) file, nên luôn đưa bản sao (script đã làm).
- Kho đính kèm của app đầy (512 MB) thì không gửi file kèm được; gửi link file thay.
- ChatGPT Images ra tối đa ~941×1672: muốn nét khi zoom thì phóng bằng `lam-nen.py`, không tốn lượt tạo lại bản HD.
- Màu thẻ cũ `#2f2b26` chìm vào nền warp (tách 1,01–1,12) → đổi `#141210`.
- `dat_giong.py`, `tron.py`, `lam-giong.sh` tự lấy độ dài từ `goc/goc.mp4`; `contact_sheet.py` nhận 16 mốc từ `goc/moc-16.txt`.
- 30/11 reel 30 plugin: brief của Elon cho phép đổi icon plugin thành chữ viết tắt → anh Tony bắt lỗi sau khi đã đăng IG. Biểu tượng sản phẩm phải giữ hình gốc; chỉ logo/linh vật của kênh gốc mới thay bằng Genbot.

- (30/11) Ô nào video gốc chỉ ghi chữ viết tắt vẫn phải có logo thật: lấy từ repo/website chính chủ (logo, app icon, favicon); không có thì dùng avatar chủ repo. Đặt tên file icon không trùng nhau khi bỏ qua hoa thường (macOS: AR.png đè Ar.png).
