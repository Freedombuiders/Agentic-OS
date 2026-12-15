# Kinh nghiệm — lồng tiếng một video có sẵn

Đọc trước mỗi lần làm. Gặp lỗi mới → thêm một dòng vào bảng đúng chỗ + một dòng *Nhật ký*.

## Lần 1 — "Elon Musk mở công ty vì không xin được việc" (31/10/2026)

Mẫu: Reel 22,9 giây của trang Founded CEO, khung 720 × 1280: hàng logo "foundedceo · Founded CEO ✓" + tiêu đề 3 dòng trên nền đen · clip Elon Musk 720 × 542 ở y 461 · phụ đề Anh in sẵn (CapCut) trên ngực · dấu chìm "foundedceo" góc clip + "@foundedceo" dưới phụ đề. Lệnh Hoàng: “tải về đi , tôi muốn làm y hệt vậy chỗ có logo của họ thì đổi thành Tony Hoang và dùng voice tiếng việt, sub tiếng việt. cuối thì có outro”. Project `~/Developer/hyperframes-projects/elon-musk-khong-xin-duoc-viec/` (build viết tay — khuôn `mau-build/` của skill rút từ đó).

| Hạng mục | Số đo |
|---|---|
| Thời gian | ≈ 16 phút làm thật (17:45 → 18:01, từ lúc tải mẫu tới MP4 trên Drive), không chờ Hoàng |
| Lời | 7 câu · 346 ký tự → 16,9 giây giọng ở speed 1.12, đặt vào clip 22,9 giây — không câu nào phải tua |
| LucyLab | 2 lượt: thử 136 ký tự (3 cách đọc "Netscape") · đủ bài |
| Render | `--crf 21` 15 giây (có `<video>`) · 4,0 MB kể cả đoạn kết |
| Âm thanh | sau ghép đoạn kết −14,2 LUFS → `loudnorm` −16,5 LUFS, đỉnh −3,5 dB |
| Đăng | lượt 1 `postType: "reel"` **lỗi**; lượt 2 `"video"` lên sau ≈ 40 giây → https://www.facebook.com/reel/2054444601928867/ |

## Cách làm đã chạy

| Việc | Cách làm |
|---|---|
| Xoá phụ đề in sẵn | đo dải chữ trên khung gốc → `delogo` dải đó, **chỉ bật lúc phụ đề hiện** (`enable='between(t,…)+…'`). Xoá suốt thì lúc người nói ngừng (không có chữ) để lại vệt trắng quanh micro (áo sơ mi trắng bị kéo ngang). |
| Dò lúc phụ đề in sẵn hiện | đếm điểm > 235 có điểm < 80 cách 3 px bên dưới (chữ trắng có bóng) — tắt ≈ 60, bật > 500 mỗi khung (`do-mau.py dai`). Đếm điểm trắng trơn thì sai: áo sơ mi trắng lọt vào. |
| Logo, dấu chìm | hiện suốt → xoá suốt. Kiểm ở khung **không** có phụ đề: "@foundedceo" vẫn ở đó. |
| Che vệt xoá còn lại | hộp phụ đề Việt đè đúng dải cũ, `min-width` 700 px; câu cuối mỗi khối giữ tới câu sau hoặc tới lúc phụ đề in sẵn tắt. Còn vệt mờ nhẹ trên áo vest hai bên hộp — chấp nhận. |
| Lời Việt khớp lúc người nói | whisper `-ml 1 -sow -oj` lấy giờ từng chữ gốc → tạo giọng cả bài (mỗi câu một đoạn) → cắt từng khối SRT, `adelay` đặt đúng giây câu gốc bắt đầu. Câu gốc có khoảng ngừng dài (Elon "…at Netscape" kéo 10,2 → 12 s) → tách thành 2 câu Việt đặt riêng. |
| Tiếng gốc | giữ thoảng: `volume=0.5` + `sidechaincompress` theo giọng Việt `ratio=2` → thấp hơn giọng ≈ 20 dB lúc đọc, ≈ 11 dB lúc nghỉ (nghe tiếng cười, hội trường). `ratio=20` hạ 29 dB — mất hẳn; `ratio=3` hạ 23 dB. Đầu ra ngắn hơn khung 0,3 s → `apad` trước. |
| Clip trong HyperFrames | `<video class="clip" muted playsinline data-start data-duration data-track-index>`, tiếng để `<audio>` riêng. Clip đổi sang 30 fps nên dài 22,900 s (mẫu 22,917) — mọi thời lượng lấy từ `clip.json`. |
| Tiêu đề Việt dài hơn mẫu | bản đầu 4 dòng đè lên clip → rút câu cho vừa 3 dòng như mẫu; ` ` giữa "công ty"; ô tím `white-space: nowrap` (không thì gãy ô làm hai dòng). |
| Tên riêng | Netscape → `Nét x kêp` (whisper `-l en` nghe "NetXCAP"; `Nét-xkếp` → "NetXKIP", `Nét xì kếp` → "next step") · internet → `in-tơ-nét` · 95 → `chín lăm` (whisper `-l vi` nghe "595" — lỗi của whisper, giọng đúng). |
| Caption | số trong caption mẫu lệch nguồn (Compaq mua Zip2 "≈ 307 triệu" — Wikipedia ghi 305 triệu, Elon nhận 22 triệu) → kiểm tại nguồn, ghi nguồn cuối `caption-nhap.md`. |
| Phụ đề in sẵn kiểu từng cụm 1–2 chữ, nghiêng, nhấp nháy (video Nam nữ) | `do-mau.py dai` báo "không tách rõ" (đếm nhảy 0 ↔ 1.000 xen kẽ từng khung vì chữ mờ dần / nhoè chuyển động). Phóng khung lúc người nói **ngừng** → chữ vẫn còn (cụm cuối đứng tới lượt sau) → coi như hiện suốt: `xoa_luc_hien.o` = dải, `on` = `[[giây chữ đầu, hết]]` (không để `xoa_suot`, vì cần `XL` để phụ đề Việt giữ tới cụm sau). Đo bề ngang, cao dải bằng cách cộng điểm chữ có bóng qua **mọi khung** (lấy cột / hàng ≥ 3 lần) rồi nới 3–6 px cho bóng. |
| Hộp phụ đề Việt nối liền | có dải xoá thì mỗi cụm giữ tới đúng lúc cụm sau hiện (bỏ khe 0,1 s) và cụm nối liền hiện ngay, không mờ dần — khe hay lúc hộp mờ dần đều lộ vệt `delogo` (thấy rõ ở khung 12,4 s · 17 s bản đầu). Đã đưa vào `mau-build/build.mjs` (chỉ bật khi có `xoa_luc_hien`). |
| Mẫu không có logo / dấu chìm kênh | không đặt `dau_chim` (luật 3: dấu chìm đúng chỗ logo cũ — không có logo thì thôi); thương hiệu nằm ở nhãn + hàng avatar. |
| Tiêu đề 2 dòng như mẫu | `<br>` viết thẳng trong `tieu_de` (hàm `md` để nguyên thẻ HTML): `**Đàn ông và phụ nữ**<br>mua hàng \`không giống nhau\``. |

## Lỗi đăng

