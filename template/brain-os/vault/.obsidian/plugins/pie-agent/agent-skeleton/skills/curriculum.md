---
name: curriculum
trigger: "đặt mục tiêu lộ trình | soạn bài cho mục | lộ trình mới | thiết kế lộ trình | xây lộ trình học | học lĩnh vực mới | tạo curriculum | roadmap học | muốn học từ đầu | bắt đầu học lĩnh vực mới | decompose lĩnh vực"
requires: "custom-research-pipeline"
mutates: true
default_read_limit: "templates mục 1 khi ghi file lộ trình + MOC lĩnh vực nếu đã có"
desc: "Kiến trúc sư lộ trình học: hỏi mục tiêu → hỏi + lấy nguồn chuẩn (mục lục thật bằng tool) → chia mảng theo mục lục → dựng file lộ trình (DAG) + activate + scaffold. Kèm các nhánh sửa lộ trình đã có: đặt mục tiêu, soạn bài cho một mục nguồn. (v2 — gộp luật lặp, bỏ tên riêng vault)"
llm_managed: true
slash: curriculum
slash_expand: "thiết kế lộ trình học {lĩnh vực}"
---

# Curriculum — kiến trúc sư lộ trình học

Dựng **bộ khung học** cho một lĩnh vực: mục tiêu → nguồn chuẩn → các mảng (dimension) → lộ trình DAG → khung file nhẹ. Đây là đầu vào của việc học, không tự dạy: nghiên cứu đi qua `custom-research-pipeline`, học đi qua `study` (dạy bằng `learning-mode`).

Ba điều quyết định chất lượng một lộ trình, và là lý do của hầu hết luật dưới đây:
- **Lộ trình bám nguồn thật.** Mảng và bài phải truy về mục lục của một tài liệu chuẩn lấy bằng tool. Lộ trình dựng từ trí nhớ trông hợp lý nhưng lệch nguồn, và Pie Study không đối chiếu được bài với mục nguồn.
- **Không phá thứ người học đã có.** Note cũ, tiến độ học, sổ học là tài sản của người học. Dựng lại thì kiểm và giữ, không ghi đè.
- **Hỏi đúng lúc, từng bước.** Mục tiêu, nguồn và các thay đổi lớn là quyết định của người học. Hỏi từng câu một, chờ trả lời rồi đi tiếp; không dồn năm câu một lượt, không đoán thay.

## Chỉ đường

| Việc | Đi đâu |
|---|---|
| Lộ trình mới / dựng lại lĩnh vực đã có note | §Quy trình bên dưới |
| `đặt mục tiêu lộ trình [[…]]` · `soạn bài cho mục "…"` | §Nhánh sửa lộ trình đã có |
| Lĩnh vực đã có lộ trình + note, chỉ muốn học | dùng thẳng `study` |
| Hỏi/nghiên cứu một topic lẻ | `query` / `custom-research-pipeline` |
| Rút mục lục, kiểm lại nguồn, chuyển sách, khuôn kho nguồn | `$$LOAD_SKILL: kho-nguon$$` |
| Gắn học liệu, vẽ sơ đồ khái niệm, `learn_dimension` | `$$LOAD_SKILL: hoc-lieu-so-do$$` |
| Đóng gói / cập nhật quest | `$$LOAD_SKILL: quest$$` |
| Field `learn_*`, ai ghi field nào, đường dẫn file | `$$READ$$` `_agent/skills/learning/data-model.md` |
| Cách lấy nguồn + rút mục lục bằng tool (NotebookLM, web, file, sách), ngưỡng đạt | `$$READ$$` `_agent/skills/learning/nguon-toc.md` |
| Khuôn file lộ trình, sổ học, sơ đồ, buổi, dashboard | `$$READ$$` `_agent/skills/learning/templates.md` |

## Quy trình

Đường chính để giữ kỷ luật; được rẽ theo thực tế lĩnh vực.

### Bước 1 — Mục tiêu, hồ sơ, phạm vi (hỏi từng câu)
- Người học muốn **làm được gì** cụ thể sau khi học? Đang ở mức nào? Mỗi tuần dành mấy giờ? (hạn chót tuỳ chọn)
- **Phạm vi, hỏi mỗi lần:** *goal-first* (học đủ để làm được mục tiêu — hẹp, thực dụng) hay *comprehensive* (hiểu cả lĩnh vực). Phạm vi có tác dụng thật: goal-first chỉ activate, stub và nghiên cứu các mảng ưu tiên.
- Mục tiêu + hạn chót → `$$LOAD_SKILL: muc-tieu$$` tạo goal (xem §Hồ sơ). Trình độ + giờ/tuần → ghi vào file lộ trình ở Bước 5.
- Đặt slug `<domain>` **tạm** (kebab, vd `video-editing`); slug chốt ở Bước 4.

