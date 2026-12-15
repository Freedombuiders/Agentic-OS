---
name: muc-tieu
trigger: "thêm mục tiêu | đặt mục tiêu | mục tiêu mới | check-in mục tiêu | tiến độ mục tiêu | doanh thu được | tiết kiệm thêm | hôm nay tập | cân nặng hôm nay | báo số liệu khớp tên một mục tiêu đang chạy | mục tiêu đang thế nào | xong mục tiêu | bỏ mục tiêu | làm bài cuối lộ trình | /muc-tieu"
desc: Tạo, check-in, báo cáo, đóng mục tiêu cá nhân trong 8.TRACK/Goals/ — mọi kiểu đo; trường tính do $$GOAL_CALC$$ ghi
llm_managed: true
slash: muc-tieu
slash_expand: "mục tiêu đang thế nào"
---

# Skill: MỤC TIÊU

Dữ liệu: mỗi mục tiêu 1 note trong `8.TRACK/Goals/`, template `{{TEMPLATES_FOLDER}}/goal.md`. Thiết kế đầy đủ: `thiet-ke-he-thong-goal-wheel-of-life.md`.

**Luật cứng**
- **Template thiếu** (vault chưa cài): `$$INSTALL_TEMPLATES$$ {"folder":"{{TEMPLATES_FOLDER}}","files":["goal.md"]} $$END_INSTALL_TEMPLATES$$` chép bản của plugin (không đè file có sẵn), rồi `$$READ$$` lại. Không tự chế khung khác.
- {{botName}} chỉ ghi **dữ liệu thô**: `current`, `baseline`, `target`, tick mốc, dòng `## Nhật ký`, `status`. **KHÔNG tự viết** `progress`, `expected`, `pace`, `streak`, `breaches`, `quarter` — gọi `$$GOAL_CALC: <path>$$` sau mỗi lần ghi.
- `$$GOAL_CALC: <path>$$` là **lệnh nội bộ của {{botName}}**, viết thẳng trong câu trả lời — KHÔNG gọi qua `$$MCP_TOOL$$` / filesystem.
- **Sau MỌI lần ghi vào note goal (tạo, check-in, đổi status) → gọi `$$GOAL_CALC$$` là bước cuối BẮT BUỘC**, rồi mới trả lời user.
- Kết quả tool có 2 loại: **cảnh báo** (thiếu dữ liệu → trường đó không ghi, vd thói quen "chưa qua trọn kỳ nào") là BÌNH THƯỜNG, báo user đúng câu tool trả; **lỗi** (không thấy note, ngoài phạm vi, "frontmatter hỏng") → phải sửa nguyên nhân. Tool chưa có trong bản plugin → để nguyên, báo "chưa tính lại được", KHÔNG tự tính thay.
- **Sửa frontmatter = thay giá trị dòng có sẵn** (`$$REPLACE$$` đúng dòng `key: …`). TUYỆT ĐỐI không thêm dòng mới trùng key — khoá trùng làm hỏng frontmatter, goal rơi khỏi mọi phép tính và dashboard. Sửa xong đọc lại frontmatter, mỗi key chỉ xuất hiện 1 lần.
- Ghi xong → `$$READ$$` lại note, chỉ báo "đã ghi" khi thấy thay đổi thật; bị chặn/lỗi → báo đúng lỗi.
- Không tự kết luận tiến độ trong thân note ("đạt 3/3", "dư 1 buổi") — số là việc của tool. Thói quen/giới hạn không có mục `## Mốc`.
- Tuần bắt đầu **thứ Hai**: xác định tuần của một ngày bằng lịch thật, đừng đoán. Ngày ghi nhật ký = **hôm nay theo hệ thống**, không phải ngày mai.
- Trường tính có giá trị = do tool ghi (kể cả `expected: 0` vào ngày bắt đầu là đúng). Nghi số sai → chạy lại `$$GOAL_CALC$$`, KHÔNG kết luận "số do tay ghi".
- Hỏi 1 câu mỗi lần. Câu mơ hồ ("bơi được rồi") → hỏi đúng con số/mốc, không đoán.
- Tiến độ **suy ra** từ nhật ký/note khác → chỉ đề xuất qua `$$ASK_MULTI$$`, chờ duyệt mới ghi. Số từ hệ thống (NocoDB…) → ghi được, kèm nguồn trong dòng nhật ký.
- **KHÔNG dùng `$$GOAL_CREATE$$` / `$$GOAL_GET$$` / `$$GOAL_PATCH$$`** — đó là "goal phiên làm việc" của {{botName}} (tự lái nhiều lượt), khác hẳn mục tiêu đời sống của user. Mục tiêu của user = note trong `8.TRACK/Goals/`, tính bằng `$$GOAL_CALC$$`.
- Tạo note từ template: thay mọi `{{date:...}}` bằng ngày thật (YYYY-MM-DD), xoá nhóm trường riêng không thuộc `measure` đã chọn, không để chuỗi rỗng ở trường số.
- Không tự viết `uid`. Mọi lần ghi → `$$APPEND$$` `_agent/log.md`.

