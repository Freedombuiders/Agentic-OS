# Khung "danh sách N mục có nhân vật dẫn" — bố cục, cảnh, nội dung

> Bản trong gói chia sẻ: "tác giả" = Tony Hoang (người làm skill); ví dụ `vi-du/<project>/dung.py` nằm trong `references/vi-du/`; brandkit / thư viện logo = `nhan-vat-mau/` · `assets/logos/` của skill; giọng đọc = giọng LucyLab của bạn trong `.env`.

Khuôn: [`mau-build/dung.py`](../mau-build/dung.py). Chép vào `<project>/build/dung.py`, chỉ sửa khối **NỘI DUNG** ở đầu tệp. Lần đầu dùng: *9 repo GitHub thay phần mềm trả phí* (29/10/2026, 55,2 giây gồm đoạn kết), học khung từ Reel của Thomas Smith (*9 GitHub repos that replace $1,000s of paid software*, 51 giây).

## Nhịp

`2 câu mở` → `N mục × (câu gọi tên + câu mô tả)` → `2 câu kêu gọi`. Tổng **4 + 2N** đoạn lời — `loi-thoai.txt` phải đúng số đoạn này, theo đúng thứ tự (khuôn `assert`). Mỗi mục ≈ 4–6 giây (video mẫu 4,1–6,3 giây). 9 mục ≈ 50 giây lời.

| Đoạn | Tư thế (mặc định) | Cảnh |
|---|---|---|
| Mở 1 | `buon` + giọt mồ hôi | chữ rất to `t1a` / khối tím `t1b` + lưới N logo phần mềm cũ có nhãn "/tháng" |
| Mở 2 | `an-mung` + sao tím | số `so` trong khối tím + logo GitHub · `r2` · khối tím `r3_hl` + `r3`; lưới thu nhỏ, mỗi ô bị gạch đỏ |
| *chuyển* | | chấm tím phủ kín màn rồi rút (lưới 22 × 12 chấm, lan từ góc phải dưới) |
| Mục k — tên | `chi-len` | nhãn `#0k` · sao (khối tím) · nhãn "MÃ NGUỒN MỞ"; ô logo cũ → mũi tên vẽ dần → ô logo mới khung tím + tem; tên trong khối tím (tự co ≤ 128 px); khung trình duyệt + ảnh chụp trang GitHub; con trỏ bấm "+1 SAO" |
| Mục k — mô tả | theo `B_TU` | dòng "thay ~~cũ~~ · mô tả"; **ảnh sản phẩm thật** nổi lên (README / trang chủ); băng đỏ "ĐÃ HUỶ" chéo qua ô cũ, logo cũ mờ |
| *chuyển* | | chấm tím lần 2 |
| Kêu gọi 1 | `an-mung` + sao | "Bình luận" · ô bình luận tự gõ chữ khoá · thẻ chữ khoá rất to · "Tony gửi anh chị đủ **N link**" · lưới N logo mới |
| Kêu gọi 2 | `like` | nút `luu` thay thẻ chữ khoá |

Nhân vật: đổi tư thế ngay trước mỗi câu (bật 0,16 giây từ đáy), thở (lên xuống 6 px, lắc 0,8°), chớp mắt ≈ 3,3 giây một lần (tránh lúc đổi tư thế), miệng theo Rhubarb. Nét cảm xúc quanh đầu: `buon` (giọt mồ hôi + 3 vạch) · `soc` (tia toả) · `lap-lanh` (sao tím xoay) · `hoi` (2 dấu hỏi).

## Bố cục 1080 × 1920 (v3 — tác giả duyệt sau 2 lần so với gốc)

```
 228  nhãn TONY HOANG / AI & GROWTH (có từ giây 0)
 290  #0k · ★ sao ·························· MÃ NGUỒN MỞ
 368–618  ô cũ 210 (x 100) → mũi tên → ô mới 250 khung tím (x 520) + tem
 668  TÊN REPO — khối tím chữ trắng, ≤ 128 px
 826  thay ~~Cũ~~ · mô tả (40 px)
 896–1640  khung trình duyệt 960 × 744 (ảnh GitHub cuộn nhẹ 120 px)
     1040–1396  ảnh sản phẩm 760 × 356 nổi lên, xoay −2°
 1420  phụ đề gọn (40 px, hộp navy) — đè lên phần dưới khung
 1664  thanh N viên (tím = đã qua)
 đáy   nhân vật (tâm miệng x 860), đè góc phải dưới khung — như video mẫu
```