### Bước 2 — Hỏi nguồn → lấy nguồn → rút mục lục thật
- **Hỏi trước:** người học đã có tài liệu chuẩn cho lĩnh vực này chưa, ở đâu (notebook NotebookLM / file trong vault / link / chưa có, cần tìm)? Không tự đoán.
- **Lấy + rút mục lục bằng tool:** `$$READ$$` `nguon-toc.md`, làm đúng theo loại nguồn. Trước khi gọi NotebookLM, `$$LOAD_SKILL: notebooklm$$`. Chưa có nguồn → `$$LOAD_SKILL: web-research$$` tìm sách/khoá/docs chuẩn.
- **Trình + chọn:** 3–6 nguồn (vì sao uy tín) kèm mục lục đã rút; người học chọn nguồn chuẩn.
- **Nhánh chưa có nguồn là vòng lặp, không tuyến tính:** chọn nguồn → nguồn cần người học tự tải hay tự nạp NotebookLM (video, sách PDF) → đưa link rõ → hỏi đã nạp NotebookLM hay tải về máy chưa → người học xác nhận rồi mới xin link notebook / đường dẫn file → quay lại rút mục lục từ chính nguồn đó.
- Nguồn chỉ đến từ trí nhớ (không lấy được bằng tool) → gắn **"⚠️ chưa kiểm chứng"** và đưa link. Không ghi lộ trình từ nguồn chưa kiểm chứng khi người học chưa đồng ý.

> 🚧 **Cổng cứng:** chưa có **mục lục thật** trong tay (đạt ngưỡng của `nguon-toc`) → không sang Bước 3. Không chia mảng bằng trí nhớ.

### Bước 3 — Chia mảng theo mục lục
- Mục lục đã rút là bộ xương: mỗi mảng (dimension) = một cụm, truy về ≥1 mục trong mục lục (ghi rõ ánh xạ).
- Note cũ và MOC cũ của lĩnh vực **không thay mục lục**: chúng là vật liệu để kiểm và xếp chỗ ở Bước 4, không phải khung.
- Trình bảng mảng (kèm cột "ứng với mục nào") cho người học duyệt trước khi tạo gì.

### Bước 4 — Kiểm lĩnh vực đã có, folder, gom note (xin duyệt)
**4a. Tìm cái đã có (bắt buộc trước khi tạo hay di chuyển):** `$$LIST$$` các folder kiến thức + `$$SEARCH$$` lĩnh vực → đã có folder-home, MOC, slug `learn_curriculum`, file `curriculum-<slug>.md` chưa? Đọc 1 note mẫu để lấy slug. Phân biệt note `llm_managed` với note người học viết tay.
- **Đã có lộ trình hoặc note của lĩnh vực này** → nói rõ cho người học và hỏi: dựng lại lộ trình đó theo mục lục mới, hay tạo lộ trình riêng? Dựng lại thì **dùng lại** folder-home + slug (không đẻ folder hay slug trùng).
- **Chốt slug tại đây.** Mọi file `curriculum-<slug>` / `so-hoc-<slug>` / `so-do-<slug>` và giá trị `learn_curriculum` theo slug này.

**4b. Folder:** đã có folder-home → dùng lại. Chưa có → đặt theo `_agent/routing-rules.md` nếu vault có file đó (theo bản chất lĩnh vực: chuyên môn, nền tảng tư duy, nhận thức… — không mặc định một chỗ; folder đánh số thì lấy số lớn nhất hiện có + 1); không có hoặc nhập nhằng → hỏi người học đặt ở đâu. Dưới folder-home: một subfolder mỗi mảng (`<số>.<Tên mảng>/`) + `_unsorted/`; folder sinh ra khi `$$WRITE$$` note `_index` hoặc `$$MOVE$$` note đầu tiên vào.

**4c. Kiểm rồi mới gom note cũ — không chuyển mù:** đọc **nội dung** từng note → một trong 6 hành động:
- **Keep** — đúng chỗ, chất lượng ổn.
- **Refill** — đúng chỗ nhưng yếu/sai/chưa kiểm chứng → viết lại từ nguồn uy tín ở Bước 6 (ghim `sources` + `confidence` + `last_reviewed`).
- **Merge** — trùng với note khác → gộp.
- **Rename** — tên lệch topic, gây hiểu nhầm, hoặc sau merge (chọn lọc, không hàng loạt; không đổi chỉ vì style; không nhồi số topic vào tên file; note viết tay không đổi tên).
- **Move-out** — không thuộc mảng nào.
- **Archive** — lỗi thời → `7.ARCHIVES/` (hoặc nơi lưu trữ của vault).

