---
name: mindmirror-video-lo-ren
description: >-
  Hậu kỳ video người nói dọc 9:16 (Reels, TikTok, Shorts) của MindMirror — tự ghép nhiều đoạn quay iPhone (cắt đầu đuôi, bỏ câu nói vấp, tăng tốc giọng), rồi dựng theo một trong hai design system — Lò Rèn (thép xước, chữ chrome, lửa cam, tia lửa) hoặc Poster (khối cam/navy cắt chéo, chữ khổng lồ, dải nghiêng). Phụ đề Việt đủ dấu, tự chuyển HDR sang SDR để da hồng hào, tự trám đoạn cầm điện thoại bằng cảnh full kèm vòng mặt. Dựng bằng HyperFrames, ra mp4 −14 LUFS. Trigger: "hậu kỳ video này", "ghép các đoạn quay này", "làm video Lò Rèn", "làm video Poster", "edit video nói chuyện", "/mindmirror-video-lo-ren".
---

# Video Lò Rèn / Poster — version 1.1.1

| Phiên bản | Ngày | Thay đổi |
|---|---|---|
| 1.0 | 27/10/2026 | Bộ Lò Rèn, một clip liền |
| 1.1 | 28/10/2026 | Ghép nhiều đoạn quay (`ghep-doan.py`, `boc-doan.py`, `cat-tay.json`), tăng tốc giọng, bộ Poster (`bo/poster/`), nhạc không gắn cứng mốc video 1 |
| 1.1.1 | 29/10/2026 | Đóng gói chạy được trên máy không có vault: biến `MINDMIRROR_VAULT`, logo thiếu thì cảnh báo (hoặc lấy `assets/logo.png`, `assets/logo-icon.png` trong skill), SFX tìm thêm ở `~/.claude/skills/mindmirror-video-lo-ren/assets/sfx` |

Hai bộ đã duyệt:

| Bộ | Mẫu đã giao | Khi nào |
|---|---|---|
| `lo-ren` (H) | `~/Movies/Video MKT Team/1 - hau ky v3 lo ren.mp4`, `2 - Script 1 - lo ren.mp4`, `3 - Script 3 - lo ren.mp4` | chất "rèn thông tin thành tài sản", nhiều cảnh minh hoạ quy trình |
| `poster` (I) | `~/Movies/Video MKT Team/4 - Script 4 - poster.mp4` | thông điệp ngắn, đập mạnh, mỗi câu một tấm poster — sếp chọn 28/10/2026 |

Biến một clip người nói (quay điện thoại, ngồi trước camera) thành video dọc có hình động Lò Rèn. Bản mẫu đã duyệt: `~/Movies/Video MKT Team/1 - hau ky v3 lo ren.mp4` (27/10/2026), nguồn ở `~/Movies/Video MKT Team/_nguon-hau-ky/1-lo-ren/`.

Bộ thành phần, màu, hàm JS, vùng an toàn: [tham-khao/thanh-phan.md](tham-khao/thanh-phan.md).

## Công cụ cần (máy MindMirror đã có đủ)

`ffmpeg` có `zscale`, `npx hyperframes` (0.8.x), `uv`, `~/.venvs/mlx-whisper` với model `whisper-large-v3-turbo`. Skill dưới đây gọi `<K>` = thư mục skill này.

## Quy trình

Bước có **cổng duyệt** thì dừng, gửi sếp xem, chỉ đi tiếp khi sếp chốt.