## Kiểu `cong-cu` — N công cụ cho một việc (thêm 29/10/2026, video *7 skill chống AI slop khi làm web*)

Đặt `KIEU = "cong-cu"` trong khối NỘI DUNG khi video không có "phần mềm cũ" (vd "7 skill cho Claude làm web đẹp"). Kiểu `thay-the` giữ nguyên — dựng lại video 9 repo bằng khuôn mới ra giống từng byte (trừ một dấu "?" lòi mép phải đã sửa).

| Chỗ | `thay-the` (A thay B) | `cong-cu` (N công cụ cho một việc) |
|---|---|---|
| Cảnh mở câu 1 | lưới N logo phần mềm cũ, nhãn "/tháng" | lưới 6 ô **ví dụ làm dở** vẽ bằng khối (`MO_DAU["loi"]` = 6 nhãn ≤ 12 ký tự; ô `v0`–`v5`: gradient · chữ một kiểu · thẻ lồng thẻ · ô icon · nút viên thuốc · chữ xám trên nền màu), lưới hạ xuống y 790 và phóng 1,18 |
| Cảnh mở câu 2 | số + logo GitHub; lưới thu nhỏ, gạch đỏ | số + logo `MO_DAU["logo"]` (vd `claude-color.svg`), `r2_px` co chữ r2 dài; lưới thu nhỏ, gạch đỏ, rồi **hàng N logo công cụ** (y 1250) |
| Đầu mục | ô cũ → mũi tên → ô mới (x 520) | **ô logo 270 ở giữa** (x 405, y 358) + tem; tên khối tím và dòng mô tả **căn giữa** |
| Chốt mục | băng đỏ "ĐÃ HUỶ", logo cũ mờ | ô logo nảy nhẹ |
| Dòng mô tả | "thay ~~Cũ~~ · …" | chỉ `dong` |
| Chữ nguồn ảnh | góc phải dưới khung (bị nhân vật che) | góc trái dưới khung |

Tuỳ chọn dùng cho cả hai kiểu: `sao=None` (mục không phải repo GitHub → bỏ nhãn sao + con trỏ "+1 SAO") · `url` (địa chỉ trên thanh, mặc định `github.com/<repo>`; chữ nguồn lấy tên miền từ đây) · `NGAY_CHUP`. Chữ khoá bình luận dài (vd `SKILLS`) tự co cỡ để khối không quá x ≈ 925; cảnh kêu gọi: hàng logo cuối thiếu ô tự căn giữa (7 = 3 + 3 + 1).

## Kiểu `thiet-bi` — MỘT công cụ điều khiển một thiết bị, N điểm (thêm 29–30/10/2026, video *Artemis — Claude Code dùng điện thoại thật*)

Đặt `KIEU = "thiet-bi"` khi video nói về **một** công cụ / repo làm việc trên một thiết bị (điện thoại, TV, máy tính) — không phải danh sách N công cụ. Mẫu học khung: Reel "TV 3 bước" của Thomas Smith (thiết bị to giữa, chip bước sáng dần, nhân vật cầm điều khiển, bình luận chữ khoá + tin nhắn riêng). Mẫu dữ liệu đầy đủ: `references/vi-du/artemis-dien-thoai-that/dung.py`.

```
 228  nhãn TONY HOANG / AI & GROWTH
 286  hàng chip N điểm "1 · Nói là bấm" … (đang nói = tím, đã qua = navy)
 362  TÊN ĐIỂM — khối tím, ≤ 104 px  ·  494 dòng mô tả 40 px
 566  tem tím dán góc trên điện thoại (vd "CẦN KHOÁ API")
 612–1372  điện thoại (trái, x 100) · thẻ bên phải x 500–1010 (thẻ "rong" phủ ngang, điện thoại thu 0,56 về góc, chỗ trống hiện số to)
1420  phụ đề gọn
1478–1815  laptop / terminal (trái, x 40) · nhân vật đè góc phải dưới
```

