# Bài học & nhật ký cải tiến — `boc-framework-video`

Mỗi lần Hoàng sửa cách làm, hoặc gặp lỗi mới khi chạy: ghi **một dòng** ở bảng *Nhật ký*, rồi sửa **đúng một chỗ** (script · khuôn spec · mẫu FN · SKILL.md). Đổi skill là đổi hệ thống → ghi thêm System Update Log trong `README-10XOS.md` (luật 8.7).

## Hoàng muốn gì (đã nói ra)

1. Phân tích **toàn bộ** lời nói **và** hình ảnh — chụp lại hình trong video, hiểu cả hai (23/10/2026).
2. Canvas xếp **đúng thứ tự tác giả nói**, có hình vẽ lại hoặc ảnh chụp từ video kèm giải thích (23/10).
3. Bản `.md` để **copy-paste nhanh**: framework dạng chữ, **ảnh bên cạnh** (23/10).
4. **Đóng gói thành framework**, đặt tên theo công dụng — vd *Unique · Expensive · Sticky · Air* = *Framework chọn sản phẩm / dịch vụ để kinh doanh* (23/10).
5. Canvas (JSON) hợp hơn Excalidraw cho bản đồ nặng chữ có ảnh chụp và video; Excalidraw chỉ khi cần hình vẽ tay để giảng / đăng (23/10, AI giải thích, Hoàng không phản đối).
6. **Đưa lên tầng 20 / 50** (23/10, sau khi bóc xong): làm tay theo LUAT 5 — Hoàng chọn PB `serves:` và duyệt SC; FN dời + viết lại thành LN ở `20 SOURCES/<loại>/` (bố cục 7 mục, mục 7 *Quyết định* để Hoàng bấm Chốt trên trang app); bóc SC ở `50 FRAMEWORKS/00 Solution Components/` (trích nguyên văn + mốc phút + dịch AI). **Framework = copy y hệt bản `.md` và canvas** — Hoàng: *"ko dùng format trên copy y hệt file .md và file canva là đc rồi"*: **không** dùng khuôn v2 của plugin (trang đọc 14 mục, Phiếu áp dụng). Cách làm: thêm `frontmatter` (YAML note Framework) vào spec, đổi `dau_ra` sang thư mục Framework, chạy lại `dung-ban-do.py`. Ví dụ đủ: `vi-du-hormozi.json`.
7. **Ảnh AI vẽ lại cả framework** (23/10, lần chạy clip anh Lương): *"có thể giao codex tạo ảnh nếu cần"* · *"hiểu hết rồi dùng chatgpt image qua codex để vẽ full framework hình đó cũng đc"* — chỉ vẽ **sau khi** đã đọc hết hình + lời; chữ AI chưa đọc chắc không đưa lên ảnh. Đi qua skill `rocket-infographic`, ảnh để chờ Hoàng duyệt.

## Lỗi đã gặp → cách tránh (đã đưa vào script hoặc quy trình)

