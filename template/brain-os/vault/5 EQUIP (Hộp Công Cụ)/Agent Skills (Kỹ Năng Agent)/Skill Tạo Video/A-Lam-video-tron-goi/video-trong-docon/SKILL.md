---
name: video-trong-docon
description: Tạo video Trọng Docon trọn gói theo khuôn đã đăng ngày 04/12/2026 (reel Google "5 công cụ code AI" và reel OpenJarvis Stanford). Anh Trọng/anh Tony gửi 1 link reel (Instagram/Facebook/TikTok/YouTube Shorts) hoặc chủ đề kèm "làm video này cho anh", "tạo video Trọng Docon", "làm giống video Jarvis/Google". Đội làm bản tiếng Việt bám sát gốc, gồm anh Trọng nói (Google Flow, asset:Trong Docon) ở nửa dưới, motion graphic tone đen cam v6 ở nửa trên, quay trang thật, logo thật, giọng VieNeu "Hải Đăng" khớp khẩu hình, thumbnail GPT Image 2, quà Whop và từ khoá tự trả lời. Đưa anh duyệt, rồi đăng FB + IG + YouTube cùng lúc kèm thumbnail. Thay cho khuôn Genbot vũ trụ cũ của reel-tu-link-trong-docon.
---

# Video Trọng Docon · khuôn v6 đen cam + anh Trọng Flow · trọn gói

**Bản chuẩn.** Hai video đã đăng ngày 04/12/2026, anh Trọng duyệt ("ok rồi đó hãy phủ các kênh cho anh đi, phủ luôn, nhớ kèm Thumnail"):
- **OpenJarvis Stanford** (68,4 s): `videos/reel/trong-docon/2026-12-04/openjarvis-stanford/`. Đây là mẫu chính, bộ dựng `mau-build/` chép từ dự án này.
  - FB: https://www.facebook.com/PAGE_ID/videos/1202851838990434
  - IG: https://www.instagram.com/reel/DghInagpkRX/
  - YT: https://www.youtube.com/shorts/FNhV1301TU0
- **Google 5 công cụ code AI** (50,4 s): `videos/reel/trong-docon/2026-12-04/google-cong-cu-ai-mien-phi/`. Dự án này có thumbnail v7b và quay 8 trang thật.

**Quyền.** Mặc định làm xong thì **đưa anh duyệt rồi mới đăng**, nếu anh dặn vậy như ở video Jarvis. Khi anh đã nói "đăng luôn" hoặc "phủ các kênh", QC đạt là đăng. "Đăng ngay" vẫn phải qua QC.

## Bộ file
Skill ở `~/.claude/skills/video-trong-docon/`, sao lưu ở `~/Github/freedom_os/skills-local/claude/video-trong-docon/`. Chạy mọi lệnh từ `~/Github/freedom_os`. Dự án đặt ở `videos/reel/trong-docon/<YYYY-MM-DD>/<chủ-đề>/`.