| Dữ liệu | Có gì |
|---|---|
| mỗi mục | `ten` (khối tím) · `chip` (nhãn hàng chip) · `goi` (phụ đề câu gọi tên, vd "Hai: có sẵn \`MCP\`.") · `tem` · `dong` |
| `MO_DAU` | câu 1: `logo1` + `t1a`, dòng nhỏ `t1c`, khối tím `t1b` · câu 2: `logo2` + `t2a`, khối tím `t2b` + `logo3`, chip `t2c` (vd sao, giấy phép) |
| `MAN` (màn điện thoại, 2 + 2N phần tử — mỗi đoạn lời từ câu mở 1 tới câu mô tả mục N) | `("nha",)` màn chính · `("ds", tiêu đề, [dòng], dòng bấm, (tiêu đề trong, số to, % thanh, chữ nhỏ))` danh sách → bấm (gợn tròn + tiếng click) → màn trong · `("video", tệp, nhãn nguồn, giây)` quay màn hình thật · `("thong-bao", logo, app, chữ)` · `("viec", tiêu đề, [việc])` tích dần · `("khoa", dòng 1, dòng 2)`. Màn HTML có nhãn "Minh hoạ"; video thật ghi nguồn |
| `BEN` (thẻ bên phải, 2 + 2N) | `("noi", logo, tên, logo, tên)` hai ô nối mũi tên · `("web", ảnh, url, [khoanh])` trang thật · `("anh", ảnh, nhãn, [khoanh])` · `("logo", tiêu đề, [(logo, tên)], ghi chú)` · `("rong", ảnh, nhãn, [khoanh], số to, chữ nhỏ)` thẻ phủ ngang, ảnh phóng 1,5 lần rồi lia trái → phải · `("ma", tên tệp, [dòng], nhãn)` thẻ mã nền navy. `khoanh` = khung tím (x, y, w, h) theo px ảnh đã thu vào thẻ |
| `TERM` (2 + 2N) | `(nhãn thanh, [dòng gõ dần])` — terminal / Claude Code minh hoạ, lệnh lấy từ README |
| `MAY` (tuỳ chọn) | ảnh thân máy trông thật: Codex vẽ máy có màn hình xanh `#00FF00` trên nền trắng (gắn ảnh khung bố cục tự vẽ; trước 30/10/2026 `codex-anh.py` bắt buộc có ≥ 1 ảnh — nay không cần, xem `kinh-nghiem.md`) → `scripts/cat-thiet-bi.py <ảnh> assets/thiet-bi/<tên>.png --rong 760` → `.png` + `.json` (ô màn hình). Khuôn đặt màn HTML (thiết kế ở 332 × 732 cho điện thoại, 560 × 300 cho laptop) co đều vào ô màn hình; không có tệp thì vẽ khung HTML phẳng |

Hai đoạn lời liền nhau có phần tử giống hệt nhau → giữ nguyên lớp, không hiện lại. Lớp màn / thẻ mới hiện đè lên lớp cũ rồi lớp cũ mới tắt (không chớp trắng); terminal nền tối thì mờ ra mờ vào. Màn danh sách → màn trong là **cắt thẳng** như điện thoại thật (trượt đè thì `check` báo chồng chữ). Kêu gọi: ô bình luận gõ chữ khoá + chữ khoá to + **thẻ tin nhắn riêng** (`CTA["tin"]`: link + cách cài) thay lưới logo.

## Kiểu `ke-chuyen` — kể một chuyện thật theo chương (thêm 30/10/2026, video *Claude Code dọn TV trong một buổi chiều*)

