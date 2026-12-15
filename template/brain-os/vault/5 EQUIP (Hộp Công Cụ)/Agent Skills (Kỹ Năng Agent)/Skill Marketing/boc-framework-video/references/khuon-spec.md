# Khuôn spec — đầu vào của `dung-ban-do.py`

Một file JSON mô tả toàn bộ framework của một video. Script đọc nó và sinh **cả** `.md` lẫn `.canvas`, nên muốn sửa chữ hay bố cục thì sửa spec rồi chạy lại (`--ghi-de`) — không sửa tay hai file đầu ra. Ví dụ đầy đủ đã chạy thật: [vi-du-hormozi.json](vi-du-hormozi.json).

## Phần đầu

| Trường | Ý nghĩa | Ví dụ |
|---|---|---|
| `tac_gia` · `tac_gia_link` | Tên tác giả · wikilink tới note People | `"Alex Hormozi"` · `"[[Alex Hormozi]]"` |
| `ten` | Chủ đề video (tiếng Việt) | `"Từ 0 đô lên 1 triệu đô"` |
| `loai` · `video_goc` · `do_dai` | Loại (Reel, Short, YouTube…) · tiêu đề gốc · độ dài | `"Reel"` · `"If I had $0 today…"` · `"2 phút 14 giây"` |
| `ngay` | Ngày bóc `YYYY-MM-DD` | `"2026-10-23"` |
| `fn` · `video` · `thu_muc_anh` | Đường dẫn trong vault: note FN · video · thư mục ảnh | |
| `dau_ra` | Đường dẫn **không đuôi** của hai file đầu ra (đặt cạnh FN) | `"10 CAPTURE/04 Web Clips/<Tác giả> — <chủ đề> — 16 Framework"` |
| `moi_hang` | Số khung mỗi hàng trên canvas (mặc định 4) | `4` |
| `frontmatter` | **Chỉ khi Hoàng đưa lên tầng 50.** YAML (không có `---`) của note Framework; có trường này thì file `.md` sinh ra **chính là note Framework** — thân y hệt bản đọc, chỉ thay thuộc tính đầu file. `dau_ra` khi đó = `50 FRAMEWORKS/1 Candidate/<Framework — …>/<Framework — …>` | xem `vi-du-hormozi.json` |
| `up` | Ghi đè `up:` của bản đọc (mặc định trỏ FN) — bỏ qua khi có `frontmatter` | |
| `tong` | Framework lớn bao trùm: `ten` · `anh` · `dung_de` · `noi_dung` (markdown, xuống dòng bằng `\n`) | lộ trình 3 cấp · 12 bước |
| `nhom` | Danh sách nhóm (cấp, phần) theo thứ tự video | xem dưới |
| `ket` | Phần kết (CTA — lời kêu gọi hành động…), tuỳ chọn: `ten` · `tieu_de` · `thoi_diem` · `anh` · `loi_goc` · `nhan_xet` | |

Mỗi `nhom`: `ten` (tiêu đề `##` trong .md) · `nhan` (nhãn khung lớn trên canvas) · `tom_tat` (markdown cho ô tóm tắt bên trái hàng) · `framework` (danh sách).

## Mỗi framework

| Trường | Bắt buộc | Ghi chú |
|---|:-:|---|
| `so` | ✓ | Số thứ tự **theo lúc tác giả nói**, đánh liên tục cả video |
| `ten` | ✓ | **Tên theo công dụng**: `Framework <làm việc gì> — <số> <bước / tiêu chí / cách / nhóm>` · vd *Framework Chọn sản phẩm / dịch vụ để kinh doanh — 4 tiêu chí* |
| `ten_goc` | ✓ | Tên tác giả đặt · vd *Unique · Expensive · Sticky · Air* |
| `vi_tri` · `thoi_diem` | ✓ | Vị trí trong cấu trúc lớn · mốc `mm:ss` |
| `anh` | ✓ | Danh sách tên ảnh (trong `thu_muc_anh`), thường 1, có thể 2 |
| `dung_de` · `dung_khi` | ✓ | Một câu mỗi trường, bám ý tác giả |
| `cau_truc` | ✓ | `tieu_de` · `muc` (mỗi mục một dòng markdown, từ khoá tiếng Anh kèm nghĩa) · `ghi_chu` (tuỳ chọn) |
| `so_do` | | Sơ đồ vẽ lại trên canvas — xem bảng kiểu dưới. Bỏ trống = danh sách từ `cau_truc.muc` |
| `tu_kiem` | | Danh sách câu **khẳng định, tick khi đúng** (☐ …), hoặc một chuỗi một dòng (`"đã đi đủ ☐ C ☐ L …"`). AI soạn từ chính tiêu chí của tác giả |
| `dau_ra` | ✓ | Làm xong framework thì có gì trong tay |
| `loi_goc` | ✓ | Câu nguyên văn (máy nghe), không sửa; chỗ chèn giải thích đặt trong `[= …]` |
| `ghi_chu_loi_goc` | | Ghi lỗi nghe, vd *máy nghe thành "Requisition", chữ trên hình là ACQUISITION* |

## Kiểu sơ đồ (`so_do.kieu`)

Chọn kiểu giống hình tác giả vẽ. `o` = chữ trong từng ô (mặc định lấy `cau_truc.muc`); trong ô dùng `\n` để xuống dòng, chữ **thường có hoa đầu** (chữ HOA dài bị bẻ giữa từ trong ô hẹp).

| Kiểu | Dùng cho | Tuỳ chọn riêng |
|---|---|---|
| `danh-sach` | Liệt kê dọc (3 yếu tố, 5 lý do) | `nhan_ben`: `[{text, tu, den}]` nhãn bên trái gộp các hàng · `noi_sang_sau`: `{o, nhan}` nối một ô sang framework kế tiếp (mũi tên đỏ) |
| `chuoi` | Các bước nối mũi tên | `huong`: `doc` / `ngang` (ngang ≤ 4 ô) · `lap`: `true` thêm mũi tên quay về đầu |
| `hang-ngang` | Lựa chọn song song (3P, 2 câu hỏi) | ≤ 4 ô |
| `luoi` | Lưới 2 cột (8 cách, 4 nhóm) | `cot_so` · `nhan_nhom`: bọc các ô trong một khung có nhãn |
| `vong` | Vòng lặp 4 bước | đúng 4 ô (khác 4 thì thành `chuoi` + `lap`) |
| `tam` | Một tâm + 4 góc (chân dung khách, 4 tiêu chí quanh sản phẩm) | `giua`: chữ ô giữa · thứ tự ô: trên-trái, trên-phải, dưới-trái, dưới-phải |
| `ma-tran` | Ma trận 2 × 2 | `cot`: 2 tiêu đề cột · `hang`: 2 tiêu đề hàng · `o`: 4 ô theo hàng |

Tuỳ chọn chung: `dau` — ô đầu (chuỗi, hoặc `{text, mau}` với `mau` = `cap` / `vang` / `do`), `noi_dau: false` để không nối mũi tên từ ô đầu · `ket_qua` — ô vàng cuối (kết quả) · `nhan_ket` — nhãn mũi tên vào ô kết quả · `do` / `vang` — danh sách chỉ số ô tô đỏ (cần chú ý) / vàng (kết quả).