| File | Làm gì |
|---|---|
| `scripts/tai-goc.sh <link> <dự án>` | Tạo dự án, chép `mau-build/` vào `build/`. Tải gốc bằng yt-dlp, tách `goc/goc.srt` bằng whisper, làm `goc/sheet.jpg` (16 khung). |
| `mau-build/voice/tts.py` + `lines.json` | VieNeu-TTS v3 Turbo, 0 đồng. Mỗi câu có `id`, `v` (giọng), `hien` (chữ phụ đề), `doc` (chữ cho máy đọc, tên tiếng Anh viết theo âm). Chạy: `python -I tts.py lines.json seg [ID…]`. |
| `mau-build/clips.json` | Tên clip → đường dẫn mp4. `T1…Tn` là cảnh anh Trọng từ Flow, `BG` là nền tối cho cảnh lồng tiếng. |
| `mau-build/lam_base.py` | Cảnh `talk`: dò khoảng nói của clip Flow (silencedetect), co giãn câu TTS (atempo 0,8–1,25) cho khớp khẩu hình, bỏ tiếng Flow. Cảnh `vo`: giọng giữ tốc độ. Nối bằng xfade. Ra `out/base.mp4`, `voice.wav`, `plan.json`. Sửa bảng `SEGS`, `GAP`, `EXTRA` theo video mới. |
| `mau-build/lam_comp.py` | Sinh `hf/index.html` (HyperFrames). Gồm khung anh Trọng viền cam, motion graphic phía trên, phụ đề kem có ô cam (`*từ*` = ô cam, `\|` = ngắt cụm; có assert khớp chữ với `lines.json`), Genbot góc phải trên, footer "TRỌNG DOCON · AGENTIC OS". Khối dùng lại: `browser()`, `trong_frame()`, `center()`, `orb()`, `hub()` (sơ đồ logo + tích ✓), `jcard()`. Phần cảnh `s01…s09` viết lại theo video mới. |
| `mau-build/rec_trang.cjs` | Quay trang web THẬT bằng Playwright 30 fps: cuộn, con trỏ, highlight cam đúng chữ trong trang, gõ chữ. Khai báo trong `SHOTS`. Bản Google có 8 cảnh mẫu, đang để trong comment. |
| `mau-build/hf/assets/` | Font Be Vietnam Pro, `brand/genbot.png`, `brand/freedom-on-ink.svg`. Logo app bỏ vào `hf/assets/logos/`. |
| `mau-build/v6.css.txt` | CSS khuôn v6. |
| `mau/` | Mẫu `caption`, `dang.json`, `qc.md`, `nguon.md`, `thumbnail-prompt`, quà Whop (`qua-vi-du-jarvis.md`), contact sheet và thumbnail của bản chuẩn. |
| `scripts/dang-reel.mjs <dự án> [--chi kênh]` | Đăng qua KOL Studio, mỗi kênh một bài, **cùng lúc** (tạm bỏ giãn cách/trần bài rồi khôi phục). Script chặn khi thiếu `KẾT LUẬN QC: ĐẠT`, thiếu `vi/thumbnail.png`, hoặc đã đăng. Chép bìa theo postId vào `docs/crew/research/bia-reel-trong-docon/` để IG/YT nhận cover. |
| `scripts/doi-bia.mjs <dự án> [--chi kênh]` | Sau khi đăng: đặt bìa Facebook (FACEBOOK_SET_VIDEO_THUMBNAIL) và đọc lại, kiểm bìa IG, đặt lại bìa YouTube khi lần đầu lỗi. Kết quả ghi vào `work/dang.json`. |
| `scripts/kiem-tra.mjs <dự án>` | Trạng thái và link từng kênh. |

## Quy trình (ai làm)
1. **Tải gốc** (Elon): `tai-goc.sh`. Tải lỗi thì thêm `--cookies-from-browser chrome`. Gốc dài hơn 3 phút thì báo anh trước.
2. **Kiểm dữ kiện** (Elon hoặc Casey): mở trang chính chủ của sản phẩm (repo, docs, blog), kiểm số sao, giá, tình trạng còn chạy. Số cũ hoặc sai trong gốc thì sửa theo nguồn. Ví dụ: "15K sao" sửa thành "20 nghìn sao"; Opal đã đóng 17/11. Ghi vào `nguon.md`.
3. **Thumbnail** (giao **Jony · Design**, chạy song song): GPT Image 2 qua Codex trong gói ChatGPT, theo hệ v7b (`mau/thumbnail-prompt-vi-du.txt`).
   - Nền đen ấm `#141210`, chữ kem `#f7efd9`, nhãn cam xé mép `#fa4616`, hook tối đa 3 dòng, có dấu đúng.
   - Mặt thật anh Trọng (khung podcast từ `kol-reel/kol/trong-docon/chan-dung.png`), Genbot cạnh vai, logo thật thay bằng bản cắt pixel từ logo-sheet.
   - Giữ trọn hook và mặt trong khung cắt giữa 1:1 và 3:4. Cần thì dời cả hình xuống khoảng 80 px và lưu bản gốc là `thumbnail-jony-goc.png`.
   - Nên làm 2–3 phương án để anh chọn.