Đặt `KIEU = "ke-chuyen"` khi video mẫu **kể một chuyện** (một người thật làm một việc, có trước / sau, có "muốn làm thì…", có "vì sao an toàn"), không phải danh sách N mục. Khối NỘI DUNG khác hẳn 2 kiểu kia — chép khối NỘI DUNG từ `references/vi-du/don-tv-buoi-chieu/dung.py` làm nền (khuôn trong skill vẫn giữ NỘI DUNG 9 repo). Hai kiểu cũ không đổi: dựng lại 7 skill ra giống từng byte, 9 repo chỉ khác dòng `net7` đã biết.

| NỘI DUNG | Là gì |
|---|---|
| `CHUYEN` | mỗi câu lời một dòng: `hien` (phụ đề) · `tu` (tư thế, nét) · `tieu` (chữ to trên cùng, `` ` `` = khối tím, `\|` = xuống dòng, tự co ≤ 104 px) · `canh` (khung sân khấu — câu liền nhau cùng `canh` thì giữ khung) · `viec` (việc xảy ra trong khung lúc đọc câu) · `chuong` = (nhãn chương, tên ngắn trên thanh chương hoặc `None`) · `cham=True` (chấm tím chuyển cảnh trước câu) · `ds=k` (đánh dấu ô k của `DS`) |
| `CANH` | khung: `tv` (TV vẽ minh hoạ: màn trước / sau / menu Cài đặt; `man_anh` = ảnh minh hoạ màn hình do Codex vẽ thay khối HTML) · `bai` (thẻ trích bài đăng, chữ nguyên văn + dịch) · `anh` (ảnh thật, phóng vào `soi`) · `web` (ảnh chụp trang, nhãn sao) · `an` (khiên + ảnh bằng chứng có ô khoanh + 3 thẻ) |
| `NGUOI` · `CONG` | người thật trong chuyện + dòng ghi công hiện suốt video ("theo Mihir Gupta · @0900mihir") — không nhận là chuyện của Tony |
| `DS` | danh sách việc (≤ 3 dòng) ở góc phải trên, đánh dấu theo `ds` |
| `CTA["dm"]` | 3 dòng "tin nhắn riêng gửi gì" ở cảnh kêu gọi (thay lưới logo) |

| `viec` | Khung | Xảy ra |
|---|---|---|
| `truoc` | tv | màn trước + 3 nhãn "QUẢNG CÁO" dán lên |
| `sau` | tv | màn sau quét từ trái, nhãn TRƯỚC → SAU, thẻ đồng hồ `gio` lật |
| `cham` | tv | hộp "Không phản hồi" + vòng xoay, chip `nhan` |
| `ket-noi` | tv | máy tính trượt vào, gõ `may`, đường nối, chip `noi` |
| `tat:N` | tv | lưới N ô ứng dụng tắt dần + bộ đếm 0 → N + dấu `dau` |
| `do:A:B` | tv | màn sau + thẻ bộ nhớ A → B MB, thanh co lại, nhãn −% |
| `menu0` · `ban-dung:N` · `go-loi` | tv | menu Cài đặt (`menu` trong CANH): chọn mục · bấm N lần + bong bóng đếm + thông báo `toast` · công tắc bật |
| `hien` | bai · anh · web | hiện thẻ / phóng ảnh / cuộn ảnh trang + nhãn sao |
| `khien` · `the:i:j` | an | khiên tím · ảnh bằng chứng `bang[i]` khoanh từng ô + thẻ i, j sáng |

Bố cục 1080 × 1920: nhãn chương + ghi công y 290 · chữ to y 372 (≤ 2 dòng) · chip / danh sách y 600–790 bên phải · sân khấu y 780–1370 (TV 960 × 556 ở y 790) · phụ đề 1420 · thanh chương 1664 · nhân vật đè góc phải dưới TV.

Luật riêng: số chính (vd 192 → 83 MB) có mặt rõ trên hình · màn hình thiết bị không chụp được → vẽ HTML ghi "Hình minh hoạ" hoặc Codex vẽ ghi "Ảnh minh hoạ" (tác giả 29/10/2026 23:31: “nếu cần giao codex tạo ảnh minh hoạt đặt vào”) — không gắn khung hình video mẫu cho Codex · có ít nhất một ảnh thật (README / bài gốc) và một ảnh chụp trang thật · câu "an toàn" phải có ảnh bằng chứng cắt từ nguồn (khoanh đúng câu).

## Khung `so` — sơ đồ cây mọc dần (trong kiểu `ke-chuyen`, thêm 30/10/2026, video *Hệ sinh thái OpenAI — ChatGPT chỉ là cái ngọn*)

Dùng khi video mẫu **giải thích một hệ sinh thái / sơ đồ N nhánh** (mẫu: Kỹ sư 4.0, *Tìm hiểu về Hệ sinh thái của Open AI*, 151 giây, sơ đồ vẽ tay, bàn tay cầm bút, không nhân vật). tác giả chọn **"a. Kết hợp"**: giữ khung skill (nhân vật, nhãn, chữ to, phụ đề, thanh chương, đoạn kết), giữa màn là sơ đồ như mẫu. `KIEU = "ke-chuyen"`, `CANH = dict(so=dict(loai="so"))`, mọi câu `canh="so"`, `viec="so"`, `so=[lệnh]`. Mẫu đủ: `references/vi-du/he-sinh-thai-openai/dung.py` + `BRIEF.md`.

```
 228  nhãn TONY HOANG / AI & GROWTH · 286 nhãn "NHÁNH k / 10" + ghi công nguồn (CONG_LOGO)
 372  chữ to ≤ 104 px (2 dòng: TIEU_2_DONG = 92 để không chạm khung)
 610–1400  khung sơ đồ 960 × 790 (viền 7, bóng cứng) — máy quay 2 lớp: .cam-a (tâm khung + tỉ lệ) / .cam-b (điểm nhìn)
1420  phụ đề · 1664 thanh chương (Ngọn · Gốc · 6 bậc) · nhân vật đè góc phải dưới khung
```

| Dữ liệu | Có gì |
|---|---|
| `SO_DO` | `goc` (thân: tên, logo — đặt ở 1500, 990) · `nut` = mỗi nhánh: `ten` · `logo` (thư viện) hoặc `icon` (`nao` · `co-le` · `so-tay` · `robot` · `nhom`) · `o` = (cột, hàng) · `day` = đường nối từ nút trước (toạ độ thế giới) |
| Thế giới | 3000 × 3760 = ô 1000 × 840: hàng 0 (y 0–840) = **ngọn** (nút ở đáy ô) · dải thân 840–1240, mặt đất y 1180, đất tím nhạt bên dưới · hàng 1–3 = **gốc** (nút ở đỉnh ô). Đường nối đi theo khe giữa ô (x ≈ 1000, 2000, mép trái / phải), không cắt qua phần tử |
| `PT` | phần tử trong ô `(id, nhánh, loại, x, y, chữ, thêm)`: `chip` · `tim` (kết luận) · `den` · `hop` (`nho=1` = 36 px khi 4 ô một hàng) · `khoanh` · `mui` (đường M…L…, tự có đầu mũi tên) · `vong` (vòng xoay) · `icon` · `ds` (thẻ việc tích dần) |
| Lệnh `so` | `cam` (nút · `"tong"` · `(x, y, tỉ lệ)`) · `mo` (vẽ đường + hiện nút, nút đang nói tô tím) · `hien` / `an` · `gach` · `tich` · `quay` · `ma` (bóng cả cây) · `rung` · `sang-goc` · `dat` · `het` (mọi đường sáng tím) · `hud` (`ngon` · `goc` · `thang?` · `anh` · `app` · `thang` · `o-day`; số thứ 3 = giữ thêm mấy câu) |
| `THANG` · `ANH_CODEX` · `NGUON_APP` · `CSS_THEM` | thang 6 bậc cuối · ảnh thật trong thẻ "ai vẽ?" · nguồn hiện dưới khung app · CSS riêng video (vd nút câu cuối dài) |

Nhịp đã chạy: hook 5 câu (nút ChatGPT to → rung khung → lùi ra thấy cả cây bóng mờ, nhánh đang nói tím → lia xuống gốc → thẻ thang "bậc mấy?" treo tới cuối) · mỗi nhánh: máy quay bay tới (bay xa thì lùi ra giữa đường) → đường vẽ dần + nút hiện → ô hiện lần lượt theo lời → kết luận khối tím · kết: lùi ra cả cây, mọi đường sáng tím → thang 6 bậc đủ chữ → tô bậc 2 "← Anh chị ở đây?".

**Thẻ phủ khung** (thang, ảnh) → cây tạm ẩn (`che()` trong khuôn), không thì `check` báo chồng chữ hàng loạt. Toàn cảnh cây cao 3760 chỉ phủ ≈ 64 % ngang khung — cảnh "cái ngọn" dùng khung `(1500, 1450, 0.255)` cho cây phủ đủ ngang; toàn cảnh thật chỉ để cảnh kết.

## Kiểu `buoc` — N bước làm trên một TV (thêm 30/10/2026, video *Dọn màn hình TV Android bằng Claude Code — 3 bước*)

Đặt `KIEU = "buoc"` khi video là **cách làm từng bước trên một thiết bị** (mẫu: Reel Thomas Smith "Your TV, from this to this… 3 simple steps", 33 giây — cùng chủ đề với `ke-chuyen` nhưng dạng hướng dẫn). Mẫu đầy đủ: `references/vi-du/tv-3-buoc-claude-code/dung.py` + `BRIEF.md`. Kiểm khuôn sau khi thêm: 7 skill · Artemis · kể chuyện dựng lại giống từng byte, 9 repo chỉ khác dòng `net7` đã biết.

```
 228  nhãn TONY HOANG / AI & GROWTH
 286  hàng N chip bước (số → ✓ tím khi xong) — cảnh mở: chữ to 104 / 96 px thay chỗ
 372  tên bước — khối tím ≤ 92 px · 498 dòng chi tiết 38 px
 566–1150  TV 960 × 552 (viền navy 12 px, chân) — màn hình đổi theo bước
1160  "Màn hình TV: ảnh minh hoạ (AI vẽ) · …" (căn phải)
1186–1410  thẻ ảnh trang thật suốt bước (rộng 760) · bước có laptop: giấy ghi công + router "cùng Wi-Fi"
1420  phụ đề
1478–1830  laptop dưới trái: ảnh trang GitHub → terminal Claude Code → ảnh prompt dán vào → dòng trạng thái → lệnh khôi phục
 đáy   nhân vật (tâm miệng x 860) · cảnh mở: 3 dòng ✕ (câu 1) / ✓ (câu 2) dưới trái
```

| Dữ liệu | Ý nghĩa |
|---|---|
| `ITEMS[k]` | `chip` · `ten` · `goi` (phụ đề câu tên) · `dong` · `man` (menu: `duong` · `tieu` · `muc` · `chon` · `bam` = số lần bấm · `gat` = dòng có công tắc · `bao` = thông báo) · `the` (`anh` trong `assets/web/`, `url`) · `may` (`web` · `url` · `pr` · `lenh`) · `hoi` (hộp thoại trên TV) · `dau` (tem) · `ghi` (giấy ghi công) |
| `TV` | `co_truoc` / `co_sau` (nhãn số, vd bộ nhớ) · `doi` (lúc đổi trước → sau, tỉ lệ câu mở 2) · `xau` / `tich` (dòng ✕ / ✓) · `ghi` · `anh_truoc` / `anh_sau` (ảnh minh hoạ trông thật trong `assets/`) · `phu_truoc` / `phu_sau` (chữ đè bằng HTML) |
| `CHOT` + `HIEN_CHOT` + `TU_CHOT` | câu chốt an toàn giữa bước cuối và CTA: `ten` · `dong` · `dau` (tem trên TV) · `ma` (dòng lệnh trên laptop — `<…>` tự thoát) · `hop` / `khong` / `nguon` (hộp loại TV dùng được / không) |
| `A_TU` | tư thế câu tên từng bước (mặc định `chi-len`; tư thế mới `dieu-khien-tv` · `chi-xuong` · `ba-ngon`) |
| `MO_DAU` | `t1a` · `t1b` · `so` · `r1` · `logo` · `r2` |
| `CTA["tai"]` | danh sách tài nguyên gửi kèm (thay lưới logo) |

Lời đọc `4 + 2N + len(HIEN_CHOT)` đoạn. Mốc trong bước tính theo **tỉ lệ thời lượng câu** (dòng chọn đi 20–42 %, bấm 50–76 %, công tắc 62 %, máy chờ 50 %, màn hình mới 80 %) — đổi giọng không phải sửa số.

**Màn hình TV trông thật** (tác giả 29/10/2026 23:31: “nếu cần giao codex tạo ảnh minh hoạt đặt vào , 1 số hình tivi từ video mẫu nó làm rất thật”): Codex vẽ màn hình chính trước / sau **không chữ, không logo hãng** (prompt mẫu `nguon/codex-tv/prompt-*.md` của project TV 3 bước), gắn bản phác HTML của chính mình làm bố cục (`codex-anh.py` bắt buộc ≥ 1 ảnh; không gắn khung video mẫu); ảnh 3:2 → cắt dải giữa + ép ≤ 5 % về 16:9 (`crop=1536:914:0:38,scale=1872:1056`); chữ (Sponsored, Ad, đồng hồ) đè bằng HTML; menu Cài đặt / hộp thoại vẫn HTML để chữ đúng tài liệu và chạy hiệu ứng, nền sau menu là ảnh "trước" làm tối.

**Phần dưới không để trống** — tác giả chỉ ra 29/10/2026: “phần diện tích phía dứoi chưa dc sử dụng đang để trống ko gióong video mẫu”. Khung trình duyệt kéo tới y ≈ 1640, nhân vật đứng đè góc khung, thanh viên dưới khung.

## 8 điểm học từ video mẫu (so cạnh nhau 29/10/2026)

| # | Video mẫu | Khuôn làm |
|---|---|---|
| 1 | chữ rất to, rất đậm | Be Vietnam Pro 800, mở 150–230 px, tên ≤ 128 px, `letter-spacing −.035em` (brand chỉ dùng Be Vietnam Pro, không dùng font tròn kiểu Gilroy của gốc) |
| 2 | khối vàng đặc sau từ khoá | **khối tím đặc `#6F00FF` chữ trắng** + bóng cứng navy; tem, sao, khung ô mới cũng tím |
| 3 | khung trình duyệt to + thẻ demo | khung 960 × 744 + ảnh sản phẩm thật (gốc tự vẽ hoạt hình demo — khuôn chưa có) |
| 4 | nhân vật nhỏ, đè góc khung | 0,88 × cỡ v1, tâm miệng x 860 |
| 5 | dấu CANCELLED to | băng đỏ `#B42318` chéo −18°, chữ trắng 46 px |
| 6 | thanh tiến trình dưới khung | N viên dưới khung |
| 7 | mở bằng chữ to | `t1a`/`t1b` rồi `so` + GitHub |
| 8 | kêu gọi có lưới logo | lưới 3 cột, chữ khoá to |

Còn khác (chấp nhận): phụ đề (gốc không có — brand bắt buộc, khuôn làm gọn 40 px) · thẻ demo đứng yên (gốc là hoạt hình tự vẽ).

## Chuẩn bị tài sản (trong project)

| Tài sản | Ở đâu | Cách lấy |
|---|---|---|
| `assets/nhan-vat/` | chép từ bộ nhân vật (`$K/nhan-vat-mau/bo/` hoặc của bạn) | `cp "$K/nhan-vat-mau/bo/"* assets/nhan-vat/` (hoặc bộ nhân vật của bạn) (bỏ `*-goc.png` cho nhẹ) |
| `assets/logos/` | thư viện logo `$K/assets/logos/` | chép tệp cần; thiếu thì tải về thư viện trước (simple-icons → biểu tượng web chính chủ `scripts/lay-icon.py` → ảnh đại diện GitHub), ghi nguồn vào `assets/logos/NGUON.md`; logo một màu thêm màu vào `MAU` |
| `assets/web/r<k>.jpg` | ảnh chụp trang GitHub, giao diện sáng | Chrome headless 1280 × 1100, `--force-device-scale-factor=2`, mỗi lượt 1 `--user-data-dir` riêng, ≤ 3 lượt song song (OpenProject cần `--virtual-time-budget=15000`); rồi `ffmpeg -vf scale=1600:-1` |
| `assets/demo/d<k>.jpg` | ảnh sản phẩm thật | ảnh đầu tiên không phải huy hiệu trong README (`gh api repos/<r>/readme`); README không có → chụp trang chủ chính thức; ghi nguồn ở `demo` |
| `assets/audio/voice.wav` · `voice.srt` | LucyLab | `lucylab-tts.py` (giọng mặc định giọng trong `.env`) |
| `nguon/rhubarb.json` | Rhubarb | `scripts/nhep-moi.sh assets/audio/voice.wav nguon/rhubarb.json` |
| `assets/audio/bgm.wav` | nhạc | dùng lại bài có sẵn (vd `opus-18-repo/assets/audio/bgm.wav`, 125 giây, 124 BPM) hoặc `media-use` |
| font, SFX | | `$K/scripts/tai-san.sh <project>` |

## Kiểm nội dung (luật 1 trong SKILL.md)

- Mỗi repo: `gh api repos/<r>` → sao, giấy phép (`license.spdx_id`), còn cập nhật (`pushed_at`), mô tả; đọc README tìm điều kiện: cần khoá API trả phí? trả theo lượt? chỉ dùng cá nhân?
- Không ghi giấy phép (`none`) → nhãn **"MÃ CÔNG KHAI"**, không nói "mã nguồn mở". Có điều kiện trả phí → tem **"TRẢ THEO LƯỢT"** / "XƯỞNG MIỄN PHÍ" và câu thoại nói rõ.
- Số sao trên hình = số lúc làm, ghi giờ đếm vào khối NỘI DUNG.
- Lời thoại tự viết từ README, không dịch câu của video mẫu.

## Bìa hook 3 giây (mọi kiểu, thêm 31/10/2026)

`BIA = dict(dong=["`86%` đã dùng AI", "Chỉ `15%` biến AI", "thành hệ thống"], dan="KHẢO SÁT CỦA GOLDMAN SACHS", tu="soc", net="soc", het=1.2)` trong khối NỘI DUNG → hàm `bia()` cuối khuôn chèn lớp phủ kín màn:

| Thời điểm | Xảy ra |
|---|---|
| 0 s | khung hình đầy đủ (= ảnh bìa): nhãn thương hiệu y 330 · tiêu đề y 400 (mỗi dòng một hàng, cỡ tự co, `chữ khoá` khối màu chính) · dải lời hứa trắng nghiêng −3° · nhân vật `tu` cỡ ≈ 2,3 lần, tâm miệng x 640, đáy lòi khỏi mép dưới · tia `net` màu chính · tiếng `impact-bass-1` |
| 0 → `het` | tiêu đề phóng nhẹ 1 → 1,035 · nhân vật nhún · tia nhấp nháy · giọng bắt đầu 0,12 s |
| `het` | bìa vụt lên (0,26 s, `whoosh-short`) → cảnh mở đã dựng sẵn bên dưới |

Viết bìa: 2–3 dòng ≤ 16 ký tự, có số hoặc kết quả, cùng ý câu lời 1 · dải ≤ 30 ký tự (nguồn / lời hứa) · `tu` có cảm xúc mạnh (`soc`, `an-mung`) · chữ và mặt nằm trong khung 4:5 giữa màn (y 285–1635) vì Facebook cắt ảnh bìa ở bảng tin theo khung này. Xuất `Ảnh bìa.jpg` = khung hình 0 (bước 9).

Kiểu `ke-chuyen` với nguồn là bài báo: `NGUOI` thêm `logo=""` · `ch="Trích nguyên văn bài NBC News"` · `hl="đoạn tô trong câu 2"`; `CONG_LOGO = ""`. Thẻ cảnh `an` có thêm biểu tượng `viec` · `buoc` · `duyet` · `bieu_do`.
