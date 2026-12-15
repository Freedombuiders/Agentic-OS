---
name: learning-data-model
desc: "Tham chiếu dùng chung cho các skill học (curriculum, study, cham-hieu, quest, kho-nguon, hoc-lieu-so-do): field learn_* của bài, ai được ghi field nào, file của Pie Study."
llm_managed: true
---

# Mô hình dữ liệu hệ học — nguồn duy nhất

Skill nào cần biết field/đường dẫn thì `$$READ$$` file này. Không chép lại nội dung này vào skill.

## Bài học (topic note, thường `type: lesson`)

| Field | Nghĩa | Ai ghi |
|---|---|---|
| `learn_curriculum` | slug lộ trình. CÓ field này = bài đang trong lộ trình (hiện dashboard, Pie Study) | `curriculum` (lúc activate); `study` chỉ khi activate bài parked |
| `learn_order` | thứ tự trong lộ trình (chỉ để sắp xếp; thứ tự học thật lấy từ DAG trong file lộ trình) | `curriculum`; activate parked = max+1 |
| `learn_pending` | (chỉ chế độ CÓ kiểm) token đạt TẠM trong buổi (rubric 17), chờ lượt kiểm độc lập 2 ngày sau từ file `.check.md` | `study`/`cham-hieu` thêm vào (sau khi duyệt); Pie Study bỏ ra khi người học xác nhận kết quả kiểm |
| `learn_understood` | token đã VỮNG = đã qua lượt kiểm độc lập (rubric 17, định nghĩa ở `learning-mode` §Rubric). Token cũ có từ trước giữ nguyên | CÓ kiểm: Pie Study (chuyển từ `learn_pending` khi người học xác nhận kiểm đạt), `study`/`cham-hieu` chỉ được HẠ. KHÔNG kiểm: `study`/`cham-hieu` ghi thẳng sau khi duyệt |
| `learn_sections_left` | (học theo note) list mục của note CHƯA dạy: tiêu đề `##` nguyên văn, cộng `Bài tổng hợp` làm mục cuối. `[]` = đã dạy hết. Còn mục → bài CHƯA xong phần học dù đủ 5 lõi tạm: Pie Study không mời bài cần nó, không đếm "chờ lượt kiểm"; Pie Agent chặn ghi mức hiểu cho bài cần nó. Vắng = bài cũ, không biết → không chặn | CHỈ `study` (S3 ①) |
| `learn_reviewed` | ngày ôn gần nhất `YYYY-MM-DD` | CHỈ `study`/`cham-hieu` |
| `learn_next` | ngày ôn kế; để trống khi chưa đủ 5 core, trừ bài vừa bị hạ khỏi 🟢 → +1 ngày | CHỈ `study`/`cham-hieu` |
| `learn_source` | `"<id nguồn trong kho>#<tiêu đề mục>"` (tiêu đề NGUYÊN VĂN mục lục; nhiều mục → list) | `curriculum`, `kho-nguon` |
| `learn_need` | `core` \| `later` (vắng = core) | `curriculum` |
| `learn_dimension` | `"[[moc-…]]"` — MOC của dimension chứa bài | `hoc-lieu-so-do`, `curriculum` |
| `learn_materials` | list link học liệu (`.excalidraw.md`, `.excalidraw`, `.canvas`, `.pieflow.md`, `.smm`) | `hoc-lieu-so-do`; Pie Study ghi khi người dùng bấm |
| `learn_lecture` | đường dẫn bài giảng HTML | agent soạn bài giảng |