| Lỗi | Cách tránh |
|---|---|
| `schedule_post` `postType: "reel"` → `failed`, `errorKind: invalid`, `errorMessage` chỉ là link `https://rupload.facebook.com/video-upload/…`; dry-run (`confirm=false`) báo 0 lỗi | Lần trước (*Cây hệ sinh thái Claude*, 28/10) nghi do video > 90 giây — **sai**: video này 25,6 giây vẫn lỗi. Luôn `postType: "video"` cho Facebook (Facebook tự đưa video dọc vào Reels). Bài lỗi không lên trang. Đăng lại cần `requestKey` mới (key cũ trả lại bài lỗi). |

## Chạy thử khuôn (31/10/2026)

Dựng lại video Elon bằng `khoi-tao.sh` + `mau-build/` (project thử `thu-mkt-long-tieng`, xong bỏ vào Thùng rác), dùng lại giọng đã tạo:

| Kiểm | Kết quả |
|---|---|
| `do-mau.py xem` | 3 giây · vùng sáng theo hàng ra đúng `461–1003` (= `cat`) · lời gốc + 86 chữ có giờ |
| `do-mau.py dai` dải phụ đề | đúng 4 đoạn như đo tay (lệch 0,01 s); dải "@foundedceo" → cảnh báo "không tách rõ" đúng (dấu hiện suốt) |
| `dung.sh` | 13 giây (kể cả `khoi-tao.sh`) · `check` OK |
| So với bản đã đăng | `clip.mp4` cùng MD5 · `voice.wav` giống từng mẫu âm · `voice.srt` giống · giờ 15 cụm phụ đề giống |
| Bố cục `toan-man` (chạy thử trên mẫu dạng thẻ, tắt tiếng gốc) | dựng được, `check` OK. Lỗi bắt được: `cat` để trống thì phụ đề rơi về y 752 vì lấy bề ngang clip đã phóng làm bề ngang mẫu → `clip.json` ghi thêm `mau_w`, `mau_h`. Chạy thật lần đầu ở *Lần 3* (Bill Gates, 01/11/2026). |

## Lần 2 — "Đàn ông và phụ nữ mua hàng không giống nhau" (01/11/2026)

Mẫu: Reel 26,7 giây kênh Business Thinking, khung 720 × 1280: tiêu đề 2 dòng (trắng + vàng) trên nền đen · clip vuông 720 × 720 ở y 280 (phỏng vấn kiểu thập niên 80, có dấu hiệu AI dựng: chữ trên tranh méo "PALICITY NORI") · phụ đề Anh in sẵn từng cụm 1–2 chữ, nghiêng, trên ngực · **không logo, không dấu chìm**. Lệnh Hoàng: “/mkt-long-tieng https://www.facebook.com/reel/1433400828223533”. Project `~/Developer/hyperframes-projects/nam-nu-mua-hang-khac-nhau/` — chạy khuôn thật lần đầu.

| Hạng mục | Số đo |
|---|---|
| Thời gian | ≈ 7 phút làm tới MP4 trên Drive (17:16 → 17:23), ≈ 9 phút tới bài đã lên (17:25), không tính lúc chờ Hoàng duyệt caption |
| Lời | 8 câu · 484 ký tự → 22,5 giây giọng ở speed 1.12, đặt vào clip 26,6 giây — không câu nào phải tua. Công thức ước (ký tự ÷ 22,8 + 0,3) đoán **dài hơn** thật 10–30 % (câu 2 đoán 1,75 s, thật 1,34 s) |
| LucyLab | 1 lượt đủ bài (không có tên riêng khó). Whisper nghe "chào hàng" thành "trao hàng" — lỗi ch/tr của whisper với giọng Bắc, giọng đúng |
| `dung.sh` | `check` OK (cảnh báo `line_unread` · `nested_structure` · `track_too_dense` như lần 1) |
| Render | `--crf 21` 19,6 giây · 7,9 MB thô → 7,3 MB kể cả đoạn kết (29,3 s) |
| Âm thanh | sau ghép đoạn kết −14,1 LUFS → `loudnorm` −16,4 LUFS, đỉnh −3,8 dB |
| Đăng | `postType: "video"` lên sau ≈ 1 phút → https://www.facebook.com/reel/1312114247662323/ |
| Sơ ý của AI | nạp `do-mau.py` bằng `importlib` để đếm riêng → Python ghi `scripts/__pycache__/` vào skill; đã bỏ vào Thùng rác. Lần sau chạy `python3 -I -B` |

## Lần 3 — "Bill Gates — AI là công cụ mạnh nhất và mối đe doạ lớn nhất" (01/11/2026)

Mẫu: Reel 59,9 giây của **chính trang Bill Gates**, khung 720 × 1280, 24 fps, **toàn màn hình** (Bill Gates nói trước micro xen cảnh minh hoạ), không tiêu đề, không logo, không dấu chìm · phụ đề Anh in sẵn hộp đen chữ có chân, 1–2 dòng, mép trái lệch giữa, y 732–812 (→ 1098–1218 trên khung 1080). Lệnh Hoàng: “/mkt-long-tieng https://www.facebook.com/reel/1043542388579475 ko cần che chữ sub tiếng anh đang có chỉ cần thêm sub tiếng việt ở dưới”. Project `~/Developer/hyperframes-projects/bill-gates-ai-cong-bang/` — **bố cục `toan-man` chạy thật lần đầu**.

| Hạng mục | Số đo |
|---|---|
| Thời gian | ≈ 10 phút từ lúc tải mẫu tới MP4 trên Drive (17:18 → 17:27), hẹn đăng xong 17:28 |
| Lời | 10 câu · 817 ký tự → 36,5 giây giọng ở speed 1.12, đặt vào clip 59,9 giây — không câu nào phải tua. Ước (÷ 22,8 + 0,3) dài hơn thật ≈ 7 % |
| LucyLab | 1 lượt đủ bài. `kiem.txt` (whisper cả bài) sót nửa câu 7 + đầu câu 8; nghe riêng đoạn 23,9–31,6 s thì đủ chữ — lỗi whisper, giọng đúng |
| `dung.sh` | 24 giây · `check` OK; thêm 2 cảnh báo `contrast_aa_failure` (chữ tím nhạt "AI & GROWTH" trên nền xám của clip, 2,6 : 1) — chấp nhận, nhãn nằm trong dải tối |
| Render | `--crf 21` 1 phút 59 giây (60 s cảnh quay thật) · **30,5 MB** kể cả đoạn kết (62,6 s) |
| Âm thanh | sau ghép đoạn kết −15,1 LUFS → `loudnorm` −16,1 LUFS, đỉnh −2,2 dB |
| Đăng | Hoàng bác hộp hỏi caption, trả lời “1 tiếng nữa đăng” → hẹn 18:28 với caption bản a (bản AI đề xuất), `postType: "video"`, bài `11762651798618112` `scheduled` |

| Việc | Cách làm |
|---|---|
| Giữ phụ đề in sẵn (Hoàng bảo) | `xoa_suot: []` · `xoa_luc_hien: null` · `phu_de.top` = đáy dải chữ Anh + ≈ 30 px (đo 2 khung có phụ đề 2 dòng bằng `do-mau.py phong`, lấy đáy thấp nhất) · `rong_toi_thieu: 0` |
| Giọng Việt ngắn hơn giọng gốc nhiều (36,5 / 59,9 s) | phụ đề Việt tắt sớm trong khi chữ Anh vẫn hiện → thêm `phu_de.giu_toi_cau_sau: true` vào `mau-build/build.mjs`: câu cuối mỗi khối giữ tới câu sau (chỉ dùng khi không có dải xoá) |
| `toan-man` có hàng avatar | `kenh: true` · `kenh_top: 272` (ngay dưới nhãn y 228, trong dải tối 340 px, trên đỉnh đầu người nói ≈ y 345) · `tieu_de: null` (mẫu không có tiêu đề) · `dau_chim: null` |

