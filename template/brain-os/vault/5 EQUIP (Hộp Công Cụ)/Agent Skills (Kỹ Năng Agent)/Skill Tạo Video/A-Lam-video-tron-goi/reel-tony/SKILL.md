---
name: reel-tony
description: Làm Reel / TikTok 9:16 cho KOL Tony Trieu của Freedom OS (nhân vật hoạt hình vẽ từ chân dung thật, giọng thật của Tony) — đưa link Reel mẫu (hoặc chủ đề), ra video hoàn chỉnh có giọng, nhép môi, bìa hook, outro, lưu thẳng vào thư viện KOL Tony Trieu trong KOL Studio. Lối tắt của skill mkt-reel-nhan-vat với cấu hình KOL nạp sẵn. Dùng khi người dùng nói "làm video cho Tony Trieu", "Reel Tony Trieu", "video giống Reel này cho Tony Trieu", gọi /reel-tony, hoặc template AI Video Studio "Reel — Tony Trieu".
---

# Reel cho Tony Trieu

Lối tắt: chạy skill **mkt-reel-nhan-vat** (`~/.claude/skills/mkt-reel-nhan-vat/SKILL.md`) với KOL `tony-trieu` đã chọn sẵn.

## Đầu vào

| | Bắt buộc | Ví dụ |
|---|---|---|
| Link Reel mẫu **hoặc** chủ đề | một trong hai | link Facebook / TikTok / YouTube Shorts · "5 app AI trả phí có bản miễn phí" |
| Chữ khoá bình luận | không (AI đề xuất a / b / c) | KỸ SƯ |
| "làm luôn" | không — có thì bỏ bước duyệt lời trước khi tạo giọng | |

Thiếu cả link lẫn chủ đề → hỏi một câu kèm a / b / c (vd 3 chủ đề từ `node ~/Github/freedom_os/dist/kol-cli.js ideas`).

## Làm

1. `source ~/Github/freedom_os/kol-reel/env.sh` · `KOL=tony-trieu` · đọc `$KOL_REEL/kol/tony-trieu/kol.json` và `thuong-hieu.md`.
2. Đọc `~/.claude/skills/mkt-reel-nhan-vat/SKILL.md` rồi `references/freedom-os-kol.md`; làm đủ quy trình (bước 0 → 10) với cấu hình KOL đó.
3. Sau khi xuất: **lưu vào thư viện KOL Tony Trieu** (`freedom-os-kol.md` mục *Sau khi xuất*), báo id tài sản. Tạo bài chờ duyệt chỉ khi người dùng bảo.

Báo lại: thư mục video, thời lượng, dung lượng, LUFS, id tài sản, chỗ chưa nghe bằng tai, a / b / c bước tiếp.
