---
name: learning-ghi-mastery
desc: "Tham chiếu dùng chung cho study (S3) và cham-hieu: cách ghi mức hiểu sau khi sếp duyệt — frontmatter, regen progress, sổ học, buổi rich, interval ôn."
llm_managed: true
---

# Ghi mức hiểu — chỉ chạy SAU khi sếp duyệt token (GATE C)

Field và đường dẫn: `_agent/skills/learning/data-model.md`.

> Lỗi hay mắc nhất: ghi sổ học xong tưởng xong, bỏ frontmatter + progress → dashboard/Pie Study vẫn "chưa học". Các việc dưới là MỘT khối liền lượt, không chèn câu nói giữa.

| # | Việc | Cách |
|---|---|---|
| ① | **Frontmatter bài** (`$$REPLACE$$`) — ghi ĐẦU TIÊN | theo §CHẾ-ĐỘ-KIỂM: CÓ kiểm → token mới vào `learn_pending` = cũ ∪ mới, `learn_understood` = cũ (trừ token đã duyệt hạ); KHÔNG kiểm → `learn_understood` = cũ ∪ mới (trừ token đã duyệt hạ). Token cũ giữ nguyên, không hạ hàng loạt · `learn_reviewed` = hôm nay · `learn_sections_left` = mục của note CHƯA dạy sau buổi này (CHỈ `study` học theo note; tiêu đề nguyên văn như danh sách ở study [DẠY], kể cả `Bài tổng hợp`; dạy hết → `[]`) · `learn_next` = hôm nay + interval (chỉ khi ≥🟢) · vừa duyệt hạ làm bài tụt khỏi 🟢 → hôm nay + 1 ngày (study §TÍN-HIỆU-NGƯỢC) · còn lại chưa đủ 5 core → để TRỐNG. CHỈ đụng 5 field này (`learn_sections_left` CHỈ `study` khi học theo note; `cham-hieu` không có danh sách mục → giữ nguyên field này). 🟢 tính trên `learn_understood`, không tính `learn_pending`. |
| ② | **Regen progress** | emit `$$REGEN_PROGRESS$$` ĐÚNG 1 LẦN. Không sửa bảng tay. Khi giải thích thì viết "regen progress", không viết nguyên cú pháp (plugin sẽ chạy thật). |
| ③ | **Sổ học** `so-hoc-<domain>.md` | section `### N. [[topic]] — <icon> M/17`: 📘 kiến thức theo token (nội dung thật; chưa đào → `_(chưa đào)_`) · ✍️ bằng chứng (câu sếp nói) · mastery + gap + link buổi. Sửa ĐÚNG section đó (chưa có → tạo), cập nhật `> Buổi gần nhất:`. |
| ④ | **Buổi rich** `buoi/<ngày>-<topic>.md` (chỉ khi có buổi dạy) | các ý chính của buổi theo đúng mạch đã học (vấn đề, bản chất, cơ chế, ứng dụng — phần nào có) + ví dụ + hỏi-đáp + chốt; NHÚNG lại sơ đồ buổi (block mermaid bắt buộc; `![[…excalidraw]]` chỉ khi đã có). Sơ đồ learning-mode đã append vào `so-do-<domain>.md` trong buổi → ở đây chỉ nhúng lại, không append lần 2, không tạo file sơ đồ khác. Dừng sớm vẫn ghi phần đã giảng. |
| K | **File kiểm** `<thư mục quiz>/<tên note>.check.md` (chỉ chế độ CÓ kiểm, khi có token mới vào `learn_pending`) | mỗi token tạm: 1–2 câu chuyển giao MỚI (không dùng lại ví dụ đã dạy) + đáp án chuẩn, đúng khuôn trong `2 REFINE (Tinh Lọc)/07 Pie Study (Học Tập)/huong-dan-kiem.md`. File đã có → thêm câu, giữ câu của token khác. |
| L | **Mức của lĩnh vực** (chỉ khi file lộ trình CHƯA có `learn_level` và người học đã duyệt dòng xin lưu mức ở GATE C) | `$$REPLACE$$` thêm `learn_level: <mức>` vào frontmatter file lộ trình, `<mức>` = mức đang dạy lúc kết buổi (ELI5 / ELI14 / ELII / Expert). Chỉ thêm đúng dòng này. Đã có `learn_level` → không đụng (đổi mức đã lưu là việc của `curriculum` / `muc-tieu`). |

Khung đầy đủ: `_agent/skills/learning/templates.md` mục 2–3.

## §CHẾ-ĐỘ-KIỂM — xác định MỘT lần, trước ①

Kiểm file `2 REFINE (Tinh Lọc)/07 Pie Study (Học Tập)/huong-dan-kiem.md` có tồn tại không (một lần `$$READ$$`).
- **CÓ** (Pie Study kiểm độc lập) → token đạt vào `learn_pending` (①), soạn câu kiểm (K) theo khuôn ĐỌC TỪ file đó — file hướng dẫn là nguồn duy nhất của khuôn `.check.md`.
- **KHÔNG** → hành vi cũ: token đạt ghi thẳng `learn_understood` = cũ ∪ mới; không ghi `learn_pending`, bỏ K.

Cả hai chế độ: câu chỉ đúng sau gợi ý/giảng lại, hoặc nhại ví dụ vừa cho → không tick (study §TÍN-HIỆU-NGƯỢC).

## Interval ôn

| Lần ôn | 1 (mới 🟢) | 2 | 3 | 4 | 5+ | tụt dưới 5 core |
|---|---|---|---|---|---|---|
| Interval | +1d | +3d | +7d | +21d | +60d | về +1d, học lại chỗ hổng |

## Kiểm trước khi kết thúc

Con số M/17 ở frontmatter ≡ progress ≡ sổ học phải KHỚP. Lệch → sửa cho khớp rồi mới chào. Log `_agent/log.md`.
