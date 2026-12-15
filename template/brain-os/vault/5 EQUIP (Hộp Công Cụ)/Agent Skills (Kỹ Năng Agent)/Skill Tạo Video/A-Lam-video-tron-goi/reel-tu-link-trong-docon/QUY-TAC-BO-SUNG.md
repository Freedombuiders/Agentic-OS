---
name: reel-tu-link-trong-docon
description: (KHUÔN CŨ Genbot vũ trụ, 30/11) Từ 05/12/2026 video Trọng Docon mặc định dùng skill video-trong-docon (anh Trọng Flow + tone đen cam v6); chỉ dùng skill này khi anh yêu cầu đúng kiểu Genbot nền vũ trụ cam. Reel cho kênh TRỌNG DOCON (không dùng cho Tony Trieu hay Genie: hai kênh đó có reel-tony, reel-genie). Anh Trọng/anh Tony gửi 1 link reel/video ngắn (instagram.com/reel(s)/…, facebook.com/reel/…, tiktok, YouTube Shorts) kèm "làm video này cho Trọng Docon" hoặc anh Trọng nói "làm video này cho anh" → đội tự làm bản tiếng Việt giữ nguyên toàn bộ nội dung, thay logo/linh vật gốc bằng Genbot, lồng giọng Trọng Docon, nền vũ trụ cam bằng ChatGPT Images, render dọc 9:16, QC, viết caption rồi tự đăng Facebook + Instagram + YouTube Shorts của Trọng Docon qua KOL Studio và báo link. Bài nhiều ảnh dùng carousel-tu-link.
source: person-rule
---

# Reel từ link · Trọng Docon → đăng FB + IG + YouTube · trọn gói

Hướng dẫn đầy đủ và bộ script ở `~/.claude/skills/reel-tu-link-trong-docon/SKILL.md` (sao lưu: `~/Github/freedom_os/skills-local/claude/reel-tu-link-trong-docon/`). Đọc file đó trước khi làm và làm đúng theo.

Chỉ dùng cho KOL `trongdocon`. Reel cho Tony Trieu dùng `reel-tony`, cho Genie dùng `reel-genie`.

Tóm tắt:
1. Elon chạy `scripts/tai-goc.sh <link> docs/crew/research/reel-<chủ-kênh>-<chủ-đề>`.
2. Giao Casey · Editor: dịch đủ mọi câu → `vi/doan.json`, dựng lại mọi cảnh trong `mau/khung.html` (mẫu `khung-vi-du-prompt-pyramid.html`), logo/linh vật gốc → Genbot, nền warp sao cam, giọng VieNeu "Hải Đăng" (tới khi có mẫu giọng anh Trọng: `--trong`), `scripts/lam-giong.sh --ra final`, contact sheet, `qc.md`.
3. Elon viết `vi/caption.md` (ghi "Ý tưởng: @chủ-kênh-gốc", kiểm câu về nguồn ngoài) và `vi/dang.json`.
4. Elon tự QC theo checklist; đạt thì ghi `KẾT LUẬN QC: ĐẠT`, lỗi thì rework Casey tối đa 2 vòng.
5. Đăng `node ~/.claude/skills/reel-tu-link-trong-docon/scripts/dang-reel.mjs <dự án>` (mỗi kênh một bài; kênh hết suất tự hẹn từ 08:00 hôm sau), báo link bằng `kiem-tra.mjs`, kênh hẹn giờ thì đặt kiểm tra lại.

Quyền: anh Tony chốt 30/11/2026 gửi link là đồng ý làm và đăng mọi kênh Trọng Docon, không hỏi lại, nhưng QC phải đạt. Ảnh chỉ dùng ChatGPT Images qua gói ChatGPT, không chi tiền.
