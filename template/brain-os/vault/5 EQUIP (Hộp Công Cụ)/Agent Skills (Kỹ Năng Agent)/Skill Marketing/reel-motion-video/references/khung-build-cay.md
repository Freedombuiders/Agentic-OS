# Khung "bản đồ cây" — chép rồi viết lại nội dung

Dùng khi video mẫu là **sơ đồ / bản đồ / cây / hệ sinh thái** ("tất tần tật về X", "X có những nhánh nào"): một nút gốc ở giữa, tối đa 10 nhánh toả ra, máy quay bay tới từng nhánh, cuối thu nhỏ ra thấy cả cây. Video dạng **danh sách N mục** thì dùng [khung-build.md](khung-build.md).

Bản mẫu: [mau-build-cay/](mau-build-cay/) (chép từ `~/Developer/hyperframes-projects/claude-cay-he-sinh-thai/build/` ngày 28/10/2026 — video "Cây hệ sinh thái Claude", 137,5 giây). Đọc `mau-build-cay/BRIEF.md` trước.

**Giao diện theo [brand-video.md](brand-video.md) (nền sáng, từ 29/10/2026):** giấy trắng chấm lưới navy rất nhạt, nét vẽ + chữ navy `#131628`, tím `#6F00FF` cho số tròn, vệt chạy, lộ trình, từ khoá; tô nền nhạt `#F1E8FF` thay bút dạ quang (lòng nút, giấy note, nhãn beta); một font Be Vietnam Pro (JetBrains Mono chỉ cho code); không phát sáng. Nhãn `TONY HOANG / AI & GROWTH` nằm trong composition `brand` (do `build.mjs` sinh), cố định trên màn hình từ giây 0. Màu nằm trong `C` (`shared.mjs`) — không gõ mã màu lẻ.

## Bắt đầu nhanh

```bash
K=~/Developer/GitHub/tony-brain/.claude/skills/reel-motion-video
cd ~/Developer/hyperframes-projects && npx hyperframes init <tên> --example blank --resolution portrait --non-interactive
P=~/Developer/hyperframes-projects/<tên>
$K/scripts/tai-san.sh $P                      # 10 font + 17 SFX (có tiếng bút) + hạt giấy
mkdir -p $P/build && cp $K/references/mau-build-cay/*.mjs $P/build/
cp $NHAP/giong/voice.wav $NHAP/giong/voice.srt $P/assets/audio/
# nhạc HeyGen thường chỉ 24–32 s → nối vòng:
$K/scripts/tai-san.sh noi-nhac $P/.media/audio/bgm/bgm_001.wav $P/assets/audio/bgm.wav 5
```

Rồi viết lại **ba chỗ**: `BR` + nội dung trong `map.mjs`, `CAPS` trong `captions.mjs`, `BRIEF.md`. Không đụng `engine.mjs`, `shared.mjs`, `build.mjs` (trừ `TAIL`, `BGM_VOLUME`).

## Lưới và toạ độ

```
 tấm giấy 3240 × 5760 = 3 cột × 4 hàng ô 1080 × 1440        thứ tự máy quay (theo kim đồng hồ)
 ┌────────┬────────┬────────┐                                  1 → 2 → 3
 │ (0,0)  │ (1,0)  │ (2,0)  │  hàng 0: nút thấp (y≈1130),          ↓
 ├────────┼────────┼────────┤          chi tiết ở trên       10        4
 │ (0,1)  │  HUB   │ (2,1)  │          (y 320–1040)           ↑        ↓
 ├────────┤ 1620,  ├────────┤  hàng 1–3: nút cao (y≈390),     9        5
 │ (0,2)  │  2880  │ (2,2)  │          chi tiết ở dưới            ↓
 ├────────┼────────┼────────┤                                  8 ← 7 ← 6
 │ (0,3)  │ (1,3)  │ (2,3)  │  (1,3) = "gốc" ngay dưới hub
 └────────┴────────┴────────┘
```