| Lỗi | Cách tránh |
|---|---|
| Khung "3P" chụp ra màn "Target Avatar" — chụp sát mốc chuyển cảnh | Chọn giây giữa cảnh, cách mốc sau ≥ 0,7 giây; **mở xem mọi tờ kiểm** của `cat-khung.py` |
| whisper nghe "Requisition" (đúng là Acquisition), gộp "sticky air" | Đối chiếu chữ trên hình; giữ nguyên văn, ghi lỗi ở `ghi_chu_loi_goc` và AI Processing |
| Grep "CLOSER" không phân biệt hoa thường → tưởng có trong 3 sách (thật ra là chữ "closer" thường) | Tên framework viết hoa: grep **phân biệt hoa thường** |
| Chữ HOA dài bị bẻ giữa từ trong ô hẹp (PROFESSIO-N, DEMONSTR-ATE, ACQUISITION) | Trong ô sơ đồ dùng chữ thường hoa đầu; ô ngang ≤ 4 ô |
| Ô chữ canvas bị cắt cuối (mất dòng "Dùng khi", "checklist") | `est_h` ước theo từng từ, lề 48px, 9,6px/ký tự (đo từ ảnh chụp thật); luôn chạy `kiem.py --chup` rồi xem ảnh |
| Ghi đè ảnh cùng tên → Obsidian vẫn hiện ảnh cũ (bộ nhớ đệm) | Thay ảnh thì **đổi tên file**, sửa tên trong spec / FN |
| `dev:screenshot` ghi tệp trễ; `zoomToBbox` ngay sau khi mở canvas không ăn | `kiem.py` đã chờ 4 giây sau khi mở, 3 giây sau zoom, đợi tệp ảnh tới 10 giây |
| Embed `[[…]]` trong bảng markdown làm vỡ cột | Viết `![[ảnh.jpg\|240]]` (thoát dấu `\|`); script tự thoát `|` trong chữ |
| whisper bịa *"Hãy subscribe cho kênh Ghiền Mì Gõ…"* ở 18 giây cuối clip tiếng Việt quay trong lớp; nghe sai thuật ngữ (*Message Pillar → Magic Pilate*) | `chuan-bi.py` chạy beam 5; truyền `--goi-y "<tên, thuật ngữ của buổi>"`. Bản lần 1 vẫn giữ (gập trong FN + `.srt` cạnh video) |
| Ô tóm tắt nhóm trên canvas cao cố định 300px → mất dòng cuối khi tiêu đề nhóm xuống 2 dòng | `dung-ban-do.py` tự tính chiều cao ô tóm tắt (tiêu đề ước ít ký tự hơn) |
| Ảnh HEIC iPhone mở bằng Pillow bị nằm ngang (bỏ qua hướng EXIF) → cắt sai vùng | Đổi HEIC → JPEG bằng `sips`, rồi `ImageOps.exif_transpose` trước khi cắt |
| Bảng trong video đã vẽ thêm so với ảnh chụp buổi sáng (thêm cả tờ phải) | So ảnh chụp với khung hình cuối video; phần chỉ có trong video mà chữ quá nhỏ → ghi rõ "chưa đọc được", không đoán |
| Clip quay tại lớp của một buổi đã có LN | `source_type: meeting-raw` → `10 CAPTURE/06 Meeting Raw Notes/`; không tạo LN mới (một nguồn = một LN), đề xuất `link`. Framework chỉ có trên ảnh bảng → lời gốc trích LN kèm số dòng |
| `rocket-infographic/scripts/generate.py` tự gắn logo Rocket — trái quyết định 12/10 (chỉ chữ TONY HOANG) | Gọi thẳng `codex exec --image <ảnh nguồn> - < prompt.md`, ghi "không logo" trong prompt |
| `image_gen` sai dấu tiếng Việt ở chữ nhỏ (*NHẨN*; bản edit thành *NHẤN*) | Edit 1 vòng không được → vẽ đè dấu bằng Pillow trên bản gốc, kiểm từng điểm ảnh (in bản đồ `#`) |
| `python3 -I` báo `No module named PIL` — Pillow cài ở thư mục người dùng (`~/.local/lib/python3.14`), cờ `-I` bỏ qua | Chạy script của skill bằng `~/.local/share/uv/python/cpython-3.14.4-macos-aarch64-none/bin/python3 -P` (vẫn không nạp code từ thư mục hiện tại) |
| Video Zoom 2 giờ, đã có bản chép: `chuan-bi.py` (whisper + tờ ảnh mỗi 2 giây ≈ 300 tờ) quá nặng | Bỏ whisper; tờ xem nhanh mỗi 30 giây có in giờ (ffmpeg `fps=1/30,drawtext,tile=5x4` qua tệp bộ lọc `-/vf`) + dò chuyển slide `select=gt(scene,0.12)`; **khung trên tờ trễ khoảng 15 giây** so với giờ in → chụp ở giờ in + 15, giữa hai mốc chuyển; slide cùng nền (web slide) dò không ra → soát từng ảnh, chụp lại (U-270) |

## Nhật ký

| Ngày | Phiên bản | Ai nói / chuyện gì | Sửa ở đâu |
|---|---|---|---|
| 2026-10-23 | v1 | Hoàng: "tạo 1 skill để lần sau tôi bảo bóc framework từ video thì làm như này" — đóng gói quy trình đã chạy với video Hormozi *If I had $0 today…* | Tạo skill: `SKILL.md` · 4 script · khuôn spec · mẫu FN · ví dụ Hormozi |
| 2026-10-23 | v1.1 | Hoàng đưa Reel Hormozi lên 20 / 50, rồi bỏ khuôn v2: Framework = copy y hệt .md + canvas | `dung-ban-do.py` nhận `frontmatter` · khuôn spec · bài học mục 6 · spec ví dụ trỏ LN + thư mục Framework |
| 2026-10-23 | v1.2 | Chạy clip anh Lương quay tại lớp (`.MOV`) + ảnh bảng (`.HEIC`); Hoàng cho giao Codex vẽ ảnh full framework | `chuan-bi.py` beam 5 + `--goi-y` · `dung-ban-do.py` ô tóm tắt tự cao · 7 dòng bài học · mục 7 *Hoàng muốn gì* |
