# Báo cáo chạy thử quy trình: Kalodata → video chuyển đổi cho Bluewind German Trainer

Ngày 14/12/2026. Phạm vi anh duyệt: sản phẩm German Trainer, dựng 100% bằng AI như quay thật, quét vài chục kênh,
ra 2 video thành phẩm, ghi lại từng bước và đề xuất cải thiện.

## 1. Kết quả

| | Video 1 | Video 2 |
|---|---|---|
| Công thức | A "Cận tay, sờ chất, lật đế" | B "Máy đặt sàn, giày trên chân, hai người trên sofa" |
| Học từ | @nnqa208: 250 triệu đồng / 30 ngày, 936 nghìn view | @hai1m74review: 84,7 triệu đồng, 1,15 triệu view |
| Màu | Be | Be + Hồng |
| Người nói | KOL AI Kim Ly | Kim Ly + một bạn nữ AI |
| File | `san-xuat/bluewind-kalo-01-can-tay-be.mp4` | `san-xuat/bluewind-kalo-02-sofa-be-hong.mp4` |
| Thông số | 28,3 s · 1080×1920 · -13,8 LUFS | 22,9 s · 1080×1920 · -14,1 LUFS |
| Trong Bluewind | `data/videos/bluewind-kalodata-2026-12-14/01` | `.../02` |
| Trạng thái | chờ duyệt | chờ duyệt |

Cả hai video đã nằm trong Thư viện video sản xuất của Bluewind (`/bluewind/factory`), trạng thái "chờ duyệt",
kèm link video gốc trên Kalodata/TikTok để đối chiếu.

## 2. Quy trình đã chạy, từng bước

| # | Bước | Làm gì | Công cụ | Kết quả |
|---|---|---|---|---|
| 1 | Kết nối Kalodata | Cài skill chính thức `kalo` (CLI), anh tự nhập API key, đặt VN / vi-VN / VND | `~/.claude/skills/kalodata` | Chạy được. MCP chưa cài vì máy thiếu `uv`; CLI đủ dùng |
| 2 | Quét thị trường | Bảng xếp hạng video 30 ngày: danh mục Giày nữ, Sneaker nữ, Sneaker thể thao; từ khoá "đức huấn", "đức", "german", "retro", "giày" | `kalo video rank` | 142 video khác nhau từ 84 kênh (`kalodata/tong-hop.json`) |
| 3 | Chọn video thắng | Lọc theo doanh thu, GPM, tỷ lệ view quảng cáo, độ gần với German Trainer | tự lọc | 8 video vào vòng giải mã |
| 4 | Giải mã | Tải 8 video (link ký hạn 5 phút), tách lời bằng Whisper, đếm cắt cảnh, dựng lưới khung | `kalo video url`, ffmpeg, faster-whisper | `kalodata/giai-ma/`: mỗi video có lời, số cảnh, lưới khung |
| 5 | Rút công thức + kịch bản | Gom thành 3 công thức, chọn A và B, viết lời theo luật thương hiệu R1–R7 và luật KOL | | `KICH-BAN.md` |
| 6 | Ảnh khoá | 2 ảnh mở đầu (Kim Ly ở bàn gỗ; hai người trên sofa góc sàn), tham chiếu mặt Kim Ly và ảnh giày thật | 79AI Nano Banana 3 | Đạt ngay lần đầu |
| 7 | Quay AI | 6 clip 10 s có lời tiếng Việt khớp môi, tham chiếu ảnh khoá + ảnh giày | 79AI Omni Flash 1.2, 720p | 5/6 đạt ngay, 1 clip làm lại 1 lần |
| 8 | Kiểm từng clip | So lời với kịch bản (Whisper), soi lưới khung: mặt, giày, tay, chữ lạ | `kiem.py clip` | Xem mục 4 |
| 9 | Dựng | Cắt đầu đuôi, nối 3 clip, phụ đề từng chữ theo giọng có tô vàng từ khoá, chuẩn -14 LUFS, 1080×1920 | `dung.py` | 2 MP4 |
| 10 | Kiểm thành phẩm | Kích thước, âm lượng, phụ đề mỗi lúc một dòng không đè, lưới khung toàn video | `kiem.py thanh-pham` | Đạt |
| 11 | Đưa vào Bluewind | Chép MP4 + ảnh bìa + `*.meta.json` (nguồn Kalodata, credit, QC, KOL) | thư mục `data/videos` | Hiện trong Thư viện, chờ duyệt |

