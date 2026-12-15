---
name: clip-youtube
description: Lấy transcript (lời thoại) YouTube thành file Markdown bằng bản Obsidian Web Clipper tự sửa của Hoàng (repo ~/Developer/GitHub/obsidian-clipper, nhánh channel-clip) — Hoàng dán link kênh (youtube.com/@…) thì lấy hết video dài của kênh, dán link video lẻ (watch?v=, youtu.be, shorts) thì lấy đúng các video đó; mỗi video một file .md có frontmatter + transcript chia mốc giây, kèm file danh sách. Chạy ẩn bằng Chrome for Testing, không bấm tay, không API trả phí; chạy được trên Mac và máy Windows tony-window. Dùng khi Hoàng gửi link YouTube và nói "clip kênh này", "clip cả kênh", "lấy transcript", "lấy hết video của kênh", "clip mấy video này", "đếm kênh này bao nhiêu video", "tải transcript", "chạy tiếp clip kênh", kể cả khi chỉ dán link kênh / video kèm "clip đi". Không dùng để tải file MP4 (việc của mkt-tai-video), không bóc framework từ hình (boc-framework-video).
---

# Clip YouTube → Markdown có transcript

Một lệnh duy nhất, đưa bao nhiêu link cũng được:

```bash
node <thư mục skill>/scripts/clip.mjs <link> [<link> ...] [--count] [--resume] [--dest <thư mục>] [--name "<Tên kênh>"] [--file <tệp có link>]
```

| Hoàng dán | Script làm |
|---|---|
| Link kênh `youtube.com/@handle` (hay `/channel/UC…`, `/c/…`) | Tự cuộn tab **Videos**, lấy hết video dài, lưu từng video |
| Link kênh + `/shorts` hoặc `/streams` | Lấy tab Shorts / Live thay cho tab Videos |
| Link video lẻ (`watch?v=` · `youtu.be/` · `/shorts/<id>` · `/live/<id>`) | Gom theo kênh (oEmbed của YouTube, miễn phí), mỗi kênh chạy một lượt |
| `--count` | Chỉ đếm số video của kênh, không lưu gì |
| `--resume` | Chạy tiếp lượt trước bị đứt, bỏ qua video đã lưu |
| `--file <tệp>` | Đọc link trong một tệp (CSV, text, note) |

**Nơi lưu mặc định** (`--dest` để đổi):
- **Windows (tony-window):** `G:\My Drive\YouTube Transcripts\<Tên kênh>\`. Google Drive tự đồng bộ về Mac.
- **Mac:** `~/Developer/GitHub/tony-brain/_ASSETS/Others/<Tên kênh>/` (luật 10XOS 5.10: tệp gốc nằm ở `_ASSETS`).
- Không có hai chỗ trên thì dùng `~/Downloads/YouTube Transcripts/<Tên kênh>/`.

Mỗi thư mục kênh có các file `<Tiêu đề video>.md` và `<Kênh> - Video list.md`.

## Luật — không được phá

1. **Không ghi đè.** Script không chép đè file đã có (giữ bản cũ, báo số file giữ). Nếu file danh sách trùng tên thì lưu bản mới có thêm mốc giờ.
2. **Không tạo note tri thức.** Không tạo LN, FN, SC hay note 30 cho từng video. Muốn phân tích cả kênh thành một LN thì làm theo `scripts/channel-analysis/README.md` trong repo clipper, và **chỉ khi Hoàng bảo**. Chạy thử 1 lô, báo chi phí token thật trước.
3. **Không đăng, không chia sẻ** transcript ra ngoài. Không gọi API trả phí.
4. **Kênh lớn (> 200 video) thì `--count` trước**, báo Hoàng số video và thời gian ước tính (≈ 24 video/phút) rồi mới chạy hết. Kênh nhỏ hơn thì cứ chạy.
5. **Báo cáo trung thực:** chép nguyên dòng `Finished: X saved, Y without transcript, Z failed, W skipped` cùng đường dẫn thư mục. Có lỗi thì nói rõ, không làm tròn thành "xong".
6. Viết tiếng Việt; hỏi Hoàng luôn kèm a / b / c.

## Các bước

1. **Chọn máy.** Hoàng nói "trên máy Windows" / "tony-window", hoặc phiên này đang chạy trên Windows → chạy ở đó. Ngồi trên Mac mà cần chạy bên Windows thì gọi qua SSH (`ssh tony-window`, shell mặc định là `cmd`):
   ```bash
   ssh tony-window "node C:\Users\HOANG\.claude\skills\clip-youtube\scripts\clip.mjs <link> ..."
   ```
   Kênh lớn chạy lâu thì để lệnh chạy nền (`run_in_background`).
2. **Chạy** `scripts/clip.mjs` với đúng các link Hoàng dán. Link có đuôi `?si=…`, `&t=…` vẫn được; script tự lọc link ra khỏi câu.
3. **Kiểm kết quả:** đếm file `.md` trong thư mục kênh (trừ file danh sách), so với số `saved`. Mở thử 1 file xem có mục `## Transcript`.
4. **Báo Hoàng:** số video lưu được · số video không có transcript · số lỗi · đường dẫn thư mục. Nếu có lỗi YouTube chặn (dừng sau 5 lỗi liên tiếp) → chờ vài phút rồi chạy lại với `--resume`.

## Khi hỏng

| Báo lỗi | Sửa |
|---|---|
| `Không thấy repo clipper` | Repo phải ở `~/Developer/GitHub/obsidian-clipper` (Windows: `C:\Users\HOANG\Developer\GitHub\obsidian-clipper`), hoặc đặt `CLIPPER_REPO=<đường dẫn>` |
| `Chưa build extension` | `cd <repo> && npm install && npm run build:chrome` |
| `Chrome for Testing not found` | `npx -y playwright@1.56.1 install chromium` (Google Chrome thường không nạp extension bằng dòng lệnh được) |
| `extension did not load` | Build lại `dist/`; kiểm có đúng nhánh `channel-clip` |
| Nhiều video `without transcript` | Video không có phụ đề (kể cả phụ đề tự động). Đây không phải lỗi script |
| Dừng giữa chừng, báo YouTube chặn | Chờ 5–10 phút → chạy lại cùng lệnh, thêm `--resume` |

## Ghi chú kỹ thuật

- Script gọi `scripts/channel-clip/run-channel.mjs` của repo clipper: mở Chrome for Testing chạy ẩn có nạp `dist/`, rồi điều khiển trang *Clip cả kênh* qua DevTools Protocol (giao thức điều khiển Chrome). Template là **Default**, cho ra frontmatter `title · source · author · published · created · description · tags` và transcript chia đoạn có mốc giây.
- Thư mục tạm: `<tmp>/clip-youtube/<kênh>/`, cùng hồ sơ trình duyệt `profile-<kênh>` để `--resume` nhớ được video đã lưu.
- Đã chạy thật trên Windows ngày 25/11/2026: 1 video lẻ (lưu được, có transcript) · đếm kênh Rick Astley (138 video, 7 giây). Trên Mac trước đó: Dan Martell 761/761 video, 0 lỗi, 32 phút · Starter Story 73/73 video (chế độ danh sách), 0 lỗi, 5 phút.
- Mã clipper **chưa commit** và chưa có trên GitHub. Hai bản ở Mac và Windows là hai bản chép tay, nên sửa mã ở máy nào thì chép sang máy kia.