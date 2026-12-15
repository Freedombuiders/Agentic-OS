# Bộ thành phần Lò Rèn — tra nhanh khi viết cảnh

Mọi thứ dưới đây đã có sẵn trong `template/template.html`. Viết cảnh mới bằng cách ghép các mẫu này, đừng tự chế màu hay font.

## Màu (design system H — Lò Rèn)

| Vai trò | Mã | Dùng |
|---|---|---|
| Than chì | `#0E1720` | nền cảnh trám, viền chữ phụ đề |
| Indigo | `#102A43` | thẻ dập tối (`.st.dark`) |
| Thép | `#A7B0B8` → gradient `.plate` | tấm thép xước, thẻ, biển tên |
| Lửa cam | `#FF7A1A` → `#E65411` | `.molten`, `.moltenT`, khối nhấn |
| Chữ khắc | `#33404A` | `.eng` trên tấm thép |

Luật màu: cam chỉ là **khối** hoặc **chữ gradient lửa cỡ lớn**. Từ khoá trong phụ đề nằm trên khối `#E65411`, chữ vẫn trắng.

## Chữ

| Lớp | Font | Cỡ trên khung 1080×1920 |
|---|---|---|
| `.disp` | Phudu 900, in hoa | 90–190px tiêu đề, 34–84px thẻ |
| thân, phụ đề `.capin` | Be Vietnam Pro 800 | phụ đề 60px |
| `.mono` | JetBrains Mono 800, giãn chữ | nhãn 16–30px |

## Lớp CSS

| Lớp | Là gì |
|---|---|
| `.plate` | tấm thép xước có bóng nổi, đặt `position:absolute` + toạ độ |
| `.eng` | chữ khắc chìm trên thép |
| `.chrome` / `.moltenT` | chữ ánh bạc / ánh lửa (gradient cắt theo chữ) |
| `.molten` | khối thép nung (nền gradient lửa + quầng sáng) |
| `.st.dark` / `.st.hot.molten` | thẻ dập nhỏ: tối / nung đỏ |
| `.forge` + `.brush` | nền cảnh trám: than chì + quầng lửa đáy |
| `.node`, `.pipe > i.molten` | trạm tròn + ống có dòng lửa chảy (sơ đồ luồng) |
| `.big` | tấm thép ngang lớn có số thứ tự (danh sách 3 ý) |
| `#mtube > #mfill` | ống đo bối cảnh, lửa dâng dần |
| `.kt` | đánh dấu tiêu đề để `kin()` tách từng chữ |

## Hàm JS (trong khối `<script>`)

| Hàm | Dùng |
|---|---|
| `kw(câu, "chữ", lần)` | mốc giây của chữ trong câu thứ `câu` (đếm từ 0, theo `timing.json`) |
| `s(i)`, `e(i)` | đầu / cuối câu i |
| `slam(sel, t, xoay)` | thẻ dập xuống nặng 0,24s rồi lún nhẹ. Cue âm thanh `hit(t)` khớp sẵn độ trễ 0,22s |
| `kin(sel, t, gap)` | tiêu đề bay từng chữ |
| `pop(sel, t, from, d, ease)` | hiện mềm |
| `hide(sel, t)` | ẩn (chỉ dùng cho cảnh người nói, cảnh trám tự rút bằng `IRIS_OUT`) |
| `sparks(x, y, t, n, seed)` | tia lửa định trước bằng PRNG — luôn đổi `seed` mỗi chỗ |
| `IRIS_IN(sel, t)` / `IRIS_OUT(sel, t)` | quét thép nung phủ màn hình từ dưới lên / rút lên trên (0,3s / 0,35s) |
| `PIP_ON(t)` / `PIP_OFF(t)` | vòng mặt người nói viền lửa ở góc dưới phải trong cảnh trám |

## Mẫu cảnh của video 1 (đọc template để chép)

| Mẫu | id | Khi nào |
|---|---|---|
| Danh sách chat cuộn + câu hỏi dập lửa | `#sH` | hook nêu đau |
| Biển tên thép + tem "lỗi rất phổ biến" | `#sI` | giới thiệu người nói |
| Cảnh trám vấn đề: tiêu đề chrome + lửa, 2 thẻ, mảnh vụn bay, tem cam | `#fa` | che đoạn cầm điện thoại khi kể vấn đề |
| Tấm thép đầu khung + 3 thẻ dập | `#sS` | nêu giải pháp, người nói nhìn camera |
| Cảnh trám 4 nhịp (`.beat`): luồng 3 trạm, tài liệu, danh sách 3 tấm, ống đo | `#fb` | che đoạn dài, ví dụ |
| Tấm thép "chưa đủ" + chuỗi 3 bước | `#sC` | câu chốt |
| Biển workshop + tem ngày/miễn phí + ống tiến độ | `#sW` | giới thiệu offer |
| Bong bóng comment gõ chữ + logo cuối | `#sX` | kêu gọi |

## Vùng an toàn trên khung 1080×1920 (người nói ngồi giữa)

- Đầu người nói bắt đầu khoảng y 510 → tấm thép đầu khung giữ trong y 70–500.
- Phụ đề: `bottom:400px` → khoảng y 1440–1520, đừng đặt gì ở đó.
- Vòng mặt PiP: x 790–1030, y 1170–1410 → trong cảnh trám để trống góc này.

---

# Bộ Poster (design system I) — `bo/poster/template.html`

Tạo dự án bằng `tao-du-an.sh <video> <dự-án> poster`. Mẫu chạy được: video 4 Script 4 (28/10/2026). Cùng màu, font, phụ đề, vòng mặt với Lò Rèn; khác chất liệu: không thép, không tia lửa — khối màu phẳng + chữ khổng lồ.

| Lớp | Là gì |
|---|---|
| `.blk.o` / `.blk.n` | khối cam `#FF7A1A` / navy `#102A43` phủ đầu khung, cắt chéo (cao 650, mép phải 72%) |
| `.lab` | nhãn mono nhỏ ở đầu khối (tự đổi màu theo khối) |
| `.g` (+ `.w` trắng, `.o` cam, `.out` / `.outw` chữ rỗng viền) | chữ khổng lồ Phudu 190px, tối đa 2 dòng, mỗi dòng ≤ 10 ký tự ở 190px (dài hơn thì hạ 150/118) |
| `.band.o` / `.band.n` | dải nghiêng −4° ngang ngực (y 1176), liệt kê ý bằng `<span>` + `.dot` |
| `.tag.o` / `.tag.n` / `.tag.e` | thẻ chữ Phudu có nền, `width:max-content` |
| `#pnm` | biển tên navy + vạch cam |
| `.pfull` + `#pcard` | cảnh full màn hình: nền navy + thẻ câu lệnh (gạch ngang chữ bằng `.strike i`) |
| `#wm` | logo cố định góc dưới phải |

| Hàm JS | Dùng |
|---|---|
| `SWEEP("#pX", t)` | khối màu lướt vào từ trái + nhãn hiện |
| `BIG(sel, t)` | chữ khổng lồ đập vào, lún nhẹ (0,22 s) — tiếng `boom`/`thump` cộng 0,2 s |
| `BAND(sel, t)` / `ITEM(sel, t)` | dải nghiêng trượt vào / từng mục sáng lên theo lời |
| `OUT("#pX", t)` | tắt cảnh trước khi khối sau lướt vào |

Nhịp: mỗi câu một poster; chữ khổng lồ = 2–4 từ khoá của câu, không chép nguyên câu (phụ đề đã có). Âm thanh Poster: gió quét + trống bass + tách nhỏ cho mục trên dải, chuông đồng cuối — không dùng búa kim loại.