Thời gian: phần sản xuất (bước 6–11) chạy từ 19:30 đến 19:41, khoảng 11 phút (máy chạy, gồm 1 clip làm lại). Phần quét và giải mã (bước 1–5)
mất nhiều thời gian hơn vì phải xử lý lỗi (mục 5).

## 3. Chi phí

| Hạng mục | Trước | Sau | Tiêu |
|---|---|---|---|
| Kalodata (điểm) | 136 | 127,5 | 8,5 điểm ≈ 0,85 USD |
| 79AI (credit) | 139.583,58 | 113.583,58 | 26.000 credit |

Chi tiết 79AI: 2 ảnh Nano Banana 3 × 400 = 800; 7 clip Omni 1.2 10 s × 3.600 = 25.200 (6 clip + 1 làm lại).
Tính trung bình một video thành phẩm khoảng 13.000 credit (video 1: 14.800 vì làm lại 1 clip, video 2: 11.200).

## 4. Kiểm chất lượng

| Clip | Khớp lời | Hình | Kết luận |
|---|---|---|---|
| V1 · 1 hook | 91% | Mặt đúng ảnh mẫu, giày đúng logo BN, sao đục lỗ, đế gum | Đạt |
| V1 · 2 chi tiết | 92% | Lật đế gum núm tròn rõ | Đạt |
| V1 · 3 kêu gọi (lần 1) | 65% | Nói lặp "ba lăm đến… ba lăm đến bốn mươi"; cảnh nhảy từ đôi giày trên bàn sang hộp giày | Làm lại |
| V1 · 3 kêu gọi (lần 2) | 76%, thực tế đủ câu (Whisper ghi "4 phân", "35-40" bằng chữ số nên máy chấm thấp) | Một cảnh liền, cầm giày cạnh má, vẫy tay cuối | Đạt |
| V2 · 1 hook | 95% | Hai người, giày be/hồng đúng mẫu | Đạt |
| V2 · 2 chi tiết | 89% | Tháo giày, đưa sát máy, chỉ sao đục lỗ | Đạt |
| V2 · 3 kêu gọi | 92% | Hai người đứng lên rồi ngồi lại thay vì bước về phía máy, 1 giây đầu hơi cắt đầu | Giữ, ghi chú |

Phần chưa làm được: em chưa nghe trực tiếp, chỉ kiểm bằng máy (Whisper) và xem khung hình. Anh hoặc team nên nghe
qua một lượt trước khi đăng, nhất là chữ "đức huấn" (Whisper nghe thành "đức hồn" ở V2).

## 5. Vấn đề gặp và phương án cải thiện

**Dữ liệu và kết nối**

1. **Bluewind chưa có nguồn số bán.** Dream 100 hiện chỉ cào lượt xem bằng yt-dlp, không biết video nào ra đơn.
   Đề xuất: nối Kalodata vào Dream 100 / Radar (lệnh `kalo video rank` theo danh mục + từ khoá, chạy hằng tuần),
   lưu doanh thu, GPM, tỷ lệ quảng cáo cạnh mỗi video. Đây là thay đổi đáng làm nhất.
2. **Doanh thu top gần như đều nhờ quảng cáo.** Cả 142 video doanh thu cao đều có chạy ads. Ngay video của
   @hai1m74review chỉ 10,5% view từ quảng cáo nhưng 67% doanh thu vẫn từ quảng cáo (bản kịch bản đầu ghi sai là
   "89% tự nhiên", đã sửa). Đề xuất: luôn đọc cặp `ad_view_ratio` + `ad_revenue_ratio`; công thức để làm organic chọn
   theo view tự nhiên và GPM, công thức để chạy ads chọn theo ROAS.