0. **Nhiều đoạn quay** (sếp gửi zip `IMG_xxxx.MOV`): giải nén vào `_nguon-hau-ky/<tên>/clips/`, bóc lời từng đoạn `~/.venvs/mlx-whisper/bin/python -I <K>/scripts/boc-doan.py <thư-mục-đoạn> words-doan.json` → kiểm thứ tự (theo tên file), câu nói lặp/vấp, đoạn quay lại. Ghép: `python3 <K>/scripts/ghep-doan.py <thư-mục-đoạn> ghep-tho.mp4 1.15` (tốc độ giọng ×1,15 giữ cao độ — sếp yêu cầu "tăng tốc độ nói" 28/10/2026). **Đối chiếu điểm cắt với mốc chữ trong words-doan.json**: bộ dò khoảng lặng hay để sót lặng đầu (đã gặp 1,9 s ở câu mở video) hoặc cắt muộn khi giọng vào nhẹ → sửa bằng `cat-tay.json` cạnh `ghep-tho.mp4` (`{"IMG_8028": {"vao": 1.65, "ra": 10.0}}`), câu nói lặp giữa đoạn thì đặt `vao` qua khỏi chỗ lặp. Phòng tối/áo tối thêm `--eq "gamma=1.05:contrast=1.02:saturation=1.04"`. **Bắt buộc soát cử chỉ bật/tắt máy** (sếp quay bằng điện thoại tự cầm: mỗi đoạn mở đầu bằng tay rút về sau khi bấm quay, có khi kết thúc bằng tay với tới tắt): `uv run -q --with numpy python -I <K>/scripts/do-chuyen-dong.py <thư-mục-đoạn> words-doan.json goi-y-cat.json` rồi NHÌN 0,8 s đầu/cuối mỗi đoạn (10 khung/giây). Cử chỉ xong trước chữ đầu → dời `vao` qua nó trong `cat-tay.json`. Cử chỉ đè lên chữ (thường gặp: tay rút về trong 0,2–0,5 s đầu khi đã bắt đầu nói) → **không cắt mất chữ**, mà che hình bằng khối quét full màn hình đúng khoảng đó, tiếng vẫn liền: ghi `che-rut-tay.json` (cạnh `template.html` trong thư mục dự án) = [[đầu, cuối] trên bản ghép] (độ dài nguồn 0,3–0,7 s ÷ tốc độ; bỏ đoạn đã nằm trong cảnh trám/cảnh full). `build.py` tự bơm vào hằng `CHE`, `am-thanh.py` tự thêm tiếng quét. Cả hai bộ đã có sẵn `#wipe` nằm DƯỚI lớp cảnh để chữ vẫn hiện: Poster = khối cam, Lò Rèn = thép than chì viền lửa hai mép. Đã áp cho Script 1 (2 chỗ), Script 3 (6 chỗ), Script 4 (12 chỗ) ngày 28/10/2026. Rồi dùng `ghep-tho.mp4` làm video gốc cho bước 1 (xoá nó sau khi tạo dự án để giữ chỗ đĩa). Các vết nối giữa đoạn quay: che bằng cú đẩy khung (`tl.set("#vw",{scale})` luân phiên 1,0/1,1 ở mỗi mốc nối trong `ghep-tho.json`) + tiếng gió nhẹ.
1. **Tạo dự án** cạnh video gốc, trong `_nguon-hau-ky/<tên>/`:
   `bash <K>/scripts/tao-du-an.sh "<video>" "<thư-mục-dự-án>" [lo-ren|poster]`
   Script tự kiểm HDR (`arib-std-b67`/`smpte2084`) và tonemap sang SDR bt709, tách `voice-raw.wav`, chép template/font/logo, ghép `soi/giay-*.jpg` (mỗi khung = 1 giây).