## 1. Tạo mục tiêu
1. Hỏi: mục tiêu là gì, vì sao.
2. Xác định `measure` bằng cây hỏi (user không cần biết chữ `measure`):
   - Đo bằng số được không? Không → chia được thành bước? → `milestone`; không → `binary` (đề xuất tách mốc dẫn tới nó).
   - Có số → **cộng dồn** tới đích (`accumulate`) · **đưa một chỉ số** từ A tới B, lên hoặc xuống (`level`) · **giữ đều** mỗi kỳ (`habit`).
   - Làm **ít hơn / không làm** theo kỳ → `limit`.
   - Quá lớn để đo ("khỏe mạnh", "tự do tài chính") → `rollup` + gợi ý 2–4 mục tiêu con, tạo từng cái.
3. Hỏi trường riêng của kiểu đó (target, baseline, per_period, max, period) + deadline (tuỳ chọn) + chiều bánh xe chính (đưa `$$ASK$$` các chiều từ `8.TRACK/Wheel of Life/Dimensions/`).
4. `milestone`/`binary`/`level` mơ hồ → bắt buộc viết `## Định nghĩa "xong"` kiểm chứng được.
5. Đang có > 5 goal `active` → nhắc trước khi tạo: "{{honorific}} đang có N mục tiêu, thêm cái này hay tạm dừng cái nào?".
6. **Mục tiêu cho một lộ trình học** (lệnh `thêm mục tiêu cho lộ trình [[curriculum-<domain>]]`, hoặc user nói rõ mục tiêu là học xong một lộ trình): thêm `learn_path: "[[curriculum-<domain>]]"` vào frontmatter goal — Pie Study đọc goal qua trường này. Nếu lộ trình đã có goal `active` khác gắn cùng `learn_path` → hỏi sửa goal cũ hay thay, không tạo goal thứ hai. Có goal `active` cùng nội dung lộ trình nhưng chưa có `learn_path` (user đặt từ trước) → đề xuất gắn `learn_path` vào chính goal đó, duyệt rồi ghi, không tạo goal mới và không "giữ nguyên"; không báo xong khi goal của lộ trình còn thiếu `learn_path` (thiếu là Pie Study báo "chưa có mục tiêu"). Lộ trình chưa có hồ sơ (`learn_level`, `learn_hours_week`) → hỏi trình độ và số giờ mỗi tuần trước khi xin duyệt goal, rồi ghi vào file lộ trình theo `curriculum` §HỒ-SƠ (`learn_plan_week` tính từ số giờ).
   - **Bài cuối lộ trình (bắt buộc với goal có `learn_path` mới):** trước khi xin duyệt goal, viết đề + ≥ 3 tiêu chí theo khuôn `$$READ$$` `learning/templates.md` mục 7. Đề lấy từ câu "muốn làm được gì" của người học; chưa đủ cụ thể để hình dung sản phẩm → hỏi lại đúng 1 câu. Đưa đề + tiêu chí cho người học duyệt (sửa theo ý họ) rồi mới ghi mục `## Bài cuối lộ trình` ngay sau `## Định nghĩa "xong"`. Viết lúc này, trước khi dạy — không dạy theo đề.
7. `$$WRITE$$` note (tên kebab-case không dấu) → `$$GOAL_CALC: <path>$$` → log.