## Lần 4 — "Sam Altman — nhà sáng lập giỏi bắt đầu từ ý tưởng, không phải từ công ty" (03/11/2026)

Mẫu: Reel 61,4 giây của Founded CEO (cùng kênh video Elon), khung 720 × 1280, 30 fps, bố cục `the`: hàng logo + tiêu đề 3 dòng · clip 720 × 542 ở y 460 (Sam Altman trước micro, rèm hồng sau lưng) · phụ đề Anh in sẵn (chữ trắng có bóng) x 80–646 y 840–873, hiện gần suốt · dấu chìm "foundedceo" x 61–161 y 493–508 · "@foundedceo" x 313–407 y 886–899. Lệnh Hoàng: “/mkt-long-tieng https://www.facebook.com/share/r/19rvckk4yb/?mibextid=wwXIfr” → sau bản đầu (đã xoá phụ đề Anh) bác hộp hỏi caption: “cứ giữ sub tiêng anh phía dưới sub tiếng biệt” (sửa liền: “việt”). Project `~/Developer/hyperframes-projects/sam-altman-bat-dau-tu-y-tuong/`.

| Hạng mục | Số đo |
|---|---|
| Thời gian | ≈ 10 phút từ lúc tải mẫu tới MP4 trên Drive (16:49 → 16:59) · bản giữ phụ đề Anh thêm ≈ 2 phút · đăng 17:02 |
| Lời | 13 câu · 988 ký tự → 45,1 giây giọng ở speed 1.12, đặt vào clip 61,4 giây — không câu nào phải tua |
| LucyLab | 1 lượt đủ bài. Whisper nghe từng đoạn: "Có vài lý do" (0,8 s) đứng riêng thành "Có phải lý do?" — nghe nối câu trước thì đúng · "nghĩ" → "nghỉ" · "oai" → "quai" / "white" (`-l en`) — nhờ Hoàng nghe tai |
| `kiem.txt` | chỉ còn 1 dòng lạ ("Th evolves và thay đổi…") — whisper cả bài hỏng; nghe từng khối theo `voice.srt` thì đủ chữ |
| `dung.sh` | 18 giây · lần đầu `check` **LỖI** `contrast_aa_failure` ×2 (dấu chìm trên rèm hồng) → sửa (dưới) → OK |
| Render | `--crf 21` 33 giây · 11,8 MB kể cả đoạn kết (64,1 s) |
| Âm thanh | sau ghép đoạn kết −13,2 LUFS → `loudnorm` −16,5 LUFS, đỉnh −5,9 dB |
| Đăng | caption bản a, `postType: "video"`, bài Rocket `11765457508007936` lên sau ≈ 70 giây → https://www.facebook.com/reel/1683729506425996/ |

| Việc | Cách làm |
|---|---|
| Dấu chìm "Tony Hoang" trên nền sáng | chữ trắng 72 % + "Hoang" tím nhạt trên rèm hồng chỉ 1,9 : 1 và 1,0 : 1 → `check` báo **error** (Bill Gates chỉ warning). `text-shadow` không được máy kiểm tính → thêm nền navy mờ `rgba(19,22,40,.62)` + `padding 6px 12px` + bo 8 px vào `#dau` (đã đưa vào `mau-build/build.mjs`). `dau_chim` giờ là góc nền: chữ lệch +12, +6 so với toạ độ → lùi toạ độ 12, 6 px so với logo cũ. |
| Hộp phụ đề hẹp hơn dải xoá | dải xoá rộng 578 px mẫu = 867 px khung 1080, hộp tối thiểu 700 → lộ vệt trắng `delogo` mép trái. Nới `rong_toi_thieu` ≥ bề ngang dải × 1,5 (880). |
| Giữ phụ đề Anh, Việt **ở trên** | `xoa_luc_hien: null` · `phu_de.top` = đỉnh dải chữ Anh (khung 1080) − ≈ 100 (hộp cao ≈ 84 + khe ≈ 20; ở đây 1150 cho chữ Anh từ 1260) · `rong_toi_thieu: 0` · `giu_toi_cau_sau: true`. Logo, `@kênh` vẫn xoá suốt. |
| Đo dải phụ đề không cần numpy | Python hệ thống không có numpy → script thuần đếm điểm > 235 có điểm < 80 cách 3 px dưới, cộng qua mọi khung 10 fps, lấy cột / hàng ≥ 3 khung (≈ 1 phút cho 614 khung 720 × 80). |
| Caption mẫu ghi điều chưa kiểm được | "During his time leading Y Combinator" — tìm nguồn không ra buổi nói chuyện → caption chỉ dùng số chính miệng người nói trong clip (20 đội, 0 %) + chức danh theo Wikipedia. |

## Lần 5 — "Peter Thiel — nói chuyện may mắn là lười suy nghĩ" (04/11/2026)

Mẫu: Reel 47,3 giây của Founded CEO (lần thứ 3 cùng kênh), khung 720 × 1280, 30 fps, bố cục `the`: hàng logo + tiêu đề 3 dòng · clip 720 × 546 ở y 464 (Peter Thiel đứng bục, rèm vàng) · phụ đề Anh in sẵn từng cụm, chữ trắng có bóng, y ≈ 793–825, hiện gần suốt · dấu chìm "foundedceo" x 61–161 y 490–507 · "@foundedceo" x 313–407 y 834–848. Lệnh Hoàng: “/mkt-long-tieng https://www.facebook.com/reel/1100697462753856”. Project `~/Developer/hyperframes-projects/peter-thiel-may-man-la-luoi-nghi/`.

| Hạng mục | Số đo |
|---|---|
| Thời gian | ≈ 5 phút từ lúc tải mẫu tới MP4 trên Drive (07:01 → 07:06) · gửi đăng 07:13 (kể cả lúc chờ Hoàng duyệt) |
| Lời | 10 câu · 766 ký tự → 34,2 giây giọng ở speed 1.12, đặt vào clip 47,3 giây — không câu nào phải tua. Ước (÷ 22,8 + 0,3) dài hơn thật 10–16 % |
| LucyLab | 1 lượt đủ bài. `kiem.txt` lại cắt cụt câu 9 ("…và c") — nghe riêng đoạn 24,8–30,2 s thì đủ chữ. Whisper viết "sắc xuất", "thiết phục", "sổ số" — lỗi chính tả của whisper, giọng đúng |
| `dung.sh` | 10 giây · `check` OK (không còn cảnh báo tương phản nhờ nền navy của dấu chìm) |
| Render | `--crf 21` 24 giây · 7,4 MB kể cả đoạn kết (50,0 s) |
| Âm thanh | sau ghép đoạn kết −13,7 LUFS → `loudnorm` −16,5 LUFS, đỉnh −5,3 dB |
| Đăng | caption bản a, `postType: "video"`, bài Rocket `11766294648373248` lên sau ≈ 40 giây (07:14) → https://www.facebook.com/reel/29099034753114750/ |