3. **Link tải video Kalodata hết hạn sau ~5 phút và bị giới hạn tần suất** ("exceeding traffic control",
   "Video is being fetched"). Đã xử lý bằng vòng thử lại cách 12 giây. Đề xuất: đóng gói thành một lệnh tải hàng loạt.
4. **Video chỉ có nhạc thì Whisper bịa lời** (ra câu "Hãy subscribe cho kênh…"). Đề xuất: lọc lời có độ tin thấp,
   và với video không lời thì đọc chữ trên màn hình (OCR, đã có sẵn trong `dream/analyze.ts`) thay vì lời nói.
5. **Kalodata không viết kịch bản.** Skill chỉ đưa số liệu; muốn bóc kịch bản tự động cần thêm skill `kaloclip`
   (chưa cài). Lần này em tự giải mã bằng Whisper + lưới khung.
6. **MCP Kalodata cần `uv`**, máy chưa có. CLI dùng tốt nên chưa cấp thiết; muốn GenBot gọi được thì cài `uv` rồi
   cài MCP, hoặc cài skill `kalodata` vào bot GenBot.

**Sản xuất AI**

7. **Tải ảnh lên 79AI lỗi SSL** với PNG 2,5 MB. Không cần tải lại: ảnh do Nano Banana tạo đã có link CDN của 79AI,
   dùng thẳng làm tham chiếu cho Omni. Đề xuất ghi cách này vào skill.
8. **Omni đôi khi nói lặp số và tự cắt cảnh trong một clip** (V1 · 3). Câu có nhiều số liền nhau ("bốn phân… ba
   phân… ba lăm đến bốn mươi") dễ lặp. Đề xuất: mỗi clip tối đa 2 con số, ghi rõ "one continuous shot, no cuts",
   và tách thông số size sang phụ đề hoặc clip riêng.
9. **Omni không làm đúng hết chuyển động** (V2 · 3 đứng lên rồi ngồi lại). Hành động có nhiều nhịp (đứng, bước,
   dừng) nên đổi thành một động tác đơn hoặc dùng ảnh khung đầu và khung cuối.
10. **Công thức "lộ chiều cao thật"** (@sheii_height_vn, GPM 854 nghìn, chuyển đổi rất tốt) không làm bằng AI được
    vì before/after bằng AI là bằng chứng bịa (trái R4). Cần quay thật với người thật.
11. **Máy chấm khớp lời báo sai khi có số.** Whisper ghi "4 phân", "35-40" bằng chữ số, kịch bản viết bằng chữ, nên
    clip đúng vẫn bị chấm 76%. Đề xuất: sửa `kiem.py` để đổi số về chữ trước khi so, đỡ phải nghe lại thủ công.

**Từ sản xuất đến đơn hàng**

12. **Chưa nối TikTok Shop.** Đơn hàng trong Bluewind đang là dữ liệu mẫu, chưa có đăng bài và gắn giỏ tự động,
    nên chưa đo được video AI ra bao nhiêu đơn. Đề xuất cho đợt 5–10 video: anh đăng tay và gắn giỏ, sau 7 ngày
    em kéo số của chính các video này bằng Kalodata (theo shop/sản phẩm Bluewind) để so với video gốc.
13. **Giữ key an toàn.** Bấm "Tạo khoá" trên Kalodata sẽ vô hiệu key cũ. Key chỉ nằm ở `~/.config/kalodata/config.toml`.
14. **Khi đăng phải gắn nhãn "Nội dung do AI tạo"** trên TikTok. Kim Ly không nói đã mang/đã thử giày, không giá,
    không khuyến mãi, không "êm/không đau chân".

## 6. Đề xuất cho đợt 5–10 video

- Làm thêm biến thể từ 2 công thức đã chạy (đổi màu, đổi bối cảnh, đổi hook) vì quy trình đã ổn: khoảng 11–15 nghìn
  credit 79AI và 10–15 phút máy chạy mỗi video.
- Thêm 1–2 công thức khác từ dữ liệu: unbox tại cửa hàng kêu gọi khan hiếm (@manhgiaylive2), ảnh tĩnh + nhạc để chạy
  ads (@kickz, @antuephat).
- Chia rõ video organic và video chạy ads ngay từ đầu để đo đúng.