4. **Dựng** (giao **Casey · Editor** bằng coordinate_bots, kèm link, đường dẫn dự án và skill này). Casey làm:
   - **Lời:** dịch đủ mọi câu, xưng "mình", gọi "bạn", vào `vi/doan.json` và `build/voice/lines.json`. Từ tiếng Anh trong `doc` viết theo âm, ví dụ Cờ-lốt Code, Gi-meo, Gu-gồ, Git-hấp.
   - **Cảnh anh Trọng:** Google Flow, `reference_images: ["asset:Trong Docon"]` (project ca93e6c7), Omni 1.2 Flash 9:16. Bối cảnh: ngồi cận nửa thân trên trước micro podcast, phòng xám sáng, nói tự nhiên.
     - Mỗi cảnh nói một clip. Tải bản upscale 1080×1920, bỏ tiếng Flow. Ghi job id và credit vào `nguon.md` (khoảng 15–30 credit một clip, gói ULTRA).
     - Không có chữ hay phụ đề in sẵn. Mặt đồng nhất giữa các clip.
     - Flow chặn CTA có từ "bình luận" ("unusual activity" hoặc chính sách): dùng câu trung tính cho hình rồi lồng giọng CTA, hoặc dùng lại một clip trước và ghi rõ trong QC.
   - **Giọng:** anh Trọng đọc bằng VieNeu "Hải Đăng". Giọng nhân vật phụ (trợ lý, máy) dùng giọng khác, ví dụ "Minh Đức" qua lọc `JARVIS_AF` trong `lam_base.py`.
   - **Hình động:** quay trang thật bằng `rec_trang.cjs`. Logo app phải là logo thật từ nguồn chính chủ (gstatic, favicon, app icon của macOS), đối chiếu trong `qc/logo-sheet.png`. Dựng lại **mọi cảnh gốc, đúng thứ tự**. Không dùng hình, mặt, giọng, handle hay watermark của kênh gốc. Không dùng logo Claude, Marvel hay nhân vật có bản quyền.
   - **Build:** `python lam_base.py` → `python lam_comp.py` → `npx hyperframes@0.8.156 render` → mux AAC 192k, −16 LUFS.
   - **Thành phẩm:** `trong-docon-<chủ-đề>.mp4`, `qc/contact-sheet.jpg`, `nguon.md`, `qc.md`.
   - Không đăng, không hẹn đăng.
5. **Quà + từ khoá** (Elon, làm trong lúc chờ dựng):
   - Viết quà đúng chủ đề vào `docs/crew/research/qua-<chủ-đề>-trong-docon/`, theo mẫu `mau/qua-vi-du-jarvis.md`: cách cài, lệnh dùng ngay, lưu ý chi phí và an toàn.
   - Mở kiểm từng link trong quà (HTTP 200).
   - Đăng quà lên Whop: business biz_w2sAm5I5IAmuA3, forum Gifts exp_F59XtawpxJyVmi, tiêu đề "🎁 <TỪ KHOÁ> · …".
   - Tạo mẫu tự trả lời: `POST /api/fb/comments/templates` (Page Trong 2Brain PAGE_ID). Thêm cả các biến thể gõ sai của từ khoá. Nội dung gửi link nhóm Zalo https://zalo.me/g/zcagvt7uttem3vjoqere, không gửi thẳng link Whop.
   - Thử bằng `/api/fb/comments/test`: đúng từ khoá thì ra mẫu mới, từ khoá cũ vẫn ra mẫu cũ, câu không liên quan thì không khớp.
   - Quà chưa đạt thì chưa bật từ khoá.
6. **Caption** (Elon): `vi/caption.md`, dòng đầu `# Tiêu đề`.
   - Hook, giá trị, CTA "Bình luận <TỪ KHOÁ>", dòng "Ý tưởng: @chủ-kênh-gốc", hashtag `#TrongDocon #AgenticOS …`.
   - Nói đúng mức chi phí, ví dụ "bộ não AI 0 đồng", và nêu rõ phần nào cần trả phí hoặc API key.
   - **Không** có dòng công bố AI, không #AIGenerated.
   - Điền `vi/dang.json`, chép thumbnail đã chốt thành `vi/thumbnail.png`.