| Việc | Cách làm |
|---|---|
| Cùng kênh nhưng dấu kênh lệch chỗ | "@foundedceo" ở y 819 (Elon) · 886 (Sam) · 834 (Peter Thiel) — đi theo dải phụ đề của từng video. Luôn phóng một khung **không** có phụ đề (ở đây giây 40) để đo lại, không chép toạ độ lần trước. |
| Phụ đề Anh: giữ hay xoá khi Hoàng chưa nói | AI chọn theo lệnh gần nhất cho video cùng kênh, cùng bố cục (Sam Altman: giữ Anh, Việt ở trên), ghi rõ trong `hook.md`, rồi hỏi **chung một hộp** với caption (2 câu hỏi) — Hoàng chọn giữ, không phải làm lại. |
| Vệt xoá "@foundedceo" | nằm giữa áo sơ mi trắng và chân micro → còn vệt xám mờ nhẹ; chấp nhận như video Sam Altman. |

## Lần 6 — "Andrej Karpathy — thời AI tuyển kỹ sư phần mềm thế nào" (04/11/2026)

Mẫu: Reel 36,9 giây của Founded CEO (cảnh quay gốc Sequoia Capital, AI Ascent 2026), cùng khuôn video Peter Thiel: clip 720 × 547 ở y 461 · logo "foundedceo" x 61–161 y 487–501 · "@foundedceo" y 834–849 · phụ đề Anh y ≈ 791–818. Lệnh Hoàng: “tiep tuc https://www.facebook.com/reel/1077912208570229” (ngay sau video Peter Thiel). Project `~/Developer/hyperframes-projects/karpathy-tuyen-ky-su-thoi-ai/`.

| Hạng mục | Số đo |
|---|---|
| Thời gian | ≈ 4 phút từ lúc tải mẫu tới MP4 trên Drive (08:58 → 09:02) · gửi đăng 09:03 sau khi Hoàng chọn caption a |
| Lời | 7 câu · 523 ký tự → 25,8 giây giọng, đặt vào clip 36,9 giây — không câu nào phải tua |
| LucyLab | 1 lượt. `Tuýt tơ` → whisper "Twitter" · `ây giần` → "agent" · `Cô đéc năm chấm bốn, mức ếch hai` → "codec5.4, mức x2" |
| Âm thanh | sau ghép −13,7 LUFS → `loudnorm` một lượt ra **−16,8** (lệch 0,8) → thêm `volume=0.8dB` (giữ hình): −16,0 LUFS, đỉnh −4,6 dB |
| Render | `--crf 21` · 8,0 MB kể cả đoạn kết (39,6 s) |
| Đăng | caption bản a, `postType: "video"`, bài Rocket `11766402626912256` lên sau ≈ 40 giây (09:04) → https://www.facebook.com/reel/1181296041127875/ |

| Việc | Cách làm |
|---|---|
| Tên model whisper nghe sai | whisper ghi "codecs 5.4 xhi" — phụ đề in sẵn của mẫu ghi đúng "Codex 5.4 Xhigh" → lấy chữ theo phụ đề in sẵn (luật 2). |
| Logo của **bản quay gốc** (màn sân khấu Sequoia góc phải clip) | không phải dấu của kênh đăng lại → giữ (luật 3 chỉ xoá dấu kênh mẫu). Ghi trong `hook.md`. |
| `loudnorm` một lượt hụt | clip ngắn, nhiều khoảng lặng → ra −16,8. Đo lại sau `loudnorm`; lệch > 0,5 thì bù bằng `volume=<lệch>dB` (đỉnh còn dư) thay vì chạy `loudnorm` lần hai. |

## Lần 7 — "Elon Musk — làm việc cật lực là thế nào" (04/11/2026)

Mẫu: Reel 24,6 giây của Founded CEO (lần thứ 5 cùng kênh) nhưng **khuôn khác**: clip là **thẻ bo góc** 656 × 675 ở x 32 y 281 (khung 720 × 1280), lề đen hai bên, bo góc ≈ 60 px, **không tiêu đề, không hàng logo** bên trên · trong thẻ: "foundedceo" góc trên trái x 96–233 y 310–330 · **kỳ lân** góc trên phải x 585–630 y 305–338 · phụ đề Anh từng cụm y ≈ 682–709 · "@foundedceo" x 313–407 y 725–737. Bài phát biểu tốt nghiệp USC Marshall 2014, xen cảnh tư liệu SpaceX, Zip2. Lệnh Hoàng: “/mkt-long-tieng https://www.facebook.com/reel/1306366691436840”. Project `~/Developer/hyperframes-projects/elon-musk-lam-viec-cat-luc/`.

| Hạng mục | Số đo |
|---|---|
| Thời gian | ≈ 6 phút từ lúc tải mẫu tới MP4 trên Drive (22:16 → 22:22) · gửi đăng 22:24 sau khi Hoàng chọn caption a + giữ phụ đề Anh |
| Lời | 7 câu · 491 ký tự → 18,4 giây giọng, đặt vào clip 24,6 giây · câu 6 tua 1,03×, câu 7 tua 1,12× (câu cuối chỉ có tới `TOTAL − 0,3`: đặt câu 6 sớm hơn câu gốc 0,1 s và câu 7 sớm 0,5 s để vừa) |
| LucyLab | 1 lượt. Whisper nghe "Quai em xi ây" → "qua MCA", "túng" → "tung", "với" → "về" — nhờ Hoàng nghe tai |
| `dung.sh` | `check` OK (cảnh báo `line_unread` · `nested_structure` · `track_too_dense` như mọi lần) |
| Render | `--crf 21` 17 giây · 5,9 MB kể cả đoạn kết (27,4 s) |
| Âm thanh | sau ghép −13,1 LUFS → `loudnorm` −16,3 LUFS, đỉnh −5,7 dB |
| Đăng | caption bản a, `postType: "video"`, bài Rocket `11767189754314752` lên sau ≈ 40 giây (22:25) → https://www.facebook.com/reel/2384030115671562/ |

| Việc | Cách làm |
|---|---|
| Clip là thẻ bo góc có lề | trường mới `clip_khung: {trai, rong, bo_goc}` (khung 1080) trong `mau-build/build.mjs`: `#clip` rộng `rong`, lệch trái `trai`, `border-radius` — giữ đúng lề như mẫu thay vì phóng thẻ ra cả bề ngang 1080. Ở đây `rong` 984 = 656 × 1,5, `trai` 48. Hệ số k cho toạ độ chữ = `rong ÷ bề ngang cat`. Hyperframes render giữ được bo góc của `<video>`. |
| Viền tối ở góc bo | cắt đúng mép thẻ (`cat` 656 × 675) thì mép khử răng cưa đen của mẫu lộ thành viền tối mảnh ở góc → cắt lùi vào 2 px mỗi bên (652 × 671 ở x 34 y 283) + bo góc lớn hơn bo của mẫu một chút (96 thay vì 90). |
| Đo mép thẻ, bo góc | không cần numpy: `ffmpeg -f rawvideo -pix_fmt gray` một khung → mép = cột / hàng đầu tiên sáng > 20; bo góc = đi xuống từng hàng từ mép trên, xem mép trái lùi về x 32 sau bao nhiêu hàng (≈ 60). |
| Biểu tượng kênh ngoài chữ logo (kỳ lân) | là dấu kênh → xoá suốt; còn mảng mờ nhẹ, rõ nhất trên cảnh trang web nền xanh — chấp nhận như vệt "@foundedceo". |
| Khoảng trống phía trên thẻ (mẫu không tiêu đề) | nhãn `TONY HOANG / AI & GROWTH` (y 228) + hàng avatar `kenh_top: 300`, `tieu_de: null` — không tự thêm tiêu đề khi mẫu không có. |

## Lần 8 — "Alexandr Wang — một đàn AI agent làm hơn cả đội 100 kỹ sư" (06/11/2026)

