---
name: book-to-vault
trigger: "xử lý cuốn sách | convert ebook | book-to-vault | chạy tiếp book-to-vault"
description: Biến một cuốn sách PDF thành cụm tri thức trong vault theo chuỗi có chốt chặn — convert docling → capture sạch (1.CAPTURE) → conceptual map mỗi Part → atomic note mỗi chương → MOC cả cuốn (2.INPUT/5.BOOKS). Tự chạy tuần tự qua sổ trạng thái, verify bằng script + review bằng subagent ở mỗi chốt, review cuối. Dùng khi người dùng nói "xử lý cuốn sách này", "convert ebook rồi bóc note", "book-to-vault <pdf>", hoặc "chạy tiếp book-to-vault <slug>".
---

# book-to-vault — PDF sách → capture → map → atomic note → MOC

Đóng gói quy trình đã chạy với *Dalio — How the Economic Machine Works* và *Rasiel — The McKinsey Way* (2026-10).
Script ở `scripts/`, quy ước chi tiết ở `references/conventions.md`, prompt reviewer ở `references/review-prompt.md`.

**Chạy script bằng Hành động** (`actions.json` cạnh skill; người dùng bấm Duyệt trong Settings một lần): gọi `$$RUN_ACTION: <id>$$<JSON tham số>$$END_RUN_ACTION$$`,
xem danh sách và tham số bằng `$$ACTIONS$$`. Đường dẫn tham số là đường dẫn TRONG VAULT. Bước ghi (`state-*`) chạy script ghi ra thư mục làm việc rồi plugin
chép vào `_agent/skill-data/book-to-vault/<slug>.json` (hiện thẻ xin phép; ghi đè file có sẵn thì thẻ ghi rõ). Không mở terminal.

