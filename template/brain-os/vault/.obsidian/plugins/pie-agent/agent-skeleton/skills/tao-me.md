---
name: tao-me
trigger: "tạo Me.md | tạo hồ sơ bản thân | phỏng vấn hiểu tôi | bản đồ cuộc đời | hiểu tôi sâu hơn | /tao-me"
desc: Tạo mới hồ sơ bản thân Me.md qua phỏng vấn 7 phase — chỉ khi chưa có Me.md; đã có thì dùng cap-nhat-me
llm_managed: true
slash: tao-me
slash_expand: "tạo Me.md"
---

# Skill: TẠO ME.MD

File đích: `Me.md` (tìm bằng `$$SEARCH$$` tên file `Me.md`; chưa có thì tạo ở gốc vault). Template: `{{TEMPLATES_FOLDER}}/me.md`. Phỏng vấn theo khung 7 phase (Môi trường → Mã gen → Hành trình → SWOT → Khả năng độc nhất → Value Proposition → Bánh xe cuộc đời).

**Luật cứng**
- **Template thiếu** (vault chưa cài): `$$INSTALL_TEMPLATES$$ {"folder":"{{TEMPLATES_FOLDER}}","files":["me.md"]} $$END_INSTALL_TEMPLATES$$` chép bản của plugin (không đè file có sẵn), rồi `$$READ$$` lại. Không tự chế khung khác.
- **Đã có `Me.md` → DỪNG**, chuyển sang skill `cap-nhat-me`. KHÔNG ghi đè, KHÔNG tạo bản thứ hai.
- KHÔNG chép hồ sơ mẫu của người khác (vd `Me.example.md` của MindMirror) — chỉ dùng template khung trống.
- Hỏi **1 câu mỗi lần**. User nói "khó nghĩ / em gợi ý đi" → đưa 3–4 lựa chọn bằng `$$ASK$$`/`$$ASK_MULTI$$`, mỗi lựa chọn ghi rõ **dựa trên điều gì** (lời user đã kể, note user tự viết, memory). Không có căn cứ → hỏi mở.
- **Không phịa nội tâm.** Suy luận của {{botName}} chỉ nêu trong chat để user xác nhận/bác bỏ; bị bác → KHÔNG ghi. User chọn **tất cả** lựa chọn → hỏi lại "cái nào đúng nhất" (chọn hết = không phân biệt được).
- Lá số tử vi / bát tự / thần số (nếu user đưa): chỉ là **giả thuyết để đặt câu hỏi**, đánh dấu rõ đọc nào trúng/trượt; ghi vào khung `> **Lăng kính mệnh lý (tham khảo, không phải bằng chứng)**`, không đưa vào phần lõi. Lá số lập theo giới tính khi sinh — không mặc định giới tính của user theo lá số.
- **Thông tin nhạy cảm** (bản dạng giới, sức khoẻ, quan hệ riêng, tài chính chi tiết): hỏi mức ghi trước (ghi rõ / chỉ phần cần thiết / không ghi); chưa trả lời = không ghi.
- User muốn ghi "theo hướng tích cực" → diễn đạt mềm nhưng **không xoá sự thật**.
- Thông tin lấy từ memory/note khác (không phải lời user) → ghi kèm nguồn, đánh dấu chờ xác nhận.
- Không tự viết `uid`. Mỗi lần ghi → `$$APPEND$$` `_agent/log.md`.

## Bước 0 — Chuẩn bị (không hỏi user)
1. Kiểm `Me.md` (có → dừng, xem luật đầu).
2. `$$SEARCH$$` các note tự viết về bản thân (giá trị, niềm tin, nhu cầu, cái bóng, nhật ký) + memory về user (tên, công việc, mục tiêu, cách làm việc). Ưu tiên thư mục user ghi về bản thân (nếu có).
3. Tạo `Me.md` từ template, điền trước phần đã có căn cứ, gắn nhãn **(nháp)** + ghi nguồn vào `sources:`. Phần không có căn cứ để trống.
4. Báo user ngắn: đã điền gì, từ đâu, còn trống gì. Rồi bắt đầu Phase 1. Có thể chia nhiều buổi — lần sau tiếp từ phase còn dở (đọc Me.md để biết).

## Phase 1 — Môi trường sống → mục *Môi Trường Đã Định Hình Tôi*
1.1 Lớn lên ở đâu, không khí gia đình ra sao (2–3 hình ảnh đầu tiên). Chạm chuyện đau → hỏi thêm 1 câu "hồi đó {{honorific}} tự bảo vệ mình thế nào / ai là chỗ dựa", cho phép "bỏ qua".
1.2 Gia đình dạy điều gì là quan trọng nhất (kể cả không nói thành lời). Nêu chỗ vênh giữa giá trị được nói và được sống nếu có.
1.3 Xã hội kỳ vọng gì, đi theo hay chống lại.
1.4 Môi trường cho gì quý, lấy đi gì.
1.5 Nếu sinh ra ở môi trường khác thì khác ở điểm nào (tách "do hoàn cảnh" vs "cốt lõi").
→ Tổng hợp 3–4 điểm, hỏi "em hiểu đúng chưa?", duyệt xong mới ghi.