Mẫu: Reel 28,0 giây của Founded CEO (lần thứ 6 cùng kênh), khuôn `the` như Sam Altman: hàng logo + tiêu đề 3 dòng · clip 720 × 544 ở y 464 (Alexandr Wang ngồi ghế, nền tối) · phụ đề Anh từng cụm, chữ trắng có bóng, y 844–872, hiện gần suốt · dấu chìm "foundedceo" x 62–162 y 492–507 · "@foundedceo" x 313–407 y 885–897. Buổi nói với Garry Tan tại Startup School 2026 (theo caption mẫu + tin chép lại). Lệnh Hoàng: “/mkt-long-tieng https://www.facebook.com/profile.php?id=61593484385911&sk=reels_tab” — **link cả trang Reels**, không phải một video. Project `~/Developer/hyperframes-projects/alexandr-wang-dan-ai-agent/`.

| Hạng mục | Số đo |
|---|---|
| Thời gian | ≈ 4 phút từ lúc tải mẫu tới MP4 trên Drive (07:50:47 → 07:54) · gửi đăng 07:56 sau khi Hoàng chọn caption a + giữ phụ đề Anh |
| Lời | 6 câu · 416 ký tự → 19,0 giây giọng, đặt vào clip 28,0 giây — không câu nào phải tua |
| LucyLab | 1 lượt. `kiem.txt` đủ cả bài lần đầu; whisper ghi "vòng lập", "A dần" — lỗi của whisper, giọng đúng |
| `dung.sh` | `check` OK (3 cảnh báo quen) |
| Render | `--crf 21` 17 giây · 6,3 MB kể cả đoạn kết (30,7 s) |
| Âm thanh | sau ghép **−12,3 LUFS** (to nhất từ trước tới giờ) → `loudnorm` I=−16,5 ra −17,2 → `volume=0.9dB`: −16,3 LUFS, đỉnh −4,6 dB |
| Đăng | caption bản a, `postType: "video"`, bài Rocket `11769167677980672` lên sau ≈ 40 giây (07:57) → https://www.facebook.com/reel/1699433208414806/ |

| Việc | Cách làm |
|---|---|
| Link cả trang Reels Facebook (`profile.php?id=…&sk=reels_tab`) | `yt-dlp` báo `Unsupported URL` (tự đổi sang `people/<tên>/<id>/?sk=reels_tab`). Chrome headless không đăng nhập: `--headless=new --virtual-time-budget=15000 --window-size=1280,4000 --dump-dom` → 10 Reel mới nhất theo thứ tự trang, lượt xem là chữ đứng ngay sau mỗi link `/reel/<id>` ("451K"). Lấy tiêu đề, thời lượng từng Reel bằng `yt-dlp --skip-download --print` chạy song song (≈ 10 giây cả 10). Rồi hỏi Hoàng chọn (AskUserQuestion, nhiều lựa chọn, đánh dấu Reel đã làm và Reel quảng cáo của kênh). |
| Đo mép trên clip khi nền clip gần đen | ảnh xám ra 0 ở cả hai bên → đọc kênh **xanh** (`-pix_fmt rgb24`) cột giữa: nền đen 0, nền clip navy ≈ 10 → mép ở y 464. |

## Lần 9 — "Nhà sáng lập 21 triệu đô — hãy xây thứ bạn mê mẩn" (09/11/2026)

Mẫu: Reel 20,0 giây của Founded CEO (lần thứ 7 cùng kênh), khuôn `the` như Alexandr Wang: hàng logo + tiêu đề 3 dòng "$21 Million Founder on why you should build what you're obsessed with" · clip 720 × 546 ở y 464 (người nói ngồi ghế bành, tường gỗ sọc) · phụ đề Anh từng cụm, chữ trắng có bóng, y ≈ 717–750, hiện gần suốt · dấu chìm "foundedceo" x 61–160 y 498–512 · "@foundedceo" x 313–408 y 763–777. Caption mẫu ghi người nói là Feiyang Luo (LarpGPT) — tìm web không ra nguồn xác nhận. Lệnh Hoàng: “/mkt-long-tieng https://www.facebook.com/reel/1133123535847332”. Project `~/Developer/hyperframes-projects/feiyang-luo-xay-thu-minh-me/`.

| Hạng mục | Số đo |
|---|---|
| Thời gian | ≈ 4 phút từ lúc tải mẫu tới MP4 trên Drive (07:56:57 → 08:00:40) · gửi đăng 08:02 sau khi Hoàng chọn caption a + giữ phụ đề Anh |
| Lời | 6 câu · 371 ký tự → 17,3 giây giọng, đặt vào clip 20,0 giây — không câu nào phải tua (câu 2 dài nhất 4,1 s trong khoảng 4,8 s). Câu gốc 3 dài 5,7 s tách 2 câu Việt (8,00 · 10,63); 2 câu ngắn "don't put yourself… / don't torture yourself" gộp 1 câu |
| LucyLab | 1 lượt. `kiem.txt` đủ cả bài, đúng từng chữ |
| `dung.sh` | `check` OK (3 cảnh báo quen) |
| Tiêu đề | bản đầu gãy "nói vì / sao" → viết `<br>` chia 3 dòng theo ý: `**Nhà sáng lập 21 triệu đô**<br>nói vì sao bạn nên xây<br>\`thứ mình mê mẩn\`` |
| Render | `--crf 21` 14 giây · 4,1 MB kể cả đoạn kết (22,7 s) |
| Âm thanh | sau ghép −12,3 LUFS → `loudnorm` I=−16,5 ra −17,2 → `volume=0.9dB`: −16,4 LUFS, đỉnh −4,8 dB (y như Alexandr Wang — kênh này lần sau làm thẳng 2 bước) |
| Đăng | caption bản a, `postType: "video"`, bài Rocket `11773420425625600` lên sau ≈ 40 giây (08:03) → https://www.facebook.com/reel/1651310800063510/ |

| Việc | Cách làm |
|---|---|
| `do-mau.py so-sanh` lỗi `No such filter: 'drawtext'` | ffmpeg 9.0.2 của Homebrew không có `drawtext` (thiếu libfreetype); `delogo` vẫn có. Đã sửa `scripts/do-mau.py`: thiếu `drawtext` thì bỏ nhãn giây, in thứ tự cặp ra màn hình. |
| Caption mẫu ghi tên, tuổi, trường người nói mà không nguồn nào xác nhận | caption chỉ dùng điều người nói tự kể trong clip ("hai tháng", "21 triệu đô", lý do), gọi "một nhà sáng lập trẻ"; không nói 21 triệu đô là doanh thu hay vốn. Ghi rõ trong `caption-nhap.md` và câu hỏi duyệt. |

## Lỗi hiển thị 24/11 — "Jensen Huang: định nghĩa thông minh" (dựng sai khuôn)

Video dựng bằng script riêng (`build/mk.py` + `render.py`: ffmpeg chồng các PNG tự vẽ), **không** qua `khoi-tao.sh` / `dung.sh` / hyperframes. Video đã đăng FB + IG. Tony xem trên app Facebook iPhone và báo "hiển thị lỗi màn hình nhiều". So với bản chuẩn Dario (`projects/tony-dario-amodei-niem-tin-project`):