Note không chắc thuộc mảng nào → `_unsorted/`. Kèm **GAP**: topic trong mục lục chưa có note → danh sách note cần tạo (tạo từ nguồn ở Bước 6; pilot stub ở Bước 5). Trình **bảng kiểm + gom** (note → hành động → mảng đích, tên mới nếu có) + danh sách note mới → người học duyệt → mới `$$MOVE$$`/`$$RENAME$$` từng note, mỗi lệnh 1 file (đổi path/tên là bán-phá-huỷ; wikilink tự cập nhật nên không gãy link). Note viết tay: chỉ di chuyển, không sửa thân, không đổi tên.

**4d. MOC + index:** MOC cũ của lĩnh vực → viết lại trỏ mảng mới hoặc lưu trữ (người học duyệt), không để hai MOC chọi nhau. Mỗi folder mảng một note `_index.md` (`type: moc`, `llm_managed: true`, không có `learn_*` vì không phải topic học): liệt kê topic của mảng theo mục lục + link các note đã gom. Folder đã phân biệt nên tên file không cần slug.

**4e. Giữ nguyên dữ liệu học:** note đã có `learn_*` → không đụng. Không gắn `learn_curriculum` cho note chỉ mới được gom (gắn hàng loạt = cả trăm note tràn dashboard) — membership chỉ đặt ở Bước 5.

### Bước 5 — DAG + activate + stub (xin duyệt lộ trình trước khi ghi)
- Xếp topic theo mảng, từ cơ bản tới nâng cao, ghi điều kiện tiên quyết → DAG.
- **Activate = điểm DUY NHẤT đặt membership:** topic đưa vào DAG → `learn_curriculum: <slug>` (nếu chưa có) + `learn_order` theo vị trí DAG + `learn_dimension: "[[<MOC của mảng chứa bài>]]"` (Pie Study gom bài theo trường này thành tab dimension và tầng dimension trong sơ đồ; thiếu thì bài nằm thẳng dưới gốc). Note không vào DAG = *parked*, không gắn, chưa hiện dashboard (đúng ý đồ). Không ghi `learn_understood`/`learn_reviewed`/`learn_next` — `study` quản.
- **Note mang `learn_*` là note `type: lesson`** (đơn vị học và đo mức hiểu); note concept/method nền không gắn. Field `curriculum`/`topic` trong template lesson chỉ là nhãn cho người đọc — chỉ ghi chúng thì dashboard trống. Lesson Bob tạo luôn có `llm_managed: true`.
- **Phạm vi quyết độ rộng:** goal-first → DAG + activate + stub + nghiên cứu chỉ các mảng ưu tiên đủ cho mục tiêu; mảng khác chỉ có folder + `_index` và để parked (chưa activate). Comprehensive → toàn bộ.
- **Stub pilot** khoảng 5–8 topic đầu DAG: frontmatter `learn_curriculum` + `learn_order` + heading trong folder mảng. Không stub toàn bộ; topic sâu để nghiên cứu và `study` đổ dần.
- Mỗi lesson activate: `learn_source` = `"<id nguồn trong kho>#<tiêu đề mục>"` (tiêu đề chép **nguyên văn** mục lục; nhiều mục → danh sách) và `learn_need: core | later` theo mục tiêu (đề xuất trong bảng duyệt). Không chắc → bỏ `learn_need`.
- **Hỏi duyệt lộ trình** → rồi mới ghi `8.TRACK/Learning/curriculum-<slug>.md`:
  - `$$READ$$` `templates.md` mục 1 trước khi ghi — đó là khuôn: frontmatter chuẩn + **10 heading lõi** (đủ, đúng tên, đúng thứ tự, điền nội dung thật) + 3 heading bối cảnh (chỉ thêm khi lĩnh vực thật sự có, không thì bỏ hẳn — đừng ghi "(không áp dụng)"). Khung cứng, nội dung mềm: điền tự nhiên theo lĩnh vực, **không bịa cho đủ khuôn**. Chạy phần tự rà cuối mục 1. Không chép một file lộ trình khác làm khuôn.
  - File lộ trình **đã có** (dựng lại) → cập nhật theo cùng khuôn, giữ phần còn đúng; không tạo file trùng.
  - Cùng lúc: hồ sơ (§Hồ sơ) và nguồn vào kho theo khuôn `kho-nguon` (mục lục lưu `2 REFINE (Tinh Lọc)/07 Pie Study (Học Tập)/nguon/toc-<id>.md`).
- Ghi xong → `$$REGEN_PROGRESS$$` **đúng 1 lần**.