- Máy quay neo ở màn hình (540, 720): ở tỉ lệ 1, **toạ độ trong ô = toạ độ màn hình**. Viết nội dung bằng `X(x)`, `Y(y)` của nhánh (đổi toạ độ ô → toạ độ tấm giấy).
- **Vùng an toàn trong ô:** x 70–1010 · y 320–1280 (chữ quan trọng nên trong x 90–900). Trên đó là nhãn thương hiệu (y 220–275, có tấm trắng mờ 58 % sau nhãn); phụ đề từ y 1330; dưới 1500 bị giao diện Reels che. `drift` phóng 3 % quanh (540, 720) — đã tính trong vùng này.
- Nút đặt ở phía gần hub: cột trái x≈700–760, cột phải x≈380–460 (số tròn bên trái nút phải ≥ x 68). `c1` gần hub (giữ đường trong cột giữa), `c2` ở phía đường đi vào nút. Sau khi build, chụp cảnh thu nhỏ (`OVER`) để chắc đường nhánh không cắt qua chữ.
- Bán kính nút tự tính theo độ dài tên (`name.length × 15,5 + 72`) → tên dài quá 15 ký tự thì rút gọn, đưa phần sau vào `sub`.
- Ít hơn 10 nhánh: bỏ ô cuối vòng; `BR` chỉ chứa nhánh có thật.

## Nhịp một nhánh (`openBranch`)

`f = đầu khối giọng "Nhánh N" − 0,4 s` → bay 1,05 s · vẽ đường + ngòi bút 0,95 s · vòng nút ở f+1,0 (0,55 s) · tên f+1,2 · số f+1,45 · dòng phụ f+1,6. Chi tiết của nhánh bám các khối giọng sau đó bằng `wt(khối, 'cụm từ')`. Giữa hai lần bay: `drift(land, flightAt(n+1))` (đẩy máy quay vào chậm, **không được chồng lên lúc bay**).

## Công cụ trong `createMap(...)` (map.mjs dùng)

| Hàm | Làm gì |
|---|---|
| `bs(k)` · `be(k)` · `wt(k, 'cụm')` | giây bắt đầu / kết thúc khối k · giây cụm từ được đọc trong khối k |
| `text(x, y, chữ, lớp, {align, size, color, w, hud, style})` | chữ HTML (lớp `lbl` Be Vietnam Pro 700 · `ph` Be Vietnam Pro 500 · `mono` JetBrains Mono, chỉ cho code) → id; `write(id, t)` quét hiện chữ ≤ 0,28 s. Chữ ≥ 28 px |
| `HL('cụm')` + `hlSweep(bộ chọn, t, từMàu?)` | từ khoá chữ trắng trong ô tím, ô quét từ trái sang 0,25 s (tối đa 1–2 cụm mỗi câu); trên thẻ navy truyền `PAPER` |
| `icon(tên, x, y, cỡ, màu, {sw, fill})` | icon nét trong `ICONS` (shared.mjs) → id; `draw(id, t, d)` vẽ từng nét. Icon có `fill` thì thêm `fadeIn` cùng lúc |
| `path(d, màu, dày, {layer, attr})` · `arrow(p0, c, p1, màu)` | nét tự do, mũi tên cong |
| `chip(cx, cy, chữ, màu)` + `showChip(c, t)` | chữ trong vòng bút chì |
| `pop` · `fadeIn` · `fadeOut` | bật, hiện, ẩn (bộ chọn CSS) |
| `camTo(t, d, F, s, {dip, rot})` · `drift` · `flightAt(n)` | máy quay; có sẵn `OVER` (cả cây) và `WIDE` (gần cả cây) |
| `drawHub(t)` · `showSkeleton(t)` · `openBranch(g)` · `pulse(g, t, d, {reverse})` | vẽ gốc · hiện khung cây nét đứt · mở một nhánh (đường + vòng nút navy, lòng `#F1E8FF`, số tròn tím) · vệt tím chạy dọc nhánh |
| `html` · `svg` · `hud` · `setCell(n)` | chèn HTML / SVG vào tấm giấy (theo ô n, để làm mờ cả ô) · chèn lên màn hình (thẻ ghi chú — đặt dưới y 300) |
| `fx(t, tên, âm lượng, dài?)` | tiếng hiệu ứng (`pen`, `pen-short`, `pop`, `whoosh`, `sparkle`, `ping`, `chime`, …) |
| `op({k: 'ft', s, t, d, a, b, e, o, ir})` · `op({k: 'mp', …})` | chuyển động tuỳ ý (fromTo) · chạy theo đường; `ir: false` khi phần tử đã có chuyển động cùng thuộc tính trước đó |