| Lỗi trên điện thoại | Nguyên nhân | Concept chuẩn làm |
|---|---|---|
| Khối logo cam + "TONY TRIEU / FREEDOM BUILDERS" bị thanh trạng thái và nút quay lại / tìm kiếm đè | đặt ở y 0–160 | nhãn chữ nhỏ ở y ≈ 240, trên cùng là nền trống |
| Logo, chữ "Nguồn: …" mất chữ đầu ở mép trái | đặt ở x ≈ 40. App FB cắt ≈ 90 px mỗi mép khi máy dài hơn 9:16 | mọi chữ cách mép ≥ 90 px. Tên nguồn nằm trong clip, góc phải |
| Dải đen kín bề ngang cắt clip làm đôi, trông như vỡ màn hình | phụ đề trên dải nền đặc rộng 1000 px ở giữa clip, kèm vệt mờ `boxblur` | hộp phụ đề bo góc, nền mờ, nằm trong đáy clip, rộng theo chữ |
| Slogan "Đưa sức mạnh của một tập đoàn…" và `@tonytrieu` ở đáy bị tên trang và caption của FB che | đặt ở y 1600–1880 | dưới clip để trống (FB/IG đặt tên trang, caption, nút ở đó) |
| Không có tiêu đề hook. Hàng avatar ✓ không có | bỏ phần trên của bố cục `the` | nhãn → avatar ✓ → tiêu đề 2–3 dòng có ô cam |

Cách tránh (đã vào SKILL.md luật 9–11, bước 8):
- Chỉ dựng bằng khuôn.
- Concept chuẩn là `the` theo bản Dario.
- Soi `scripts/soi-dien-thoai.sh` trước khi giao. Bản Jensen lỗi hiện rõ trong vùng đỏ và sọc tối, bản Dario sạch.

Mẫu là podcast **ngang** (16:9) vẫn dùng `the`: `cat` = vùng hình người nói trên khung mẫu, clip phóng theo bề ngang 1080 (k = 1080 ÷ bề ngang `cat`) rồi đặt `clip_top` ≈ 690. Clip ngắn hơn bản Dario thì `phu_de.top` = đáy clip − ≈ 165. Không tự cắt phóng, không vẽ dải che.

## Nhật ký

- **v1.8 · 09/11/2026** — video *Nhà sáng lập 21 triệu đô — hãy xây thứ bạn mê mẩn* (mục *Lần 9*): không đổi khuôn. `scripts/do-mau.py so-sanh` chạy được khi ffmpeg thiếu `drawtext`. Thêm 2 dòng cách làm (ffmpeg thiếu `drawtext` · caption mẫu không kiểm được). SKILL.md thêm dòng *Đã chạy thật*.
- **v1.7 · 06/11/2026** — video *Alexandr Wang — một đàn AI agent làm hơn cả đội 100 kỹ sư* (mục *Lần 8*): không đổi khuôn. Thêm cách làm khi Hoàng gửi **link cả trang Reels** (Chrome headless lấy danh sách + lượt xem → hỏi chọn) và đo mép clip nền tối bằng kênh xanh. SKILL.md: dòng *Đã chạy thật* + bước 1 ghi cách xử lý link trang Reels.
- **v1.6 · 04/11/2026** — video *Elon Musk — làm việc cật lực là thế nào* (mục *Lần 7*): `mau-build/build.mjs` thêm `clip_khung` (clip thẻ bo góc có lề như mẫu). Thêm 5 dòng cách làm (thẻ bo góc · viền tối ở góc · đo mép không numpy · xoá biểu tượng kênh · mẫu không tiêu đề). SKILL.md thêm dòng *Đã chạy thật* + trường `clip_khung`.
- **v1.5 · 04/11/2026** — video *Andrej Karpathy — thời AI tuyển kỹ sư phần mềm thế nào* (mục *Lần 6*): không đổi khuôn. Thêm 3 dòng cách làm (tên model lấy theo phụ đề in sẵn · giữ logo của bản quay gốc · `loudnorm` hụt thì bù `volume`).
- **v1.4 · 04/11/2026** — video *Peter Thiel — nói chuyện may mắn là lười suy nghĩ* (mục *Lần 5*): không đổi khuôn. Thêm 3 dòng cách làm (dấu kênh lệch chỗ giữa các video cùng kênh · hỏi giữ / xoá phụ đề Anh chung hộp với caption · vệt xoá trên áo trắng). SKILL.md thêm dòng *Đã chạy thật*.
- **v1.3 · 03/11/2026** — video *Sam Altman — nhà sáng lập giỏi bắt đầu từ ý tưởng, không phải từ công ty* (mục *Lần 4*): Hoàng bảo giữ phụ đề Anh, phụ đề Việt **ở trên** (khác Bill Gates: ở dưới). `mau-build/build.mjs`: dấu chìm `#dau` có nền navy mờ (`check` báo lỗi tương phản trên nền sáng). SKILL.md: thêm dòng *Đã chạy thật*, ngoại lệ luật 3 kiểu "Việt trên", nghĩa mới của `dau_chim`.
- **v1.2 · 01/11/2026** — video *Bill Gates — AI là công cụ mạnh nhất và mối đe doạ lớn nhất* (mục *Lần 3*): bố cục `toan-man` chạy thật lần đầu; Hoàng bảo giữ phụ đề Anh in sẵn, phụ đề Việt đặt dưới. `mau-build/build.mjs` thêm `phu_de.giu_toi_cau_sau`. SKILL.md: luật 3 ghi ngoại lệ "Hoàng bảo giữ phụ đề in sẵn", bảng `cau-hinh.json` thêm trường mới.
- **v1.1 · 01/11/2026** — video *Đàn ông và phụ nữ mua hàng không giống nhau* (mục *Lần 2*). `mau-build/build.mjs`: có dải phụ đề in sẵn đã xoá thì hộp phụ đề Việt nối liền cụm sau (bỏ khe 0,1 s) và cụm nối liền hiện ngay không mờ dần — chạy lại trên project ra `index.html` giống hệt bản đã đăng. Thêm 4 dòng *Cách làm đã chạy* (phụ đề in sẵn từng cụm nhấp nháy · hộp nối liền · mẫu không logo · tiêu đề `<br>`).
- **v1.0 · 31/10/2026** — tạo skill sau video *Elon Musk mở công ty vì không xin được việc*. Rút từ build viết tay của project: `mau-build/` (`lam-clip.py` · `dat-giong.py` · `build.mjs` · `dung.sh`, mọi nội dung trong một `cau-hinh.json`, toạ độ xoá đo trên khung mẫu gốc, thêm tua câu dài tới 1,15×, bố cục `toan-man` chưa chạy thật) + `scripts/do-mau.py` (xem · phong · dai · so-sanh) + `scripts/khoi-tao.sh`. Chạy thử khuôn trên chính video Elon: xem mục *Chạy thử khuôn* bên dưới. Lệnh Hoàng: “tạo 1 skill chuyen cho việc này , dịch và phụ đề, chèn thương hiệu , sau đó đăng lên fanpage tôi đi”.