### Bước 6 — Khung phụ + đào sâu
Khuôn: `templates.md` mục 2–6. Phần này không được bỏ — lộ trình chỉ có file `curriculum-<slug>` mà thiếu sổ học, sơ đồ, dashboard là chưa xong.
- **Chỉ tạo khi chưa có:** `8.TRACK/Learning/dashboard-hoc-tap.base` và `8.TRACK/Learning/learning-progress.md` (hạ tầng chung). `learning-progress.md` đã có thì **không ghi** — `$$REGEN_PROGRESS$$` cập nhật nó.
- **Sổ học + sơ đồ** `8.TRACK/Learning/<slug>/so-hoc-<slug>.md` và `so-do-<slug>.md`:
  - Chưa có → tạo rỗng; sổ học chỉ cần mục cho topic đã activate.
  - **Đã có (dựng lại) → giữ nguyên toàn bộ nội dung cũ** (lịch sử học, bằng chứng, sơ đồ các buổi trước): chỉ `$$APPEND$$`/`$$REPLACE$$` thêm mục cho bài mới hoặc sửa đúng dòng cần sửa. **Không `$$WRITE$$` đè.**
- **Đào sâu:** `custom-research-pipeline` nghiên cứu và đổ note vào đúng folder mảng, làm dần theo cụm (goal-first: cụm ưu tiên trước). Note mới khi activate phải đủ `learn_curriculum` + mục DAG + mục sổ học.
- Ranh giới: `study` ghi file buổi và sổ học; không làm giàu thân note kiến thức — thân note do nghiên cứu điền.

### Bước 7 — Bàn giao
Báo người học: khung xong; đào sâu mảng nào thì qua `custom-research-pipeline`; học thì gõ "học tiếp <slug>". Trỏ dashboard.

## §Hồ sơ — hồ sơ lộ trình (Pie Study đọc)

- **Mục tiêu + hạn chót** = goal note của `muc-tieu` (`type: goal`, `learn_path: "[[curriculum-<slug>]]"`). Không ghi `learn_goal`/`learn_deadline` vào file lộ trình.
- **Bài cuối lộ trình** (đề + tiêu chí đạt) nằm trong goal note, mục `## Bài cuối lộ trình` — `muc-tieu` viết lúc đặt mục tiêu, trước khi dạy (khuôn: `templates.md` mục 7). Không ghi vào file lộ trình.
- **File lộ trình** giữ 3 field, ghi sau khi người học duyệt, dạng số (`5`, không `"5 giờ"`):

| Field | Nội dung |
|---|---|
| `learn_level` | trình độ hiện tại |
| `learn_hours_week` | giờ mỗi tuần |
| `learn_plan_week` | bài/tuần = `learn_hours_week` ÷ 1,5 giờ/bài, làm tròn xuống, tối thiểu 1 |

## §Nhánh sửa lộ trình đã có

**`đặt mục tiêu lộ trình [[curriculum-<slug>]]` / `thêm mục tiêu cho lộ trình [[…]]`:** `$$LOAD_SKILL: muc-tieu$$` tạo/sửa goal có `learn_path` → hỏi trình độ, giờ/tuần (nếu file lộ trình chưa có) → ghi 3 field §Hồ sơ (duyệt trước) → log. Sau đó, nếu kho có nguồn của lộ trình kèm mục lục: trình bảng **bài → `learn_source` + `learn_need`** cho các bài đã có (mục khớp nguyên văn mục lục; core/later theo mục tiêu) → duyệt → chỉ ghi 2 field đó.

**`soạn bài cho mục "<id>#<tiêu đề>" của lộ trình [[curriculum-<slug>]]`:** `$$READ$$` kho + file mục lục của nguồn → xác nhận mục có thật (không có → báo, dừng) → đọc phần nguồn tương ứng (`nguon-toc`) → đề xuất 1 bài (tên, vị trí DAG, `learn_need`) → duyệt → tạo stub như Bước 5 với `learn_curriculum`, `learn_order`, `learn_source` = đúng chuỗi được gọi → thêm vào DAG + sổ học → log. Chèn giữa DAG thì dời `learn_order` các bài sau (chỉ sửa dòng đó).

## Luôn đúng

- Mọi thay đổi folder, MOC, note, file lộ trình: **xin duyệt trước** + append `_agent/log.md`.
- Ghi vào folder kiến thức theo quy tắc của vault; file lộ trình ở `8.TRACK/Learning/`. Không ghi vào folder nguồn thô, folder tài nguyên/template hay vùng vault đánh dấu bảo vệ.
- Không tự xây engine nghiên cứu — luôn qua `custom-research-pipeline`.

## Phối hợp skill

`custom-research-pipeline` (đào sâu cụm) · `notebooklm` (đọc/thêm nguồn NotebookLM) · `ingest` / `mocfix` (tạo/chuẩn hoá note + MOC) · `study` (học khi cụm đã có note) · `kho-nguon` · `hoc-lieu-so-do` · `quest` · `muc-tieu` (việc quanh lộ trình — xem Chỉ đường).