| Việc | Hành động |
|---|---|
| Soi PDF (P0) | `book.probe` `{pdf}` |
| Chốt capture (G1) | `book.audit` `{pdf, capture, header_y, footer_y, skip_pages}` (`skip_pages` = `0` nếu không bỏ trang) |
| Sổ trạng thái | `book.state-init` `{slug, pdf, title, author, year}` · `book.state-read` `{cmd: next|show, slug}` · `book.state-plan` `{slug}` · `book.state-add` `{slug, unit, kind, label}` · `book.state-set` `{slug, unit, status, note}` · `book.state-chunks` `{slug, pages, size}` (sách dày, xem P1) |
| Soát note / chốt cuối (G-part, G9) | `book.verify-file` `{book_dir, capture, file}` (một file; gọi lần lượt cho map + từng note của Part) · `book.verify-final` `{book_dir, capture}` |
| Kiểm sơ đồ mermaid | công cụ `VERIFY_DIAGRAM` (không còn `mermaid_check`) |
| Convert docling (P1) | `book.docling` `{pdf, out_dir}` — chạy lâu (tới 30 phút): quá ~2 phút thành job nền trong chat, lượt kế nhận dòng báo khi xong; KHÔNG chạy qua lịch (lượt lịch chạy tối đa 8 phút và luôn ở foreground) |
| Convert sách dày (P1) | `book.docling-chunk` `{pdf, page_from, page_to, out_dir}` (một khúc dải trang) · `book.docling-merge` `{chunks_dir, pages, out_dir}` (ghép các khúc) |
| Convert sách SCAN (P1, #1396) | `pdf.ocr` `{pdf, page_from, page_to, out_dir}` — Hành động dựng sẵn của Pie (không nằm trong actions.json): `docling --ocr` trong Sandbox cho MỘT dải trang, ra đúng định dạng `book.docling-chunk` nên `book.docling-merge` ghép nguyên văn. Dùng chung cache với lúc đính kèm PDF vào chat (đã OCR rồi thì không OCR lại) |
| Dọn capture (P2) | `book.clean` `{cfg, capture_dir, capture_name}` — `capture_name` KHÔNG kèm `.md` |

## Tham số Hành động — đúng tên, không bịa

Mỗi Hành động chỉ nhận **đúng** các tham số ở bảng dưới, và **phải đủ** (thiếu hay thừa đều bị từ chối). Không thêm `reason`, `chunk_size`, hay tham số cấu hình cho `book.clean`: lý do ghi vào `note` của `book.state-set`, cỡ khúc là `size` của `book.state-chunks`, mọi cấu hình dọn capture nằm TRONG file `clean-cfg.json`. Lỗi tham số trả về danh sách tham số hợp lệ của Hành động đó — đọc danh sách rồi gọi lại, đừng đoán tiếp; cần xem trước thì `$$ACTIONS$$`.

| Hành động | Tham số (kiểu) |
|---|---|
| `book.probe` | `pdf` (file .pdf trong vault) |
| `book.audit` | `pdf` (.pdf) · `capture` (.md) · `header_y`, `footer_y` (số, vd `52` hoặc `590.5`) · `skip_pages` (vd `1-3,310`, hoặc `0` nếu không bỏ trang) |
| `book.state-init` | `slug` · `pdf` (.pdf) · `title` · `author` · `year` (4 chữ số) |
| `book.state-read` | `cmd` (`next` \| `show`) · `slug` |
| `book.state-plan` | `slug` |
| `book.state-chunks` | `slug` · `pages` (1–20000) · `size` (10–200) |
| `book.state-add` | `slug` · `unit` · `kind` (chữ thường) · `label` |
| `book.state-set` | `slug` · `unit` · `status` (`todo` \| `doing` \| `done` \| `blocked` \| `skipped`) · `note` |
| `book.docling` | `pdf` (.pdf) · `out_dir` |
| `book.docling-chunk` | `pdf` (.pdf) · `page_from` · `page_to` (số nguyên) · `out_dir` |
| `book.docling-merge` | `chunks_dir` · `pages` (số nguyên) · `out_dir` |
| `pdf.ocr` | `pdf` (.pdf) · `page_from` · `page_to` (số nguyên) · `out_dir` (trong `_agent/skill-data/book-to-vault/…`) |
| `book.clean` | `cfg` (.json) · `capture_dir` · `capture_name` (KHÔNG kèm `.md`) |
| `book.verify-file` | `book_dir` · `capture` (.md) · `file` (.md) |
| `book.verify-final` | `book_dir` · `capture` (.md) |

Giới hạn giá trị (vượt là bị từ chối, lỗi nêu đúng tham số):
- `slug`: chữ thường không dấu nối bằng `-`, tối đa 40 ký tự. `unit`: id như `P1-c003`, `M-part2` (chữ/số, `.` `_` `-`, tối đa 40).
- `title`, `author`: chữ, số, khoảng trắng và `, . ' & ( ) -` — **không có `:`** (đặt `Atomic Habits`, không `Atomic Habits: …`), tối đa 120. `year`: đúng 4 chữ số. `capture_name`: cùng bộ ký tự, không bắt đầu bằng `.`, tối đa 120.
- `page_from`, `page_to`, `pages`: số nguyên 1–20000 (`size` 10–200). `header_y`, `footer_y`: số (tối đa 2 chữ số thập phân). `skip_pages`: số, `,` và `-` (tối đa 80 ký tự).
- `kind`: chữ thường (tối đa 20). `label`: một dòng, tối đa 200; `note`: một dòng, tối đa 300 — không xuống dòng.
- `book_dir`: tên thư mục trong vault, không có `..`, tối đa 200.

## Hành động ghi vào đâu — `out_dir` hợp lệ

Hành động ghi được vào **đúng hai chỗ**, không có chỗ thứ ba:
- **Khu của skill**: `_agent/skill-data/book-to-vault/…` — sổ trạng thái (`state-*` tự ghi `<slug>.json`) và mọi `out_dir` / `chunks_dir` của `book.docling*` (dùng `_agent/skill-data/book-to-vault/<slug>/docling…`). `out_dir` đặt dưới `_agent/` ở ngoài khu này (vd `_agent/tmp/…`, `_agent/<tên khác>/…`) hoặc trong thư mục ẩn bị từ chối (lỗi "không được chép vào đó" hoặc "Phạm vi vault"): đừng thử từng chỗ khác, dùng đúng đường dẫn ở mục Đầu ra.
- **Capture**: `capture_dir` của `book.clean` = `1.CAPTURE/<Tác giả> - <Tên sách>`. Nếu vault chưa cho ghi vào `1.CAPTURE`, Hành động bị từ chối: đó là chuyện cấp quyền, không phải lỗi tham số → dừng như mục "Chỉ DỪNG" (e): `book.state-set` `blocked` + nêu rõ thư mục cần cấp, hỏi bạn.

## Chốt `book.audit` FAIL — khi nào được bỏ qua

`book.audit` thoát mã 1 (in `G1 FAIL`) là **chặn**, không phải lời khuyên. Không tự bỏ qua, không chỉnh `skip_pages` / `header_y` / `footer_y` chỉ để ra `PASS`.
1. Đọc nhóm lỗi (A–H): lỗi A/B/C sửa capture theo PDF, còn lại sửa `clean-cfg.json` rồi chạy lại `book.clean` + `book.audit`. Tối đa **2 vòng** sửa.
2. Chỉ được **bỏ qua có chủ đích** bằng `skip_pages` cho các loại trang đã nêu ở G1 (bìa/bản quyền/mục lục, Index, trang chỉ có hình đã giữ dạng ảnh) — ghi dải trang và lý do vào `note` của unit.
3. Còn FAIL sau 2 vòng, hoặc muốn bỏ qua một nhóm lỗi khác: **dừng** — `book.state-set` `status: "blocked"`, `note` = nhóm lỗi + vài trang mẫu + đề xuất; báo bạn và chờ. Chỉ người dùng được cho phép bỏ qua. Được phép rồi thì ghi "bỏ qua theo lệnh bạn <ngày>: <nhóm lỗi, trang>" vào `note` của unit, `_agent/log.md` và mục "điểm còn nghi ngờ" của báo cáo cuối (G9). Tự bỏ qua mà không báo = vi phạm.
4. Cảnh báo (nhóm E; nhóm C dạng "gạch ở chỗ xuống dòng PDF bị mất — tra PDF"; nhóm G lệch nhiều) không làm `G1 FAIL`: không cần bỏ qua, nhưng tra PDF các chỗ C được nêu và ghi vào báo cáo cuối.

## Đầu ra

| Thứ | Đường dẫn |
|---|---|
| Capture (nguồn thô, có highlight `==…==`, ảnh) | `1.CAPTURE/<Tác giả> - <Tên sách>/<Tác giả> - <Tên sách>.md` + `images/` |
| Map mỗi Part | `2.INPUT/5.BOOKS/<Tác giả> - <Tên sách>/_map-<slug>-part-<n>-<chủ-đề>.md` (`type: map`) |
| Atomic note | cùng thư mục, `kebab-case-khong-dau.md` |
| MOC cả cuốn | cùng thư mục, `moc-<slug>.md` (`type: moc`) |
| Sổ trạng thái | `_agent/skill-data/book-to-vault/<slug>.json` |
| Đầu ra docling (md, json, ảnh) | `_agent/skill-data/book-to-vault/<slug>/docling/` (`_agent/` chỉ cho Hành động ghi vào khu của chính skill: `_agent/skill-data/book-to-vault/`) |
| Config dọn capture | `1.CAPTURE/<Tác giả> - <Tên sách>/clean-cfg.json` (ghi bằng công cụ vault thường) |

## Chế độ chạy — tự chạy hết, review cuối

Mặc định: **tự chạy tuần tự hết các unit, chỉ dừng khi bị chặn, review một lần ở cuối.**

Vòng lặp (lặp tới khi `ALL DONE`):
```
book.state-read {"cmd": "next", "slug": "<slug>"}      # unit kế tiếp = goal hiện tại
# … làm unit đó theo mục tương ứng bên dưới, chạy chốt DoD của nó …
book.state-set {"slug": "<slug>", "unit": "<id>", "status": "done", "note": "<1 dòng kết quả>"}
```
- **Bắt đầu**: `book.state-init {"slug": "<slug>", "pdf": "<pdf trong vault>", "title": "<Tên>", "author": "<Tác giả>", "year": "<năm>"}`. `slug` ngắn, không dấu, chữ thường nối bằng `-` (vd `mckinsey-way`).
- **Chạy tiếp sau compact / phiên mới**: `book.state-read` với `show` rồi `next`. State là nguồn sự thật, đừng dựa vào trí nhớ hội thoại.
- **Chỉ DỪNG để hỏi bạn khi**: (a) một chốt FAIL sau 2 vòng sửa; (b) PDF không có mục lục mà không suy ra được cấu trúc (bản scan thì đi nhánh `pdf.ocr`, không phải lý do dừng); (c) thư mục đích đã có note của cuốn này (trùng); (d) cần sửa rule file trong `_agent/` hay template mới; (e) Hành động bị từ chối vì quyền ghi (vd `1.CAPTURE`), hoặc `book.audit` còn FAIL sau 2 vòng / cần bỏ qua một nhóm lỗi (xem mục "Chốt `book.audit` FAIL"); (f) một Hành động `book.*` lỗi (vd `book.state-*` báo lỗi runtime) sau 2 lần gọi lại đúng tham số — **không sửa tay sổ trạng thái**: `_agent/skill-data/` chỉ Hành động ghi, plugin chặn `WRITE` / `REPLACE` / `APPEND` vào đó; chép nguyên lỗi và báo bạn. Khi dừng: `book.state-set` với `status: "blocked"` và `note` = lý do + câu hỏi, báo bạn, không làm unit sau.
- Mỗi unit xong: **append `_agent/log.md`** (mẫu ở cuối file) và cập nhật step trên Kanban nếu đã mở card.
- Đầu phiên mở card: `python3 _agent/tools/claude-board/claude_board.py task start book-<slug> --title "Sách: <Tên>" --deadline <ngày> --steps "Capture|Map+note từng Part|MOC|Review cuối"`.

## Bất biến (không bao giờ vi phạm)

- **Không viết/sửa/xoá `uid:`**; không dùng trường `id:`. Plugin gắn uid.
- `sources:` của mọi map/atomic note = **đúng 1 dòng** đường dẫn capture `"1.CAPTURE/<A - T>/<A - T>.md"` (để Backfill sổ cái khớp được). Chương/mục ghi trong thân note.
- **Không wikilink vào `1.CAPTURE/`** trong thân note.
- `llm_managed: true`; `confidence: dang-cung-co` + `last_reviewed: <hôm nay>` cho concept/method/principle/framework/pattern/synthesis. Không tự đặt confidence cao hơn.
- Viết tiếng Việt, giữ thuật ngữ tiếng Anh khi chính xác hơn. Trích dẫn gốc giữ **nguyên văn tiếng Anh**.
- Note theo template trong `{{TEMPLATES_FOLDER}}/` (các tài liệu `references/` viết `<thư mục template>` = đúng thư mục này) — chọn theo **hình dạng nội dung** (`_agent/templates.md`, `_agent/skills/template-system.md`). Template của plugin chưa cài vào vault → `$$INSTALL_TEMPLATES$$ {"folder":"{{TEMPLATES_FOLDER}}","files":["<tên>.md"]} $$END_INSTALL_TEMPLATES$$` (không đè file có sẵn). Không có template hợp → dừng, đề xuất template (bất biến (d)).
- Chỉ sửa note `llm_managed: true`. Không đụng `_agent/` rule file, `5.RESOURCE/` và các thư mục người dùng cấm sửa theo Phạm vi.
- **Bước có chữ "bằng subagent" (review Part, review cuối) là bước CHẶN, không phải gợi ý.** Không có "chạy rút gọn" / "chạy nhanh". Chỉ người dùng nói đích danh bỏ reviewer thì mới được bỏ, và khi bỏ phải nói rõ trong báo cáo cuối "bỏ reviewer theo lời bạn ngày …". Bạn chưa dặn thì **không được viện "sếp dặn"**: câu bạn nói về số lượng (vd "viết map + 3 note") là phạm vi nội dung, không phải lệnh bỏ bước kiểm. DoD G-part / G9 chưa đủ nếu log không có dòng "reviewer: … lỗi".
- **Cạm bẫy của skill này** (bài học rút ra khi chạy) chỉ ghi vào `_agent/skills/book-to-vault/cam-bay.md` (đúng đường đó, theo khuôn Cạm bẫy skill) — ngoại lệ duy nhất của "không đụng `_agent/`". Không tạo file `cam-bay.md` ở chỗ khác, không bao giờ ghi vào `5.RESOURCE/` (plugin chặn).

---

## P0-probe — soi PDF
```
book.probe {"pdf": "<pdf trong vault>"}
```
Ghi vào note của unit: số trang, có/không mục lục nhúng, số highlight, trang không có chữ, gợi ý `header_y`/`footer_y`.
**DoD**: biết PDF có lớp chữ (không phải scan); biết cấu trúc Part/chương từ mục lục (thiếu → đọc trang Contents bằng render ảnh, xem memory `scanned-pdf-toc-render-to-image`); có header/footer band.

## P1-convert — docling
```
book.docling {"pdf": "<pdf trong vault>", "out_dir": "_agent/skill-data/book-to-vault/<slug>/docling"}
```
Chạy `docling convert --no-ocr --image-export-mode referenced --to md --to json` trong Sandbox, **bỏ ảnh từng trang** (docling luôn xuất `page_NNNNNN_*.png` mỗi trang ~140KB — chỉ để xem, capture không dùng; giữ lại thì sách 700 trang = 700 file + ~100MB vô ích) và gỡ `pages[*].image` khỏi json; chỉ còn md, json, `*_artifacts/image_*.png` (ảnh minh hoạ thật) chép vào `out_dir`. Chạy lại: file đã có giống hệt thì không sao; file đã khác thì giữ bản trong vault và báo (không ghi đè) — muốn convert lại từ đầu thì xoá thư mục `docling` cũ hoặc dùng `out_dir` khác.

**Sách dày (> ~150 trang, hoặc `book.probe` báo nhiều trang): chia khúc, không chạy một phát.** Docling chạy một lệnh dài hàng chục phút; hỏng/đóng Obsidian giữa chừng là mất hết. Chia khúc thì mất tối đa một khúc. (docling 2.113 CLI không có `--page-range` nên skill tách PDF theo dải trang trước rồi mới chạy docling.)
1. `book.state-chunks {"slug": "<slug>", "pages": <số trang>, "size": 50}` — thay unit `P1-convert` bằng `P1-c001`…`P1-cNNN` (mỗi khúc `size` trang, 10–200; tối đa 999 khúc) và `P1-merge`. `pages` lấy từ `book.probe` (không tự đoán: sai thì chỉ lộ ra ở bước ghép). Một lần duy nhất cho mỗi cuốn; `P1-convert` đang `doing`/`blocked` (chạy cả cuốn một phát hỏng) vẫn chuyển sang chia khúc được, đã `done` thì không.
2. Mỗi khúc, theo thứ tự `book.state-read next`:
```
book.docling-chunk {"pdf": "<pdf>", "page_from": <a>, "page_to": <b>, "out_dir": "_agent/skill-data/book-to-vault/<slug>/docling/c001"}
```
(`out_dir` mỗi khúc một thư mục `cNNN`; tên khúc = số thứ tự khúc, ba chữ số.) Xong khúc nào → `book.state-set` đánh `done` khúc đó. Nạp lại Obsidian / lỗi giữa chừng: **sổ trạng thái là nguồn sự thật** — `book.state-read next` trả khúc kế tiếp chưa `done`, khúc `done` thì bỏ qua. Khúc chưa `done` thì chạy lại từ đầu; nếu Hành động báo "file đã khác, giữ bản trong vault" (lần chép trước đứt giữa chừng) thì xoá thư mục khúc đó trong vault rồi chạy lại. `chunk.meta.json` chỉ để bước ghép kiểm dải trang, không phải dấu "đã xong".
3. `P1-merge`: `book.docling-merge {"chunks_dir": "_agent/skill-data/book-to-vault/<slug>/docling", "pages": <số trang>, "out_dir": "_agent/skill-data/book-to-vault/<slug>/docling-merged"}` → `book.md` + `book.json` + `book_artifacts/` (ảnh đánh số lại toàn cục, `page_no` về trang gốc). Thiếu/trùng trang giữa các khúc thì báo lỗi, không ghi gì. Hình có trong json mà docling bỏ file ảnh thì ghép vẫn xong: cảnh báo ra stderr + `missing_images` trong `book.json`, giữ nguyên chỉ số hình; chỉ khi `keep_images` giữ đúng hình đó thì `book.clean` mới báo lỗi. Đường dẫn trong `clean-cfg.json` của P2: `docling_md` = `.../docling-merged/book.md`, `docling_json` = `.../docling-merged/book.json`, `artifacts_dir` = `.../docling-merged/book_artifacts`.
Hạn chế đã biết: đoạn văn đúng ngay ranh giới khúc bị tách đôi (docling xử lý từng khúc riêng); `clean_docling` nối lại câu bị tách ở ranh giới (đoạn trước không dấu kết + đoạn sau chữ thường) và từ bị gạch nối cuối đoạn (`inter-` ⏎ `national` → `international`, nối liền hay giữ gạch do bước hyphen có sẵn quyết: từ ghép chỉ giữ gạch khi chính từ ghép đó xuất hiện nguyên vẹn chỗ khác trong sách hoặc khai trong `hyphen_keep` — từ ghép hiếm chỉ nằm ở ranh trang có thể bị nối liền, P2 soát) như với sách chạy một phát, nhưng P2 nên soát đoạn quanh trang đầu/cuối mỗi khúc.
Lệnh docling phải khai trong Settings → "Chạy chương trình trên máy" với **thư mục đọc** của nó (Python của venv, venv, cache model HuggingFace) và đã tải sẵn model: Sandbox không có mạng.
**Bản scan** (`book.probe` báo "PDF có vẻ là bản SCAN", đa số trang không có chữ): `book.docling*` chạy `--no-ocr` nên chỉ trả chữ rỗng — đi nhánh OCR. Cách làm y như sách dày nhưng thay `book.docling-chunk` bằng `pdf.ocr`, **luôn chia khúc** (OCR chậm hơn, ~0,4 s/trang + nạp model ~18s mỗi khúc; khúc 200 trang): `book.state-chunks` như trên nhưng `size` = **200** (đúng cỡ khúc của Pie, để khúc trùng cache của lúc đính kèm) rồi mỗi khúc
```
pdf.ocr {"pdf": "<pdf>", "page_from": <a>, "page_to": <b>, "out_dir": "_agent/skill-data/book-to-vault/<slug>/docling/c001"}
```
rồi `book.docling-merge` như ở bước 3. PDF đã được người dùng đính kèm vào chat và OCR xong thì khúc trùng dải trang chạy ngay từ cache. Sách có lớp chữ vẫn dùng `book.docling` / `book.docling-chunk` (`--no-ocr`). Thiếu `pdf.ocr` trong `$$ACTIONS$$` hoặc báo thiếu docling / python → báo bạn cách bật (Settings → Kết nối → Chạy chương trình trên máy → thêm docling). Bước căn dấu câu theo lớp chữ của P2 sẽ yếu với bản scan — ghi chú vào state.
**DoD**: `out_dir` có `<file>.md`, `<file>.json` (hoặc `docling-merged/book.md` + `book.json` cho sách chia khúc), thư mục `*_artifacts` có ảnh minh hoạ, không có `page_*.png`.

## P2-clean — dọn capture
1. **Xem từng hình rồi mới quyết `keep_images`** — không chép `keep_images` của sách khác, không để rỗng cho qua. Liệt kê ảnh docling: chỉ số picture → trang (`json['pictures'][i]['prov'][0]['page_no']`) + kích thước (`['image']['size']`); rồi **mở từng file** `<artifacts_dir>/image_<chỉ số 6 chữ số>_*.png` (bằng công cụ đọc ảnh) và phân loại như người đọc sách: **hình thật** (biểu đồ, cây, sơ đồ — kể cả dải ngang mỏng như `680×85`, bảng chụp thành ảnh) → `keep_images` đặt tên `fig-<chủ-đề>.png`; **trang chữ bị chụp** (thường trang giới thiệu Part) → `intro_pictures`; trang mở Part → tự thay bằng heading; **ảnh bìa sách** (thường hình đầu tiên, trang 1) → `keep_images` tên `cover.png` (Pie Study dùng làm bìa trong Kho nguồn; không có hình bìa thì bỏ qua); **hoa văn, dải tên tác giả, QR, icon, logo** → bỏ. Sách rất nhiều hình (vài chục trở lên) thì xem theo lô, ghi phân loại vào `note` của unit để lần sau không xem lại.
   `"keep_images": "auto"` (giữ mọi hình có diện tích ≥ `min_image_area`, mặc định 30000, tên `fig-p<trang>-<chỉ số>.png`; trang mở Part/`intro_pictures` vẫn xử lý riêng) **chỉ dùng khi model không xem được ảnh**. Khi dùng `auto`, nói rõ với người dùng (báo cáo cuối G9 + `note` của unit): "giữ N hình / bỏ M hình theo diện tích, chưa phân loại bằng mắt", để bạn biết còn phải soát hình. `keep_images` rỗng chỉ khi đã xem hết và không hình nào đáng giữ (ghi lý do vào `note`).
2. Viết `1.CAPTURE/<Tác giả> - <Tên sách>/clean-cfg.json` theo docstring của `scripts/clean_docling.py` (mẫu McKinsey: `references/cfg-example.json`). Đường dẫn trong config dùng dạng **`vault:<đường dẫn trong vault>`** (vd `"pdf": "vault:Sach/mau.pdf"`, `"docling_md": "vault:_agent/skill-data/book-to-vault/<slug>/docling/<file>.md"`); `out_md` bị bỏ qua khi chạy bằng Hành động.
3. Chạy:
```
book.clean {"cfg": "<đường dẫn clean-cfg.json>", "capture_dir": "1.CAPTURE/<Tác giả> - <Tên sách>", "capture_name": "<Tác giả> - <Tên sách>"}
```
Script ghi `capture.md` + `images/` vào Thư mục làm việc, plugin chép thành `<capture_dir>/<capture_name>.md` và `<capture_dir>/images/` (hiện một thẻ; chạy lại thì capture cũ bị ghi đè qua thẻ, ảnh giống hệt thì bỏ qua). `highlights.miss` trong kết quả phải rỗng.
4. Lặp: đọc lướt capture (đầu, giữa, cuối, một trang có hình) → thêm `replacements` / `post_fixes` / `heading_overrides` vào config → chạy lại `book.clean`. Sửa ở config, **không sửa tay capture** cho tới khi config ổn (để chạy lại được). Đổi `keep_images` sang tên khác để lại ảnh cũ trong `images/` (chỉ tạo mới): dọn tay.
   Sách không giữ ảnh nào (`keep_images` rỗng): `images/` rỗng, plugin chép 0 file và không báo lỗi; capture vẫn vào vault. Nhưng nếu docling có hình mà `keep_images` rỗng, kết quả `book.clean` có dòng `⚠ cảnh báo: N hình bị bỏ …` — đọc nó: sách có hình thật thì khai `keep_images` (hoặc `"auto"`) rồi chạy lại, đừng bỏ qua.
**DoD**: capture có `# Tên sách`, heading Part `#`, chương `##`, mục `###` khớp mục lục; ảnh hình thật hiện được; highlight bọc `==`.

## G1-capture — CHỐT capture
```
book.audit {"pdf": "<pdf>", "capture": "<capture>", "header_y": "<y>", "footer_y": "<y>", "skip_pages": "<trang bỏ có chủ đích, vd 1-3,310 hoặc 0>"}
```
(Chưa có Hành động cho `--toc` và `--no-toc-running` của `audit_capture.py`: sách cần hai cờ đó thì báo bạn.)
- Lỗi **A/B** (dòng xáo, mất câu): mở đoạn PDF tương ứng (`fitz` `doc[p-1].get_text()`) và sửa capture theo PDF. Các ca đã gặp: dòng xáo trong trích dẫn dài, câu bị ngắt ở chỗ sang trang, chú thích chân trang chèn giữa đoạn, câu rơi xuống dưới hình.
- Lỗi **C** (từ dính `impactpositive`, `com- plete`): khôi phục gạch dài `—` / bỏ gạch nối theo PDF.
- `--skip-pages` chỉ cho: trang bìa/bản quyền/mục lục, Index, trang chỉ có hình đã giữ dạng ảnh. Ghi lý do vào note của unit.
- Sau script: **tự đối chiếu 5 đoạn ngẫu nhiên** (1 mỗi Part) với PDF, mắt thường — dấu câu, ngoặc, gạch dài.
**DoD G1**: `G1 PASS`; 5 đoạn mẫu khớp; Index (nếu bỏ) có dòng ghi chú `*(Bỏ phần Index: …)*`; log ghi danh sách sửa tay.
Từ đây trở đi, **capture là nguồn duy nhất** để trích dẫn — mọi quote phải khớp chuỗi trong capture.

## P3-plan — sinh unit
```
book.state-plan {"slug": "<slug>"}
```
Sinh `M-part<n>` → `N-ch<k>`… → `G-part<n>` cho mỗi Part, rồi P9/G9. Sách không chia Part: tự gom 3–5 chương liền chủ đề thành một "Part" bằng `book.state-add`. Phụ lục có nội dung (bảng, ví dụ, case) → thêm unit `N-appendix`.
**DoD**: `book.state-read` (`show`) có đủ unit cho mọi chương của mục lục.

## M-part<n> — conceptual map của Part
1. **Đọc TRỌN văn bản Part trong capture** (không đọc lướt tiêu đề).
2. Viết `_map-…` theo `references/conventions.md#map`:
   - **Trên cùng: một "Sơ đồ tổng" `graph LR` ĐỦ mọi nhánh của Part** (chương → ý chính) để nhìn toàn cảnh trong một hình. Rộng cũng được — không cắt nó ra.
   - **Bên dưới: sơ đồ chi tiết** mỗi chương (hoặc cụm chương), gán chữ cái nối tiếp các Part trước (A, B, C…). Sơ đồ chi tiết là phần drill-down của sơ đồ tổng, không thay thế nó.
   - Cây một chiều, **luôn `graph LR`** (chuẩn của skill này; rộng tới ~2000px vẫn ổn); palette classDef chuẩn, **mọi node có `:::class`**, không cạnh chéo; nhãn không mở đầu `N. `.
   - Mục "Quan hệ chéo giữa các ý (không vẽ để cây giữ một chiều)": trong Part + nối về Part trước + nối sang note vault có sẵn (tìm bằng Grep theo khái niệm).
   - Mục "Highlight của bạn trong Part …": liệt kê các đoạn `==…==` của Part (rút gọn), hoặc ghi "Không có".
   - Mục "Atomic note đã bóc" (để trống danh sách, điền ở unit N).
   - Khi tự gom nhóm khác sách: ghi rõ "Các nhóm … là cách gom của mình".
**DoD**: đủ mọi chương; mọi con số/tên trong nhãn kiểm được trong capture; `book.verify-file` trên map PASS.

## N-ch<k> — atomic note của chương
1. Đọc trọn chương trong capture. Liệt kê ý → quyết định note theo **độ mịn mặc định = thô**: một note mỗi mục `###`/ý độc lập; mục "About …" mở đầu gộp vào note đầu chương.
   **Mỗi cuốn là một cụm đầy đủ, tự đọc được** (chuẩn của skill này): ý trùng với note của cuốn khác hay note vault **vẫn tạo note riêng** từ chữ của cuốn này (kể cả phần sách tóm lại từ cuốn trước); note cũ chỉ được nhắc ở mục **Tương đồng**. Trong *cùng một cuốn*, ý lặp lại thì gộp vào một note.
   **Tên file không được trùng basename** với note đã có trong vault (wikilink theo basename) — kiểm bằng `find . -name "<tên>.md"` trước khi ghi; trùng thì thêm hậu tố gợi cuốn sách.
2. **Không tự bỏ cả chương/Part** vì "mỏng" hay "chỉ là mẹo": bóc ý tái dùng được; ý quá mỏng (1–3 câu, không giải thích) → để trong map và ghi lý do trong mục "Atomic note đã bóc".
3. Chọn template theo hình dạng: khái niệm → `concept`; quy trình có bước → `method`; luật làm/không làm → `principle` (+ `strength: hard-rule|guideline|heuristic`); khung nhiều chiều → `framework`; chuyện có diễn biến → `case-study` (`type: case`); bảng số/dự báo → note `type: evidence` theo luồng dùng (memory `note-bang-du-lieu-khong-ep-concept-template`).
4. Viết theo `references/conventions.md#atomic`. Bắt buộc: khối 📎 trích dẫn gốc (mỗi `↳` **một** câu nguyên văn), Liên kết (≥1 link về `_map-` của Part, link note vault liên quan), ranh giới/phản ví dụ, ví dụ tự đặt ghi "*(ví dụ của mình)*".
5. Thêm note vào mục "Atomic note đã bóc" của map Part (tên + sơ đồ/nhánh + type).
**DoD**: mọi chương ra ≥1 note hoặc có lý do ghi trong map; `book.verify-file` lần lượt trên các note mới và map PASS; **soát số liệu**: mọi con số, số đếm ("6 luật", "12 người"), thời lượng, tên người, dạng khẳng định/phủ định của câu trích — tra lại capture từng cái.

## G-part<n> — CHỐT Part
1. `book.verify-file` `{book_dir, capture, file}` lần lượt cho map + từng note của Part → PASS.
2. `VERIFY_DIAGRAM` trên map Part (mục **Kiểm sơ đồ** dưới) → không lỗi cú pháp.
3. **Review bằng subagent** (Agent, `general-purpose`): gửi prompt `references/review-prompt.md` với danh sách file Part + đường dẫn capture + khoảng chương. Reviewer trả danh sách lỗi có bằng chứng.
4. Sửa mọi lỗi CONFIRMED; lỗi PLAUSIBLE → tự tra capture rồi quyết. Chạy lại 1–2.
**DoD G-part**: verify PASS, sơ đồ không lỗi, reviewer không còn lỗi CONFIRMED; log có dòng "G-part<n>: … lỗi reviewer, đã sửa …".

## P9-moc — MOC cả cuốn
Theo template `{{TEMPLATES_FOLDER}}/moc.md` (đủ mục 0–10), chi tiết `references/conventions.md#moc`.
- Dòng tổng `N atomic note (a concept · b method · …)` **lấy từ script** (`book.verify-final` in "Đếm theo type"), không cộng tay.
- Bản đồ kiến thức có dòng chương cho mọi Part; câu hỏi cốt lõi gồm cả Part cuối; 3–4 entry point; concept/method/principle theo Part; reading path 5–7 nhánh phủ mọi Part; liên kết ngang sang MOC/cluster vault có thật; gap.
- Append 1 dòng vào `_agent/index.md` (bất kỳ đâu, maintenance tự gom): `- [[moc-<slug>]] — MOC sách <Tên> (<Tác giả>, <năm>): N note + k map — moc — created: <ngày>`.
**DoD**: `book.verify-final` PASS (MOC phủ mọi note + map, số đếm đúng, không note mồ côi khỏi map).

## G9-final — CHỐT cuối + review cuối
1. `book.verify-final` `{book_dir, capture}` → PASS.
2. `VERIFY_DIAGRAM` trên **toàn bộ** map.
3. `book.audit` chạy lại (capture có thể đã được sửa ở các unit) → PASS.
4. **Review cuối bằng subagent**: prompt `references/review-prompt.md` chế độ FINAL (mẫu 25% note ngẫu nhiên + toàn bộ map + MOC).
5. Sửa, chạy lại 1–3.
6. Báo người dùng (tiếng Việt, ngắn): số note theo type, số map, các chỗ capture đã sửa tay, ý cố ý không bóc + lý do, lỗi reviewer đã sửa, điểm còn nghi ngờ. **Nhắc**: chạy Settings → Backfill sổ cái (bước 1 uid, bước 2 claim; thử bước 2 trên 2–3 note trước vì nguồn dài).
7. **Kho nguồn Pie Study** (chỉ khi vault có `2 REFINE (Tinh Lọc)/07 Pie Study (Học Tập)/kho-nguon.json`): `$$READ$$` file; tìm dòng có `ref` là file PDF của sách → đổi `ref` sang đường dẫn capture `.md`, `status: ready`, `cover` = `<capture_dir>/images/cover.png` nếu có, `checked` = hôm nay; không có dòng nào → thêm dòng mới `kind: vault`, `paths: []`, theo khuôn ở skill `kho-nguon`. File không đọc được JSON → bỏ bước này, báo bạn. Không đụng dòng khác.
8. Kanban: `task review book-<slug> --output "<đường dẫn MOC>"`.
**DoD G9**: verify-final, kiểm sơ đồ, audit đều PASS, review cuối sạch CONFIRMED, báo cáo đã gửi, state `ALL DONE`.

---

## Kiểm sơ đồ
Dùng công cụ `VERIFY_DIAGRAM` (render mermaid ngay trong plugin) trên từng file `_map-*.md`; không còn `mermaid_check.py`, không cần preview server hay sửa `launch.json`.
Chỉ lỗi cú pháp là FAIL. Độ rộng chỉ là cảnh báo mềm:
- Obsidian không cuộn ngang mà **thu nhỏ** sơ đồ cho vừa khung, nên chiều rộng quyết định cỡ chữ. Giả định đọc chủ yếu trên máy tính, khung đọc ~1500px: sơ đồ 2000px còn ~75% cỡ chữ, vẫn đọc tốt.
- Sơ đồ > 2000px → **ngắt dòng nhãn** (`<br/>`) để kéo về dưới 2000px (vd 2058 → 1801px). Không tách sơ đồ, không đổi sang TD.
- **Không tách vụn sơ đồ tổng thành nhiều mảnh** — map mất nghĩa.

## Mẫu log (`_agent/log.md`)
```md
## [YYYY-MM-DD] create | <slug> — <unit>
- <đã làm gì, file nào, bao nhiêu note theo type>
- <sửa capture nào / lỗi reviewer nào / ý không bóc + lý do>
- Verify: <hành động verify> PASS · sơ đồ N/N · reviewer: x CONFIRMED đã sửa
```

## Lỗi đã gặp — đừng lặp lại
- docling: mất gạch dài (từ dính), ngoặc thẳng thay ngoặc cong, dòng xáo trong trích dẫn và chú thích chân trang, câu tách đôi ở chỗ sang trang, trang chữ giới thiệu Part bị xuất thành ảnh, Index thành bảng vỡ, mục lục lẫn dòng rác (đường dẫn file/web), ảnh bìa lạ. → G1 bắt được A/B/C; sửa theo PDF.
- Gạch dài mất ngay mép highlight (`outliers==things`) → soát `==` dính chữ.
- Gạch nối cứng ở cuối dòng PDF (`anti-|McKinsey`) bị docling nuốt → G1 không bắt được (nhập nhằng với ngắt từ); để ý khi đọc mẫu.
- Sai số liệu khi viết note: đếm sai số người, số luật; "vài giờ" thay cho "một, hai giờ"; đổi câu khẳng định thành phủ định khi diễn giải. → DoD N + reviewer.
- Dòng trích dẫn ghép nhiều câu bằng " · " → không phải nguyên văn liền; mỗi `↳` một câu.
- Số đếm MOC cộng tay bị lệch → lấy từ script.
- Tự quyết "Part này chỉ làm map" mà không nói → không được; bóc ý tái dùng được, ý mỏng ghi lý do.
- Bỏ không bóc phần sách tóm lại từ cuốn trước, chỉ link sang note cũ → người dùng bác: mỗi cuốn phải bóc đủ, note cũ chỉ ở mục Tương đồng.
- Tách vụn một sơ đồ rộng thành C1/C2/A1/A2… để lọt ngưỡng chiều rộng → người dùng bác: mất toàn cảnh. Giữ sơ đồ tổng LR đủ nhánh, chi tiết đặt bên dưới.
- Node không class → chữ đen trên nền tối trong theme tối.
- Ranh giới, bước, cách hiểu tự thêm mà không đánh dấu *(của mình)* → reviewer bắt hàng loạt. Đánh dấu ngay khi viết (conventions `#atomic`).
- Từ bị tách ở chỗ sang trang thành hai đoạn (`Fun-` · dòng trống · `damental`) — cả hai nửa đều có trong PDF nên kiểm tra "từ lạ" không bắt; `audit_capture.py` kiểm C riêng cho ca này. Sửa bằng `post_fixes`.
- Lệnh shell trong zsh: đừng gom tham số vào một biến (`A="--x 1 --y 2"; cmd $A`) — zsh không tách từ, script nhận cả chuỗi là một tham số.