### 15/11/2026 — chuyển sang Mac mini Freedom OS (KOL Tony Trieu)
- Brand từ `thuong-hieu.json` của KOL (Ink `#141210`, cam `#FA4616`, nhãn TONY TRIEU / FREEDOM BUILDERS); avatar = `kol/<slug>/chan-dung.png`.
- `dat-giong.py`: ffmpeg 7.0 trên máy này kẹt với `apad` không giới hạn + `atrim` → đổi sang `asplit` rõ ràng + `apad=whole_dur=TOTAL`. Chạy thử khuôn Elon với video giả + giọng `say`: đặt 7 câu, `hyperframes check` OK, khung đúng brand.
- Chưa chạy thật với giọng HeyGen của Tony → đo lại tốc độ đọc (ký tự/giây) sau video đầu và sửa công thức ở bước 5.
| 15/11/2026 · Tony Trieu · Jensen Huang CEO (Founded CEO) | HeyGen hết lượt (402, tài khoản TAI-KHOAN-HEYGEN) → giọng Microsoft NamMinh qua `uvx edge-tts --voice vi-VN-NamMinhNeural --rate=+8%` rồi `giong-heygen.py ghep --wav`: 7 câu 20,1 s, whisper nghe đúng · câu 7 dời 21,74→21,45 cho vừa chỗ · render + đoạn kết 27,7 s, −17,2 → loudnorm −15,8 LUFS, 4,5 MB |
| 15/11/2026 · Tony Trieu · Jensen (bản 2) | Chủ chọn giọng Tony nhân bản bằng VieNeu-TTS v3 Turbo (miễn phí, chạy máy, ~/.local/vieneu/.venv): mẫu 12 s cắt từ tony-claude-05-project/nguon/giong/voice.wav (giọng HeyGen TonyTrieu) → 21,0 s, whisper đúng 100% · câu 1 tua 1,10×, câu 5 1,07× · −15,8 LUFS. Thử thêm preset Thiện Minh/Hải Đăng/Quốc Tuấn/Adam bựa đều đúng lời |
- 15/11/2026 · Alexandr Wang (Founded CEO 1870097097755582): có sẵn `mkt-long-tieng/scripts/giong-vieneu.py` (giọng Tony nhân bản, mẫu `kol/tony-trieu/giong-mau/tony-12s.wav`); 6 câu đọc 21 s, khớp mốc gốc không cần tua. `ghep-outro.sh` cần `KD` đặt tay (env.sh không đặt) — thiếu thì tệp ra không có đoạn kết.
- **v1.9 · 24/11/2026** — dựng lại Jensen *định nghĩa thông minh* bằng khuôn (project `lt-jensen-huang-dinh-nghia-thong-minh-v2`, bố cục `the`, cat `[1080,810,0,629]`, clip_top 690, mẫu là reel dọc có thanh đen + tiêu đề Anh nên cắt bỏ). `mau-build/build.mjs` thêm `nguon_tac_gia` (nhãn "Nguồn: …" góc phải clip, right 95 px trong vùng an toàn; trước đây chỉ có ở bản sửa tay của project Dario) và nền mờ `#dau`/`#nguon` .84 (check báo lỗi tương phản trên cảnh sáng). Không điền `phu_de.top` khi có dải phụ đề in sẵn ở giữa clip: hộp tự đè lên dải đã xoá, che vệt delogo trên áo. Giọng dùng lại: cắt `voice.wav` đã đặt theo mốc câu → `nguon/giong/voice.srt` (mỗi câu một khối, `dat` = mốc câu). Bản render 121,0 s, −16,9 LUFS, ảnh soi điện thoại sạch.
- **v1.8 · 24/11/2026** — kaizen sau lỗi hiển thị video *Jensen Huang: định nghĩa thông minh* (mục *Lỗi hiển thị 24/11*). Thêm luật 9 (cấm script dựng riêng), luật 10 (concept chuẩn `the` = project Dario niềm tin), luật 11 (vùng an toàn điện thoại `x 90–990 · y 220–1540`) và `scripts/soi-dien-thoai.sh` (phủ vùng UI FB/IG lên khung để soi, bắt buộc ở bước 8). Lệnh Tony: “video mới tạo concept và hiển thị lỗi màn hình nhiều, xem concept cũ để học vqf kaizen tối ưu lại skills để lần sau nhớ mà sử dụng cho đúng”.
- **v2.0 · 25/11/2026** — Jensen/CBS 'mặc một kiểu đồ' (lt-jensen-huang-ao-giong-nhau): mẫu 720×1280 gồm clip trên (0–858) + bản lặp dưới, phụ đề in sẵn nằm ngoài vùng cắt → cat [720,540,0,0], không cần xoá phụ đề. Logo CBS [27,30,58,58] (xoá rộng hơn thì bợt trán). HeyGen gọi qua dist heygen-voice speakKol (route claude), 782 ký tự → 33,2 s (≈ 23,5 ký tự/giây). 47,0 s, −16,7 LUFS, đỉnh −2,8 dB.
- **v2.1 · 25/11/2026** — Jensen/CNBC 'AI là hệ điều hành của mọi ngành' (lt-jensen-huang-ai-he-dieu-hanh-nganh): mẫu 720×1280 có tiêu đề Anh trên, clip y 498–904, dải đỏ BREAKING NEWS đè đáy clip (y 786–834) → cắt bỏ bằng `cat` [720,282,0,500]; logo CNBC góc phải dưới nằm ngoài vùng cắt. Bảng "MAD MONEY" + logo CNBC trên phông chỉ hiện ở cảnh quay cận → `mau-build/lam-clip.py` thêm `xoa_theo_canh` ([{o: [vùng…], on: [[giây…]]}]), tìm cảnh bằng màu nền xanh của bảng (ffmpeg crop+scale=1:1).