## 2. Check-in
User nói tiến triển ("tiết kiệm thêm 20tr", "hôm nay gym", "xong mốc 2") →
1. Tìm goal khớp (`$$SEARCH$$` trong `8.TRACK/Goals/`, `status: active`). Nhiều khả năng → `$$ASK$$` chọn.
2. Ghi dữ liệu thô: `accumulate` cộng vào `current` · `level` thay `current` · `habit` thêm 1 dòng nhật ký có ngày cho mỗi lần (nhiều lần trong 1 ngày → `×N` ngay sau ngày, vd `- 2026-11-03 · ×2 · gym sáng chiều`; số khác trong dòng chỉ là ghi chú) · `limit` thêm dòng `- ngày · giá trị · ghi chú` (giá trị đứng ngay sau dấu `·` đầu tiên) · `milestone` tick mốc.
3. Thêm dòng `- YYYY-MM-DD · giá trị/mốc · ghi chú` vào `## Nhật ký`; sửa dòng `last_checkin:` có sẵn thành ngày đó.
4. `$$GOAL_CALC: <path>$$` → báo lại `progress` cũ→mới và `pace`.
5. Goal có `learn_path` mà chưa có mục `## Bài cuối lộ trình` → sau khi báo, đề xuất 1 lần: "{{honorific}} có muốn viết bài kiểm cuối cho lộ trình này không?". Đồng ý → làm như §1 bước 6 (đề + tiêu chí, duyệt rồi ghi). Từ chối → thôi, ghi 1 dòng nhật ký `- YYYY-MM-DD · bỏ qua bài cuối lộ trình` để không hỏi lại.

## 3. Báo cáo ("mục tiêu đang thế nào")
**Lượt đầu tiên LUÔN là `$$GOAL_CALC: 8.TRACK/Goals/$$`** (không hỏi xin phép — đây là phép tính, không phải mutation nội dung), đọc lại frontmatter sau khi tool chạy, rồi trả bảng cô đọng: tên · progress · pace · deadline. Nêu riêng: goal `behind`, goal > 14 ngày không check-in. Với goal chậm hỏi **1 câu**: "điều gì đang cản?" — câu trả lời ghi vào nhật ký goal đó.

## 4. Đóng / tạm dừng
`done` / `dropped` → đổi `status`, thêm dòng nhật ký lý do, `$$GOAL_CALC$$` (cập nhật cha nếu có), chuyển note sang `7.ARCHIVES/Goals/`. `paused` → chỉ đổi `status`.

## 5. Làm bài cuối lộ trình (lệnh `làm bài cuối lộ trình [[<goal>]]`)
Buổi **kiểm** mục tiêu, không phải buổi dạy. Người học làm và tự đối chiếu; {{botName}} chỉ soát.
1. `$$READ$$` goal note, lấy mục `## Bài cuối lộ trình` (đề + tiêu chí). Chưa có mục này → làm §1 bước 6 trước, chưa kiểm.
2. Nhắc lại nguyên đề + danh sách tiêu chí. Người học làm ra sản phẩm thật (file, note, đường dẫn) — {{botName}} không làm hộ, không viết sẵn một phần sản phẩm, không gợi lời giải.
3. Người học nộp sản phẩm và **tự đối chiếu** từng tiêu chí (đạt / chưa đạt). Chưa tự đối chiếu → hỏi họ làm, {{botName}} không tự chấm thay.
4. Soát: `$$READ$$` sản phẩm (đọc được thì đọc), chỉ nêu tiêu chí nào không đồng ý với tự đánh giá và vì sao (chỉ rõ chỗ trên sản phẩm). Đồng ý hết thì nói đồng ý. Người học quyết định kết quả cuối.
5. Người học duyệt kết quả → tick `- [x]` các tiêu chí đạt (giữ `- [ ]` tiêu chí trượt), rồi ghi **ngay dưới dòng tiêu chí cuối** đúng 1 dòng khuôn `templates.md` mục 7: `Kết quả YYYY-MM-DD: N/M tiêu chí đạt` (ngày hôm nay theo hệ thống; làm lại → thêm dòng mới, giữ dòng cũ). Thêm dòng `## Nhật ký` cùng nội dung.
6. Có tiêu chí trượt → từ file lộ trình (`learn_path`) chỉ ra các bài liên quan cần học lại, mỗi tiêu chí trượt một hoặc vài bài kèm lý do. **KHÔNG hạ `learn_understood`** (hay field `learn_*` nào) của bài nào — học lại đi qua `study`.
7. Đạt hết M/M → đề xuất đóng mục tiêu (`status: done`); người học duyệt rồi mới ghi, theo §4.
8. `$$GOAL_CALC: <path>$$` → log.
