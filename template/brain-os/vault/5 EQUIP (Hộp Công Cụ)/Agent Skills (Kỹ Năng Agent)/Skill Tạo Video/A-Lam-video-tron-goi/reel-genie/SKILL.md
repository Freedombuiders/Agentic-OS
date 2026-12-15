---
name: reel-genie
description: Làm Reel / TikTok 9:16 cho KOL Genie của Freedom OS (người dẫn ảnh thật, KOL ảo AI Bestie, giọng Christine) — đưa link Reel mẫu (hoặc chủ đề), ra video hoàn chỉnh có giọng, nhép môi, bìa hook, outro, lưu thẳng vào thư viện KOL Genie trong KOL Studio. Lối tắt của skill mkt-reel-nhan-vat với cấu hình KOL nạp sẵn. Dùng khi người dùng nói "làm video cho Genie", "Reel Genie", "video giống Reel này cho Genie", gọi /reel-genie, hoặc template AI Video Studio "Reel — Genie".
---

# Reel cho Genie

Lối tắt: chạy skill **mkt-reel-nhan-vat** (`~/.claude/skills/mkt-reel-nhan-vat/SKILL.md`) với KOL `genie` đã chọn sẵn.

## Đầu vào

| | Bắt buộc | Ví dụ |
|---|---|---|
| Link Reel mẫu **hoặc** chủ đề | một trong hai | link Facebook / TikTok / YouTube Shorts · "5 app AI trả phí có bản miễn phí" |
| Chữ khoá bình luận | không (AI đề xuất a / b / c) | KỸ SƯ |
| "làm luôn" | không — có thì bỏ bước duyệt lời trước khi tạo giọng | |

Thiếu cả link lẫn chủ đề → hỏi một câu kèm a / b / c (vd 3 chủ đề từ `node ~/Github/freedom_os/dist/kol-cli.js ideas`).

## Làm

1. `source ~/Github/freedom_os/kol-reel/env.sh` · `KOL=genie` · đọc `$KOL_REEL/kol/genie/kol.json` và `thuong-hieu.md`.
2. Đọc `~/.claude/skills/mkt-reel-nhan-vat/SKILL.md` rồi `references/freedom-os-kol.md`; làm đủ quy trình (bước 0 → 10) với cấu hình KOL đó.
3. Sau khi xuất: **lưu vào thư viện KOL Genie** (`freedom-os-kol.md` mục *Sau khi xuất*), báo id tài sản. Tạo bài chờ duyệt chỉ khi người dùng bảo.

Báo lại: thư mục video, thời lượng, dung lượng, LUFS, id tài sản, chỗ chưa nghe bằng tai, a / b / c bước tiếp.