2. **Bóc lời:** đứng trong thư mục dự án chạy `~/.venvs/mlx-whisper/bin/python -I <K>/scripts/boc-loi.py voice-raw.wav` → `seg.json` + `loi.txt`. Sửa `loi.txt`: chính tả, tên riêng (ChatGPT, Claude, Second Brain, Brain OS…), dấu câu — **giữ nguyên số dòng**. Rồi `python3 moc.py` → `timing.json`.
3. **Dò đoạn cầm điện thoại:** mở từng `soi/giay-*.jpg` ra NHÌN. Tìm khung có điện thoại trong tay hoặc cúi xuống đọc. Chốt ranh tới 0,2 giây bằng `bash <K>/scripts/soi-ranh.sh <dự-án> <giây1> <giây2>…` rồi nhìn `soi/ranh.jpg`. Ghi vào `du-an.json` → `"tram": [[đầu, cuối], …]`. Vật nhỏ cầm suốt video thường là micro không dây — không phải điện thoại.
4. **Kịch bản cảnh** (trình sếp dạng bảng: giây · lời · cảnh · asset · tiếng): mỗi câu một nhịp. Đoạn trong `tram` bắt buộc là cảnh trám full màn hình (`.forge` + `IRIS_IN` phủ kín **trước** đầu đoạn ≥0,05s, `IRIS_OUT` bắt đầu **sau** cuối đoạn) + `PIP_ON/PIP_OFF`. Ngoài đoạn trám: người nói + tấm thép đầu khung. **Cổng duyệt.**
5. **Viết cảnh:** sửa phần giữa hai dấu `PHẦN RIÊNG TỪNG VIDEO` trong `template.html` (HTML cảnh và mốc JS), giữ nguyên CSS, hàm và khối phụ đề. Mốc luôn theo `kw(câu, "chữ")`, không gõ giây tay trừ ranh trám. Sửa `data-start`/`data-duration` của từng clip cảnh; cảnh cuối dùng `{{REST:<giây bắt đầu>}}`.
6. **Soát tĩnh trước khi render:** `python3 build.py && (cd comp && npx --no-install hyperframes lint)` (cảnh báo `nested_structure` là bình thường, lỗi thì sửa), rồi `npx --no-install hyperframes snapshot comp --at <giữa mỗi cảnh, ranh trám> --no-end -o <scratchpad>` và mở contact sheet ra nhìn.
7. **Tiếng động:** sửa phần `CUE RIÊNG TỪNG VIDEO` trong `am-thanh.py` — mỗi `slam()` một `hit()` cùng mốc, mỗi `sparks()` một `spk()`, `IRIS_IN` một `whoosh_low`+`thud`, chữ ký cuối `bell()`. Khoảng 35–45 cue cho 1 phút; không gắn tiếng cho từng chữ.
8. **Render:** `bash render.sh "<thư mục video>/<tên> - lo ren.mp4"` (build → HyperFrames `--sdr --workers 1`, ~2–3 phút cho 1 phút video → trộn tiếng → −14 LUFS).
9. **Soát thành phẩm:** `bash qa.sh "<file>"` rồi NHÌN `qa/ranh.jpg` (không được lộ điện thoại ở bất kỳ khung nào) và `qa/cau.jpg` (dấu tiếng Việt đủ, không chữ đè mặt, không chữ chạm phụ đề). Gửi file cho sếp. **Cổng duyệt.**

## Luật đã trả giá — không được bỏ

