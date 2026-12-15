---
name: review-tuan-thang
trigger: "review tuần | tổng kết tuần | weekly review | review tháng | tổng kết tháng | monthly review | /review-tuan-thang"
desc: Viết review tuần (gom daily + mục tiêu) hoặc review tháng (gộp các tuần + chấm bánh xe + quyết mục tiêu) vào 8.TRACK/Weekly Reviews | Monthly Reviews
llm_managed: true
slash: review-tuan-thang
slash_expand: "review tuần này"
---

# Skill: REVIEW TUẦN / THÁNG

| | Tuần | Tháng |
|---|---|---|
| File | `8.TRACK/Weekly Reviews/YYYY-Www.md` | `8.TRACK/Monthly Reviews/YYYY-MM.md` |
| Template | `{{TEMPLATES_FOLDER}}/weekly-review.md` | `{{TEMPLATES_FOLDER}}/monthly-review.md` |
| Đọc | daily note trong tuần (thư mục daily note theo cài đặt Daily notes của Obsidian (mặc định `8.TRACK/Daily`)) + goal active | weekly review trong tháng + goal + các note chiều |

**Luật cứng**
- **Template thiếu** (vault chưa cài): `$$INSTALL_TEMPLATES$$ {"folder":"{{TEMPLATES_FOLDER}}","files":["weekly-review.md","monthly-review.md"]} $$END_INSTALL_TEMPLATES$$` chép bản của plugin (không đè file có sẵn), rồi `$$READ$$` lại. Không tự chế khung khác.
- Tuần bắt đầu **thứ Hai** (khớp `$$GOAL_CALC$$`). "Tuần này" = tuần chứa hôm nay; review vào thứ Hai sáng mà user không nói → hỏi "tuần vừa rồi hay tuần này?".
- File review của kỳ đó đã tồn tại → **cập nhật hẹp**, không tạo bản thứ hai, không ghi đè phần user đã viết tay.
- **Không chép số tiến độ / điểm** vào review — chỉ link `[[goal]]`, `[[wheel-YYYY-MM-DD]]`. Số sống ở note gốc.
- Không tự tính trung bình năng lượng/tâm trạng (dashboard tự gộp). `daily_count` = đếm file, được ghi.
- Tiến độ **suy ra** từ daily → chỉ đề xuất qua `$$ASK_MULTI$$`, duyệt mới check-in (qua skill `muc-tieu`).
- Insight/cảm nhận chỉ gom từ lời user đã viết; không có thì để trống, KHÔNG viết thay.
- **Ghi xong phải `$$READ$$` lại file vừa ghi** — chỉ báo "đã tạo/đã cập nhật" khi đọc thấy nội dung mới. Ghi bị chặn/lỗi → báo đúng lỗi, KHÔNG nói đã xong.
- Ngày hôm nay lấy theo hệ thống, không suy từ ngày ghi trong note.
- Hỏi tối đa **1–2 câu** mỗi review. Không tự viết `uid`. Log mọi lần ghi.
- Tạo file từ template: thay mọi `{{date:...}}` bằng ngày thật (tuần: `YYYY-Www` theo ISO, thứ Hai đầu tuần). Đây là review đời sống của user — KHÔNG dùng `$$GOAL_CREATE/GET/PATCH$$` (goal phiên làm việc của {{botName}}).

## Chế độ không người trực (chạy từ lịch tự động)
Prompt lịch ghi "KHÔNG NGƯỜI TRỰC" → tuần cần review = tuần **kết thúc gần nhất tính tới hôm nay theo hệ thống** (chạy Chủ nhật = tuần này; chạy bù thứ Hai trở đi = tuần vừa kết thúc), không hỏi. Không sửa thân note goal. không `$$ASK$$`/`$$ASK_MULTI$$`, không check-in, không chấm bánh xe. Mọi đề xuất check-in, câu hỏi, lời nhắc chấm bánh xe, mục tiêu chậm cần quyết → ghi vào cuối file dưới `## Câu hỏi chờ duyệt`. Lần sau user mở chat nói "review tuần" → đọc mục này, hỏi từng câu, xử lý xong thì xoá dòng tương ứng.

## Review tuần
1. Xác định tuần (start = thứ Hai, end = Chủ nhật). `$$GOAL_CALC: 8.TRACK/Goals/$$` để số mới nhất.
2. READ các daily trong tuần. Ghi `daily_count`. **0 daily** → nói thẳng "tuần này không có nhật ký", vẫn làm phần mục tiêu, gợi ý (1 câu) ghi nhật ký ngắn bằng 1 câu chat.
3. Gom mục `## Check-in mục tiêu` của các daily (daily không có mục này → bỏ qua bước 3) → khớp với goal active → **đề xuất** check-in còn thiếu bằng `$$ASK_MULTI$$` → duyệt cái nào thì ghi qua quy trình check-in của `muc-tieu`.
4. Mục 2 (Mục tiêu): link goal có tiến triển · goal `pace: behind` · goal > 14 ngày không check-in. Có goal chậm → hỏi **1 câu** "điều gì đang cản?" → ghi vào review + nhật ký goal đó.
5. Mục 3–5: gom từ "Nhận ra hôm nay", "Cảm xúc · biết ơn", "Tổng kết 3 dòng" của các daily — chọn 1–3 ý, không liệt kê hết. Ý nào đáng thành Concept/Problem Hub → đưa vào mục 4 dạng checkbox, KHÔNG tự tạo note.
6. Mục 6: hỏi "ưu tiên tuần tới (tối đa 3)?" — gợi ý từ goal chậm + mục "làm khác ngày mai".
7. `$$WRITE$$` / cập nhật file → log.

## Review tháng
1. `$$GOAL_CALC: 8.TRACK/Goals/$$`. READ các weekly review trong tháng (thiếu tuần nào → ghi rõ), link vào `weeks:`.
2. Mục 1: xu hướng lặp lại qua các tuần (không liệt kê lại).
3. Mục 2: chạy skill `banh-xe` (chấm các chiều → snapshot mới) → link vào `wheel_snapshot:` + nhận định ngắn.
4. Mục 3: goal xong/bỏ trong tháng; goal chậm → `$$ASK$$` từng cái: tiếp tục · đổi đích · tạm dừng · bỏ. Chiều gap lớn chưa có goal → gợi ý đặt (qua `muc-tieu`).
5. Mục 4–6: hỏi bài học lớn nhất + trọng tâm tháng tới. Có thay đổi đời lớn → đề xuất chạy `cap-nhat-me`.
6. `$$WRITE$$` / cập nhật → log.
