# Bluewind: Thư viện video, Radar đối thủ, KOL AI (dữ liệu thật)

Ba màn trong khung tối `/bluewind/*`, đọc dữ liệu thật, gắn nhãn xanh "Dữ liệu thật":

| Màn | Đường dẫn | Menu |
| --- | --- | --- |
| Thư viện video sản xuất | `/bluewind/factory` | Xưởng Video › Thư viện video |
| Radar đối thủ | `/bluewind/radar` | Radar & ý tưởng › Radar đối thủ |
| KOL AI | `/bluewind/kol` (`?id=kim-ly` mở hồ sơ) | Brand DNA › KOL AI |

Bản mô phỏng cũ vẫn giữ ở `/bluewind/factory-demo` và `/bluewind/radar-demo`, có nhãn "Mô phỏng".

Mã:
- Máy chủ: `apps/server/src/bluewind/showcase.ts` và `showcase-routes.ts`, mount ở `/api/bluewind/showcase`.
- Web: `apps/web/src/features/bluewind-studio/pages/{Library,RadarLive,Kol}.tsx` và `real/api.ts`.

## Dữ liệu nằm ở đâu

Tất cả là file trong `data/`. Bot và AIOS dùng chung, không cần migration.

- **Thư viện video**
  - Mỗi video là một file `<tên video>.meta.json` cạnh file mp4, trong `data/videos/**`. Thư mục bắt đầu bằng `_` bị bỏ qua.
  - Các trường: `title`, `concept`, `date`, `batch`, `color`, `credits`, `source` (video gốc của đối thủ), `team`, `qc`, `hook`, `kol`, `status`, cùng `fileNosub`, `srt`, `poster` (đường dẫn tương đối).
  - Video cũ: chạy `python data/videos/_tools/make_library_meta.py` để ghi lại meta và poster. Thời lượng và poster đọc lại từ mp4, nên chạy lại sau mỗi lần dựng lại.
- **KOL AI**
  - Mỗi KOL một thư mục `data/brain/45 KOL AI/<id>/`.
  - Thư mục gồm `kol.json` (tính cách, giọng, câu cửa miệng, nên/không nên, khối `appearanceLock`) và các ảnh mà kol.json trỏ tới.
  - Ảnh chưa tạo xong thì giao diện hiện ô "đội bot đang tạo".
- **Radar đối thủ**
  - Đọc thẳng Dream 100 (`dream_channels`, `dream_videos`). Kênh được xếp 3 nhóm:
    - `Thương hiệu giày VN`
    - `TikTok Shop & KOC`
    - `Quốc tế retro`
  - Danh sách 48 kênh và nguồn kiểm chứng: `data/brain/50 MARKETING/62 Dream 100 đối thủ giày.{json,md}`.
  - Ảnh bìa video đối thủ được tải một lần về `data/bluewind/thumbs/`, vì link CDN hết hạn.
- **Kịch bản làm lại**
  - Lưu ở `data/bluewind/remakes.json`.
  - Trạng thái chạy theo thứ tự: `de-xuat` → `da-duyet` → `dang-san-xuat` → `xong`. Bị loại thì là `bo`.

## Quy trình hằng ngày

1. **06:30.** Dream 100 tự quét 48 kênh (lịch ở Dream 100, `dream.schedule_*`).
2. **07:00.** Lịch GenBot "Bluewind · Radar sáng" (bot GenBot điều phối):
   - lấy video thắng (`bluewind_radar_top`)
   - phân tích vì sao thắng
   - Chi viết kịch bản, Quang soát hook, chạy `bluewind_kiem_cau_chu`
   - chấm điểm viral và chuyển đổi
   - gửi lên bằng `bluewind_lam_lai_de_xuat`
   Bước này không tốn credit.
3. **Chủ duyệt.** Chủ bấm **Duyệt** ở màn Radar. AIOS gọi ngay lịch "Bluewind · Sản xuất kịch bản đã duyệt". Lịch này cũng tự chạy mỗi 3 giờ, từ 08:00 đến 20:00.
4. **Sản xuất.** Bot làm theo chuẩn 10 reels, trần 25.000 credit mỗi video. Làm xong thì gọi `bluewind_thu_vien_them` để đưa video vào Thư viện, rồi `bluewind_lam_lai_cap_nhat` với trạng thái `xong`.

Mã hai lịch GenBot lưu ở `settings` key `bluewind.showcase.routines`. Sửa nội dung lịch ở AIOS › `/routines`.

## Công cụ MCP cho bot (máy chủ `aios`)

| Công cụ | Dùng để |
| --- | --- |
| `bluewind_radar_top` | Video thắng của đối thủ, xếp theo hệ số outlier |
| `bluewind_lam_lai_de_xuat` | Gửi một kịch bản làm lại vào hàng chờ chủ duyệt |
| `bluewind_lam_lai_ds` / `bluewind_lam_lai_cap_nhat` | Đọc / đổi trạng thái kịch bản |
| `bluewind_thu_vien_them` | Đưa video thành phẩm vào Thư viện |
| `bluewind_kol_ds` | Đọc hồ sơ KOL AI, kể cả khối khoá gương mặt và ảnh tham chiếu |

## Máy Windows: cài để quét được TikTok, Facebook, Instagram

- **TikTok:** `python -m pip install "yt-dlp[default,curl-cffi]"`. File `yt-dlp.exe` phải nằm trong PATH.
- **Facebook, Instagram:** tạo venv `data/scrapers/venv` bằng `python -m venv`, rồi cài các gói trong `scripts/setup-scrapers.sh` bằng `data/scrapers/venv/Scripts/python.exe -m pip install ...`.
- **Sửa mã (ghi chú `[BW]`):** mã scraper gốc viết cho macOS. Đã sửa để nhận `yt-dlp.exe`, `Scripts/python.exe` và `Lib/site-packages`.

## Quy tắc KOL AI

- KOL AI không được nói đã mang, đã thử hay đi giày bao lâu. Câu đó là lời chứng thực bịa.
- Video có KOL AI ghi chữ nhỏ "Nhân vật AI" suốt video.
