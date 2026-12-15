# Khung "review 1 repo GitHub" — chép rồi viết lại nội dung

Dùng khi video kể sâu **một** kho mã / một công cụ (repo GitHub, app, thư viện): nó là gì, bên trong có gì, dùng thế nào, giá / giấy phép, lời khuyên. Hình = **ảnh chụp các trang thật** của repo (trang chính, README, một tệp mẫu, LICENSE, trang ứng dụng) có khoanh dòng đang nói + số liệu đếm thẳng trong kho + 3D / biểu đồ dựng từ chính dữ liệu đó. Khác *danh sách N repo* (mỗi repo một thẻ, lướt nhanh — xem project `opus-18-repo`), *tin tức có số liệu* ([khung-build-tin.md](khung-build-tin.md)) và *danh sách lệnh* ([khung-build.md](khung-build.md)).

Bản mẫu: [mau-build-repo/](mau-build-repo/) (chép từ `~/Developer/hyperframes-projects/cong-ty-ai-283-agent/build/` ngày 29/10/2026 — video "283 agent — tuyển cả công ty AI", 85,6 giây, https://www.facebook.com/reel/1815277102929185/). Đọc `mau-build-repo/BRIEF.md` trước.

**Giao diện theo [brand-video.md](brand-video.md)** (đổi 29/10/2026; video gốc vẫn tối điện ảnh + xanh chanh): nền navy `#131628`, đáy chuyển `#2A0F6B`, chữ trắng, chữ nhấn `#C9A7FF`; tím phẳng `#6F00FF` cho thanh HUD, nút, số bước, khung khoanh trên ảnh chụp, thanh biểu đồ, ô từ khoá (`<em>` trong tiêu đề, phụ đề, `.kbox` — quét vào bằng `H.hl`); không phát sáng. Be Vietnam Pro mọi chữ, JetBrains Mono chỉ cho lệnh / đường dẫn / tên repo. Màu phòng ban trong `data.mjs` là dữ liệu — giữ cho thẻ 3D và vạch biểu đồ.

## Bắt đầu nhanh

```bash
K=~/Developer/GitHub/tony-brain/.claude/skills/reel-motion-video
cd ~/Developer/hyperframes-projects && npx hyperframes init <tên> --example blank --resolution portrait --non-interactive
P=~/Developer/hyperframes-projects/<tên>
$K/scripts/tai-san.sh $P                                   # font + SFX + hạt phim
mkdir -p $P/build $P/assets/img/web $P/assets/img/logos $P/assets/vendor
cp $K/references/mau-build-repo/*.mjs $P/build/
cp ~/Developer/hyperframes-projects/cong-ty-ai-283-agent/assets/vendor/* $P/assets/vendor/   # Three.js + addons, nhập tương đối
cp $K/assets/logos/*.svg $P/assets/img/logos/
cp $NHAP/giong/voice.wav $NHAP/giong/voice.srt $P/assets/audio/
```

Rồi viết lại: `data.mjs` (số liệu đếm trong kho, bố cục) · từng cảnh trong `scenes.mjs` · `CAPS` (captions.mjs) · lịch trình 3D trong `build.mjs` (`fly`, `focus`, `emph`, `pick`, `frame`) · `three.mjs` nếu đổi hình 3D · `BRIEF.md`. Giữ `HFX`, `sceneFile`, `srt`, `buildCaptions`.

## Trình tự 7 cảnh (góc "CEO tuyển dụng" của video mẫu — đổi góc kể cho repo mới, giữ nhịp)

| Cảnh | Khối lời | Hình |
|---|---|---|
| `sA` mở + repo + bức tranh tổng | 1–6 | Con số chính viền → bừng đặc khi đọc (có từ giây 0) · 3D N thẻ xoáy · ảnh trang repo, zoom vào nút sao + bộ đếm sao · N thẻ bay xuống thành biểu đồ cột ngang có nhãn từng hàng |
| `sB` soi một phần tử | 7–11 | Một thẻ 3D bay ra lớn thành **ảnh chụp tệp gốc** (khoanh 2 dòng) → thẻ tóm tắt phủ lên (chip, thanh thời gian, chú thích) → tường N ô "đều kỹ như vậy" |
| `sC` một ví dụ dùng thật | 12–14 | Ảnh tệp ví dụ (khoanh bảng) → biểu đồ Gantt Sáng / Trưa / Chiều + trang dựng dần |
| `sD` cài đặt + công cụ khác | 15–17 | Ảnh README (khoanh lệnh) → terminal gõ lệnh + bộ đếm → khung chat giao việc → lưới logo công cụ |
| `sE` ứng dụng + giấy phép | 18–19 | Ảnh trang ứng dụng cuộn + chip hệ điều hành → "hợp đồng" + ảnh LICENSE + dấu mộc |
| `sF` lời khuyên | 20–21 | Hai thẻ ≠ + đường 3 bước |
| `sG` CTA | 22–24 | 3 thứ sẽ gửi · ô bình luận chữ khoá thật to · câu hỏi cuối |

`hud` phủ cả video: nhãn `TONY HOANG / AI & GROWTH` (y 228, có từ giây 0) + thanh 7 bước (y 286, hiện từ cảnh sơ đồ) + vạch mảnh `#C9A7FF` lướt qua mỗi lần đổi cảnh; nhãn chương y 312, tiêu đề 64 px y 348, phụ đề y 1330 — chữ trong x 90–900. Cảnh vào / ra bằng `H.enter(D)` / `H.leave(D)`; cảnh sau chồng cảnh trước 0,5 giây.

## Ảnh chụp trang thật

```bash
CH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
shot(){ perl -e 'alarm shift; exec @ARGV' 60 "$CH" --headless=new --hide-scrollbars --force-dark-mode --window-size=$2 \
  --force-device-scale-factor=2 --virtual-time-budget=6000 --screenshot=$1.png "$3" >/dev/null 2>&1; }
cd $P/assets/img/web
shot repo-top 1280,1600 "https://github.com/<chủ>/<repo>" &
shot readme 1280,3400 "https://github.com/<chủ>/<repo>/blob/main/README.md" &
wait
ffmpeg -v error -y -i repo-top.png -vf "crop=2560:940:0:180,scale='min(1600,iw)':-1" -q:v 2 ../repo.jpg   # cắt vùng cần, ≤ 1600 px
```

- Cao ≤ 3400 px (9000 px treo). `--force-dark-mode` cho GitHub nền tối.
- Chạy song song nhiều Chrome **có** `--user-data-dir` riêng → chỉ 1/6 trang ra ảnh (30/10/2026). Chạy song song không cờ đó, hoặc chạy lần lượt (≈ 11 giây một trang).
- Chọn vùng cắt: ghép ảnh thu nhỏ có lưới (`drawgrid`) để đọc toạ độ; tệp GitHub có cây thư mục bên trái → cắt từ x ≈ 640 (px gốc ×2).
- Khoanh dòng: đặt `.hl` theo toạ độ đo trên khung snapshot cỡ thật (cắt vùng 560 × 260 quanh chỗ khoanh để soi). Ảnh có zoom → khoanh nằm trong cùng khối zoom. Đo trên ảnh xem trước 1000 px có lưới vẫn lệch được một dòng (dòng 88,7% README OpenJarvis) → luôn soi lại trên snapshot trước khi render.
- Ghi URL + ngày chụp vào `BRIEF.md`; trên hình ghi "Ảnh chụp … · <ngày>".

## 3D khớp với chữ DOM

- Camera dừng đúng `(0, 0, DIST)` nhìn gốc toạ độ → điểm trên mặt z = 0 đổi sang px: `K = 2·DIST·tan(FOV/2) / 1920`, `x = (px − 540)·K`, `y = (960 − py)·K`. Thẻ đáp đúng ô của nhãn DOM.
- Lịch trình chung (`fly`, `focus`, `emph`, `pick`) tính một lần trong `build.mjs`, truyền cho cả `three.mjs` và cảnh DOM — sáng / mờ hàng nào thì cả 3D lẫn nhãn đổi cùng lúc.
- Chuyển sang cảnh sau: một thẻ lớn dần tới đúng kích thước khung ảnh cảnh sau (`frame`), rồi `#three-wrap` mờ đi 0,3 giây khi khung DOM hiện (`land`).
- Canvas `alpha: true`, không bloom. Trong script không viết chữ `url(` nguyên vẹn. Sau render: `grep PAGEERROR` + soi tờ kiểm của chính file MP4.

## Kiểm trước khi giao

- `check` 0 lỗi; cảnh báo `text_below_floor` → chữ đọc ≥ 28 px (chữ trong ảnh chụp là bằng chứng, không tính).
- Ghép cặp khung gốc · mới (`so-1.jpg`) và tự chấm — lần mẫu bắt được: gốc dùng ảnh README thật ở phần cài đặt, bản đầu chỉ dựng terminal.
- Ghép đoạn kết 3 giây (`scripts/ghep-outro.sh`, luật 10 của SKILL.md).

## Góc kể "N việc nó làm thay anh chị" + câu lệnh mẫu + nhân vật (OpenJarvis bản 3, 30/10/2026)

Mẫu đầy đủ: `~/Developer/hyperframes-projects/openjarvis-giu-bi-mat/` — `build/scenes.mjs` (7 cảnh), `build/nhanvat.mjs`, `nguon/hook.md`, `nguon/caption-nhap.md` (caption + tin nhắn tự gửi). Hợp người xem là chủ doanh nghiệp: lợi ích cụ thể trước, công cụ sau.

| Cảnh | Lời | Hình |
|---|---|---|
| `sA` | Nỗi đau liệt kê đúng N việc → "Nhưng khoan." → mượn cái quen (Jarvis / Người Sắt) + "miễn phí, chạy trên máy" | N thẻ việc vặt → lớp tối + chữ to → clip |
| `sB` | Bằng chứng (tên, trường, số sao) → "Đây là N việc …, kèm câu lệnh mẫu" | Ảnh trang repo khoanh dòng + đếm sao → N thẻ đánh số |
| `sC`…`sF` | Mỗi việc: "Việc k: <tên>." + một câu kết quả | Khung **CÂU LỆNH MẪU** gõ chữ → hình kết quả (nhãn *minh hoạ*) |
| `sG` | Cài một dòng, miễn phí → bình luận chữ khoá → câu cuối nối hook | Clip demo chính thức → ô bình luận + 3 ô "đường dẫn · lệnh cài · N câu lệnh mẫu" → clip kết |

- **Khung câu lệnh:** `<div class="pane pr">` + `.pr{left:54px;width:972px}` (thiếu `width` thì khung co hẹp). JetBrains Mono hiện đúng chữ Việt.
- **Clip trong cảnh con:** `<video class="clip" muted playsinline data-start="<giờ của cảnh, toFixed(3)>">` trong khung **không** có `data-start`; `build.mjs` gọi `s.html(s.data)` nên `html(D)` đọc được mốc. Clip ngắn hơn chỗ đứng → `tpad=stop_mode=clone` giữ khung cuối (không thì khung đen — chỉ tờ kiểm MP4 bắt được, snapshot không). `.webp` động trong repo → Pillow tách khung, tự chọn ≈ 13 hình/giây, soi tờ khung tìm chỗ đổi cảnh.
- **Hàm phụ** dùng trong `js` của cảnh phải khai báo **trong** `js` — code cảnh được chép bằng `toString()`, biến ngoài không vào trang (`ReferenceError`).
- **Nhân vật Tony Hoang dẫn:** chép `mau-build-repo/nhanvat.mjs` (sửa bảng `TU`: tư thế + nét theo từng khối SRT) · chép tư thế dùng tới từ brandkit `09-nhan-vat/bo/` vào `assets/nhan-vat/` (chép từng loại tệp riêng — tư thế không có `-mat-*.png` làm lệnh `ls` của zsh dừng cả dòng) · `bash <mkt-reel-nhan-vat>/scripts/nhep-moi.sh assets/audio/voice.wav nguon/rhubarb.json`. Trong `build.mjs`: `import { nhanVat } from './nhanvat.mjs'`, `const NV = nhanVat(ROOT, blocks, TOTAL)`, thêm `NV` vào vòng ghi composition và `${host(NV, 85)}` trước HUD. Nội dung chừa góc phải dưới (x > 530, y > 1380).