| Luật | Vì sao |
|---|---|
| Video iPhone luôn kiểm HDR, tonemap sang SDR trước mọi bước; render HyperFrames luôn `--sdr` | 27/10/2026 bản v2 da trắng bệch, vùng sáng cháy vì xử lý HLG như SDR; HyperFrames gặp nguồn HDR thì render 16-bit bt2020 chậm gấp nhiều lần và ra file HDR bạc màu trên mạng xã hội |
| Không khử màu, không làm xám khung hình người nói, không đắp thêm lọc hồng lên bản đã tonemap | sếp chê "trắng bệch"; đắp lọc lên bản tonemap thì da đỏ quá tay |
| Chữ gradient (`.chrome`, `.moltenT`) phải có padding trên/dưới (đã có trong CSS) và gradient đặt trên từng `.w`, cha `.kt` để `background:none` | gradient chỉ sơn trong khung nền → mất dấu Ề, Ọ, Ạ ("ĐỌC LẠI" thành "ĐOC LAI"); cha và con cùng gradient thì hiện vạch trắng lạ |
| Font nhúng bằng file trong `comp/assets/fonts/`; cấm Avenir Next và Menlo | Avenir méo dấu móc ơ/ư; Menlo thiếu 46 ký tự tiếng Việt |
| `.cap` phải có `top:auto` | `.clip` có `inset:0` → phụ đề nhảy lên đầu khung |
| `sparks()` dùng `immediateRender:false` (đã có) | không có thì tia lửa hiện sẵn khắp màn hình từ giây 0 |
| Chuyển cảnh trám không lấy tâm ở giữa khung | tâm 540,960 trùng miệng người nói → chấm đen trên miệng |
| Cam chỉ là khối hoặc chữ lửa cỡ lớn; phụ đề nhấn bằng khối `#E65411`, chữ trắng | sếp duyệt cam `#FF7A1A` làm điểm nhấn nhưng không muốn chữ cam nhỏ |
| Mọi hình ảnh có logo gốc ở `5. Hộp Công Cụ/anh/` (script tự chép qua neo `~/.mindmirror-vault`) | luật nhận diện Water & Metal |
| Poster: dòng chữ khổng lồ thứ hai cách dòng đầu ≥ cỡ chữ × 1,0 (190px → top 110 / 302); `.tag` phải `width:max-content` (đã có) | dấu mũ Ộ, Ể chạm dòng trên; nền thẻ hẹp hơn chữ làm cụt "“PROMPT”" |
| Cắt theo HÌNH, không chỉ theo tiếng: điểm cắt dò bằng khoảng lặng vẫn giữ cử chỉ rút tay sau khi bấm quay (12/14 đoạn Script 4) | sếp phát hiện 28/10/2026 "vẫn còn đoạn anh rút tay lại khi bật camera" sau khi video đã giao |
| Không để khối/tấm trống quá ~1,5 s chờ chữ khoá: chữ lớn đầu tiên của cảnh hiện trong 1 s sau khi khối vào (dùng từ sớm trong câu hoặc `s(i)+0.25`); hook hiện chữ ở giây 0,3 | bản đầu Script 4 để khối cam trống 3,5 s ở hook — người lướt bỏ đi trước khi thấy thông điệp |
| Poster: khối `.blk` cao ≤ 650 px, dải `.band` đặt từ y 1176 (ngực), không bao giờ ngang mắt; logo cố định `#wm` góc dưới phải | đầu người nói bắt đầu ~y 510, mắt ~650 |
| Người nói lên hình suốt video (không cầm điện thoại) vẫn nên có ≥1 cảnh full màn hình + vòng mặt cho đoạn ví dụ/câu lệnh mẫu | đổi nhịp; Script 3 và 4 làm vậy, sếp duyệt |
| Câu lệnh mẫu tự viết trên hình phải ghi "minh hoạ" | không trình bày như câu lệnh thật sếp đã dùng |
| Whisper hay nghe sai tên riêng của sếp: "Friends OS/BrandsOS" = Brain OS, "Second Range/Rain/Rank" = Second Brain, "Mi/My" = Me (hồ sơ Me.md), "AI Aizen/Agen" = AI Agent (chưa chắc — hỏi sếp), "comment from" = PROMPT (chưa chắc) | đoán sai trên phụ đề là lỗi lộ nhất; chỗ chưa chắc phải báo sếp khi giao |
| Trước khi ghép/render kiểm `df -h`: cần ~1 GB trống cho 2 phút video | 28/10/2026 ổ còn 265 MB, ffmpeg chết giữa chừng |
| Ưu tiên tiếng tự thu của sếp: `am-thanh.py` tự lấy `assets/sfx/<vai>-NN.flac` nếu có (đổi chỗ bằng biến `LOREN_SFX`), vai chưa thu mới dùng bản tổng hợp | sếp muốn bộ SFX độc bản; bản tổng hợp chỉ là tạm |

## Nạp bộ tiếng tự thu

Danh sách 16 vai, cách thu bằng iPhone: `4. Kiến Tạo/3. Tài Nguyên/Bộ âm thanh riêng — MindMirror — Lò Rèn.md`. File thô để ngoài vault (vd. `~/Movies/Video MKT Team/_sfx-goc/`), mỗi vai một file đặt đúng tên vai. Nạp:
`uv run -q --with numpy --with scipy --with soundfile python -I <K>/scripts/nap-sfx.py <thư-mục-file-thô>`
Script tách từng lần thu, cắt im lặng, lọc ù, cân −1 dBFS, báo clip và tên sai. Dự án tạo trước khi nạp vẫn dùng được vì `am-thanh.py` đọc thẳng thư mục `assets/sfx` của skill.

## Đầu ra

- `<thư mục video>/<tên> - lo ren.mp4` — 1080×1920, 30fps, H.264 SDR bt709, AAC 192k, −14 LUFS.
- `_nguon-hau-ky/<tên>/` — toàn bộ nguồn dựng, chạy lại `render.sh` sau mỗi chỉnh sửa.
- Đăng video lên kênh nào chỉ làm khi sếp bảo.