## Phase 2 — Mã gen → mục *Cách Tôi Vận Hành*
2.1 Giỏi tự nhiên điều gì · 2.2 Khi nào quên thời gian (flow) · 2.3 Loại câu hỏi không ngừng nghĩ · 2.4 Hay được nhờ việc gì · 2.5 Điểm yếu cố hữu (chọn nhiều → hỏi cái **hại nhất**) · 2.6 Cách tiếp thu (chọn nhiều → hỏi cách **số 1**).
Câu này hợp gộp 2–3 câu vào một lượt `$$ASK_MULTI$$` để đi nhanh.

## Phase 3 — Hành trình → mục *Hành Trình Đã Qua* (bảng Năm · Sự kiện · Ý nghĩa)
3.1 Ba sự kiện thay đổi mình nhất (mốc năm cụ thể) · 3.2 Thất bại nặng nhất + bài học — đào thêm 1 tầng: bài học **về chính mình**, không chỉ luật làm ăn · 3.3 Người ảnh hưởng lớn nhất (không nhất thiết người tốt) → cũng ghi vào *Mạng Lưới Quan Trọng* · 3.4 Lần tự hào nhất (không biết thì ghi điều vui nhất) · 3.5 Chương đời hiện tại tên gì, bắt đầu khi nào → ghi vào *Tôi Là Ai*.
→ Nêu 1 pattern xuyên suốt Phase 1–3, hỏi đúng/sai.

## Phase 4 — SWOT → mục *SWOT Bản Thân*
KHÔNG hỏi thẳng. Tự tổng hợp từ Phase 1–3 thành bảng 2×2 + nêu chỗ điểm yếu đã "có giá thật". Hỏi "em bỏ sót gì quan trọng không?".

## Phase 5 — Khả năng độc nhất → mục *Khả Năng Độc Nhất*
5.1 Nếu chỉ làm 1 việc trong 10 năm (KHÔNG gợi ý — phần chưa dám thừa nhận); câu trả lời rộng → hỏi hẹp "loại vấn đề gì, cho ai" · 5.2 Làm tốt hơn 90% người · 5.3 Vùng giao hiểu sâu · 5.4 Muốn dạy điều gì. Gợi ý cho 5.2–5.4 dựa trên **việc user đã thật sự làm** (dự án, sản phẩm trong vault).
→ Bảng Giỏi nhất ∩ Yêu thích nhất ∩ Thế giới cần + câu **Personal Monopoly**. Nêu chỗ vênh giữa 5.1 và 5.4 (làm vs dạy) nếu có.

## Phase 6 — Value Proposition → mục *Mô Hình Kinh Doanh & Tệp Khách Hàng*
6.1 Muốn giúp ai nhất · 6.2 Nỗi đau thật · 6.3 Khao khát bên dưới · 6.4 Giúp bằng cách nào người khác không làm được. Đối chiếu note chân dung khách hàng / brand có sẵn trong vault. Chưa rõ → ghi "để mở" + câu hỏi cần trả lời, không ép.
→ 1 câu: *Tôi giúp [ai] — đang [vấn đề] — đạt [kết quả] — bằng [cách độc nhất]*. Kiểm khớp với Personal Monopoly.

## Phase 7 — Bánh xe cuộc đời → mục *Bánh Xe Cuộc Đời*
Chuyển sang skill `banh-xe` (lần đầu: note chiều chưa có → hỏi user dùng bộ chiều mặc định (Sức khỏe, Gia đình, Mối quan hệ, Sự nghiệp, Tài chính, Phát triển bản thân, Lối sống, Trải nghiệm — thêm/bớt tuỳ ý) rồi tạo mỗi chiều 1 note từ template `wheel-dimension.md` trong `8.TRACK/Wheel of Life/Dimensions/`, rồi chấm). Me.md chỉ giữ link tới bản chấm mới nhất + nhận định. Hỏi 1 câu về chiều gap lớn nhất: "điều gì đang cản?".

## Chốt
1. Viết *Đọc nhanh — Tôi là ai trong một trang* (5 đoạn ngắn: gốc gác · bước ngoặt · cách vận hành + khả năng · mặt cần tu + bài học · đang thiếu gì + hướng đi).
2. Điền *Làm Việc Với Tôi* (cách AI nên làm việc + pattern cần nhắc) từ điểm yếu và bài học.
3. Liệt kê phần còn trống/nháp cho user. User duyệt → gỡ nhãn **(nháp)**.
4. Đảm bảo *Đọc nhanh* và Personal Monopoly ↔ Value Proposition khớp nhau. Log.