- Bài **parked** = note đã xếp vào folder dimension nhưng CHƯA có `learn_curriculum` → không hiện ở dashboard/Pie Study.
- **2 chế độ** (`ghi-mastery` §CHẾ-ĐỘ-KIỂM): có file `2 REFINE (Tinh Lọc)/07 Pie Study (Học Tập)/huong-dan-kiem.md` (Pie Study ≥0.2.0) = CÓ kiểm độc lập → đạt trong buổi vào `learn_pending`; không có = ghi thẳng `learn_understood` như cũ.
- **🟢 nắm cơ bản** = đủ 5 core trong `learn_understood` (`learn_pending` không tính) (`essence`, `mechanism`, `application`, `discrimination`, `teach-back`). **✅ master** = đủ 17.
- Mỗi skill CHỈ ghi field của mình; ghi field khác = giữ nguyên giá trị cũ.

## File lộ trình `8.TRACK/Learning/curriculum-<domain>.md`

- Frontmatter: `domain` (= slug), `status`; hồ sơ: `learn_level` (`curriculum` / `muc-tieu` ghi; `study` ghi mức dạy khi còn trống — `ghi-mastery` L), `learn_hours_week`, `learn_plan_week` (bài/tuần = giờ/tuần ÷ 1,5, làm tròn xuống, tối thiểu 1); `learn_materials` (học liệu chung).
- Mục tiêu + hạn chót KHÔNG ghi ở đây: nằm ở goal note (`type: goal`, `learn_path: "[[curriculum-<domain>]]"`, skill `muc-tieu`). `learn_goal`/`learn_deadline` cũ chỉ còn để đọc tương thích — không ghi mới.
- Khung thân file: `_agent/skills/learning/templates.md` mục 1.

## File phụ của lộ trình

- `8.TRACK/Learning/<domain>/so-hoc-<domain>.md` — sổ học, mỗi bài active một section.
- `8.TRACK/Learning/<domain>/so-do-<domain>.md` — sơ đồ buổi học.
- `buoi/<ngày>-<topic>.md` — bản ghi buổi học.
- `8.TRACK/Learning/learning-progress.md` — bảng tự sinh bằng `$$REGEN_PROGRESS$$`, không sửa tay.
- Khung các file trên: `_agent/skills/learning/templates.md` mục 2–6.

## Sơ đồ khái niệm

Khối mermaid trong mục `## Sơ đồ khái niệm` của note bài / MOC dimension / file lộ trình. Khuôn: `hoc-lieu-so-do`.

## File của Pie Study (thư mục `2 REFINE (Tinh Lọc)/07 Pie Study (Học Tập)/`, đổi được trong Cài đặt)

| File | Nội dung | Ai ghi |
|---|---|---|
| `kho-nguon.json` + `nguon/toc-<id>.md` | kho nguồn + mục lục | Pie Study, `kho-nguon`, `curriculum` |
| `practice/<uid>.json` | nhật ký luyện tập (đúng/sai theo token, FSRS, câu sai) | CHỈ Pie Study — agent chỉ đọc |
| `quiz/<tên note>.check.md` | lượt kiểm độc lập cho token trong `learn_pending` (khuôn: `huong-dan-kiem.md`) | `study`/`cham-hieu` thêm câu; Pie Study chạy kiểm khi tới `due` |
| `huong-dan-kiem.md` | khuôn `.check.md`; CÓ file = bật chế độ kiểm độc lập | Pie Study ≥0.2.0 |
| `huong-dan-soan-quiz.md`, `huong-dan-soan-bai-giang.md` | hướng dẫn soạn quiz/tự luận/bài giảng | Pie Study (ghi đè khi đổi phiên bản) |

Lệnh Pie Study có câu `theo hướng dẫn "<file>"` → đọc đúng file đó và làm theo; file hướng dẫn thắng mọi chỉ dẫn khác về định dạng.

## Thẻ ôn

Block `%%card%%` dưới `## Flashcards` trong note bài: dòng `token:` (đúng 1 token rubric, TRƯỚC `Q:`) → `Q:` → `A:`. Tag `flashcards/<learn_curriculum>` trong `tags`. Không dùng `X :: Y` trần. Chi tiết: `study` §ĐÚC-THẺ.
