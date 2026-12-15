# Khung bộ sinh `build/` — chép rồi sửa

Bản mẫu: [mau-build/](mau-build/) (chép nguyên từ `~/Developer/hyperframes-projects/claude-10-lenh/build/` ngày 28/10/2026). Video mới: chép cả thư mục vào `$P/build/`, sửa theo bảng dưới, chạy `node build/build.mjs`.

**Giao diện theo [brand-video.md](brand-video.md)** (đổi 29/10/2026): nền sáng `#EFEFEE`, thẻ trắng viền `#D9DCE5`, chữ navy `#131628`, nhấn tím `#6F00FF`; terminal nền navy, chữ trắng, lệnh `#C9A7FF`; thẻ chương nền navy, chừa dải sáng y < 280 cho nhãn `TONY HOANG / AI & GROWTH`; một font Be Vietnam Pro (JetBrains Mono chỉ cho lệnh, mã, terminal); không phát sáng.

**Vì sao dùng bộ sinh:** 13 composition + 142 hiệu ứng âm thanh + 55 cụm phụ đề viết tay thì không sửa nổi; đổi một mốc giọng là phải dời hàng trăm số. Bộ sinh giữ mọi thời gian **tương đối** với mốc giọng `T`, nên tạo lại giọng chỉ cần sửa `T`.

## Các tệp

| Tệp | Chứa gì | Video mới sửa gì |
|---|---|---|
| `shared.mjs` | `T`, `T_OUT`, `TOTAL`, `LEAD = 0.4` · `BAND` (thẻ chương bắt đầu từ y 280) · `CAM_Y` · `KEY_Y` · bảng SFX (`SFX_PRE` độ trễ tới đỉnh âm, `SFX_LEN`, `SFX_MEDIA`) · `FONTS` · `BASE_CSS` (token brand: nền `--g` `#EFEFEE`, tím `--acc`, chữ nhấn trên nền tối `--on`, terminal navy `--term`… · `.hl` ô từ khoá tím) · `HFX(id)` bộ hàm động · `chapter()` thẻ chương 4 kiểu (iris · wipe · blinds · slash) · `sceneFile()` · `chapterHtml()` · `base(n) = T[n-1] − LEAD` | `T`/`T_OUT`/`TOTAL` từ `moc.py`; danh sách mục (`CMDS`); màu giữ theo brand-video.md |
| `scenes1–3.mjs` | Mỗi cảnh một object: `{ id, n, css, html: () => …, js: (H, D) => {…}, sfx: [[giây, tên, âm lượng, độ dài?], …] }`. Giây trong `js` và `sfx` tính từ đầu cảnh | Viết lại nội dung từng cảnh; giữ cấu trúc object |
| `rail.mjs` | Hàng phím + linh vật chạy suốt video (z 50), nằm dưới phụ đề (phím y 1560), nhảy sang phím mới ở mỗi `T`; phím đang bấm tím chữ trắng | Đổi nhãn phím; bỏ nếu video không cần |
| `captions.mjs` | Nhãn `TONY HOANG / AI & GROWTH` (x 90, y 228, màu nền sáng) suốt video · `CAPS = { số khối SRT: [[chữ đọc, chữ hiện], …] }` — chia khối thành cụm theo tỉ lệ số ký tự; hộp navy y 1330, Be Vietnam Pro 700 46 px, chữ mờ sáng thành trắng đúng lúc đọc; `` `x` `` = từ khoá trắng trong ô tím. Câu đầu sau thẻ chương trễ 0,3 giây | Viết lại `CAPS` theo lời thoại mới; `AFTER_CARD` = các khối mở đầu mỗi mục |
| `build.mjs` | Đặt cảnh: mục `i` chạy từ `T[i] − 0,4` tới `T[i+1]` (cảnh cũ ở lại tới khi thẻ chương mới che kín) · rail z 50 · phụ đề z 60 · vignette · hạt phim `steps(1755)` · giọng · nhạc (`data-volume` 0.13, fade) · mỗi SFX có `data-duration`, tự chia làn để không chồng | Âm lượng nhạc; danh sách cảnh nếu số mục khác 10 |

## Hàm động trong `HFX` (dùng trong `js` của cảnh)

`type` (gõ từng ký tự, trả giây kết thúc) · `wipe` · `pop` · `blur` · `on` / `off` · `hl` (ô tím quét trái → phải 250 ms trên `<span class="hl">`, tối đa 1–2 cụm mỗi câu) · `rise` · `words` · `count` (số chạy) · `spin` · `draw` (vẽ nét SVG) · `punch` (zoom giật) · `shake` · `chapter` (thẻ chương). Tất cả ghi vào một timeline `H.tl` dừng sẵn; `sceneFile()` tự đăng ký `window.__timelines[id]`.

## Đổi số mục

`build.mjs` ghép `[s1 … s10]` với `T`. Ít hoặc nhiều mục hơn: sửa mảng cảnh, `CMDS`, `AFTER_CARD`, `rail.mjs` (số phím). Thẻ chương xoay vòng 4 kiểu chuyển — giữ luân phiên để mắt không chán.

## Luật HyperFrames hay vấp (chi tiết ở skill `hyperframes`)

- Không tween `display` / `visibility` trên phần tử `.clip`; ẩn hiện bằng `opacity` ở phần tử con.
- Không đặt CSS `transform` lên phần tử GSAP sẽ biến đổi.
- Mọi `<audio>` phải có `id`; SFX nên có `data-duration` để không kéo dài làn.
- Đường dẫn tài nguyên viết `assets/...`, không có `/` đầu.