7. **QC** (Elon tự soi, không tin báo cáo suông): làm theo checklist dưới, ghi phần "QC cuối của Elon" và dòng `KẾT LUẬN QC: ĐẠT` vào `qc.md`. Còn lỗi thì gửi Casey sửa (rework), tối đa 2 vòng.
8. **Đưa anh duyệt:** gửi đường dẫn video và thumbnail, các mốc cần soát, và những điểm còn phải anh chốt (chữ "0 đồng", cảnh dùng lại, đoạn máy nghe nhầm).
9. **Đăng khi anh đồng ý:** chạy `dang-reel.mjs`, rồi `doi-bia.mjs` ngay sau đó.
   - Bìa FB phải đọc lại thấy `is_preferred`. Tải bìa trên từng kênh về và soát dấu.
   - YouTube hết quota thì đặt một automation chạy `doi-bia.mjs <dự án> --chi youtube` sau 15:05 giờ Việt Nam (giờ quota reset).
10. **Báo anh:** link 3 kênh, tình trạng thumbnail từng kênh, quà và từ khoá đã chạy, câu caption cần lưu ý.

## Khuôn hình (v6 đen cam)
- Video dọc 1080×1920, 30 fps, dài bằng gốc ±3 s, −16 LUFS, không nhạc bản quyền. Chỉ dùng whoosh nhẹ ở chuyển cảnh.
- Nền ink `#141210` có lưới mờ. Chữ kem `#f7efd9`, từ khoá trong ô cam `#fa4616`, font Be Vietnam Pro.
- Cảnh nói: khung anh Trọng viền cam ở nửa dưới, motion graphic ở nửa trên. Anh Trọng đủ đầu, mặt, cằm, vai, không crop mất chủ thể.
- Cảnh lồng tiếng (không có anh Trọng): motion graphic toàn khung, footer "TRỌNG DOCON · AGENTIC OS".
- Genbot nhỏ ở góc phải trên.

## Checklist QC
- [ ] 1080×1920, 30 fps, độ dài hợp lý, −16 LUFS ±1, contact sheet mỗi khoảng 2 s.
- [ ] Đủ mọi câu và mọi cảnh gốc, đúng thứ tự. Đã sửa dữ kiện sai hoặc cũ theo nguồn chính chủ.
- [ ] Tiếng Việt đúng 100% trên hình, phụ đề và thumbnail (đọc từng ô, đủ dấu).
- [ ] Giọng khớp khẩu hình. Nghe lại bằng tai những đoạn có tên tiếng Anh, vì whisper hay nghe nhầm Claude Code, Gmail.
- [ ] Logo thật, đúng app, đúng vị trí (logo-sheet).
- [ ] Không còn hình, giọng, handle, watermark của gốc. Không có chữ Flow in sẵn. Không dùng logo Claude, Marvel.
- [ ] Thumbnail: dấu đúng, logo thật, hook và mặt nằm trọn trong khung cắt 1:1 và 3:4.
- [ ] Caption: CTA đúng từ khoá, ghi nguồn ý tưởng, nói đúng mức chi phí, không dòng công bố AI.
- [ ] Quà đã lên Whop Gifts, link đã kiểm, từ khoá đã bật và thử đạt.
- [ ] Dòng cuối: `KẾT LUẬN QC: ĐẠT` hoặc `KẾT LUẬN QC: CHƯA ĐẠT – <lỗi>`.

## Lỗi đã gặp (04–05/12/2026)
- `dang-reel.mjs` chết với ENOENT ở `work/dang.json` **sau khi bài đã lên**. Đã sửa để script tự tạo `work/`. Script mà lỗi thì đọc DB (`kol_post_targets`) trước, **không chạy lại**, kẻo đăng trùng.
- YouTube từ chối thumbnail vì hết quota API ("exceeded your quota"), video vẫn lên. Quota reset khoảng 15:00 giờ Việt Nam, khi đó chạy `doi-bia.mjs --chi youtube`. Vẫn lỗi thì gửi anh file để đổi tay trong YouTube Studio.
- KOL Studio không đặt bìa Facebook khi đăng, nên luôn phải chạy `doi-bia.mjs`. File bìa FB phải là JPG nằm trong `store/fbstudio/media/`.
- Flow chặn tạo cảnh CTA ba lần ("unusual activity", không trừ credit), hoặc từ chối theo chính sách. Cách xử lý: dùng câu trung tính rồi lồng giọng.
- Whisper nghe "Claude Code" thành "cờ load code" và "Gmail" thành "email". Đây là lỗi của máy nghe, không phải lỗi giọng, nhưng vẫn phải nghe lại bằng tai.