## Các cảnh dùng lại được (có trong `map.mjs` mẫu)

- **Mở bài:** vật quen thuộc (khung chat) → thu nhỏ thành chiếc lá → kéo ra `WIDE`, `drawHub`, `showSkeleton`, chiếc lá bay về đậu ở nhánh 1.
- **Giữa bài:** kéo ra `WIDE` + `pulse(gốc, reverse)` rồi `pulse` các nhánh → "mọi nhánh chạy trên phần gốc".
- **Kết:** `camTo(OVER)` → thẻ trắng viền tím tóm ý (từ khoá trong ô tím) → làm mờ các ô không liên quan (`.c3, .c4…` opacity 0,22) + đường tím ①②③ + bảng chú thích đặt **trên vùng đã mờ** → thẻ navy câu hỏi + `#dim` trắng.
- Từng nhánh: luồng việc có dấu ✓, vòng lặp có chấm chạy (`mp` trên đường tròn), ô ứng dụng bật lên, kênh chat có tin nhắn lần lượt, cột tăng dần (tím đậm dần) có ổ khoá, thẻ code navy gõ chữ. Màu sản phẩm thật (Word, Excel…) là màu dữ liệu, giữ được; ✓ dùng `C.success`, gạch / lỗi / khoá dùng `C.error`.

## Ảnh Codex vẽ dần + nhân vật nhỏ (thêm 03/11/2026)

> Từ 03/11/2026 dạng này có **skill riêng `mkt-mindmap-ve-tay`** (khuôn `mau-build/` cập nhật ở đó: bút tên lửa Rocket, `TU` trong `map.mjs`) — dùng skill đó; mục dưới chỉ ghi lại lần đầu.

Bản mẫu: project `~/Developer/hyperframes-projects/grok-bot-ve-tay/` (video "Toàn bộ Grok Bot — vẽ tay", 97,6 s, 8 nhánh toả tròn) — chép cả `build/` của project này khi video cây sau cần:
- `drawI(icon, t)` — ngòi bút chạy theo nét đầu của icon; `writeP(x, y, chữ, lớp, o, t)` — bút quét dọc dòng chữ đang hiện → **mọi thứ hiện ra đều có bút vẽ**, đúng nhịp mẫu Kỹ sư 4.0.
- `sketch(ảnh, x, y, w, h, t)` — ảnh Codex (nét mực navy + tím, nền trắng tách thành trong suốt bằng Pillow: kênh nhỏ nhất > 250 → trong suốt, < 236 → đặc) hiện dần sau mặt nạ SVG zíc zắc 5 hàng (`stroke-width` = 1,55 × chiều cao hàng), bút chạy theo mặt nạ. Prompt mẫu: `nguon/codex/prompt-*.md` của project đó (câu *Style* dùng chung).
- Nhân vật Tony nhỏ góc phải dưới: `build/nhanvat.mjs` (từ skill `mkt-reel-nhan-vat`, `KH × 0.62`, `NX 930`, `TU` theo khối giọng) + composition `nv` trong `build.mjs` (HFX phải có `$` / `$$`).
- Lớp `#dim` làm mờ cố ý → mang `data-layout-allow-occlusion`, không thì `check` báo `text_occluded`.

## Kiểm

- `npx hyperframes check`: **0 lỗi** (thẻ ghi chú cảnh kết mang `data-layout-allow-overlap`). Cảnh báo chấp nhận: chữ nhỏ ở cảnh thu nhỏ (`text_below_floor`), `escaped_container` (toạ độ tấm giấy), tương phản của thẻ đã làm mờ, phụ đề dày.
- Chụp: mỗi nhánh ở `f+0,6` (đang bay), cuối khối giọng chi tiết; cảnh kết 3 khung. Ghép 6 ảnh một tờ (`hstack`) để xem nhanh.
- Lỗi hình đã gặp và cách tránh: [kinh-nghiem.md](kinh-nghiem.md) mục *Video mẫu là sơ đồ cây*.