- **v2.2 · 25/11/2026** — Jensen/CNBC bản sửa sau QC: `mau-build/build.mjs` thêm `nguon_an` (khoảng giây ẩn nhãn nguồn khi đè chữ trên hình) và `nhan_luc` (nhãn người nói hiện theo giây, pill cam dưới phụ đề). Lời phỏng vấn đọc cùng giọng Tony thì phải có nhãn "Người dẫn chương trình hỏi". Chạy `dung.sh --giu-clip` rồi render, không gọi lại HeyGen.
- **v2.3 · 26/11/2026** — Jensen/Hyperbolic AI 'đừng sợ AI, mọi quốc gia cần AI chủ quyền' (lt-jensen-huang-ai-chu-quyen): mẫu 720×1280 kiểu Hyperbolic (logo + tiêu đề Anh trên nền đen, clip y 430–971, phụ đề Anh từng cụm pop giữa clip y ≈ 748–780 hiện suốt) → cat [720,541,0,430], `xoa_luc_hien` o [140,736,440,52] on [[0,31]] (`do-mau.py dai` không tách bật/tắt vì cụm pop rộng hẹp khác nhau → coi như hiện suốt). HeyGen trả 402 hết lượt → VieNeu giọng Tony nhân bản: 654 ký tự → 32,1 s (≈ 20 ký tự/giây, chậm hơn HeyGen 23,5), whisper đúng 100%; câu 7 phải dời sớm 0,6 s (26,7) + tua 1,08×. `mau-build/build.mjs`: cụm phụ đề mở đầu (t0 ≤ 0,1 s) hiện ngay không mờ dần — trước đó khung 0 (ảnh bìa FB) lộ vệt delogo trên mặt vì hộp chưa kịp hiện. 34,9 s, −16,1 LUFS, đỉnh −1,1 dB, soi điện thoại sạch. Từ tải mẫu tới bài chờ duyệt ≈ 10 phút.
- **v2.4 · 26/11/2026** — Steve Jobs/Entrepreneurs 'Apple không có uỷ ban, startup lớn nhất hành tinh' (lt-steve-jobs-apple-startup-lon-nhat): mẫu 720×1280, clip y ≈ 431–990 có phụ đề Anh in sẵn (y 952–987), logo D8 góc phải dưới (x 607–677, y 929–984, lúc có lúc không) và dấu @entrepreneursonig → `cat` [720,494,0,431] cắt ngay trên dải phụ đề, không cần delogo (delogo dải rộng để lại vệt; `do-mau.py dai` không tách bật/tắt được). Clip 1080×742 đặt y 690, hộp phụ đề top 1266 nằm trong đáy clip, vẫn trong vùng an toàn. Người phỏng vấn (Walt Mossberg) chen hai câu cụt "No." / "No committees." → giữ tiếng gốc −6 dB, không lồng, không phụ đề, ghi vào kich-ban-doc.md; giọng Tony chỉ đọc lời Jobs. VieNeu sinh từng câu (18 câu, 0,9–5,4 s) rồi ghép cách 0,5 s thay vì đọc cả đoạn: `giong-heygen.py ghep --kiem` cắt đúng 18 khối, whisper khớp 100%; 5 câu phải tua 1,03–1,12×. 59,6 s + kết 4 s = 63,6 s, −16,2 LUFS, đỉnh −1,1 dB, soi điện thoại sạch. HeyGen vẫn 402. Từ nhận lệnh 07:23 tới bài chờ duyệt 07:38 ≈ 15 phút, chi phí 0.
- **v2.5 · 26/11/2026** — Alexandr Wang/Founded CEO 'tôi chỉ làm việc với người có điểm kiểm soát bên trong' (lt-alexandr-wang-diem-kiem-soat-ben-trong): mẫu 720×1280 Founded CEO quen (dấu foundedceo góc trái trên clip + dải phụ đề Anh y ≈ 782–848) → cat [720,540,0,459], `xoa_suot` dấu kênh + `xoa_luc_hien` dải phụ đề on [[0,38.6]]. VieNeu sinh 8 câu rồi ghép; câu 8 bản đầu tua 1,14× (> 1,1) → bỏ một chữ đệm ("kiểu"), sinh lại đúng 1 câu, ghép lại và `dung.sh --giu-clip`, còn 1,02×; các câu khác 1,00–1,10×. **Lưu ý:** `khoi-tao.sh` tự thêm "lt-" → truyền tên không có "lt-" (lần này ra lt-lt-… phải mv + sửa meta.json). whisper nghe cả MP4 cuối có thể tách nhầm đoạn (câu 7 ra "Họ chắc mình") dù nghe riêng đoạn 26,8–33,4 s đúng nguyên văn → khi lệch, cắt đúng đoạn nghe lại trước khi sửa giọng. `hyperframes snapshot -o <dir>` ghi đè frame-00 → mỗi mốc một thư mục con rồi gom. Lỡ chạy `post-add --draft` không tham số sẽ tạo bài nháp rỗng → huỷ bằng cancelPost. 38,4 s + kết 4 s = 42,4 s, −15,7 LUFS, soi điện thoại sạch, HeyGen vẫn 402, chi phí 0. Từ nhận lệnh 07:52 tới bài chờ duyệt 08:06 ≈ 14 phút.
- **v2.6 · 27/11/2026** — 2 video kênh Entrepreneurs on IG (mẫu 720×1280: tiêu đề Anh vàng/trắng trên nền đen, clip y ≈ 392–968 / 432–1006, phụ đề Anh pop ở y ≈ 832–863 / 897–930, dấu @entrepreneursonig ngay dưới phụ đề): cắt `cat` ngay trên dải phụ đề ([720,430,0,396] Jensen/Stripe Sessions 2024; [720,450,0,434] Alexandr Wang/Huge Conversations, cắt luôn logo "HU" góc phải dưới) → không cần delogo. VieNeu sinh từng câu rồi ghép cách 0,5 s. **Lỗi zsh:** `anullsrc=r=$sr:cl=mono` bị zsh hiểu `$sr:c` là modifier → luôn viết `${sr}`. VieNeu đọc "vở nhạc kịch" whisper nghe thành "nhà kịch" → đổi "làm nhạc kịch" rồi sinh lại một câu; tên riêng chỉ để ở phụ đề (Broadway, Muse đọc "Miu"). Cả hai −16,0/−16,2 LUFS, soi điện thoại sạch, chi phí 0.
- 01/12/2026 · lt-steve-jobs-nguoi-hang-a (Thunder Clips Studio FB 2186759205522711, 720×1280: tiêu đề y 306–390, clip y 401–876, phụ đề Anh trên nền đen y 906–978 ngoài clip): crop 720×472 ở y 403 → 1080×708, không cần delogo. Câu móc 15,88–21,88 s lên đầu, CTA dùng lại hình 46,0–52,5 s tắt tiếng. Zoom 1.10 cắt thêm trán (nguồn đã cận mặt) → hạ 1.06. VieNeu 14 câu 69,5 s; "chênh lệch" bị whisper nghe "tranh/trành" → đổi "khoảng cách"; "hạng A/B/C" viết đọc "hạng a / bê / xê" (đọc đúng), câu cuối "mấy người hạng a" nghe "hạng à" → đổi "bao nhiêu người hạng a rồi". 87,3 s · −16,4 LUFS · đỉnh −1,5 dBFS · PAGEERROR 0. Tải tới bài chờ duyệt ≈ 11 phút (20:47 → 20:58). Bài 184b7fea, tài sản 8706832a.
- 02/12/2026 · lt-unitree-h2x-bao-ve-chu (VTV24 FB 1552702306614106, 720×1280, nguồn ĐÃ tiếng Việt — lời bình VTV + logo "THỜI SỰ" x44–144 y80–150 suốt video + tiêu đề đỏ y≈1003–1200 lúc 0–5 s): không dịch mà viết lại lời bình giọng Tony từ thông số unitree.com, tắt hẳn tiếng VTV. fit-blur 1080×1240 ở y 560; logo: delogo đơn thuần để lại vệt trên nền cây sáng, chỉ làm mờ để lại mảng màu → delogo + `mo_suot` (boxblur, thêm vào lam-clip.py) + dấu chìm "Tony Trieu" đè đúng chỗ (còn mảng mờ nhạt quanh viên thuốc ở cảnh cây 36–43 s). Che tiêu đề đỏ bằng `che_luc_hien` [56,1000,608,212] 0–5,12 s, hook top 1527 padding 27 px. Khung 0 (bìa FB) từng chỉ có ô mực trống → hook và ô nhấn tiêu đề phải hiện từ khung 0 (`fromTo` opacity 1, `tl.set --hx 1`). Xếp lại cảnh bằng build/cat-mau.py cho khớp lời. VieNeu đọc "Iu ni tri" → whisper nghe "Unichi" (tr/ch), cần tai người. 9 câu, 55,4 s + outro 4 s, −16,0 LUFS sau 2 lượt loudnorm. Cảnh dao/ô tô là dàn dựng → lời bình ghi "Unitree dựng", "cứu hộ mô phỏng".
  - Sửa sau duyệt Jimmy (01:30): "để robot tự xử lý" ngầm nói tự hành (trang Unitree ghi Manual Controller: YES) → "để robot trình diễn"; hook phải khớp hình (không có cảnh "đỡ dao"). Âm đầu ngắn/nhẹ ("Pin…") bị nhạc lấp trong bản trộn → whisper nghe "Tin/Kim/Tony": sidechain nay lấy khoá giọng sớm 150 ms (`atrim=start=0.15` trên nhánh khoá) và mở câu bằng cụm dài hơn ("Thời lượng pin…"). Dấu chìm: padding dọc 34 px để nhãn phủ trọn vùng delogo+mờ.
